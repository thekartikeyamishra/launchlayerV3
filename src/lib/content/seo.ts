// File: src/lib/content/seo.ts
// Purpose: Crawler policy + page audit, as pure functions.

export interface Crawler {
  id: string;
  owner: string;
  purpose: "search" | "user" | "training";
  note: string;
  /** Turning these off would remove the site from the main search engines, so the UI locks them on. */
  locked?: boolean;
}

export const CRAWLERS: Crawler[] = [
  { id: "Googlebot", owner: "Google", purpose: "search", note: "Google Search, including its AI features", locked: true },
  { id: "Bingbot", owner: "Microsoft", purpose: "search", note: "Bing and Copilot", locked: true },
  { id: "OAI-SearchBot", owner: "OpenAI", purpose: "search", note: "Shows pages in ChatGPT search" },
  { id: "Claude-SearchBot", owner: "Anthropic", purpose: "search", note: "Search results inside Claude" },
  { id: "PerplexityBot", owner: "Perplexity", purpose: "search", note: "Perplexity answers" },
  { id: "ChatGPT-User", owner: "OpenAI", purpose: "user", note: "Opens a page when a person asks. May not follow robots.txt" },
  { id: "Claude-User", owner: "Anthropic", purpose: "user", note: "Opens a page when a person asks" },
  { id: "GPTBot", owner: "OpenAI", purpose: "training", note: "May train models. Separate from ChatGPT search" },
  { id: "ClaudeBot", owner: "Anthropic", purpose: "training", note: "May train models" },
  { id: "Google-Extended", owner: "Google", purpose: "training", note: "Gemini training and grounding. Does not affect Google Search" },
  { id: "CCBot", owner: "Common Crawl", purpose: "training", note: "Open dataset used by many AI labs" },
];

export type CrawlerPolicy = Record<string, boolean>;
/** Current published policy: allow all, so assistants can find and cite the site. */
export const DEFAULT_CRAWLER_POLICY: CrawlerPolicy = Object.fromEntries(CRAWLERS.map((c) => [c.id, true]));

export function blockedCrawlers(policy: CrawlerPolicy): string[] {
  return CRAWLERS.filter((c) => !c.locked && policy[c.id] === false).map((c) => c.id);
}

export interface PageAudit {
  url: string;
  status: number;
  ms: number;
  bytes: number;
  title: string;
  description: string;
  canonical: string;
  noindex: boolean;
  h1: number;
  jsonLdBlocks: number;
  issues: Array<{ level: "error" | "warn"; text: string }>;
}

const decode = (s: string) => s.replace(/&quot;/g, '"').replace(/&#x27;|&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&").trim();
function attr(tag: string, name: string): string {
  const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i").exec(tag);
  return decode(m?.[1] ?? m?.[2] ?? "");
}

export function auditHtml(html: string, expectedUrl: string, meta: { status: number; ms: number; robotsHeader?: string }): PageAudit {
  const issues: PageAudit["issues"] = [];
  const err = (text: string) => issues.push({ level: "error", text });
  const warn = (text: string) => issues.push({ level: "warn", text });
  // Look at markup only: script and style bodies can contain look-alike strings.
  const markup = html.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, (m) => m.slice(0, m.indexOf(">") + 1));
  const metas = [...markup.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]);
  const metaBy = (name: string) => attr(metas.find((m) => attr(m, "name").toLowerCase() === name) ?? "", "content");
  const title = decode(/<title[^>]*>([\s\S]*?)<\/title>/i.exec(markup)?.[1] ?? "");
  const description = metaBy("description");
  const canonicals = [...markup.matchAll(/<link\b[^>]*>/gi)].map((m) => m[0]).filter((l) => attr(l, "rel").toLowerCase() === "canonical").map((l) => attr(l, "href"));
  const canonical = canonicals[0] ?? "";
  const noindex = /noindex/i.test(`${metaBy("robots")} ${meta.robotsHeader ?? ""}`);
  const h1 = (markup.match(/<h1\b/gi) ?? []).length;
  const ld = [...html.matchAll(/<script\b[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1] ?? "");

  if (meta.status !== 200) err(`Returns HTTP ${meta.status}, but it is in the sitemap`);
  else {
    const norm = (u: string) => u.replace(/\/$/, "");
    if (!title) err("Missing title");
    else if (title.length > 70) warn(`Title is ${title.length} characters`);
    if (!description) err("Missing meta description");
    if (!canonical) err("Missing canonical link");
    else if (norm(canonical) !== norm(expectedUrl)) err(`Canonical points to ${canonical}`);
    if (canonicals.length > 1) err("More than one canonical link");
    if (noindex) err("Marked noindex, but it is in the sitemap");
    if (h1 !== 1) warn(h1 === 0 ? "No H1 heading in the server HTML" : `${h1} H1 headings`);
    for (const block of ld) {
      try { JSON.parse(block); } catch { err("Structured data is not valid JSON"); }
    }
    if (meta.ms > 1500) warn(`Slow response (${meta.ms} ms)`);
  }
  return { url: expectedUrl, status: meta.status, ms: meta.ms, bytes: html.length, title, description, canonical, noindex, h1, jsonLdBlocks: ld.length, issues };
}

/** Duplicate titles and descriptions across audited pages. */
export function findDuplicates(pages: PageAudit[], field: "title" | "description"): Array<{ value: string; urls: string[] }> {
  const by = new Map<string, string[]>();
  for (const p of pages) if (p.status === 200 && p[field]) by.set(p[field], [...(by.get(p[field]) ?? []), p.url]);
  return [...by].filter(([, urls]) => urls.length > 1).map(([value, urls]) => ({ value, urls }));
}
