import { searchHelp } from "@/lib/help-data";
import { picksFor } from "@/lib/interests";
import { beforeEach, describe, expect, it } from "vitest";
import { contribution } from "@/lib/contributions";
import { inspectLink, registrable } from "@/lib/safety/links";
import { checkLink } from "@/lib/server/link-check";
import { countListing, listingSeries, ping, retention, type Cohort, type DayMetrics } from "@/lib/server/activity";
import { openTicket, rateTicket, staffReply, supportStats, userReply, myTickets } from "@/lib/server/support";
import { closeReport, findPeople, listingAdmin, listingSchema, overview, personDetail, saveListing, setListingHidden, setRole, setSuspension, listTeam } from "@/lib/server/ops";
import { flagsChanged, readFlags, requireFlag } from "@/lib/server/flags";
import { requireRecentSignIn, type Actor } from "@/lib/server/api";
import { MemoryStore } from "@/lib/server/store";
import { mergeTools } from "@/lib/directory";
import { can, STAFF_ROLES } from "@/lib/roles";
import { EDITORIAL_TOOLS } from "@/lib/tools-data";

let store: MemoryStore;
beforeEach(() => { store = new MemoryStore(); });
const who = (role: Actor["role"], uid = "staff1"): Actor => ({ uid, name: "Ravi", email: "r@x.test", emailVerified: true, role, signedInAt: Date.now() });
const day = (n: number) => new Date(Date.UTC(2026, 0, 5) + n * 86_400_000);

describe("roles", () => {
  it("follows least privilege", () => {
    const only = (p: Parameters<typeof can>[1]) => STAFF_ROLES.filter((r) => can(r, p));
    expect(only("team.manage")).toEqual(["superadmin"]);
    expect(only("billing.refund")).toEqual(["superadmin", "admin", "finance"]);
    expect(only("people.manage")).toEqual(["superadmin", "admin", "manager", "community"]);
    expect(only("dev")).toEqual(["superadmin", "admin", "developer"]);
    expect(can("support", "billing.view")).toBe(true);
    expect(can("support", "billing.refund")).toBe(false);
    expect(can("finance", "moderation")).toBe(false);
    expect(can(null, "ops")).toBe(false);
  });
  it("needs a recent sign-in for money and team changes", () => {
    expect(() => requireRecentSignIn({ ...who("finance"), signedInAt: Date.now() - 13 * 3_600_000 })).toThrow(/sign in again/);
    expect(() => requireRecentSignIn(who("finance"))).not.toThrow();
  });
  it("nobody can change their own role, suspend themselves, or suspend staff", async () => {
    await expect(setRole(store, who("superadmin"), "staff1", null, { name: "", email: "" })).rejects.toThrow(/your own role/);
    await setRole(store, who("superadmin"), "u2", "support", { name: "Mira", email: "" });
    expect(await listTeam(store)).toEqual([{ uid: "u2", role: "support", name: "Mira", email: "" }]);
    await expect(setSuspension(store, who("community"), "staff1", "because")).rejects.toThrow(/yourself/);
    await expect(setSuspension(store, who("community"), "u2", "because")).rejects.toThrow(/team first/);
  });
});

describe("activity", () => {
  it("counts a person once a day and measures exact-day return", async () => {
    expect(await ping(store, "a", day(0))).toBe(true);
    expect(await ping(store, "a", day(0))).toBe(false);
    await ping(store, "b", day(0));
    await ping(store, "a", day(1));
    await ping(store, "a", day(7));
    expect(await store.get<DayMetrics>("metricsDaily", "2026-01-05")).toMatchObject({ active: 2, fresh: 2 });
    const r = retention(await store.list<Cohort>("cohorts"), "2026-01-20");
    expect(r.d1).toEqual({ people: 2, rate: 0.5 });
    expect(r.d7.rate).toBe(0.5);
    expect(r.d30).toEqual({ people: 0, rate: null });
    expect(await store.get("userActivity", "a")).toMatchObject({ days: 3, weeks: 2 });
  });
  it("counts listing visits once per visitor per day, without storing who", async () => {
    expect(await countListing(store, "canva", "view", "9.9.9.9", day(0))).toBe(true);
    expect(await countListing(store, "canva", "view", "9.9.9.9", day(0))).toBe(false);
    await countListing(store, "canva", "click", "9.9.9.9", day(0));
    await countListing(store, "canva", "view", "8.8.4.4", day(1));
    expect(await listingSeries(store, "canva", 2, day(1))).toEqual([{ day: "2026-01-05", views: 1, clicks: 1 }, { day: "2026-01-06", views: 1, clicks: 0 }]);
    expect(JSON.stringify(await store.list("listingStats"))).not.toContain("9.9.9.9");
  });
});

describe("contribution record", () => {
  it("caps each part, explains it, and time away costs nothing", () => {
    const s = { emailVerified: true, productsVerified: 9, reviews: 900, demandPosts: 900, votesReceived: 900, activeWeeks: 900, suspended: false };
    expect(contribution(s).score).toBe(100);
    expect(contribution(s).parts.every((p) => p.points <= p.max && p.how)).toBe(true);
    expect(contribution({ ...s, productsVerified: 0, reviews: 0, demandPosts: 0, votesReceived: 0, activeWeeks: 0 })).toMatchObject({ score: 10, level: "Newcomer" });
  });
});

describe("link safety", () => {
  it.each([["https://paypa1.com/login", /looks like paypal/], ["https://paypal.account-verify.com", /looks like paypal/], ["https://bit.ly/x", /shortened/], ["http://a.test", /not encrypted/], ["https://203.0.113.9/", /numeric/], ["https://xn--pypal-4ve.com", /special characters/], ["https://a.com/setup.exe", /downloads a program/], ["https://a.com/?next=https://b.com", /forward you/], ["https://google.com@evil.test", /before an @/]])("%s", (u, why) => {
    const r = inspectLink(u)!;
    expect(r.level).toBe("caution");
    expect(r.reasons.join(" ")).toMatch(why);
  });
  it.each(["https://www.paypal.com/in", "https://pay.google.com", "https://canva.com/pricing?plan=pro", "https://example.co.in/a", "https://people.com", "https://apply.com"])("%s is fine", (u) => expect(inspectLink(u)!.level).toBe("ok"));
  it("every listed tool passes", () => expect(EDITORIAL_TOOLS.filter((t) => inspectLink(t.url)?.level !== "ok").map((t) => t.url)).toEqual([]));
  it("refuses other schemes and knows two-part domains", () => { expect(inspectLink("javascript:alert(1)")).toBeNull(); expect(registrable("a.b.co.in")).toBe("b.co.in"); });
  it("only a threat database can say danger, and an outage is not a verdict", async () => {
    const f = (r: () => Response) => (async () => r()) as unknown as typeof fetch;
    expect((await checkLink("https://bad.test/1", "k", f(() => Response.json({ threat: { threatTypes: ["MALWARE"] } }))))!).toMatchObject({ level: "danger", database: "checked" });
    expect((await checkLink("https://ok.test/2", "k", f(() => Response.json({}))))!).toMatchObject({ level: "ok", database: "checked" });
    expect((await checkLink("https://ok.test/3", "k", f(() => new Response("", { status: 500 }))))!).toMatchObject({ level: "ok", database: "unavailable" });
    expect((await checkLink("https://ok.test/4", ""))!.database).toBe("off");
  });
});

describe("support", () => {
  const t = { category: "payment", subject: "Charged twice", text: "I was charged twice today." } as const;
  it("runs a full conversation, and keeps it private", async () => {
    const u = who(null, "u1");
    const x = await openTicket(store, u, t);
    expect(x.priority).toBe("high");
    await expect(userReply(store, who(null, "u2"), x.id, "let me in please")).rejects.toThrow(/does not exist/);
    await expect(rateTicket(store, u, x.id, 5)).rejects.toThrow();
    await staffReply(store, who("support"), x.id, "We have refunded one of them.", true);
    await rateTicket(store, u, x.id, 5);
    expect(supportStats(await myTickets(store, "u1"))).toMatchObject({ open: 0, firstContact: 1, satisfaction: 5, reopened: 0 });
    expect(await userReply(store, u, x.id, "It has not arrived.")).toMatchObject({ status: "open", reopened: 1, resolvedAt: null });
  });
  it("limits open requests per person", async () => {
    for (let i = 0; i < 5; i++) await openTicket(store, who(null, "u1"), t);
    await expect(openTicket(store, who(null, "u1"), t)).rejects.toThrow(/5 open requests/);
  });
});

describe("listings and moderation", () => {
  const l = listingSchema.parse({ slug: "new-tool", name: "New Tool", url: "https://new.test", maker: "", tagline: "Does a useful thing", description: "x".repeat(70), category: "writing", pricing: "free", api: false, openSource: false, bestFor: "" });
  it("creates, edits, hides with a reason, and restores", async () => {
    await saveListing(store, who("editor"), l, true);
    await expect(saveListing(store, who("editor"), l, true)).rejects.toThrow(/already uses/);
    await expect(saveListing(store, who("editor"), { ...l, slug: "canva" }, true)).rejects.toThrow(/already uses/);
    await expect(setListingHidden(store, who("editor"), "canva", true, "")).rejects.toThrow(/reason/);
    await setListingHidden(store, who("editor"), "canva", true, "Site is down");
    const canva = EDITORIAL_TOOLS.find((t) => t.slug === "canva")!;
    expect(mergeTools(EDITORIAL_TOOLS, [{ ...canva, source: "community", hidden: true }]).some((t) => t.slug === "canva")).toBe(false);
    expect((await listingAdmin(store)).listings.length).toBeGreaterThan(80);
    await setListingHidden(store, who("editor"), "canva", false, "");
    expect(await store.get("tools", "canva")).toMatchObject({ hidden: false, name: canva.name });
    expect(mergeTools(EDITORIAL_TOOLS, [{ ...canva, source: "community", staffEdited: true, name: "Canva 2" }]).find((t) => t.slug === "canva")!.name).toBe("Canva 2");
  });
  it("takes down only demand posts, once", async () => {
    await store.set("demandPosts", "p1", { status: "active" });
    await store.set("reports", "r1", { status: "open", targetPath: "demandPosts/p1" });
    await store.set("reports", "r2", { status: "open", targetPath: "admins/someone" });
    await closeReport(store, who("moderator"), "r1", true);
    expect(await store.get("demandPosts", "p1")).toMatchObject({ status: "removed" });
    await expect(closeReport(store, who("moderator"), "r1", true)).rejects.toThrow(/already handled/);
    await expect(closeReport(store, who("moderator"), "r2", true)).rejects.toThrow(/Only posts and stacks/);
  });
});

describe("people and overview", () => {
  it("finds people by exact name, logs the access, and hides money without permission", async () => {
    await store.set("users", "u1", { displayName: "Asha Rao" });
    expect(await findPeople(store, who("support"), "Asha Rao")).toMatchObject([{ uid: "u1", name: "Asha Rao" }]);
    await expect(findPeople(store, who("support"), "a")).rejects.toThrow();
    const d = await personDetail(store, who("moderator"), "u1", false);
    expect(d.payments).toBeNull();
    await expect(personDetail(store, who("moderator"), "ghost", false)).rejects.toThrow(/Nobody/);
    expect((await store.list("auditLogs")).length).toBe(2);
  });
  it("works on an empty platform and never invents a number", async () => {
    const o = await overview(store, 30);
    expect(o.daily).toHaveLength(30);
    expect(o.churn.rate).toBeNull();
    expect(o.retention.d30.rate).toBeNull();
    expect(o.month.result).toBeNull();
  });
  it("switches features off", async () => {
    expect((await readFlags(store)).payments).toBe(true);
    await store.set("appSettings", "flags", { payments: false });
    flagsChanged(store);
    await expect(requireFlag(store, "payments")).rejects.toThrow(/paused/);
  });
});

describe("daily picks", () => {
  const list = (p: string, n: number) => Array.from({ length: n }, (_, i) => ({ slug: `${p}${i}` }));
  it("gives 3 different tools, the same all day, and moves on tomorrow", () => {
    const lists = [list("a", 10), list("b", 4)];
    const today = picksFor(lists, "2026-12-29");
    expect(new Set(today.map((t) => t.slug)).size).toBe(3);
    expect(picksFor(lists, "2026-12-29")).toEqual(today);
    expect(picksFor(lists, "2026-12-30")).not.toEqual(today);
  });
  it("copes with overlap, short lists and nothing at all", () => {
    expect(picksFor([list("a", 1), list("a", 1)], "2026-12-29")).toHaveLength(1);
    expect(picksFor([[], []], "2026-12-29")).toEqual([]);
  });
});

describe("help search", () => {
  it("puts the right answer first for plain questions", () => {
    for (const [q, id] of [["money deducted but plan not active", "charged-no-plan"], ["cancel subscription", "cancel"], ["forgot password", "password"], ["delete my account", "delete"], ["gst invoice", "receipt"], ["my account was suspended", "suspended"]] as const) expect(searchHelp(q)[0]?.id, q).toBe(id);
    expect(searchHelp("zzzqqq")).toEqual([]);
  });
});
