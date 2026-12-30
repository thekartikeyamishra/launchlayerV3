// File: src/app/api/e/route.ts
// Purpose: Counts product events. Daily totals only: no ID, no address, no text. One visit sends one
// message, so a visit costs at most one database write.
import { after } from "next/server";
import { z } from "zod";
import { EVENTS, type EventName } from "@/lib/analytics";
import { clientIp, rateLimited } from "@/lib/public-api";
import { countEvents } from "@/lib/server/activity";
import { getStore, storeReady } from "@/lib/server/store";

const known = new Set<string>(EVENTS);
const body = z.record(z.string().max(64), z.number().int().min(1).max(50));
const done = () => new Response(null, { status: 204 });

export async function POST(req: Request) {
  if (!storeReady() || rateLimited(`e:${clientIp(req)}`, 20) || /bot|crawl|spider|headless|preview/i.test(req.headers.get("user-agent") ?? "bot")) return done();
  const text = await req.text();
  if (text.length > 2000) return done();
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { return done(); }
  const b = body.safeParse(raw);
  if (!b.success) return done();
  const counts = Object.fromEntries(Object.entries(b.data).filter(([k]) => known.has(k))) as Partial<Record<EventName, number>>;
  if (Object.keys(counts).length) after(async () => { try { await countEvents(await getStore(), counts); } catch { /* counting must never affect a visitor */ } });
  return done();
}
