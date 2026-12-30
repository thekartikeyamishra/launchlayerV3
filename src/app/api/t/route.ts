// File: src/app/api/t/route.ts
// Purpose: Counts listing views and visits to official sites. Totals only: no cookie, no user ID.
import { after } from "next/server";
import { z } from "zod";
import { getAllTools } from "@/lib/directory";
import { clientIp, rateLimited } from "@/lib/public-api";
import { countListing } from "@/lib/server/activity";
import { getStore, storeReady } from "@/lib/server/store";

const body = z.object({ slug: z.string().regex(/^[a-z0-9-]{1,90}$/), type: z.enum(["view", "click"]) });
const done = () => new Response(null, { status: 204 });

export async function POST(req: Request) {
  const ip = clientIp(req);
  if (!storeReady() || rateLimited(`t:${ip}`, 60) || /bot|crawl|spider|headless|preview/i.test(req.headers.get("user-agent") ?? "bot")) return done();
  const text = await req.text();
  if (text.length > 300) return done();
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return done(); }
  const b = body.safeParse(raw);
  if (b.success) after(async () => {
    try { if ((await getAllTools()).some((t) => t.slug === b.data.slug)) await countListing(await getStore(), b.data.slug, b.data.type, ip); } catch { /* counting must never affect a visitor */ }
  });
  return done();
}
