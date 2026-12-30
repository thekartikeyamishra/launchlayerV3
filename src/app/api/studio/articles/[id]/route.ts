// File: src/app/api/studio/articles/[id]/route.ts
// Purpose: One article: read with checks, save, change status, AI help, link check, versions.
import { z } from "zod";
import { shareDrafts } from "@/lib/content/distribution";
import { analyseBody } from "@/lib/content/markdown";
import { ARTICLE_STATUSES, articleContentSchema, type Opportunity, type PublishedArticle } from "@/lib/content/types";
import { SITE_URL } from "@/lib/site";
import { aiBrief, aiConfigured, aiDraft } from "@/lib/server/ai/editorial";
import { json, readJson, route, UserError, type Ctx } from "@/lib/server/api";
import { audit } from "@/lib/server/audit";
import { articleChecks, contentOf, getArticle, listVersions, restoreVersion, saveArticle, transitionArticle } from "@/lib/server/content-service";
import { afterPublicChange } from "@/lib/server/publish-effects";
import { safeFetch } from "@/lib/server/safe-fetch";

export const maxDuration = 60;
type P = { id: string };

async function view({ store, params }: Pick<Ctx<P>, "store" | "params">, extra: object = {}) {
  const article = await getArticle(store, params.id);
  const [checks, versions, op, live] = await Promise.all([
    articleChecks(store, article),
    listVersions(store, params.id),
    article.opportunityId ? store.get<Opportunity>("contentOpportunities", article.opportunityId) : null,
    article.firstPublishedAt ? store.get<PublishedArticle>("publishedArticles", article.slug) : null,
  ]);
  return json({
    article, checks, opportunity: op, aiReady: aiConfigured(),
    versions: versions.map((v) => ({ version: v.version, at: v.at, title: v.content.title })),
    share: live && !live.withdrawn ? shareDrafts(live, SITE_URL) : [],
    live: Boolean(live && !live.withdrawn),
    ...extra,
  });
}

export const GET = route<P>("seo", (c) => view(c));

export const PUT = route<P>("content", async (c) => {
  const b = await readJson(c.req, z.object({ content: articleContentSchema, baseVersion: z.number().int().min(1) }), 300_000);
  await saveArticle(c.store, c.actor, c.params.id, b.content, b.baseVersion);
  return view(c);
});

const action = z.discriminatedUnion("action", [
  z.object({ action: z.literal("transition"), to: z.enum(ARTICLE_STATUSES), attested: z.boolean().optional(), publishAt: z.string().max(40).optional(), note: z.string().max(500).optional() }),
  z.object({ action: z.literal("aiBrief"), baseVersion: z.number().int() }),
  z.object({ action: z.literal("aiDraft"), baseVersion: z.number().int(), replace: z.boolean().default(false) }),
  z.object({ action: z.literal("checkLinks") }),
  z.object({ action: z.literal("restore"), version: z.number().int().min(1), baseVersion: z.number().int() }),
]);

export const POST = route<P>("content", async (c) => {
  const b = await readJson(c.req, action);
  const { store, actor, params: { id } } = c;
  if (b.action === "transition") {
    const r = await transitionArticle(store, actor, id, b);
    const submission = r.publicChange ? await afterPublicChange(store, [r.article.slug]) : null;
    return view(c, { indexNow: submission ? { ok: submission.ok, message: submission.message } : null });
  }
  if (b.action === "restore") {
    await restoreVersion(store, actor, id, b.version, b.baseVersion);
    return view(c);
  }
  const a = await getArticle(store, id);
  if (b.action === "checkLinks") {
    const urls = [...new Set([...a.sources.map((s) => s.url), ...analyseBody(a.body).externalLinks])].slice(0, 30);
    const links = [];
    for (let i = 0; i < urls.length; i += 6) {
      links.push(...(await Promise.all(urls.slice(i, i + 6).map(async (url) => {
        try {
          const r = await safeFetch(url, { timeoutMs: 6000, maxBytes: 2048 });
          const state = r.status < 400 ? "ok" : r.status === 401 || r.status === 403 || r.status === 429 ? "unsure" : "broken";
          return { url, state, detail: state === "unsure" ? `HTTP ${r.status}: the site blocks automated checks. Open it yourself` : `HTTP ${r.status}` };
        } catch (e) {
          return { url, state: "broken", detail: e instanceof Error ? e.message : "Could not open" };
        }
      }))));
    }
    return json({ links });
  }
  if (a.status !== "DRAFT") throw new UserError("Move the article back to draft first.", 409);
  if (a.version !== b.baseVersion) throw new UserError("Save your changes first, then try again.", 409);
  if (b.action === "aiBrief") {
    const brief = await aiBrief(store, actor.uid, a, a.opportunityId ? await store.get<Opportunity>("contentOpportunities", a.opportunityId) : null);
    await saveArticle(store, actor, id, { ...contentOf(a), brief }, a.version, "brief");
    await audit(store, actor, "article.ai_brief", id);
    return view(c);
  }
  if (a.body.trim() && !b.replace) throw new UserError("The article already has text. Confirm that you want to replace it. The current text stays in version history.", 409);
  const d = await aiDraft(store, actor.uid, a);
  await saveArticle(store, actor, id, { ...contentOf(a), body: d.body }, a.version, "draft");
  await audit(store, actor, "article.ai_draft", id);
  return view(c, { warning: d.warning });
});
