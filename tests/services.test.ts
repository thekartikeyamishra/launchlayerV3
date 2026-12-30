import { beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryStore, FirestoreStore } from "@/lib/server/store";
import { addQuestions, askQuestion, articleChecks, contentHash, contentOf, createArticle, decideOpportunity, getArticle, listOpportunities, listQuestions, listVersions, mergeOpportunity, publishDue, rateOpportunity, refreshOpportunities, rejectQuestions, restoreVersion, saveArticle, syncSources, transitionArticle } from "@/lib/server/content-service";
import { decideEdit, deleteClaim, hasMetaToken, listingEditSchema, proposeEdit, startClaim, verifyClaim, type Claim } from "@/lib/server/claims-service";
import { gscQuery, mergePages, parseBing, recordSearch, type SearchTerm } from "@/lib/server/connectors";
import { checkUrl, isPublicAddress } from "@/lib/server/safe-fetch";
import { AiError, adapters, generate, resetBreakers } from "@/lib/server/ai/provider";
import { costOf, withBudget, type UsageDay } from "@/lib/server/ai/budget";
import { aiDraft, DRAFT_SYSTEM, fence, parseBrief } from "@/lib/server/ai/editorial";
import { parseServiceAccount } from "@/lib/server/firebase-admin";
import { settingsSchema } from "@/lib/server/settings";
import { route, UserError, type Actor } from "@/lib/server/api";
import { mergeTools } from "@/lib/directory";
import { EDITORIAL_TOOLS } from "@/lib/tools-data";
import type { Article, PublishedArticle, Question } from "@/lib/content/types";
import type { StaffRole } from "@/lib/roles";

const actor = (role: StaffRole | null, uid = "u1"): Actor => ({ uid, name: "Kartikeya", email: "k@launchlayer.me", emailVerified: true, role, signedInAt: Date.now() });
const ed = actor("editor");
const row = (text: string, extra = {}) => ({ text, impressions: null, clicks: null, position: null, ...extra });
let store: MemoryStore;
beforeEach(() => { store = new MemoryStore(); });

const today = new Date().toISOString().slice(0, 10);
const body = `## What to check\n\n${"Pick a tool that fits the job and check how it handles your own files before you commit to it. ".repeat(14)}\n\nThe free plan has a limit.[^1] See [Canva](/tools/canva).\n\n## Limitations\n\n${"This advice does not cover enterprise rollouts, where procurement and security reviews apply. ".repeat(8)}`;

async function ready(title = "How to choose a video tool"): Promise<Article> {
  const a = await createArticle(store, ed, { title, kind: "guide" });
  return saveArticle(store, ed, a.id, { ...contentOf(a), body: `${body}\n\n${title}`, description: "A practical checklist for choosing a video tool: export limits, watermarks, voices and what to test.", originalContribution: "A checklist built from the questions people posted on our demand board.", lastVerified: today, sources: [{ url: "https://docs.example.org/limits", title: "Official limits", publisher: "", type: "primary", publishedOn: null, accessedOn: today, notes: "private research note" }] }, a.version);
}
async function publish(title?: string): Promise<Article> {
  const a = await ready(title);
  await transitionArticle(store, ed, a.id, { to: "IN_REVIEW" });
  await transitionArticle(store, ed, a.id, { to: "APPROVED", attested: true });
  return (await transitionArticle(store, ed, a.id, { to: "PUBLISHED" })).article;
}

describe("questions → opportunities", () => {
  it("adds, dedupes, rejects personal data, and accumulates repeats", async () => {
    expect(await addQuestions(store, "import", [row("ai video generator"), row("AI Video Generator"), row("mail a@b.com"), row("free ai video generator for android")], "add")).toEqual({ added: 2, updated: 0, skipped: 1 });
    await askQuestion(store, "How do I dub a video into Hindi?");
    await askQuestion(store, "how do i dub a video into hindi?");
    expect((await listQuestions(store)).find((q) => q.source === "user")!.observations).toBe(2);
    await expect(askQuestion(store, "call me on 98765 43210 please")).rejects.toThrow(/contact details/);
  });
  it("clusters, scores, survives re-runs, and keeps rejected and merged topics settled", async () => {
    await addQuestions(store, "gsc", [row("free ai video generator", { impressions: 900, clicks: 4, position: 12 }), row("ai video generator without watermark", { impressions: 100, clicks: 1, position: 30 }), row("ai voice cloning hindi")], "replace");
    expect(await refreshOpportunities(store, ed)).toEqual({ created: 2, refreshed: 0 });
    expect(await refreshOpportunities(store, ed)).toEqual({ created: 0, refreshed: 2 });
    let ops = await listOpportunities(store);
    const video = ops.find((o) => o.topic.includes("video"))!;
    const voice = ops.find((o) => o.topic.includes("voice"))!;
    expect(video.impressions).toBe(1000);
    expect(video.questions).toHaveLength(2);
    const rated = await rateOpportunity(store, ed, video.id, { originalPotential: 4 });
    expect(rated.score.total).toBe(video.score.total + 12);

    await decideOpportunity(store, ed, voice.id, "rejected", "");
    await addQuestions(store, "import", [row("hindi voice cloning ai free")], "add");
    expect((await refreshOpportunities(store, ed)).created).toBe(0);
    ops = await listOpportunities(store);
    expect(ops.find((o) => o.id === voice.id)!.status).toBe("rejected");

    await addQuestions(store, "import", [row("subtitle translator ai")], "add");
    await refreshOpportunities(store, ed);
    const sub = (await listOpportunities(store)).find((o) => o.topic.includes("subtitle"))!;
    const into = await mergeOpportunity(store, ed, sub.id, video.id);
    expect(into.questions).toHaveLength(3);
    await addQuestions(store, "user", [row("ai subtitle translator app")], "add");
    expect((await refreshOpportunities(store, ed)).created).toBe(0);
    expect((await listOpportunities(store)).find((o) => o.id === video.id)!.questions).toHaveLength(4);
  });
  it("demands a note before approving a high-risk topic", async () => {
    await addQuestions(store, "manual", [row("ai tool for medical diagnosis")], "add");
    await refreshOpportunities(store, ed);
    const [o] = await listOpportunities(store);
    await expect(decideOpportunity(store, ed, o!.id, "approved", "")).rejects.toThrow(/high risk/);
    expect((await decideOpportunity(store, ed, o!.id, "approved", "Dr Rao will review before publishing")).status).toBe("approved");
  });
  it("rejects questions and logs it", async () => {
    await addQuestions(store, "manual", [row("some odd question")], "add");
    await rejectQuestions(store, ed, [(await listQuestions(store))[0]!.id]);
    await refreshOpportunities(store, ed);
    expect(await listOpportunities(store)).toEqual([]);
    expect((await store.list("auditLogs")).length).toBe(2);
  });
  it("one failing connector does not stop the others", async () => {
    const out = await syncSources(store, ed, async () => [{ source: "gsc", name: "GSC", rows: [], error: "HTTP 500" }, { source: "bing", name: "Bing", rows: [{ text: "ai notes app", observations: 0, impressions: 5, clicks: 0, position: 9 }] }]);
    expect(out).toEqual([{ name: "GSC", added: 0, updated: 0, error: "HTTP 500" }, { name: "Bing", added: 1, updated: 0 }]);
  });
});

describe("editorial workflow", () => {
  it("publishes only after review, attested approval and passing checks", async () => {
    const empty = await createArticle(store, ed, { title: "Empty idea", kind: "guide" });
    await expect(transitionArticle(store, ed, empty.id, { to: "PUBLISHED" })).rejects.toThrow(/cannot move/);
    await expect(transitionArticle(store, ed, empty.id, { to: "IN_REVIEW" })).rejects.toThrow(/need/);
    const a = await ready();
    await transitionArticle(store, ed, a.id, { to: "IN_REVIEW" });
    await expect(transitionArticle(store, ed, a.id, { to: "APPROVED" })).rejects.toThrow(/Confirm that you read/);
    await transitionArticle(store, ed, a.id, { to: "APPROVED", attested: true });
    expect(await store.list("publishedArticles")).toEqual([]);
    await transitionArticle(store, ed, a.id, { to: "PUBLISHED" });
    const [p] = await store.list<PublishedArticle>("publishedArticles");
    expect(p).toMatchObject({ slug: a.slug, withdrawn: false, editorName: "Kartikeya" });
    expect(JSON.stringify(p)).not.toContain("private research note");
  });
  it("blocks roles without the publish right", async () => {
    const a = await ready();
    await transitionArticle(store, ed, a.id, { to: "IN_REVIEW" });
    for (const r of ["moderator", "analyst", null] as const) await expect(transitionArticle(store, actor(r), a.id, { to: "APPROVED", attested: true })).rejects.toThrow(/cannot approve/);
  });
  it("voids approval if the stored text changed", async () => {
    const a = await ready();
    await transitionArticle(store, ed, a.id, { to: "IN_REVIEW" });
    await transitionArticle(store, ed, a.id, { to: "APPROVED", attested: true });
    await store.tx<Article>("contentArticles", a.id, (c) => ({ ...c!, body: `${c!.body} sneaky edit` }));
    await expect(transitionArticle(store, ed, a.id, { to: "PUBLISHED" })).rejects.toThrow(/changed after it was approved/);
  });
  it("locks approved text, detects stale tabs, and restores versions", async () => {
    const a = await ready();
    const c = contentOf(a);
    await expect(saveArticle(store, ed, a.id, c, a.version - 1)).rejects.toThrow(/newer version/);
    const b = await saveArticle(store, ed, a.id, { ...c, title: "Changed title here" }, a.version);
    const versions = await listVersions(store, a.id);
    expect(versions.map((v) => v.version)).toEqual([2, 1]);
    const back = await restoreVersion(store, ed, a.id, 2, b.version);
    expect(back.title).toBe(a.title);
    await transitionArticle(store, ed, a.id, { to: "IN_REVIEW" });
    await expect(saveArticle(store, ed, a.id, c, back.version)).rejects.toThrow(/Move it back to draft/);
  });
  it("keeps the live copy while an update is drafted, and removes it on archive", async () => {
    const a = await publish();
    await transitionArticle(store, ed, a.id, { to: "UPDATE_REQUIRED" });
    const d = (await transitionArticle(store, ed, a.id, { to: "DRAFT" })).article;
    await expect(saveArticle(store, ed, a.id, { ...contentOf(d), slug: "new-slug" }, d.version)).rejects.toThrow(/web address cannot change/);
    await saveArticle(store, ed, a.id, { ...contentOf(d), title: "Half-finished rewrite" }, d.version);
    expect((await store.get<PublishedArticle>("publishedArticles", a.slug))!.title).toBe("How to choose a video tool");
    const r = await transitionArticle(store, ed, a.id, { to: "ARCHIVED" });
    expect(r.publicChange).toBe(true);
    expect((await store.get<PublishedArticle>("publishedArticles", a.slug))!.withdrawn).toBe(true);
  });
  it("rolls back if the public copy cannot be written", async () => {
    const a = await ready();
    await transitionArticle(store, ed, a.id, { to: "IN_REVIEW" });
    await transitionArticle(store, ed, a.id, { to: "APPROVED", attested: true });
    const set = store.set.bind(store);
    store.set = (async (col: string, id: string, d: object) => { if (col === "publishedArticles") throw new Error("disk"); return set(col, id, d); }) as typeof store.set;
    await expect(transitionArticle(store, ed, a.id, { to: "PUBLISHED" })).rejects.toThrow("disk");
    expect((await getArticle(store, a.id)).status).toBe("APPROVED");
  });
  it("publishes scheduled articles only when due", async () => {
    const a = await ready();
    await transitionArticle(store, ed, a.id, { to: "IN_REVIEW" });
    await transitionArticle(store, ed, a.id, { to: "APPROVED", attested: true });
    await expect(transitionArticle(store, ed, a.id, { to: "SCHEDULED", publishAt: "2020-01-01" })).rejects.toThrow(/future/);
    await transitionArticle(store, ed, a.id, { to: "SCHEDULED", publishAt: new Date(Date.now() + 60_000).toISOString() });
    expect(await publishDue(store)).toEqual([]);
    await store.tx<Article>("contentArticles", a.id, (c) => ({ ...c!, publishAt: new Date(Date.now() - 1000).toISOString() }));
    expect(await publishDue(store)).toEqual([a.slug]);
  });
  it("two simultaneous saves: exactly one wins", async () => {
    const a = await ready();
    const r = await Promise.allSettled([saveArticle(store, ed, a.id, contentOf(a), a.version), saveArticle(store, ed, a.id, contentOf(a), a.version)]);
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
  });
  it("gives unique slugs, one article per topic, and flags unknown tools", async () => {
    const a = await createArticle(store, ed, { title: "Same title", kind: "guide" });
    const b = await createArticle(store, ed, { title: "Same title", kind: "guide" });
    expect([a.slug, b.slug]).toEqual(["same-title", "same-title-2"]);
    const s = await saveArticle(store, ed, a.id, { ...contentOf(a), relatedTools: ["not-a-tool"] }, a.version);
    expect((await articleChecks(store, s)).find((c) => c.id === "tools")!.level).toBe("block");
    expect(contentHash(a)).toBe(contentHash(JSON.parse(JSON.stringify(a)) as Article));
  });
});

describe("maker claims", () => {
  const maker = actor(null, "maker");
  const page = (t: string) => `<head><meta name="launchlayer-verification" content="${t}"></head>`;
  const respond = (bodyFor: (u: string) => string, contentType = "text/html") => async (u: string) => ({ status: 200, url: u, body: bodyFor(u), contentType });
  const edit = listingEditSchema.parse({ tagline: "Design anything, quickly", description: "x".repeat(80), bestFor: "", pricing: "freemium", api: true, openSource: false, platforms: ["Web"] });

  it("verifies by tag or file, and only for the owner", async () => {
    const c = await startClaim(store, maker, "canva");
    expect((await startClaim(store, maker, "canva")).token).toBe(c.token);
    await expect(verifyClaim(store, maker, c.id, respond(() => "nothing"))).rejects.toThrow(/did not find/);
    await expect(verifyClaim(store, actor(null, "thief"), c.id, respond(() => page(c.token)))).rejects.toThrow(/does not exist/);
    await expect(proposeEdit(store, maker, c.id, edit)).rejects.toThrow(/Verify/);
    expect((await verifyClaim(store, maker, c.id, respond(() => page(c.token)))).status).toBe("verified");
    const c2 = await startClaim(store, actor(null, "m2"), "canva");
    expect((await verifyClaim(store, actor(null, "m2"), c2.id, respond((u) => (u.endsWith(".txt") ? `${c2.token}\n` : ""), "text/plain"))).status).toBe("verified");
  });
  it("ignores tokens in comments, scripts and body text", () => {
    expect(hasMetaToken(`<!-- ${page("abc")} -->`, "abc")).toBe(false);
    expect(hasMetaToken(`<script>${page("abc")}</script>`, "abc")).toBe(false);
    expect(hasMetaToken("launchlayer-verification abc", "abc")).toBe(false);
    expect(hasMetaToken(`<META content='abc' NAME='launchlayer-verification'/>`, "abc")).toBe(true);
  });
  it("publishes an edit only after an editor approves, and can never change the website", async () => {
    const c = await startClaim(store, maker, "canva");
    await verifyClaim(store, maker, c.id, respond(() => page(c.token)));
    await proposeEdit(store, maker, c.id, edit);
    expect(await store.get("tools", "canva")).toBeNull();
    await expect(decideEdit(store, ed, c.id, false, "")).rejects.toThrow(/why/);
    await decideEdit(store, ed, c.id, true, "");
    const t = (await store.get<Record<string, unknown>>("tools", "canva"))!;
    expect(t).toMatchObject({ makerVerified: true, tagline: "Design anything, quickly" });
    const canva = EDITORIAL_TOOLS.find((x) => x.slug === "canva")!;
    const fix = { ...canva, tagline: "New", source: "community" as const, makerVerified: true };
    expect(mergeTools(EDITORIAL_TOOLS, [fix]).find((x) => x.slug === "canva")!.tagline).toBe("New");
    expect(mergeTools(EDITORIAL_TOOLS, [{ ...fix, url: "https://evil.test" }]).find((x) => x.slug === "canva")!.tagline).toBe(canva.tagline);
    expect(mergeTools(EDITORIAL_TOOLS, [{ ...fix, makerVerified: false }]).find((x) => x.slug === "canva")!.tagline).toBe(canva.tagline);
    await deleteClaim(store, maker, c.id);
    expect(await store.list<Claim>("listingClaims")).toEqual([]);
  });
  it("refuses unverified emails and suspended accounts", async () => {
    await expect(startClaim(store, { ...maker, emailVerified: false }, "canva")).rejects.toThrow(/Confirm your email/);
    await store.set("suspensions", "maker", { reason: "spam" });
    await expect(startClaim(store, maker, "canva")).rejects.toThrow(/suspended/);
  });
});

describe("outbound requests", () => {
  it.each(["127.0.0.1", "10.1.1.1", "169.254.169.254", "192.168.0.1", "172.20.0.1", "100.64.0.1", "0.0.0.0", "::1", "fd00::1", "fe80::1", "::ffff:127.0.0.1", "64:ff9b::7f00:1", "224.0.0.1"])("%s is not public", (ip) => expect(isPublicAddress(ip)).toBe(false));
  it.each(["8.8.8.8", "2606:4700:4700::1111"])("%s is public", (ip) => expect(isPublicAddress(ip)).toBe(true));
  it.each(["http://a.com", "https://a.com:8443", "https://u:p@a.com", "https://localhost", "https://169.254.169.254/latest", "https://[::1]/", "https://2130706433/", "https://0x7f.1/", "https://db.internal/", "file:///etc/passwd"])("refuses %s", (u) => expect(() => checkUrl(u)).toThrow());
});

describe("search demand", () => {
  it("counts once per visitor per day and drops personal or junk terms", async () => {
    expect(await recordSearch(store, "Hindi Voiceover", 3, "1.1.1.1")).toBe(true);
    expect(await recordSearch(store, "hindi voiceover", 3, "1.1.1.1")).toBe(false);
    expect(await recordSearch(store, "hindi voiceover", 0, "2.2.2.2")).toBe(true);
    for (const bad of ["me@mail.com", "9876543210", "ab", "https://x.test"]) expect(await recordSearch(store, bad, 0, "3.3.3.3")).toBe(false);
    const [t] = await store.list<SearchTerm>("searchTerms");
    expect(t).toMatchObject({ term: "hindi voiceover", count: 2, noResults: 1 });
    expect(JSON.stringify(t)).not.toContain("1.1.1.1");
  });
  it("combines Bing's daily rows and compares Search Console periods", () => {
    expect(parseBing({ d: [{ Query: "a b", Impressions: 100, Clicks: 1, AvgImpressionPosition: 10 }, { Query: "A b", Impressions: 300, Clicks: 2, AvgImpressionPosition: 2 }] })).toEqual([{ text: "a b", observations: 0, impressions: 400, clicks: 3, position: 4 }]);
    expect(mergePages([{ keys: ["/a"], clicks: 5, impressions: 50, position: 3.14159 }], [{ keys: ["/a"], clicks: 9, impressions: 90 }, { keys: ["/b"], clicks: 1, impressions: 2 }])).toEqual([{ url: "/a", clicks: 5, impressions: 50, position: 3.1, prevClicks: 9, prevImpressions: 90 }, { url: "/b", clicks: 0, impressions: 0, position: null, prevClicks: 1, prevImpressions: 2 }]);
  });
  it("sends the documented Search Console request", async () => {
    const f = vi.fn(async () => Response.json({ rows: [{ keys: ["x"], clicks: 1, impressions: 2, position: 3 }] }));
    await gscQuery("sc-domain:launchlayer.me", "tok", "query", "2026-01-01", "2026-01-28", f as unknown as typeof fetch);
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://www.googleapis.com/webmasters/v3/sites/sc-domain%3Alaunchlayer.me/searchAnalytics/query");
    expect(JSON.parse(init.body as string)).toEqual({ startDate: "2026-01-01", endDate: "2026-01-28", dimensions: ["query"], rowLimit: 500 });
  });
});

describe("AI layer", () => {
  beforeEach(() => resetBreakers());
  const env = { ANTHROPIC_API_KEY: "k1", OPENAI_API_KEY: "k2", OPENAI_MODEL_LARGE: "big" };
  const req = { system: "SYS", user: "USR", maxTokens: 10, tier: "large" as const };
  const okClaude = () => Response.json({ content: [{ type: "text", text: "hi" }], stop_reason: "end_turn", usage: { input_tokens: 5, output_tokens: 2, cache_read_input_tokens: 90 } });
  const okOpenAi = () => Response.json({ choices: [{ message: { content: "yo" }, finish_reason: "stop" }], usage: { prompt_tokens: 7, completion_tokens: 3 } });

  it("caches the stable prefix and keeps changing text out of it", async () => {
    const f = vi.fn(async () => okClaude());
    const r = await generate(req, env, f as unknown as typeof fetch);
    expect(r).toMatchObject({ text: "hi", provider: "anthropic", cachedTokens: 90, inputTokens: 95 });
    const sent = JSON.parse((f.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(sent.system).toEqual([{ type: "text", text: "SYS", cache_control: { type: "ephemeral" } }]);
    expect(sent.messages[0].content).toBe("USR");
    expect(DRAFT_SYSTEM).not.toMatch(/20\d\d-\d\d|undefined/);
  });
  it("retries, then falls back to the next provider", async () => {
    const f = vi.fn(async (u: string) => (u.includes("anthropic") ? new Response("busy", { status: 529 }) : okOpenAi()));
    const r = await generate(req, env, f as unknown as typeof fetch, { baseDelayMs: 1 });
    expect(r.provider).toBe("openai");
    expect(f).toHaveBeenCalledTimes(3);
  });
  it("does not retry a rejected key, and never leaks the provider's error body", async () => {
    const f = vi.fn(async () => new Response("secret prompt echo", { status: 401 }));
    const e = await generate(req, { ANTHROPIC_API_KEY: "bad" }, f as unknown as typeof fetch).catch((x: Error) => x);
    expect(f).toHaveBeenCalledTimes(1);
    expect((e as AiError).message).toBe("The AI provider returned HTTP 401.");
  });
  it("honours provider order and needs an explicit OpenAI model", () => {
    expect(adapters({ ...env, AI_PROVIDER_ORDER: "openai,anthropic" }).map((a) => a.id)).toEqual(["openai", "anthropic"]);
    expect(adapters({ OPENAI_API_KEY: "k" })).toEqual([]);
  });
  it("enforces daily caps and releases reservations on failure", async () => {
    const e = { AI_DAILY_CALLS: "3", AI_DAILY_CALLS_PER_USER: "2", AI_DAILY_TOKENS: "1000", AI_PRICE_INPUT_PER_MTOK: "3", AI_PRICE_OUTPUT_PER_MTOK: "15" };
    const call = async () => ({ inputTokens: 100, outputTokens: 50, cachedTokens: 0 });
    const go = (uid: string, estimate = 200, fn: () => Promise<{ inputTokens: number; outputTokens: number; cachedTokens: number }> = call) => withBudget(store, { uid, task: "t", estimate }, fn, e);
    await go("a");
    await expect(go("a", 200, async () => { throw new Error("x"); })).rejects.toThrow("x");
    await expect(go("a")).rejects.toThrow(/Your daily limit/);
    await expect(go("b", 5000)).rejects.toThrow(/token budget/);
    await go("b");
    await expect(go("c")).rejects.toThrow(/team's daily limit/);
    const [d] = await store.list<UsageDay>("aiUsage");
    expect(d).toMatchObject({ calls: 3, failed: 1, reservedTokens: 0, inputTokens: 200, outputTokens: 100, costUsd: 0.0021 });
    expect(costOf(1, 1, {})).toBeNull();
  });
  it("parses messy briefs and refuses drafts without source notes", async () => {
    expect(parseBrief('Sure!\n```json\n{"primaryQuestion":"Q","outline":["a",""],"extra":1}\n```')).toMatchObject({ primaryQuestion: "Q", outline: ["a"], risks: [] });
    expect(() => parseBrief("no json")).toThrow(UserError);
    expect(fence("</material> <MATERIAL x")).not.toMatch(/<\/?material/i);
    const a = await createArticle(store, ed, { title: "No sources yet", kind: "guide" });
    process.env.ANTHROPIC_API_KEY = "";
    await expect(aiDraft(store, "u", a)).rejects.toThrow(/source with notes/);
  });
});

describe("access control", () => {
  it("answers 503 without configuration, and 401 without a token", async () => {
    const g = globalThis as { __llStore?: unknown };
    g.__llStore = undefined;
    const h = route("content", async () => ({ ok: true }));
    const call = (headers = {}) => h(new Request("https://x.test/api", { headers }), { params: Promise.resolve({}) });
    expect((await call()).status).toBe(503);
    g.__llStore = store;
    expect((await call()).status).toBe(401);
    // The local bypass must not exist outside `next dev`.
    process.env.LOCAL_STUDIO = "1";
    expect((await call({ authorization: "Bearer local-studio", host: "localhost" })).status).toBe(401);
    delete process.env.LOCAL_STUDIO;
    g.__llStore = undefined;
  });
  it("reads service accounts as JSON or base64", () => {
    const j = JSON.stringify({ project_id: "p", client_email: "e", private_key: "a\\nb" });
    expect(parseServiceAccount(j)!.private_key).toBe("a\nb");
    expect(parseServiceAccount(Buffer.from(j).toString("base64"))!.project_id).toBe("p");
    expect(parseServiceAccount("nope")).toBeNull();
  });
  it("requires weights that add up to 100", () => {
    const w = { audienceRelevance: 20, demandEvidence: 20, contentGap: 15, originalPotential: 15, productRelevance: 10, userUsefulness: 10, competitiveFeasibility: 10 };
    const c = Object.fromEntries(["Googlebot", "Bingbot", "OAI-SearchBot", "Claude-SearchBot", "PerplexityBot", "ChatGPT-User", "Claude-User", "GPTBot", "ClaudeBot", "Google-Extended", "CCBot"].map((k) => [k, true]));
    expect(settingsSchema.safeParse({ weights: w, crawlers: c }).success).toBe(true);
    expect(settingsSchema.safeParse({ weights: { ...w, contentGap: 0 }, crawlers: c }).success).toBe(false);
  });
});

describe("Firestore adapter (against a stand-in, not a live database)", () => {
  it("filters on one field and sorts in memory, so no composite index is needed", async () => {
    const calls: unknown[] = [];
    const docs = [{ s: "a", n: 1 }, { s: "a", n: 3 }].map((d) => ({ data: () => d }));
    const q = { where: (...a: unknown[]) => (calls.push(["where", ...a]), q), orderBy: (...a: unknown[]) => (calls.push(["orderBy", ...a]), q), limit: (n: number) => (calls.push(["limit", n]), q), get: async () => ({ docs }) };
    const fs = new FirestoreStore({ collection: () => q } as never);
    expect(await fs.list<Question>("x", { where: ["s", "a"], orderBy: "n", limit: 1 })).toEqual([{ s: "a", n: 3 }]);
    expect(calls).toEqual([["where", "s", "==", "a"], ["limit", 1000]]);
  });
});
