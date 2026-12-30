// File: src/app/api/v1/demand/[id]/route.ts
// Purpose: One public request with its replies. Kept for 20 seconds between server and visitors, so a link
// that spreads is read from the database a few times a minute, not once per person.
import { clientIp, rateLimited } from "@/lib/public-api";
import { readThread } from "@/lib/server/demand-read";

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (rateLimited(`thread:${clientIp(req)}`, 60)) return Response.json({ error: "Too many requests. Try again in a minute." }, { status: 429, headers: { "Retry-After": "60", "Cache-Control": "no-store" } });
  try {
    const t = await readThread((await params).id);
    // Someone who just wrote something asks with ?after= and must see it.
    const fresh = new URL(req.url).searchParams.has("after");
    return Response.json(t ?? { error: "That request does not exist." }, { status: t ? 200 : 404, headers: { "Cache-Control": fresh || !t ? "no-store" : "public, max-age=0, s-maxage=20, stale-while-revalidate=60" } });
  } catch {
    return Response.json({ error: "The board could not be reached." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
