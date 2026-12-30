// File: src/app/api/cron/publish/route.ts
// Purpose: Daily job. Reconciles payments, checks official sites and publishes approved articles whose scheduled time has passed. It also tells people when a gap they asked about is closed.
import { timingSafeEqual } from "node:crypto";
import { revalidateTag } from "next/cache";
import { closeGaps } from "@/lib/server/board";
import { getAllTools } from "@/lib/directory";
import { watchTools } from "@/lib/server/watch";
import { providers } from "@/lib/server/billing/providers";
import { reconcile } from "@/lib/server/billing/service";
import { errorResponse, json } from "@/lib/server/api";
import { publishDue } from "@/lib/server/content-service";
import { afterPublicChange } from "@/lib/server/publish-effects";
import { getStore } from "@/lib/server/store";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET ?? "";
  const a = Buffer.from(req.headers.get("authorization") ?? "");
  const b = Buffer.from(`Bearer ${secret}`);
  if (secret.length < 16 || a.length !== b.length || !timingSafeEqual(a, b)) return json({ error: "Unauthorized" }, 401);
  try {
    const store = await getStore();
    // Each job stands alone: one that fails must never stop the money check.
    const why = (e: unknown) => ({ error: e instanceof Error ? e.message : "failed" });
    // The daily money check runs here too: one run a day keeps us inside the free limits.
    const billing = await reconcile(store, providers(store), 60, 25_000).catch(why);
    const published = await publishDue(store).then(async (slugs) => { if (slugs.length) await afterPublicChange(store, slugs); return slugs; }).catch(why);
    const watched = await getAllTools().then((t) => watchTools(store, t)).then((r) => { revalidateTag("watch", "max"); return r; }).catch(why);
    const gaps = await getAllTools().then((t) => closeGaps(store, t)).catch(why);
    const jobs = { billing, published, watched, gaps };
    await store.set("counters", "daily", { at: new Date().toISOString(), failed: Object.entries(jobs).filter(([, r]) => "error" in r).map(([k]) => k) });
    return json(jobs);
  } catch (e) {
    return errorResponse(e);
  }
}
