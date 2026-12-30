// File: src/lib/server/connectors.ts
// Purpose: Demand sources. Each one documents its access, limits and terms, and fails on its own
// without stopping the others. No scraping, no search-volume estimates.

import "server-only";
import { cleanText, looksPersonal, looksSpam } from "@/lib/content/text";
import type { QuestionSource } from "@/lib/content/types";
import { fetchRecentPostMetas, SITE_URL } from "@/lib/site";
import { serviceAccount } from "./firebase-admin";
import type { Store } from "./store";

export interface DemandRow { text: string; observations: number; impressions: number | null; clicks: number | null; position: number | null }
export interface PageRow { url: string; clicks: number; impressions: number; position: number | null; prevClicks: number; prevImpressions: number }

type Env = Record<string, string | undefined>;

export interface ConnectorInfo {
  id: string;
  name: string;
  source: QuestionSource | null;
  access: string;
  limits: string;
  freshness: string;
  terms: string;
  setup: string;
  status: (env: Env, storeOk: boolean) => "ready" | "needs_setup" | "not_built";
}

export const CONNECTORS: ConnectorInfo[] = [
  { id: "demand_board", name: "Demand board", source: "demand_board", access: "Public posts on our own board", limits: "Latest 200 active posts per sync", freshness: "Live", terms: "First-party", setup: "None", status: () => (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID ? "ready" : "needs_setup") },
  { id: "site_search", name: "Site search", source: "site_search", access: "Searches typed on /tools, stored as totals with no user or IP address", limits: "Only terms searched 3 or more times are shown", freshness: "Live", terms: "First-party. Disclosed in the privacy policy. Deleted after 180 days", setup: "None", status: (_e, ok) => (ok ? "ready" : "needs_setup") },
  { id: "gsc", name: "Google Search Console", source: "gsc", access: "Read-only OAuth scope through your Firebase service account", limits: "One sync uses 3 API requests, 500 rows each", freshness: "About 2–3 days behind", terms: "Your own verified property only", setup: "Set GSC_SITE_URL, then add the service account's email as a user of the property", status: (e) => (e.GSC_SITE_URL && serviceAccount() ? "ready" : "needs_setup") },
  { id: "bing", name: "Bing Webmaster Tools", source: "bing", access: "API key from Bing Webmaster Tools", limits: "One request per sync", freshness: "Updated by Bing on its own schedule", terms: "Your own verified site only", setup: "Set BING_WEBMASTER_API_KEY", status: (e) => (e.BING_WEBMASTER_API_KEY ? "ready" : "needs_setup") },
  { id: "import", name: "File or paste import", source: "import", access: "CSV exports from Search Console, Bing or a keyword tool you license, or a plain list", limits: "1,000 rows at a time", freshness: "When you upload", terms: "Only import data you may use", setup: "None", status: () => "ready" },
  { id: "trends", name: "Google Trends", source: null, access: "Official API is access-restricted", limits: "—", freshness: "—", terms: "Scraping the website is not permitted, so it is not offered", setup: "Export from Trends by hand and import the file", status: () => "not_built" },
  { id: "reddit", name: "Reddit", source: null, access: "Data API needs approval for commercial use", limits: "—", freshness: "—", terms: "Needs an agreement with Reddit first", setup: "Read threads yourself and paste the questions you find", status: () => "not_built" },
];

const day = (offset: number, now: Date) => new Date(now.getTime() - offset * 86_400_000).toISOString().slice(0, 10);

async function gscToken(): Promise<string> {
  const sa = serviceAccount();
  if (!sa) throw new Error("FIREBASE_SERVICE_ACCOUNT is not set");
  const { JWT } = await import("google-auth-library");
  const { access_token } = await new JWT({ email: sa.client_email, key: sa.private_key, scopes: ["https://www.googleapis.com/auth/webmasters.readonly"] }).authorize();
  if (!access_token) throw new Error("Google did not return an access token");
  return access_token;
}

interface GscRow { keys?: string[]; clicks?: number; impressions?: number; position?: number }

export async function gscQuery(site: string, token: string, dimension: "query" | "page", from: string, to: string, f: typeof fetch = fetch): Promise<GscRow[]> {
  const res = await f(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ startDate: from, endDate: to, dimensions: [dimension], rowLimit: 500 }),
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  if (res.status === 403) throw new Error("Search Console refused access. Add the service account's email as a user of this property");
  if (!res.ok) throw new Error(`Search Console returned HTTP ${res.status}`);
  return ((await res.json()) as { rows?: GscRow[] }).rows ?? [];
}

export function mergePages(now: GscRow[], before: GscRow[]): PageRow[] {
  const prev = new Map(before.map((r) => [r.keys?.[0] ?? "", r]));
  const urls = new Set([...now, ...before].map((r) => r.keys?.[0] ?? "").filter(Boolean));
  const cur = new Map(now.map((r) => [r.keys?.[0] ?? "", r]));
  return [...urls].map((url) => {
    const c = cur.get(url);
    const p = prev.get(url);
    return { url, clicks: c?.clicks ?? 0, impressions: c?.impressions ?? 0, position: c?.position != null ? Math.round(c.position * 10) / 10 : null, prevClicks: p?.clicks ?? 0, prevImpressions: p?.impressions ?? 0 };
  }).sort((a, b) => b.clicks - a.clicks || b.impressions - a.impressions);
}

/** Bing reports one row per query per day, so rows are combined per query. */
export function parseBing(j: unknown): DemandRow[] {
  const rows = (j as { d?: Array<Record<string, unknown>> })?.d ?? [];
  const by = new Map<string, { clicks: number; impressions: number; weighted: number }>();
  for (const r of rows) {
    const text = cleanText(String(r.Query ?? "")).toLowerCase();
    const impressions = Number(r.Impressions) || 0;
    if (!text) continue;
    const e = by.get(text) ?? { clicks: 0, impressions: 0, weighted: 0 };
    e.clicks += Number(r.Clicks) || 0;
    e.impressions += impressions;
    e.weighted += impressions * (Number(r.AvgImpressionPosition) || 0);
    by.set(text, e);
  }
  return [...by].map(([text, e]) => ({ text, observations: 0, impressions: e.impressions, clicks: e.clicks, position: e.impressions && e.weighted ? Math.round((e.weighted / e.impressions) * 10) / 10 : null }));
}

export interface SearchTerm { id: string; term: string; count: number; noResults: number; firstSeen: string; lastSeen: string }
export const MIN_SEARCHES = 3;
export const SEARCH_RETENTION_DAYS = 180;

export interface Pull { source: QuestionSource; name: string; rows: DemandRow[]; pages?: PageRow[]; error?: string }

export async function pullDemand(store: Store, env: Env = process.env, now = new Date(), f: typeof fetch = fetch): Promise<Pull[]> {
  const jobs: Array<Promise<Pull>> = [];
  const job = (source: QuestionSource, name: string, fn: () => Promise<{ rows: DemandRow[]; pages?: PageRow[] }>) =>
    jobs.push(fn().then((r) => ({ source, name, ...r })).catch((e: unknown) => ({ source, name, rows: [], error: e instanceof Error ? e.message : "Unknown error" })));

  if (process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID) job("demand_board", "Demand board", async () => ({
    rows: (await fetchRecentPostMetas(200)).map((p) => ({ text: p.title, observations: 1 + p.voteCount, impressions: null, clicks: null, position: null })),
  }));

  job("site_search", "Site search", async () => {
    const all = await store.list<SearchTerm>("searchTerms", { orderBy: "lastSeen", dir: "asc" });
    const cutoff = day(SEARCH_RETENTION_DAYS, now);
    const old = all.filter((t) => t.lastSeen < cutoff);
    if (old.length) await store.delete("searchTerms", old.map((t) => t.id));
    return { rows: all.filter((t) => t.lastSeen >= cutoff && t.count >= MIN_SEARCHES).map((t) => ({ text: t.term, observations: t.count, impressions: null, clicks: null, position: null })) };
  });

  const site = env.GSC_SITE_URL;
  if (site && serviceAccount()) job("gsc", "Google Search Console", async () => {
    const token = await gscToken();
    // Search Console data lags by a few days, so both windows end three days ago.
    const [queries, pages, before] = await Promise.all([
      gscQuery(site, token, "query", day(30, now), day(3, now), f),
      gscQuery(site, token, "page", day(30, now), day(3, now), f),
      gscQuery(site, token, "page", day(58, now), day(31, now), f),
    ]);
    return {
      rows: queries.map((r) => ({ text: r.keys?.[0] ?? "", observations: 0, impressions: r.impressions ?? 0, clicks: r.clicks ?? 0, position: r.position != null ? Math.round(r.position * 10) / 10 : null })),
      pages: mergePages(pages, before),
    };
  });

  if (env.BING_WEBMASTER_API_KEY) job("bing", "Bing Webmaster Tools", async () => {
    const res = await f(`https://ssl.bing.com/webmaster/api.svc/json/GetQueryStats?siteUrl=${encodeURIComponent(SITE_URL)}&apikey=${encodeURIComponent(env.BING_WEBMASTER_API_KEY!)}`, { signal: AbortSignal.timeout(15_000), cache: "no-store" });
    if (!res.ok) throw new Error(`Bing returned HTTP ${res.status}`);
    return { rows: parseBing(await res.json()) };
  });
  return Promise.all(jobs);
}

const seenRecently = new Map<string, number>();
let writesToday = { day: "", n: 0 };
export const MAX_SEARCH_WRITES_PER_DAY = 2000;

/** Counts a search term. Drops personal data, spam and repeats; caps writes so bots cannot run up a bill. */
export async function recordSearch(store: Store, raw: string, results: number, ip: string, now = new Date()): Promise<boolean> {
  const term = cleanText(raw).toLowerCase();
  if (term.length < 4 || term.length > 100 || looksPersonal(term) || looksSpam(term)) return false;
  const today = now.toISOString().slice(0, 10);
  const key = `${today}|${ip}|${term}`;
  if (seenRecently.has(key)) return false;
  if (seenRecently.size > 5000) seenRecently.clear();
  seenRecently.set(key, 1);
  if (writesToday.day !== today) writesToday = { day: today, n: 0 };
  if (writesToday.n >= MAX_SEARCH_WRITES_PER_DAY) return false;
  writesToday.n++;
  const { createHash } = await import("node:crypto");
  const id = createHash("sha256").update(term).digest("hex").slice(0, 24);
  await store.tx<SearchTerm>("searchTerms", id, (c) => ({ id, term, count: (c?.count ?? 0) + 1, noResults: (c?.noResults ?? 0) + (results === 0 ? 1 : 0), firstSeen: c?.firstSeen ?? today, lastSeen: today }));
  return true;
}
