// File: src/app/api/v1/articles/[slug]/route.ts
// Purpose: Public read API: one published article with its sources.
import { apiArticle, clientIp, CORS_HEADERS, rateLimited } from "@/lib/public-api";

export async function GET(req: Request, { params }: { params: Promise<{ slug: string }> }) {
  if (rateLimited(clientIp(req))) return Response.json({ error: "rate_limited" }, { status: 429, headers: { ...CORS_HEADERS, "Retry-After": "30" } });
  const { slug } = await params;
  const a = /^[a-z0-9-]{1,90}$/.test(slug) ? await apiArticle(slug) : null;
  if (!a) return Response.json({ error: "not_found" }, { status: 404, headers: CORS_HEADERS });
  return Response.json(a, { headers: { ...CORS_HEADERS, "Cache-Control": "public, s-maxage=600, stale-while-revalidate=86400" } });
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}
