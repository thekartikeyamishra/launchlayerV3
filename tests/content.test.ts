import { describe, expect, it } from "vitest";
import { classifyIntent, detectGeo, detectLang, looksPersonal, looksSpam, shingleSimilarity, slugify, topicOverlap } from "@/lib/content/text";
import { assessRisk, clusterQuestions, scoreOpportunity, totalDemand } from "@/lib/content/intelligence";
import { analyseBody, parseMarkdown, safeHref } from "@/lib/content/markdown";
import { blockers, checkArticle } from "@/lib/content/quality";
import { parseImport } from "@/lib/content/import";
import { auditHtml, blockedCrawlers, DEFAULT_CRAWLER_POLICY, findDuplicates } from "@/lib/content/seo";
import { shareDrafts } from "@/lib/content/distribution";
import { canTransition, TRANSITIONS } from "@/lib/content/workflow";
import { articleContentSchema, type ArticleContent, type PublishedArticle, type Question } from "@/lib/content/types";
import { jsonLd } from "@/lib/json-ld";
import { resolveSiteUrl } from "@/lib/site";

const q = (text: string, extra: Partial<Question> = {}): Question => ({
  id: text, text, source: "manual", intent: "informational", lang: "en", geo: null, observations: 1, impressions: null, clicks: null, position: null,
  firstSeen: "2026-12-01T00:00:00Z", lastSeen: "2026-12-01T00:00:00Z", opportunityId: null, status: "new", ...extra,
});

describe("intent, language and geography", () => {
  it.each([
    ["best free AI video generator", "commercial"],
    ["chatgpt vs claude for coding", "comparison"],
    ["midjourney login", "navigational"],
    ["cursor pricing in india", "transactional"],
    ["why is notebooklm not working", "troubleshooting"],
    ["how to summarise a pdf", "educational"],
    ["what is retrieval augmented generation", "informational"],
    ["ai training institute near me", "local"],
    ["वीडियो कैसे बनाएं", "educational"],
  ])("%s → %s", (text, intent) => expect(classifyIntent(text)).toBe(intent));
  it("detects Hindi, Hinglish and India", () => {
    expect(detectLang("वीडियो कैसे बनाएं")).toBe("hi");
    expect(detectLang("ai video kaise banaye free mein")).toBe("hi-Latn");
    expect(detectLang("best ai tools")).toBe("en");
    expect(detectGeo("gst invoice ai tool")).toBe("India");
    expect(detectGeo("ai video tool")).toBeNull();
  });
  it("rejects personal data and spam", () => {
    expect(looksPersonal("mail me at a@b.com")).toBe(true);
    expect(looksPersonal("call +91 98765 43210")).toBe(true);
    expect(looksPersonal("top 10 ai tools 2026")).toBe(false);
    expect(looksSpam("visit https://spam.test")).toBe(true);
    expect(looksSpam("<script>alert(1)</script>")).toBe(true);
  });
});

describe("clustering", () => {
  it("groups the brief's five video questions into one topic", () => {
    const c = clusterQuestions(["Best free AI video generator", "AI video generator without watermark", "Free AI video generator for Android", "AI video generation from text", "AI video generator for YouTube Shorts"].map((t) => q(t)));
    expect(c).toHaveLength(1);
    expect(c[0]!.questions).toHaveLength(5);
  });
  it("keeps different topics apart", () => {
    const c = clusterQuestions(["free ai image generator", "free ai video generator", "chatgpt vs claude", "chatgpt vs gemini", "ai for writing emails", "ai for writing essays"].map((t) => q(t)));
    expect(c).toHaveLength(6);
  });
  it("does not group on qualifiers such as “free” alone", () => {
    expect(topicOverlap("Which free AI tool makes Hindi subtitles for videos?", "free ai video generator")).toBe(0);
  });
  it("attaches new questions to an existing opportunity", () => {
    const c = clusterQuestions([q("ai video generator for reels")], [{ id: "op1", topic: "AI video generator without watermark" }]);
    expect(c[0]!.seedId).toBe("op1");
  });
  it("is symmetric and safe on empty input", () => {
    expect(topicOverlap("", "x")).toBe(0);
    expect(topicOverlap("ai voice cloning hindi", "hindi voice cloning")).toBe(topicOverlap("hindi voice cloning", "ai voice cloning hindi"));
  });
});

describe("scoring", () => {
  const ctx = { matchedTasks: ["Create videos"], matchedTools: ["a", "b", "c"], existingTitles: [] };
  it("never invents search volume", () => {
    const d = totalDemand([q("a"), q("b")]);
    expect(d.impressions).toBeNull();
    const s = scoreOpportunity("topic here", { ...d, sources: 1 }, ctx);
    expect(s.parts.find((p) => p.dimension === "demandEvidence")!.evidence).toContain("search volume unknown");
  });
  it("shows unknown dimensions as a range, and editor ratings close it", () => {
    const d = { ...totalDemand([q("a", { impressions: 500, clicks: 5, position: 14 })]), sources: 1 };
    const s = scoreOpportunity("topic", d, ctx);
    expect(s.max - s.total).toBe(25);
    const rated = scoreOpportunity("topic", d, ctx, { originalPotential: 5, userUsefulness: 0 });
    expect(rated.max).toBe(rated.total);
    expect(rated.total).toBe(s.total + 15);
  });
  it("respects custom weights and stays within 0–100", () => {
    const d = { ...totalDemand([q("a", { impressions: 9e9, observations: 9e6 })]), sources: 7 };
    const s = scoreOpportunity("t", d, ctx, { originalPotential: 5, userUsefulness: 5, competitiveFeasibility: 5 }, { audienceRelevance: 1, demandEvidence: 1, contentGap: 0, originalPotential: 0, productRelevance: 0, userUsefulness: 0, competitiveFeasibility: 0 });
    expect(s.total).toBe(100);
  });
  it("weights average position by impressions", () => {
    expect(totalDemand([q("a", { impressions: 90, clicks: 0, position: 10 }), q("b", { impressions: 10, clicks: 0, position: 50 })]).position).toBe(14);
  });
  it("flags sensitive topics and duplicates", () => {
    expect(assessRisk("ai for medical diagnosis", [], []).level).toBe("high");
    expect(assessRisk("remove watermark from video", [], []).parts[0]!.kind).toBe("copyright");
    expect(assessRisk("free ai video generator", [], ["Best AI video generator"]).parts.some((p) => p.kind === "duplication")).toBe(true);
    expect(assessRisk("organise notes with ai", [], []).level).toBe("low");
  });
});

describe("markdown", () => {
  it("blocks dangerous links", () => {
    for (const u of ["javascript:alert(1)", "data:text/html,x", "//evil.test", "/\\evil.test", "http://insecure.test", "https://user:pw@evil.test"]) expect(safeHref(u)).toBeNull();
    expect(safeHref("/tools/claude")).toEqual({ href: "/tools/claude", external: false });
  });
  it("keeps HTML as text and demotes H1", () => {
    const b = parseMarkdown("# Title\n\n<img src=x onerror=alert(1)> **bold** [bad](javascript:alert(1))");
    expect(b[0]).toMatchObject({ t: "heading", level: 2 });
    expect(JSON.stringify(b[1])).toContain("<img src=x onerror=alert(1)>");
    expect(JSON.stringify(b[1])).not.toContain('"link"');
  });
  it("parses lists, tables, code, quotes, citations and unique ids", () => {
    const b = parseMarkdown("## A\n\n- one\n- two[^1]\n\n1. x\n2. y\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n```\n[^9] | x\n```\n\n> hi\n\n## A");
    expect(b.map((x) => x.t)).toEqual(["heading", "list", "list", "table", "code", "quote", "heading"]);
    expect((b[6] as { id: string }).id).toBe("a-2");
    expect(analyseBody("a[^1] b[^2]\n\n```\n[^9]\n```").citations).toEqual([1, 2]);
  });
  it("handles hostile input quickly", () => {
    const t = Date.now();
    for (const s of ["*".repeat(20000), "[".repeat(20000), "**a*".repeat(6000), "|-".repeat(10000), "`".repeat(20001), "> ".repeat(10000), "*a ".repeat(8000)]) parseMarkdown(s);
    expect(Date.now() - t).toBeLessThan(2000);
  });
});

const longBody = `## What to check\n\n${"Pick a tool that fits the job and check how it handles your own files before you commit to it. ".repeat(12)}\n\nExports are capped at 10 users on the free plan.[^1] See [the guide](/tasks/create-videos).\n\n## Limitations\n\n${"This advice does not cover enterprise rollouts, where procurement and security reviews apply. ".repeat(8)}`;
const article = (over: Partial<ArticleContent> = {}): ArticleContent =>
  articleContentSchema.parse({
    title: "How to choose a video tool", slug: "choose-video-tool", description: "A practical checklist for choosing a video tool: export limits, watermarks, voices and what to test before paying.", kind: "guide", body: longBody, authorName: "Kartikeya Mishra",
    sources: [{ url: "https://docs.example.org/limits", title: "Official limits", type: "primary", accessedOn: "2026-12-20", notes: "10 users" }],
    originalContribution: "A checklist built from the questions people posted on our demand board.", lastVerified: "2026-12-20", ...over,
  });
const ctx = { today: "2026-12-29", others: [] };
const level = (a: ArticleContent, id: string, c = ctx as Parameters<typeof checkArticle>[1]) => checkArticle(a, c).find((x) => x.id === id)?.level;

describe("quality gates", () => {
  it("passes a complete article", () => expect(blockers(checkArticle(article(), ctx))).toEqual([]));
  it("blocks missing, dangling and absent citations", () => {
    expect(level(article({ body: longBody.replace("[^1]", "[^4]") }), "citations")).toBe("block");
    expect(level(article({ body: longBody.replace("[^1]", "") }), "citations")).toBe("block");
    expect(level(article({ sources: [] }), "sources")).toBe("block");
  });
  it("blocks fabricated testing unless a record exists", () => {
    const body = `${longBody}\n\nWe tested five tools for a week.`;
    expect(level(article({ body }), "testing")).toBe("block");
    expect(level(article({ body, testEvidence: "Tested 12–18 Dec 2026 on a Pixel 8 with the same 30-second script." }), "testing")).toBe("pass");
  });
  it("blocks thin, unoriginal, unfinished and unverified drafts", () => {
    expect(level(article({ body: "Short." }), "substance")).toBe("block");
    expect(level(article({ originalContribution: "" }), "original")).toBe("block");
    expect(level(article({ body: `${longBody}\n\nTODO add numbers` }), "placeholders")).toBe("block");
    expect(level(article({ lastVerified: null }), "verified")).toBe("block");
    expect(level(article({ lastVerified: "2027-06-01" }), "verified")).toBe("block");
  });
  it("requires a method for comparisons", () => {
    expect(level(article({ kind: "comparison" }), "method")).toBe("block");
    expect(level(article({ kind: "comparison", body: `${longBody}\n\n## How we compared\n\nSame script.` }), "method")).toBe("pass");
  });
  it("finds duplicates", () => {
    expect(level(article(), "dupTitle", { today: ctx.today, others: [{ title: "How to Choose a Video Tool ", slug: "x", body: "" }] })).toBe("block");
    expect(level(article(), "dupBody", { today: ctx.today, others: [{ title: "Other", slug: "x", body: longBody }] })).toBe("block");
    expect(shingleSimilarity("a b c d e f", "a b c d e f")).toBe(1);
  });
  it("warns on uncited figures and hype", () => {
    const a = article({ body: `${longBody}\n\nIt is the best and 80% of users agree.` });
    expect(level(a, "claims")).toBe("warn");
    expect(level(a, "superlatives")).toBe("warn");
  });
});

describe("workflow", () => {
  it("only reaches PUBLISHED from an approved state", () => {
    const into = Object.entries(TRANSITIONS).filter(([, to]) => to.includes("PUBLISHED")).map(([from]) => from);
    expect(into.sort()).toEqual(["APPROVED", "SCHEDULED"]);
    expect(canTransition("DRAFT", "PUBLISHED")).toBe(false);
    expect(canTransition("DRAFT", "APPROVED")).toBe(false);
  });
});

describe("imports", () => {
  it("reads a Search Console export", () => {
    const r = parseImport('\uFEFFTop queries,Clicks,Impressions,CTR,Position\r\n"ai tools, free",3,"1,200",0.25%,14.2\nvoice ai,0,10,0%,55\nvoice ai,1,1,1%,1');
    expect(r).toEqual([{ text: "ai tools, free", clicks: 3, impressions: 1200, position: 14.2 }, { text: "voice ai", clicks: 0, impressions: 10, position: 55 }]);
  });
  it("reads a plain list and leaves volume unknown", () => {
    expect(parseImport("- how to dub a video\n2. best ai for slides\n\nx")).toEqual([{ text: "how to dub a video", impressions: null, clicks: null, position: null }, { text: "best ai for slides", impressions: null, clicks: null, position: null }]);
  });
});

describe("seo", () => {
  const page = (canonical: string, extra = "") => `<html><head><title>Hi &amp; bye</title><meta name="description" content="d"/><link rel="canonical" href="${canonical}"/>${extra}</head><body><h1>x</h1><script type="application/ld+json">{"a":1}</script></body></html>`;
  it("catches the live site's wrong canonical", () => {
    const bad = auditHtml(page("https://launchlayer.example.com"), "https://www.launchlayer.me/", { status: 200, ms: 10 });
    expect(bad.issues.map((i) => i.text)).toEqual(["Canonical points to https://launchlayer.example.com"]);
    expect(auditHtml(page("https://www.launchlayer.me"), "https://www.launchlayer.me/", { status: 200, ms: 10 }).issues).toEqual([]);
  });
  it("catches noindex, broken JSON-LD and errors", () => {
    const a = auditHtml(page("https://a.test/x", '<meta name="robots" content="noindex"/><script type="application/ld+json">{oops</script>'), "https://a.test/x", { status: 200, ms: 10 });
    expect(a.issues).toHaveLength(2);
    expect(auditHtml("", "https://a.test/y", { status: 500, ms: 1 }).issues).toHaveLength(1);
    expect(findDuplicates([a, { ...a, url: "https://a.test/z" }], "title")).toHaveLength(1);
  });
  it("cannot block the main search engines", () => {
    expect(blockedCrawlers({ ...DEFAULT_CRAWLER_POLICY, Googlebot: false, GPTBot: false })).toEqual(["GPTBot"]);
  });
  it("never uses a placeholder site URL", () => {
    expect(resolveSiteUrl("https://launchlayer.example.com")).toBe("https://www.launchlayer.me");
    expect(resolveSiteUrl(undefined)).toBe("https://www.launchlayer.me");
    expect(resolveSiteUrl("http://launchlayer.me")).toBe("https://www.launchlayer.me");
    expect(resolveSiteUrl("https://launchlayer.me/")).toBe("https://launchlayer.me");
    expect(resolveSiteUrl("http://localhost:3000")).toBe("http://localhost:3000");
  });
  it("escapes script breakouts in JSON-LD", () => {
    const s = jsonLd({ t: "</script><script>alert(1)</script>" });
    expect(s).not.toContain("<");
    expect(JSON.parse(s)).toEqual({ t: "</script><script>alert(1)</script>" });
  });
});

describe("distribution", () => {
  it("keeps X drafts within the limit and discloses ownership on Reddit", () => {
    const a = { ...article(), description: "long ".repeat(80), articleId: "1", editorName: "K", aiAssistance: [], publishedAt: "", modifiedAt: "", withdrawn: false } as unknown as PublishedArticle;
    const d = shareDrafts(a, "https://www.launchlayer.me");
    expect(d[0]!.text.replace(/https:\S+/, "x".repeat(23)).length).toBeLessThanOrEqual(280);
    expect(d.find((x) => x.channel === "Reddit")!.text).toContain("Disclosure");
  });
  it("makes clean slugs", () => expect(slugify("What's the BEST AI—für Töne?")).toBe("whats-the-best-ai-fur-tone"));
});
