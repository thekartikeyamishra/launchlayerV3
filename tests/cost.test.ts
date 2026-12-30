// What one person costs us in database use, measured by running the real code and counting. If a change
// makes people more expensive, this test fails before the bill arrives. Run it alone to see the table:
//   npx vitest run tests/cost.test.ts --reporter=verbose
import { expect, it } from "vitest";
import { countEvents, countListing, ping } from "@/lib/server/activity";
import type { Actor } from "@/lib/server/api";
import { addComment, addPost, setMember, setSaved } from "@/lib/server/board";
import { ordersOf, plus, startCheckout, syncOrder } from "@/lib/server/billing/service";
import { simulator, type SimState } from "@/lib/server/billing/providers";
import { answerOutcome } from "@/lib/server/community";
import { MemoryStore, type Doc, type ListOptions } from "@/lib/server/store";

/** Google's list price for the default location, per operation, read on 30 December 2026. Free daily quota is ignored. */
const READ = 0.03 / 100_000;
const WRITE = 0.09 / 100_000;

/** Counts what Firestore would bill: a missing document is still a read, and so is an empty list. */
class Counted extends MemoryStore {
  r = 0; w = 0;
  override get<T>(c: string, i: string) { this.r++; return super.get<T>(c, i); }
  override setMany<T extends object>(c: string, d: Array<{ id: string; doc: T }>) { this.w += d.length; return super.setMany(c, d); }
  override delete(c: string, i: string[]) { this.w += i.length; return super.delete(c, i); }
  override async list<T>(c: string, o?: ListOptions) { const x = await super.list<T>(c, o); this.r += Math.max(1, x.length); return x; }
  override count(c: string, f?: string, m?: string | number) { this.r++; return super.count(c, f, m); }
  override async tx<T extends object>(c: string, i: string, fn: (x: T | null) => T | null) { this.r++; const x = await super.tx<T>(c, i, fn); if (x) this.w++; return x; }
  override txMany(refs: Array<[string, string]>, fn: (d: Array<Doc | null>) => Array<Doc | null | undefined>) { this.r += refs.length; return super.txMany(refs, (d) => { const n = fn(d); this.w += n.filter((x) => x !== undefined).length; return n; }); }
  take() { const x = { r: this.r, w: this.w }; this.r = this.w = 0; return x; }
}
const actor = (uid: string): Actor => ({ uid, name: uid, email: `${uid}@example.net`, emailVerified: true, role: null, signedInAt: Date.now() });
const day = (n: number) => new Date(Date.UTC(2027, 0, n));

async function visitor(s: Counted, id: string) {
  for (const d of [1, 9]) { await countListing(s, "canva", "view", `${id}${d}`, day(d)); await countListing(s, "gamma", "view", `${id}${d}`, day(d)); await countListing(s, "gamma", "click", `${id}${d}`, day(d)); await countEvents(s, { "tool.visited.v1": 1 }, day(d)); }
}
async function member(s: Counted, id: string, post: string) {
  for (let d = 1; d <= 8; d++) { await s.get("admins", id); await ping(s, id, day(d)); await ordersOf(s, id); await countListing(s, "canva", "view", `${id}${d}`, day(d)); await countListing(s, "gamma", "click", `${id}${d}`, day(d)); await countEvents(s, { "tool.saved.v1": 1 }, day(d)); }
  for (const t of ["canva", "gamma", "claude"]) await setSaved(s, actor(id), { slug: t, name: t }, true);
  await setMember(s, actor(id), post, "votes", true);
  await addComment(s, actor(id), post, "I need this too");
  await answerOutcome(s, id, "gamma", "yes", "make-presentations");
}

it("keeps each person cheap", async () => {
  const s = new Counted();
  const post = await addPost(s, actor("author"), { title: "A tool that reads old bills", description: "Hundreds of paper bills, one total.", category: "x", budgetBand: "unspecified", urgency: "exploring", tags: [] } as never);
  s.take();
  const cost = (x: { r: number; w: number }) => x.r * READ + x.w * WRITE;
  const row: Array<[string, { r: number; w: number }]> = [];
  await visitor(s, "v"); row.push(["Visitor, 2 visits a month", s.take()]);
  await member(s, "free", post); row.push(["Free member, 8 days a month", s.take()]);

  const providers = { sim: simulator(s) };
  const { orderId } = await startCheckout(s, providers, actor("plus"), { sku: "plus_year", provider: "sim", requestId: "request-1" });
  const o = (await ordersOf(s, "plus"))[0]!;
  const sim = (await s.get<SimState>("simPayments", o.ref))!;
  await s.set("simPayments", o.ref, { ...sim, state: { ...sim.state, status: "paid", payments: [{ id: "p1", amount: o.amount, currency: o.currency, status: "captured", refunded: 0, fee: null, at: new Date().toISOString() }] } });
  await syncOrder(s, providers, orderId);
  expect((await plus(s, "plus")).plus).toBe(true);
  row.push(["Buying Plus, once", s.take()]);
  await member(s, "plus", post);
  for (let i = 0; i < 4; i++) { await plus(s, "plus"); await s.set("aiStacks", "plus", { items: [] }); await s.get("aiStacks", "plus"); }
  row.push(["Plus member, 8 days a month", s.take()]);

  console.log(row.map(([n, x]) => `${n.padEnd(30)} ${String(x.r).padStart(4)} reads ${String(x.w).padStart(4)} writes   $${(cost(x) * 1000).toFixed(3)} per 1,000 people`).join("\n"));
  const by = Object.fromEntries(row);
  // A year of a Plus member's database use must stay under 1% of the ₹299 they paid (about $3.40).
  expect(cost(by["Plus member, 8 days a month"]!) * 12 + cost(by["Buying Plus, once"]!)).toBeLessThan(0.034);
  expect(cost(by["Free member, 8 days a month"]!) * 1000).toBeLessThan(0.15);
  expect(cost(by["Visitor, 2 visits a month"]!) * 1000).toBeLessThan(0.02);
});
