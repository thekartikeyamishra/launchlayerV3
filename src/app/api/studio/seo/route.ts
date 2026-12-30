// File: src/app/api/studio/seo/route.ts
// Purpose: Search health. Audits the pages in our own sitemap and shows measured search data.
import { z } from "zod";
import sitemap from "@/app/sitemap";
import { auditHtml, type PageAudit } from "@/lib/content/seo";
import { SITE_URL } from "@/lib/site";
import { json, readJson, route } from "@/lib/server/api";
import type { PageRow } from "@/lib/server/connectors";
import { indexNowKey, submitUrls, type Submission } from "@/lib/server/indexnow";
import { isLocalStudio } from "@/lib/server/store";

export const maxDuration = 60;
const BATCH = 10;

export const GET = route("seo", async ({ store }) => {
  const [map, metrics, submissions, lastAudit] = await Promise.all([
    sitemap(),
    store.get<{ at: string; pages: PageRow[] }>("searchMetrics", "gsc"),
    store.list<Submission>("indexSubmissions", { orderBy: "at", limit: 20 }),
    store.get<{ at: string; pages: PageAudit[] }>("searchMetrics", "audit"),
  ]);
  return json({ siteUrl: SITE_URL, sitemapUrls: map.length, metrics, submissions, indexNow: indexNowKey() !== null, lastAudit });
});

export const POST = route("seo", async ({ req, store, actor }) => {
  const b = await readJson(req, z.discriminatedUnion("action", [
    z.object({ action: z.literal("audit"), offset: z.number().int().min(0).max(50_000) }),
    z.object({ action: z.literal("finish"), pages: z.array(z.object({ url: z.string().max(500), status: z.number(), ms: z.number(), bytes: z.number(), title: z.string().max(500), description: z.string().max(1000), canonical: z.string().max(500), noindex: z.boolean(), h1: z.number(), jsonLdBlocks: z.number(), issues: z.array(z.object({ level: z.enum(["error", "warn"]), text: z.string().max(500) })).max(20) })).max(600) }),
    z.object({ action: z.literal("submit"), path: z.string().regex(/^\/[\w\-/]*$/, "Enter a path such as /articles/my-article.").max(200) }),
  ]), 900_000);
  if (b.action === "submit") {
    const s = await submitUrls(store, [`${SITE_URL}${b.path === "/" ? "" : b.path}`]);
    return json({ submission: s, configured: indexNowKey() !== null });
  }
  if (b.action === "finish") {
    // Pages with problems first, so the stored copy stays small and useful.
    const pages = [...b.pages].sort((x, y) => y.issues.length - x.issues.length).slice(0, 300);
    await store.set("searchMetrics", "audit", { at: new Date().toISOString(), by: actor.name, total: b.pages.length, pages });
    return json({ ok: true });
  }
  const urls = (await sitemap()).map((u) => u.url);
  // Requests only ever go to our own origin. In local development that is this dev server.
  const base = isLocalStudio() ? new URL(req.url).origin : SITE_URL;
  const pages = await Promise.all(urls.slice(b.offset, b.offset + BATCH).map(async (url): Promise<PageAudit> => {
    const started = Date.now();
    try {
      const res = await fetch(`${base}${new URL(url).pathname}`, { redirect: "manual", signal: AbortSignal.timeout(20_000), cache: "no-store", headers: { "User-Agent": "LaunchLayerAudit/1.0" } });
      const html = await res.text();
      return auditHtml(html, url, { status: res.status, ms: Date.now() - started, robotsHeader: res.headers.get("x-robots-tag") ?? "" });
    } catch (e) {
      return { ...auditHtml("", url, { status: 0, ms: Date.now() - started }), issues: [{ level: "error", text: e instanceof Error && e.name === "TimeoutError" ? "Timed out" : "Could not be opened" }] };
    }
  }));
  const next = b.offset + BATCH;
  return json({ pages, total: urls.length, next: next < urls.length ? next : null });
});
