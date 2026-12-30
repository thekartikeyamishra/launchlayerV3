// What happens on a bad day: cheating, floods, races, outages, half-finished work.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { answered, asked, dropped, empty, HOUR, later, nextQuestion, noteOpened, parseMemory, WAIT, type Opened } from "@/lib/check-back";
import { mergeTools, searchTools } from "@/lib/directory";
import type { Tool } from "@/lib/directory-types";
import { clientIp, rateLimited } from "@/lib/public-api";
import { AiError } from "@/lib/server/ai/provider";
import { withBudget } from "@/lib/server/ai/budget";
import { countEvents, eventTotals } from "@/lib/server/activity";
import type { Actor } from "@/lib/server/api";
import { addClaim, addComment, addPost, forgetBoard, report, saveReview, setMember, setSaved, submitTool, withdrawPost } from "@/lib/server/board";
import { reconcile } from "@/lib/server/billing/service";
import { simulator, type SimState } from "@/lib/server/billing/providers";
import type { Order } from "@/lib/billing/logic";
import { answerOutcome, forgetCommunity, outcomesOf } from "@/lib/server/community";
import { DbDownError, guarded, resetGuard } from "@/lib/server/guard";
import { forget, memo } from "@/lib/server/memo";
import { DAILY } from "@/lib/server/quota";
import { mySubmissions, reviewSubmission } from "@/lib/server/submissions";
import { toolSubmissionSchema } from "@/lib/schemas";
import { MemoryStore } from "@/lib/server/store";
import { readWatch, watchTools } from "@/lib/server/watch";
import { EDITORIAL_TOOLS } from "@/lib/tools-data";

const actor = (uid: string, over: Partial<Actor> = {}): Actor => ({ uid, name: uid, email: `${uid}@example.net`, emailVerified: true, role: null, signedInAt: Date.now(), ...over });
const post = { title: "A tool that reads old bills", description: "I have hundreds of paper bills and need totals from them.", category: "Productivity", budgetBand: "unspecified", urgency: "exploring", tags: [] } as unknown as Parameters<typeof addPost>[2];
type P = { voteCount: number; commentCount: number; claimCount: number; status: string; authorName: string };
let store: MemoryStore;
beforeEach(() => { store = new MemoryStore(); resetGuard(); });

describe("honest counts", () => {
  it("one person is one vote, however often or fast they press", async () => {
    const id = await addPost(store, actor("ann"), post);
    await Promise.all(Array.from({ length: 50 }, () => setMember(store, actor("bob"), id, "votes", true)));
    expect((await store.get<P>("demandPosts", id))!.voteCount).toBe(1);
    await Promise.all(Array.from({ length: 5 }, () => setMember(store, actor("bob"), id, "votes", false)));
    expect((await store.get<P>("demandPosts", id))!.voteCount).toBe(0);
  });
  it("a hundred people at once make a hundred votes", async () => {
    const id = await addPost(store, actor("ann"), post);
    await Promise.all(Array.from({ length: 100 }, (_, i) => setMember(store, actor(`u${i}`), id, "votes", true)));
    expect((await store.get<P>("demandPosts", id))!.voteCount).toBe(100);
  });
  it("saves count once, and leave with the account", async () => {
    for (let i = 0; i < 3; i++) await setSaved(store, actor("bob"), { slug: "canva", name: "Canva" }, true);
    await setSaved(store, actor("cy"), { slug: "canva", name: "Canva" }, true);
    expect(await store.get("toolStats", "canva")).toEqual({ saveCount: 2 });
    await saveReview(store, actor("bob"), "canva", { rating: 5, usedFor: "posters for our shop", pros: "", cons: "" });
    const id = await addPost(store, actor("bob"), post);
    await forgetBoard(store, "bob");
    expect(await store.get("toolStats", "canva")).toEqual({ saveCount: 1 });
    expect(await store.list("toolReviews")).toEqual([]);
    expect(await store.list("users/bob/savedTools")).toEqual([]);
    expect((await store.get<P>("demandPosts", id))!.authorName).toBe("Former member");
  });
  it("comments and solutions tell the author, never themselves, and need the right account", async () => {
    const id = await addPost(store, actor("ann"), post);
    await addComment(store, actor("bob"), id, "I need this too");
    await addComment(store, actor("ann"), id, "Thanks");
    expect((await store.get<P>("demandPosts", id))!.commentCount).toBe(2);
    expect(await store.list("users/ann/notifications")).toHaveLength(1);
    const claim = { title: "Bill reader", description: "", listingUrl: "https://example.net" };
    await expect(addClaim(store, actor("bob"), id, claim)).rejects.toThrow(/verified builders/);
    await store.set("users", "bob", { verifiedCreator: true });
    await addClaim(store, actor("bob"), id, claim);
    expect((await store.get<P>("demandPosts", id))!.claimCount).toBe(1);
  });
  it("results are kept per job, moved when someone changes their mind, removed with the account", async () => {
    await answerOutcome(store, "a", "gamma", "yes", "make-presentations");
    await answerOutcome(store, "b", "gamma", "no", "make-presentations");
    await answerOutcome(store, "b", "gamma", "yes");
    expect(await outcomesOf(store, "gamma")).toMatchObject({ yes: 2, no: 0, byTask: { "make-presentations": { yes: 2, no: 0, partly: 0 } } });
    await forgetCommunity(store, "b");
    expect(await outcomesOf(store, "gamma")).toMatchObject({ yes: 1, byTask: { "make-presentations": { yes: 1 } } });
  });
});

describe("abuse", () => {
  it("stops at the daily limit, even when everything arrives at once, and starts again tomorrow", async () => {
    const r = await Promise.allSettled(Array.from({ length: 20 }, () => addPost(store, actor("spam"), post)));
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(DAILY.post);
    expect(await store.list("demandPosts")).toHaveLength(DAILY.post);
    await store.set("userQuota", "spam", { uid: "spam", day: "2020-01-01", used: { post: 99 } });
    await expect(addPost(store, actor("spam"), post)).resolves.toBeTruthy();
  });
  it("refuses suspended and unconfirmed accounts, and changes nothing", async () => {
    const id = await addPost(store, actor("ann"), post);
    await store.set("suspensions", "bad", { reason: "spam" });
    await expect(setMember(store, actor("bad"), id, "votes", true)).rejects.toThrow(/suspended/);
    await expect(answerOutcome(store, "bad", "gamma", "yes")).rejects.toThrow(/suspended/);
    await expect(addComment(store, actor("new", { emailVerified: false }), id, "hi")).rejects.toThrow(/Confirm your email/);
    expect(await store.get("userQuota", "bad")).toBeNull();
    expect((await store.get<P>("demandPosts", id))!.voteCount).toBe(0);
  });
  it("only the author can take a request down, and nobody can vote on it afterwards", async () => {
    const id = await addPost(store, actor("ann"), post);
    await expect(withdrawPost(store, actor("bob"), id)).rejects.toThrow(/not yours/);
    await withdrawPost(store, actor("ann"), id);
    await expect(setMember(store, actor("bob"), id, "votes", true)).rejects.toThrow(/no longer exists/);
  });
  it("a second report from the same person updates the first", async () => {
    for (const reason of ["spam spam spam", "worse than I thought"]) await report(store, actor("ann"), { targetType: "tool", targetPath: "tools/x", targetLabel: "X", reason });
    expect(await store.list("reports")).toHaveLength(1);
  });
  it("a flood of new addresses does not reset anyone's limit", () => {
    for (let i = 0; i < 5; i++) rateLimited("victim", 5);
    expect(rateLimited("victim", 5)).toBe(true);
    for (let i = 0; i < 4000; i++) rateLimited(`flood-${i}`, 5);
    expect(rateLimited("victim", 5)).toBe(true);
  });
  it("counts one home's IPv6 addresses together", () => {
    const ip = (x: string) => clientIp(new Request("https://x.test", { headers: { "x-forwarded-for": x } }));
    expect(ip("2001:db8:1:2:aaaa::1")).toBe(ip("2001:db8:1:2:bbbb:0:0:9"));
    expect(ip("2001:db8:1:3::1")).not.toBe(ip("2001:db8:1:2::1"));
    expect(ip("2001:db8::1")).toBe("2001:db8:0:0");
    expect([ip("203.0.113.9"), ip("::ffff:203.0.113.9")]).toEqual(["203.0.113.9", "::ffff:203.0.113.9"]);
  });
  it("names every object already has are only words", () => { for (const w of ["constructor", "__proto__", "toString", "hasOwnProperty"]) expect(searchTools(EDITORIAL_TOOLS, w)).toEqual(expect.any(Array)); });
});

describe("a maker's product", () => {
  const form = { name: "Bill Reader", url: "https://billreader.example.net", tagline: "Totals from a pile of paper bills", description: "Photograph paper bills and get a spreadsheet with totals, dates and shops. For small shops.", category: "productivity", pricing: "free", tasks: ["analyze-data"], usesAi: false, isMaker: true } as Parameters<typeof submitTool>[2];
  const ed = actor("ed", { role: "editor" });
  const send = async (over: object = {}) => { await submitTool(store, actor("mia"), { ...form, ...over }); return (await mySubmissions(store, "mia")).find((s) => s.status === "pending")!.id; };
  it("goes live under its jobs, and the maker hears about it", async () => {
    const { slug } = await reviewSubmission(store, ed, await send(), true, "");
    expect(slug).toBe("bill-reader");
    expect(await store.get("tools", slug)).toMatchObject({ tasks: ["analyze-data"], noAi: true, maker: "mia" });
    expect(await mySubmissions(store, "mia")).toMatchObject([{ status: "approved", slug }]);
    expect(await store.list("users/mia/notifications")).toMatchObject([{ type: "listing", postTitle: "Bill Reader", read: false }]);
  });
  it("never replaces a listing that exists, and is decided once", async () => {
    await store.set("tools", "bill-reader", { name: "Someone else" });
    const id = await send();
    const both = await Promise.allSettled([reviewSubmission(store, ed, id, true, ""), reviewSubmission(store, ed, id, true, "")]);
    expect(both.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(await store.get("tools", "bill-reader")).toEqual({ name: "Someone else" });
    expect(await store.get("tools", "bill-reader-2")).not.toBeNull();
    const canva = await send({ name: "Canva", url: "https://canva.example.net" });
    expect((await reviewSubmission(store, ed, canva, true, "")).slug).toBe("canva-2");
    const copy = await send({ url: "https://www.canva.com/pro" });
    await expect(reviewSubmission(store, ed, copy, true, "")).rejects.toThrow(/already lists that website/);
  });
  it("is sent back with a reason, or not at all", async () => {
    const id = await send();
    await expect(reviewSubmission(store, ed, id, false, "no")).rejects.toThrow(/Tell the maker why/);
    await reviewSubmission(store, ed, id, false, "The site does not open yet.");
    expect(await mySubmissions(store, "mia")).toMatchObject([{ status: "rejected", note: "The site does not open yet." }]);
  });
  it("two apps in one app store are two products", () => {
    const t = (slug: string, url: string) => ({ ...EDITORIAL_TOOLS[0]!, slug, url, source: "community" }) as Tool;
    const list = mergeTools([], [t("a", "https://apps.apple.com/in/app/a/id1"), t("b", "https://apps.apple.com/in/app/b/id2"), t("c", "https://play.google.com/store/apps/details?id=c"), t("d", "https://play.google.com/store/apps/details?id=d"), t("e", "https://same.net/x"), t("f", "https://same.net/y")]);
    expect(list.map((x) => x.slug)).toEqual(["a", "b", "c", "d", "e"]);
  });
  it("needs at least one job, and at most four", () => {
    for (const [tasks, ok] of [[[], false], [["analyze-data"], true], [["a", "b", "c", "d", "e"], false]] as Array<[string[], boolean]>) expect(toolSubmissionSchema.safeParse({ ...form, tasks }).success).toBe(ok);
  });
});

describe("a database that is slow or gone", () => {
  it("gives up in time, then answers at once instead of queueing, then recovers", async () => {
    let t = 0;
    const clock = () => t;
    const hang = () => new Promise<never>(() => undefined);
    for (let i = 0; i < 3; i++) await expect(guarded(5, hang, clock)).rejects.toThrow(DbDownError);
    const call = vi.fn(async () => "ok");
    await expect(guarded(5, call, clock)).rejects.toThrow(/resting/);
    expect(call).not.toHaveBeenCalled();
    t = 21_000;
    const [a, b] = await Promise.allSettled([guarded(50, call, clock), guarded(50, call, clock)]);
    expect([a.status, b.status]).toEqual(["fulfilled", "rejected"]); // one goes first to test the water
    await expect(guarded(5, call, clock)).resolves.toBe("ok");
  });
  it("a refused request is not an outage", async () => {
    for (let i = 0; i < 5; i++) await expect(guarded(50, async () => { throw new Error("no such thing"); })).rejects.toThrow("no such thing");
    await expect(guarded(50, async () => 1)).resolves.toBe(1);
    for (let i = 0; i < 3; i++) await expect(guarded(50, async () => { throw Object.assign(new Error("x"), { code: 8 }); })).rejects.toThrow(/quota is used up/);
    await expect(guarded(50, async () => 1)).rejects.toThrow(DbDownError);
  });
  it("knows a lost network from a bad request", async () => {
    for (const m of ["request to https://oauth2.googleapis.com/token failed, reason: x", "fetch failed", "connect ECONNREFUSED 1.2.3.4:443"]) { resetGuard(); await expect(guarded(50, async () => { throw new Error(m); })).rejects.toThrow(DbDownError); }
  });
  it("many readers share one read, an outage serves the last good copy, a change is seen", async () => {
    const owner = {};
    const load = vi.fn(async () => "one");
    expect(await Promise.all(Array.from({ length: 200 }, () => memo(owner, "k", 1000, load)))).toHaveLength(200);
    expect(load).toHaveBeenCalledTimes(1);
    expect(await memo(owner, "k", 0, async () => { throw new Error("down"); })).toBe("one");
    forget(owner, "k");
    await expect(memo(owner, "k", 0, async () => { throw new Error("down"); })).rejects.toThrow("down");
    expect(await memo(owner, "k", 1000, async () => "two")).toBe("two");
  });
  it("a change to several documents happens completely or not at all", async () => {
    await store.set("a", "1", { n: 1 });
    await expect(store.txMany([["a", "1"], ["a", "2"]], () => { throw new Error("stop"); })).rejects.toThrow("stop");
    expect([await store.get("a", "1"), await store.get("a", "2")]).toEqual([{ n: 1 }, null]);
    await store.txMany([["a", "1"], ["a", "2"], ["a", "3"]], () => [null, { n: 2 }, undefined]);
    expect([await store.get("a", "1"), await store.get("a", "2"), await store.get("a", "3")]).toEqual([null, { n: 2 }, null]);
  });
});

describe("money checks never starve", () => {
  const order = (i: number, over: Partial<Order> = {}): Order => ({ id: `o${i}`, uid: `u${i}`, email: "", sku: "maker_pro_monthly", provider: "sim", currency: "INR", amount: 49900, ref: `r${i}`, status: "active", periodEnd: new Date(Date.now() + 9 * 86_400_000).toISOString(), startsAt: null, cancelAtPeriodEnd: false, accessEnded: false, replaces: null, sponsorshipId: null, problem: "", createdAt: "2026-01-01T00:00:00.000Z", updatedAt: new Date(Date.now() - (2 + i) * 86_400_000).toISOString(), ...over }) as Order;
  it("looks at the longest-waiting first, puts failures at the back, and reaches everyone", async () => {
    for (let i = 0; i < 25; i++) await store.set("billingOrders", `o${i}`, order(i));
    const seen: string[] = [];
    const broken = { ...simulator(store), id: "sim" as const, finalize: async () => undefined, fetch: async (o: Order) => { seen.push(o.id); throw new Error("provider down"); } };
    const r = await reconcile(store, { sim: broken }, 10);
    expect([r.checked, r.waiting, r.failed.length]).toEqual([10, 15, 10]);
    expect(seen[0]).toBe("o24");
    await reconcile(store, { sim: broken }, 10);
    await reconcile(store, { sim: broken }, 10);
    expect(new Set(seen).size).toBe(25);
  });
  it("stops before the server's time runs out", async () => {
    for (let i = 0; i < 5; i++) await store.set("billingOrders", `o${i}`, order(i));
    const slow = { ...simulator(store), finalize: async () => { await new Promise((r) => setTimeout(r, 30)); throw new Error("slow"); } };
    expect((await reconcile(store, { sim: slow }, 60, 40)).waiting).toBeGreaterThan(0);
    void ({} as SimState);
  });
});

describe("AI spending", () => {
  const env = { AI_DAILY_CALLS: "100", AI_DAILY_CALLS_PER_USER: "100", AI_DAILY_TOKENS: "100000", AI_MONTHLY_TOKENS: "1000" };
  const used = async () => ({ text: "x", inputTokens: 300, outputTokens: 100, cachedTokens: 0 });
  const who = (estimate = 400) => ({ uid: "ed", task: "draft", estimate });
  it("stops for the month, and counts calls that timed out as paid for", async () => {
    await withBudget(store, who(), used, env);
    await expect(withBudget(store, who(), async () => { throw new AiError("slow", true, true); }, env)).rejects.toThrow("slow");
    expect((await store.get<{ tokens: number }>("aiMonths", new Date().toISOString().slice(0, 7)))!.tokens).toBe(800);
    await expect(withBudget(store, who(), used, env)).rejects.toThrow(/month's AI budget/);
  });
  it("does not charge the budget for a call that never left", async () => {
    await expect(withBudget(store, who(), async () => { throw new AiError("refused", false); }, env)).rejects.toThrow("refused");
    expect(await store.get("aiMonths", new Date().toISOString().slice(0, 7))).toBeNull();
  });
});

describe("the daily watch", () => {
  const t = (slug: string, over: Partial<Tool> = {}) => ({ ...EDITORIAL_TOOLS[0]!, slug, name: slug, url: `https://${slug}.com`, pricing: "free", ...over }) as Tool;
  const run = (tools: Tool[], get: (u: string) => Promise<{ status: number; url: string }>, day: number) => watchTools(store, tools, { get, now: () => new Date(Date.UTC(2027, 0, day)) });
  const fine = async (u: string) => ({ status: 200, url: u });
  it("starts quietly, then records what changed with dates", async () => {
    expect((await run([t("a"), t("b")], fine, 1)).changes).toBe(0);
    expect((await run([t("a", { pricing: "paid" }), t("b"), t("c")], fine, 2)).changes).toBe(2);
    const w = Object.fromEntries((await readWatch(store)).map((x) => [x.slug, x]));
    expect(w.a!.log).toEqual([{ at: "2027-01-02T00:00:00.000Z", kind: "pricing", from: "free", to: "paid" }]);
    expect(w.c!.log[0]!.kind).toBe("added");
    expect(w.b!.okAt).toContain("2027-01-02");
  });
  it("one bad day is not news; three are; and it notices when a site returns", async () => {
    const down = async () => { throw new Error("no answer"); };
    for (let d = 1; d <= 2; d++) expect((await run([t("a")], down, d)).down).toEqual([]);
    expect(await run([t("a")], down, 3)).toMatchObject({ down: ["a"], changes: 1 });
    expect((await run([t("a")], fine, 4)).changes).toBe(1);
    expect((await readWatch(store))[0]!.log.map((c) => c.kind)).toEqual(["site_back", "site_down"]);
  });
  it("a site that refuses robots is not down, and a subdomain is not a move", async () => {
    const r = await run([t("a"), t("b"), t("c")], async (u) => (u.includes("//a") ? { status: 403, url: u } : u.includes("//b") ? { status: 200, url: "https://app.b.com/home" } : { status: 200, url: "https://someone-else.io" }), 1);
    expect(r.down).toEqual([]);
    const w = Object.fromEntries((await readWatch(store)).map((x) => [x.slug, x]));
    expect([w.a!.fails, w.b!.movedTo, w.c!.movedTo]).toEqual([0, "", "someone-else.io"]);
  });
  it("an empty list means trouble reading, not that every tool closed", async () => {
    await run([t("a"), t("b")], fine, 1);
    expect((await run([], fine, 2)).changes).toBe(0);
    expect((await run([t("a")], fine, 3)).changes).toBe(1);
    expect((await run([t("a")], fine, 4)).changes).toBe(0);
  });
  it("stops in time", async () => {
    const many = Array.from({ length: 40 }, (_, i) => t(`t${i}`));
    const r = await watchTools(store, many, { count: 40, budgetMs: 50, get: async (u) => { await new Promise((x) => setTimeout(x, 30)); return { status: 200, url: u }; } });
    expect(r.checked).toBeLessThan(40);
    expect(await readWatch(store)).toHaveLength(40);
  });
});

describe("did it work? a day later", () => {
  const o = (slug: string, at: number, task = "write-code"): Opened => ({ slug, name: slug, task, at });
  it("waits, asks once a day about the oldest, and lets go after a month", () => {
    let m = noteOpened(noteOpened(empty(), o("a", 0)), o("b", HOUR));
    expect(nextQuestion(m, WAIT - 1, "d1")).toBeNull();
    expect(nextQuestion(m, WAIT + HOUR, "d1")!.slug).toBe("a");
    m = asked(m, "d1");
    expect(nextQuestion(m, WAIT + HOUR, "d1")).toBeNull();
    m = answered(m, o("a", 0), "yes", true);
    expect(m.waiting).toEqual([{ slug: "a", task: "write-code", answer: "yes" }]);
    expect(nextQuestion(m, WAIT + HOUR, "d2")!.slug).toBe("b");
    expect(nextQuestion(later(m, o("b", 0), WAIT + HOUR), WAIT + HOUR, "d2")).toBeNull();
    expect(dropped(m, o("b", 0)).opened).toEqual([]);
    expect(nextQuestion(m, 40 * 24 * HOUR, "d9")).toBeNull();
  });
  it("survives damaged storage and does not grow", () => {
    for (const raw of [null, "", "{", "[]", "null", '{"opened":5}', '{"opened":[{"slug":1}],"waiting":[{"answer":"maybe"}],"askedDay":{}}']) expect(parseMemory(raw)).toEqual(empty());
    let m = empty();
    for (let i = 0; i < 50; i++) m = noteOpened(m, o(`t${i}`, i));
    expect(m.opened).toHaveLength(12);
  });
});

describe("events", () => {
  it("adds up by day without a dot in a field name", async () => {
    for (let i = 0; i < 6; i++) await countEvents(store, { "tool.saved.v1": 2, "tour.started.v1": 1 });
    expect(await eventTotals(store, 7)).toEqual([{ name: "tool saved", count: 12 }, { name: "tour started", count: 6 }]);
    expect(JSON.stringify(await store.list("eventsDaily"))).not.toContain("tool.saved");
  });
});

it("half a list never hides built-in tools", () => expect(mergeTools(EDITORIAL_TOOLS, [])).toHaveLength(EDITORIAL_TOOLS.length));
