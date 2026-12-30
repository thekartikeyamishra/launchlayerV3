// File: src/app/feed.xml/route.ts
// Purpose: RSS feed of published articles.
import { listPublished } from "@/lib/server/published";
import { SITE_NAME, SITE_TAGLINE, SITE_URL } from "@/lib/site";

export const revalidate = 3600;

const x = (s: string) => s.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export async function GET() {
  const items = (await listPublished()).slice(0, 50).map((a) => `<item><title>${x(a.title)}</title><link>${SITE_URL}/articles/${a.slug}</link><guid isPermaLink="true">${SITE_URL}/articles/${a.slug}</guid><pubDate>${new Date(a.publishedAt).toUTCString()}</pubDate><description>${x(a.description)}</description></item>`).join("");
  const xml = `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom"><channel><title>${x(SITE_NAME)}</title><link>${SITE_URL}</link><description>${x(SITE_TAGLINE)}</description><language>en</language><atom:link href="${SITE_URL}/feed.xml" rel="self" type="application/rss+xml"/>${items}</channel></rss>`;
  return new Response(xml, { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } });
}
