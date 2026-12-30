// Stack check-up, Plus, community, sounds, avatar and icons.
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { MOODS } from "@/components/LumiFace";
import { checkUp, emptyStack, renewalCalendar, stackCsv, stackFile, type StackItem, type StackTool } from "@/lib/ai-stack";
import { parseLook, DEFAULT_LOOK } from "@/lib/avatar";
import { plusOf, type Order } from "@/lib/billing/logic";
import { sfxLength } from "@/lib/sfx";
import type { Actor } from "@/lib/server/api";
import { answerOutcome, createStack, forgetCommunity, joinCircle, listStacks, outcomesOf, reviewStack, saveDigest, toggleHelpful, toStack } from "@/lib/server/community";
import { plus, refundPayment, startCheckout, syncOrder, paymentsOf } from "@/lib/server/billing/service";
import { simulator } from "@/lib/server/billing/providers";
import { MemoryStore } from "@/lib/server/store";
import type { SimState } from "@/lib/server/billing/providers";

const tool = (slug: string, tasks: string[], pricing = "paid", category = "chat"): StackTool => ({ slug, name: slug.toUpperCase(), tasks, pricing, category, tagline: "" });
const own = (slug: string, price: number, every: "month" | "year" = "month", renews: string | null = null): StackItem => ({ slug, price, every, renews });
const actor = (uid: string, over: Partial<Actor> = {}): Actor => ({ uid, name: uid, email: `${uid}@example.net`, emailVerified: true, role: null, signedInAt: Date.now(), ...over }) as Actor;

describe("stack check-up", () => {
  const all = [tool("a", ["x", "y"]), tool("b", ["x"]), tool("c", ["z"], "paid", "video"), tool("d", ["x"], "free"), tool("e", ["z"], "freemium", "video"), tool("f", ["y"])];
  it("adds up what was typed and finds overlap", () => {
    const r = checkUp([own("a", 2000), own("b", 1000), own("c", 12000, "year")], all);
    expect([r.perMonth, r.perYear]).toEqual([4000, 48000]);
    expect(r.overlaps).toHaveLength(1);
    expect(r.overlaps[0]).toMatchObject({ shared: ["x"], extra: 1000 });
    expect(r.overlapYear).toBe(12000);
    expect(r.swaps.map((s) => [s.from.slug, s.to.slug])).toEqual([["a", "d"], ["b", "d"], ["c", "e"]]);
  });
  it("does not chain loose links: a-b and a-f overlap, b-f do not", () => expect(checkUp([own("a", 3), own("b", 2), own("f", 1)], all).overlaps[0]!.tools).toHaveLength(2));
  it("free tools never count as money to save, and nothing gives nothing", () => { expect(checkUp([own("a", 5), own("d", 0)], all).overlaps).toEqual([]); expect(checkUp([], all)).toEqual({ perMonth: 0, perYear: 0, overlaps: [], swaps: [], overlapYear: 0 }); });
  it("ignores tools that left the directory", () => expect(checkUp([own("gone", 900)], all).perMonth).toBe(0));
  it("refuses bad files", () => {
    const f = { ...emptyStack("INR"), items: [own("a", 1)] };
    expect(stackFile.safeParse(f).success).toBe(true);
    for (const bad of [{ ...f, version: 2 }, { ...f, items: [own("a", -1)] }, { ...f, items: [own("a", 1.5)] }, { ...f, items: [own("a", 1, "month", "2026-02-30")] }, { ...f, items: [own("a", 1), own("a", 2)] }, { ...f, items: [own("<b>", 1)] }, null]) expect(stackFile.safeParse(bad).success).toBe(false);
  });
  it("writes a calendar that survives short months, long names and commas", () => {
    const names = new Map([["a", "Tool, with; signs and a very long name नमस्ते ".repeat(3)], ["b", "B"], ["c", "C"]]);
    const ics = renewalCalendar({ ...emptyStack("INR"), items: [own("a", 100, "month", "2027-01-31"), own("b", 100, "year", "2028-02-29"), own("c", 100), own("d", 0, "month", "2027-01-01")] }, names, "https://x.test");
    expect(ics.match(/BEGIN:VEVENT/g)).toHaveLength(2);
    expect(ics).toContain("RRULE:FREQ=MONTHLY;BYMONTHDAY=28,29,30,31;BYSETPOS=-1");
    expect(ics).toContain("RRULE:FREQ=YEARLY;BYMONTH=2;BYMONTHDAY=-1");
    expect(ics).toContain("TRIGGER:-P3D");
    expect(ics).toContain("Tool\\, with\\; signs");
    for (const l of ics.split("\r\n")) expect(Buffer.byteLength(l)).toBeLessThanOrEqual(75);
  });
  it("keeps spreadsheet cells from running as formulas", () => expect(stackCsv({ ...emptyStack("USD"), items: [own("a", 100)] }, new Map([["a", '=HYPERLINK("x")']]))).toContain(`"'=HYPERLINK(""x"")"`));
});

describe("Plus", () => {
  const setup = () => { const store = new MemoryStore(); return { store, all: { sim: simulator(store) } }; };
  const pay = async (store: MemoryStore, all: ReturnType<typeof setup>["all"], n: number) => {
    const { orderId } = await startCheckout(store, all, actor("u"), { sku: "plus_year", provider: "sim", requestId: `request-${n}` });
    const o = (await store.get<Order>("billingOrders", orderId))!;
    expect((await syncOrder(store, all, orderId)).status).not.toBe("paid");
    await store.tx<SimState>("simPayments", o.ref, (s) => (s ? { ...s, state: { ...s.state, status: "paid", payments: [{ id: `p${n}`, amount: o.amount, currency: o.currency, status: "captured", fee: 0, refunded: 0, at: new Date().toISOString() }] } } : null));
    return syncOrder(store, all, orderId);
  };
  it("lasts a year from payment, and a second year is added to the end", async () => {
    const { store, all } = setup();
    const a = await pay(store, all, 1);
    expect(Math.round((Date.parse(a.periodEnd!) - Date.now()) / 86_400_000)).toBe(365);
    expect((await syncOrder(store, all, a.id)).periodEnd).toBe(a.periodEnd);
    const b = await pay(store, all, 2);
    expect(Math.round((Date.parse(b.periodEnd!) - Date.now()) / 86_400_000)).toBe(730);
    expect(await plus(store, "u")).toMatchObject({ plus: true, bought: true, until: b.periodEnd });
  });
  it("ends when it is fully refunded, and never by itself renews", async () => {
    const { store, all } = setup();
    const o = await pay(store, all, 1);
    const p = (await paymentsOf(store, "u"))[0]!;
    await refundPayment(store, all, actor("f", { role: "finance" }), { paymentId: p.id, amount: p.amount, reason: "Changed their mind", endAccess: true });
    expect((await plus(store, "u")).plus).toBe(false);
    expect(plusOf([{ ...o, accessEnded: false, status: "paid" }], Date.now() + 366 * 86_400_000).plus).toBe(false);
  });
  it("is included with Maker Pro", () => expect(plusOf([{ sku: "maker_pro_monthly", status: "active", periodEnd: new Date(Date.now() + 1e8).toISOString(), accessEnded: false } as Order])).toMatchObject({ plus: true, bought: false }));
});

describe("community", () => {
  const input = { title: "How I plan lessons", role: "Teacher", city: "Pune", task: "", tools: ["chatgpt"], steps: "x".repeat(80), outcome: "Saves two evenings a week", hoursSaved: 4 };
  const mod = actor("m", { role: "moderator" });
  it("publishes only after a review, once, and counts each helpful vote once", async () => {
    const store = new MemoryStore();
    const id = await createStack(store, actor("a"), input);
    expect(await listStacks(store, "approved")).toEqual([]);
    await expect(toggleHelpful(store, actor("b"), id)).rejects.toThrow(/does not exist/);
    await reviewStack(store, mod, id, "approved");
    await expect(reviewStack(store, mod, id, "rejected")).rejects.toThrow(/already reviewed/);
    await expect(toggleHelpful(store, actor("a"), id)).rejects.toThrow(/your own/);
    expect([await toggleHelpful(store, actor("b"), id), await toggleHelpful(store, actor("c"), id), await toggleHelpful(store, actor("b"), id)]).toEqual([true, true, false]);
    expect((await listStacks(store, "approved"))[0]!.helpfulCount).toBe(1);
  });
  it("limits stacks waiting for review", async () => { const store = new MemoryStore(); for (let i = 0; i < 3; i++) await createStack(store, actor("a"), input); await expect(createStack(store, actor("a"), input)).rejects.toThrow(/waiting/); });
  it("reads older stacks that hold database timestamps", () => expect(toStack({ _id: "old", status: "approved", createdAt: { toDate: () => new Date(0) } })).toMatchObject({ id: "old", createdAt: "1970-01-01T00:00:00.000Z", approvedAt: "1970-01-01T00:00:00.000Z" }));
  it("moves a person between circles without counting twice", async () => {
    const store = new MemoryStore();
    const n = async (c: string) => (await store.get<{ count: number }>("circleCounts", c))?.count ?? 0;
    await joinCircle(store, "u", "Pune", "learner"); await joinCircle(store, "u", " pune ", "host"); await joinCircle(store, "u", "Delhi NCR", "host");
    expect([await n("pune"), await n("delhi-ncr")]).toEqual([0, 1]);
    await expect(joinCircle(store, "u", "नगर", "host")).rejects.toThrow(/city/);
  });
  it("one answer per person: changing it moves the count", async () => {
    const store = new MemoryStore();
    await answerOutcome(store, "u", "t", "no"); await answerOutcome(store, "u", "t", "yes"); await answerOutcome(store, "v", "t", "yes");
    expect(await outcomesOf(store, "t")).toMatchObject({ yes: 2, partly: 0, no: 0 });
  });
  it("uses the account's email for the digest and needs it verified", async () => {
    const store = new MemoryStore();
    await expect(saveDigest(store, actor("u", { emailVerified: false }), { active: true, topics: [] })).rejects.toThrow(/Confirm/);
    await saveDigest(store, actor("u"), { active: true, topics: ["a"] });
    expect(await store.get("digestSubscribers", "u")).toMatchObject({ email: "u@example.net", active: true });
  });
  it("forgets a person completely but keeps published work without their name", async () => {
    const store = new MemoryStore();
    const id = await createStack(store, actor("u"), input); await reviewStack(store, mod, id, "approved"); await createStack(store, actor("u"), input);
    await joinCircle(store, "u", "Pune", "learner"); await answerOutcome(store, "u", "t", "yes"); await saveDigest(store, actor("u"), { active: true, topics: [] }); await store.set("aiStacks", "u", { a: 1 });
    await forgetCommunity(store, "u");
    for (const c of ["circleMembers", "digestSubscribers", "aiStacks", "outcomes"]) expect(await store.list(c), c).toEqual([]);
    expect((await outcomesOf(store, "t"))!.yes).toBe(0);
    expect(await listStacks(store, "pending")).toEqual([]);
    expect((await listStacks(store, "approved"))[0]).toMatchObject({ authorId: "", authorName: "Former member" });
    await forgetCommunity(store, "u");
  });
});

describe("Lumi", () => {
  it("has 20 moods, each with a short sound", () => { expect(new Set(MOODS).size).toBe(20); for (const m of MOODS) expect(sfxLength(m), m).toBeLessThanOrEqual(0.9); });
  it("repairs a damaged saved character", () => { expect(parseLook("{{")).toEqual(DEFAULT_LOOK); expect(parseLook("null")).toEqual(DEFAULT_LOOK); expect(parseLook('{"hat":"crown","skin":"red;}"}')).toEqual({ ...DEFAULT_LOOK, hat: "crown" }); });
  it("ships every icon the manifest names, at the right size, solid where phones crop it", async () => {
    vi.setConfig({ testTimeout: 20_000 });
    const m = JSON.parse(readFileSync("public/manifest.webmanifest", "utf8")) as { icons: Array<{ src: string; sizes: string; purpose: string }> };
    for (const i of m.icons) {
      const img = sharp(`public${i.src}`);
      const meta = await img.metadata();
      expect(`${meta.width}x${meta.height}`, i.src).toBe(i.sizes);
      if (i.purpose === "maskable") expect(meta.hasAlpha, i.src).toBe(false);
    }
    expect((await sharp("public/icons/apple-touch-icon.png").metadata()).hasAlpha).toBe(false);
  });
  it("keeps the character inside the circle Android may crop to", async () => {
    const { data, info } = await sharp("mobile/android/res/mipmap-xxxhdpi/ic_launcher_foreground.png").raw().toBuffer({ resolveWithObject: true });
    const c = info.width / 2, safe = (33 / 108) * info.width;
    let far = 0;
    for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) if (data[(y * info.width + x) * info.channels + 3]! > 20) far = Math.max(far, Math.hypot(x - c, y - c));
    expect(far).toBeLessThanOrEqual(safe);
  });
});
