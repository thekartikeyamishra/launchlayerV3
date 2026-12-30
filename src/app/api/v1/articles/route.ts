// File: src/app/api/v1/articles/route.ts
// Purpose: Public read API: GET /api/v1/articles?q=&kind=&page=&limit=
import { ARTICLE_KINDS, type ArticleKind } from "@/lib/content/types";
import { apiArticles, clientIp, CORS_HEADERS, rateLimited } from "@/lib/public-api";

export async function GET(req: Request) {
  if (rateLimited(clientIp(req))) return Response.json({ error: "rate_limited" }, { status: 429, headers: { ...CORS_HEADERS, "Retry-After": "30" } });
  const p = new URL(req.url).searchParams;
  const kind = p.get("kind");
  if (kind && !(ARTICLE_KINDS as readonly string[]).includes(kind)) return Response.json({ error: "invalid_kind", allowed: ARTICLE_KINDS }, { status: 400, headers: CORS_HEADERS });
  const data = await apiArticles({ query: p.get("q") ?? undefined, kind: (kind as ArticleKind | null) ?? undefined, page: Number(p.get("page") ?? 1), limit: Number(p.get("limit") ?? 20) });
  return Response.json(data, { headers: { ...CORS_HEADERS, "Cache-Control": "public, s-maxage=600, stale-while-revalidate=86400" } });
}

export function OPTIONS() {
  return new Response(null, { status: 204, headers: CORS_HEADERS });
}
