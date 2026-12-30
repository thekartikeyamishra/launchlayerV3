// File: src/app/api/health/route.ts
// Purpose: For uptime monitors: 200 when the site and its database answer, 503 when not.
import { getStore, storeReady } from "@/lib/server/store";

export const dynamic = "force-dynamic";
let last = { at: 0, ok: false, job: "" };

export async function GET() {
  const version = process.env.K_REVISION ?? process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ?? "local";
  const headers = { "Cache-Control": "no-store" };
  if (!storeReady()) return Response.json({ status: "degraded", database: "not configured", version }, { headers });
  // One database read every 60 seconds at most, however often this is called.
  if (Date.now() - last.at > 60_000) {
    try {
      const daily = await (await getStore()).get<{ at: string; failed: string[] }>("counters", "daily");
      const job = !daily ? "not run yet" : Date.now() - Date.parse(daily.at) > 36 * 3_600_000 ? "late" : daily.failed.length ? `failed: ${daily.failed.join(", ")}` : "ok";
      last = { at: Date.now(), ok: true, job };
    } catch { last = { at: Date.now(), ok: false, job: "" }; }
  }
  return Response.json({ status: last.ok ? "ok" : "down", database: last.ok ? "ok" : "unreachable", dailyJob: last.job || undefined, version }, { status: last.ok ? 200 : 503, headers });
}
