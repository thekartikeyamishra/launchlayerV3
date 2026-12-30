// File: src/lib/public-api.ts
// Purpose: Shared logic for the public read API, MCP server and OpenAPI actions.
// Cost model: pure in-memory search over cached data — zero LLM spend per request,
// so AI-platform traffic costs us almost nothing and every answer links back to us.

import { filterTools, getAllTools, getTask, matchTasks, searchTools, TASKS, toolsForTask } from "./directory";
import { PRICING_LABELS, TOOL_CATEGORIES, type Tool } from "./directory-types";
import { terms } from "./content/text";
import type { ArticleKind } from "./content/types";
import { articleSummary, publishedForApi } from "./server/published";
import { checkUp } from "./ai-stack";
import { SITE_URL } from "./site";
import { answers, ENOUGH, fetchApprovedStacks, fetchWatched, toolOutcomes } from "./stacks-server";
import { changeText } from "./watch";

export function publicTool(t: Tool) {
  return {
    slug: t.slug,
    name: t.name,
    maker: t.maker,
    tagline: t.tagline,
    description: t.description,
    bestFor: t.bestFor,
    category: t.category,
    tasks: t.tasks,
    pricingModel: t.pricing,
    pricingLabel: PRICING_LABELS[t.pricing],
    api: t.api,
    openSource: t.openSource,
    usesAi: !t.noAi,
    platforms: t.platforms,
    strengths: t.pros,
    limits: t.cons,
    officialUrl: t.url,
    launchLayerUrl: `${SITE_URL}/tools/${t.slug}`,
    reviewedAt: t.reviewedAt,
  };
}

export interface SearchArgs {
  query?: string;
  category?: string;
  pricing?: string;
  api?: boolean;
  openSource?: boolean;
  limit?: number;
}

export async function apiSearch(args: SearchArgs) {
  const all = await getAllTools();
  const q = (args.query ?? "").slice(0, 100).trim();
  const base = q ? searchTools(all, q) : [...all].sort((a, b) => a.name.localeCompare(b.name));
  const filtered = filterTools(base, { category: args.category, pricing: args.pricing, api: args.api, openSource: args.openSource });
  const limit = Math.min(Math.max(Number(args.limit) || 10, 1), 50);
  const tasks = q ? matchTasks(q).slice(0, 3) : [];
  return {
    query: q,
    total: filtered.length,
    tools: filtered.slice(0, limit).map(publicTool),
    relatedGuides: tasks.map((t) => ({ slug: t.slug, title: t.title, url: `${SITE_URL}/tasks/${t.slug}` })),
    noMatch: filtered.length === 0
      ? { suggestion: "No listed tool matches. The user can post this need on the LaunchLayer demand board so builders can respond.", postRequestUrl: `${SITE_URL}/demand/new?title=${encodeURIComponent(q.slice(0, 120))}` }
      : undefined,
    disclaimer: "Pricing is the pricing model only; confirm current prices on the official site.",
    source: SITE_URL,
  };
}

export async function apiGetTool(slug: string) {
  const all = await getAllTools();
  const t = all.find((x) => x.slug === slug);
  if (!t) return null;
  // Answers from signed-in people, shown only when there are enough to mean something.
  const [o, watched] = await Promise.all([toolOutcomes(slug), fetchWatched()]);
  const n = o ? o.yes + o.partly + o.no : 0;
  const w = watched.find((x) => x.slug === slug);
  return {
    ...publicTool(t),
    peopleSay: o && n >= ENOUGH ? { question: "Did it do the job for you?", yes: o.yes, partly: o.partly, no: o.no, answers: n, byJob: Object.entries(o.byTask).filter(([, x]) => answers(x) >= ENOUGH).map(([job, x]) => ({ job, ...x, answers: answers(x) })) } : null,
    siteLastAnswered: w?.okAt || null,
    changes: (w?.log ?? []).slice(0, 10).map((c) => ({ date: c.at.slice(0, 10), change: changeText(c) })),
  };
}

export function apiListTasks() {
  return TASKS.map((t) => ({ slug: t.slug, title: t.title, url: `${SITE_URL}/tasks/${t.slug}` }));
}

export async function apiGetTask(slug: string) {
  const task = getTask(slug);
  if (!task) return null;
  const tools = toolsForTask(await getAllTools(), slug);
  return {
    slug: task.slug,
    title: task.title,
    guide: task.intro,
    whatToLookFor: task.lookFor,
    mistakesToAvoid: task.pitfalls,
    tools: tools.map(publicTool),
    url: `${SITE_URL}/tasks/${task.slug}`,
  };
}

export async function apiArticles({ query, kind, page, limit }: { query?: string; kind?: ArticleKind; page?: number; limit?: number }) {
  const want = terms((query ?? "").slice(0, 100));
  let list = (await publishedForApi()).filter((a) => !kind || a.kind === kind);
  if (want.length) {
    list = list
      .map((a) => ({ a, score: want.reduce((n, t) => n + (terms(a.title).includes(t) ? 3 : 0) + (terms(a.description).includes(t) ? 2 : 0) + (terms(a.body).includes(t) ? 1 : 0), 0) }))
      .filter((r) => r.score > 0)
      .sort((x, y) => y.score - x.score)
      .map((r) => r.a);
  }
  const size = Math.min(Math.max(Math.floor(Number(limit)) || 20, 1), 50);
  const p = Math.max(Math.floor(Number(page)) || 1, 1);
  return { total: list.length, page: p, limit: size, articles: list.slice((p - 1) * size, p * size).map((a) => articleSummary(a, SITE_URL)), source: SITE_URL };
}

export async function apiArticle(slug: string) {
  const a = (await publishedForApi()).find((x) => x.slug === slug);
  if (!a) return null;
  return { ...articleSummary(a, SITE_URL), editor: a.editorName, bodyMarkdown: a.body, originalContribution: a.originalContribution, sources: a.sources.map((s, i) => ({ n: i + 1, title: s.title, publisher: s.publisher, url: s.url, type: s.type, publishedOn: s.publishedOn, accessedOn: s.accessedOn })), relatedTools: a.relatedTools.map((t) => `${SITE_URL}/tools/${t}`) };
}

/** First-hand workflows from members, checked by a moderator. */
export async function apiStacks({ query, tool, limit }: { query?: string; tool?: string; limit?: number }) {
  const want = terms((query ?? "").slice(0, 100));
  let list = await fetchApprovedStacks();
  if (tool) list = list.filter((s) => s.tools.includes(tool));
  if (want.length) list = list.map((s) => { const t = terms(`${s.title} ${s.role} ${s.city} ${s.steps} ${s.outcome} ${s.tools.join(" ")}`); return { s, n: want.filter((w) => t.includes(w)).length }; }).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).map((x) => x.s);
  return { total: list.length, stacks: list.slice(0, Math.min(Math.max(Number(limit) || 5, 1), 20)).map((s) => ({ title: s.title, who: s.role, city: s.city || undefined, tools: s.tools, steps: s.steps, result: s.outcome, hoursSavedPerWeek: s.hoursSaved || undefined, foundHelpful: s.helpfulCount, url: `${SITE_URL}/stacks/${s.id}` })), note: list.length ? "Results are self-reported by the author and checked by a moderator." : "No matching stack yet.", shareUrl: `${SITE_URL}/stacks/new`, source: SITE_URL };
}

/** The same check-up as /checkup, for assistants. Prices come from the caller and are not stored. */
export async function apiCheckStack(input: unknown) {
  const items = (Array.isArray(input) ? input : []).slice(0, 50).flatMap((x) => { const o = x as { slug?: unknown; pricePerMonth?: unknown }; const p = Number(o?.pricePerMonth ?? 0); return typeof o?.slug === "string" && Number.isFinite(p) && p >= 0 && p <= 1_000_000 ? [{ slug: o.slug, price: Math.round(p * 100), every: "month" as const, renews: null }] : []; });
  const tools = await getAllTools();
  const unknown = items.filter((i) => !tools.some((t) => t.slug === i.slug)).map((i) => i.slug);
  const seen = new Set<string>();
  const r = checkUp(items.filter((i) => !seen.has(i.slug) && seen.add(i.slug)), tools);
  return { perMonth: r.perMonth / 100, perYear: r.perYear / 100, overlaps: r.overlaps.map((o) => ({ tools: o.tools.map((t) => t.name), sharedJobs: o.shared, couldSavePerYear: (o.extra * 12) / 100 })), freeOptions: r.swaps.map((s) => ({ insteadOf: s.from.name, tryTool: s.to.name, pricing: s.to.pricing, url: `${SITE_URL}/tools/${s.to.slug}` })), unknownSlugs: unknown, note: "Same currency as the prices given. An overlap means our editors list the tools for the same jobs, not that one fully replaces the other.", url: `${SITE_URL}/checkup`, source: SITE_URL };
}

/** Dated changes across every listing, newest first. */
export async function apiChanges(limit?: number) {
  const list = (await fetchWatched()).flatMap((w) => w.log.map((c) => ({ date: c.at.slice(0, 10), tool: w.name, slug: w.slug, change: changeText(c), url: `${SITE_URL}/tools/${w.slug}` }))).sort((a, b) => b.date.localeCompare(a.date));
  return { total: list.length, changes: list.slice(0, Math.min(Math.max(Number(limit) || 20, 1), 50)), note: list.length ? "Recorded by LaunchLayer's daily check." : "Nothing has changed since the daily check began.", source: `${SITE_URL}/changes` };
}

export const CATEGORY_SLUGS = TOOL_CATEGORIES.map((c) => c.slug);

export const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Accept, Mcp-Session-Id, Mcp-Protocol-Version, Authorization",
  "Access-Control-Expose-Headers": "Mcp-Session-Id",
};

// Best-effort per-instance rate limit (serverless instances are short-lived; pair with the
// host's firewall/WAF for hard limits). Protects against naive scraping loops.
const buckets = new Map<string, { tokens: number; at: number }>();
export function rateLimited(ip: string, perMinute = 120): boolean {
  const now = Date.now();
  const b = buckets.get(ip) ?? { tokens: perMinute, at: now };
  buckets.delete(ip); // re-added below, so the table stays in order of last use
  b.tokens = Math.min(perMinute, b.tokens + ((now - b.at) / 60000) * perMinute);
  b.at = now;
  if (b.tokens < 1) {
    buckets.set(ip, b);
    return true;
  }
  b.tokens -= 1;
  buckets.set(ip, b);
  // Drop the oldest, not everyone: clearing the table would let a flood of addresses reset its own limit.
  if (buckets.size > 5000) buckets.delete(buckets.keys().next().value!);
  return false;
}

/** Vercel writes x-forwarded-for itself. App Hosting passes on what a visitor wrote there, and gives the true address in its own header. */
export function clientIp(req: { headers: Pick<Headers, "get"> }): string {
  const ip = (process.env.K_SERVICE && process.env.FIREBASE_CONFIG ? req.headers.get("x-fah-client-ip")?.trim() : "") || req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "anon";
  // One home connection holds billions of IPv6 addresses, so the limit applies to the first half.
  if (!ip.includes(":") || ip.includes(".")) return ip;
  const [head = "", tail] = ip.split("::");
  const h = head.split(":").filter(Boolean);
  const t = (tail ?? "").split(":").filter(Boolean);
  return [...h, ...Array<string>(Math.max(0, tail === undefined ? 0 : 8 - h.length - t.length)).fill("0"), ...t].slice(0, 4).map((x) => x.replace(/^0+(?=.)/, "")).join(":");
}
