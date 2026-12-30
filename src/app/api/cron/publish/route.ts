// File: src/app/api/cron/publish/route.ts
// Purpose: Daily job. Reconciles payments and publishes approved articles whose scheduled time has passed (see vercel.json).
import { timingSafeEqual } from "node:crypto";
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
    const slugs = await publishDue(store);
    if (slugs.length) await afterPublicChange(store, slugs);
    // The daily money check runs here too: Vercel's free plan allows one run a day per job.
    const billing = await reconcile(store, providers(store)).catch((e: unknown) => ({ error: e instanceof Error ? e.message : "failed" }));
    return json({ published: slugs, billing });
  } catch (e) {
    return errorResponse(e);
  }
}
