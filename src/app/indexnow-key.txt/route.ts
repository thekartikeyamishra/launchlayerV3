// File: src/app/indexnow-key.txt/route.ts
// Purpose: Proves to IndexNow that we control this host. The key is public by design.
import { indexNowKey } from "@/lib/server/indexnow";

export const dynamic = "force-dynamic";
export function GET() {
  const k = indexNowKey();
  return k ? new Response(k, { headers: { "Content-Type": "text/plain; charset=utf-8" } }) : new Response("Not found", { status: 404 });
}
