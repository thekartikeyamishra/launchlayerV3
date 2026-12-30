import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { churn, contribution, entitlementOf, hasAccess, nextSponsorWindow, refundable, revenue, taxInside, type Order, type Payment } from "@/lib/billing/logic";
import { money, PRODUCTS } from "@/lib/billing/plans";
import { paypal, ProviderError, razorpay, type Provider, type ProviderState } from "@/lib/server/billing/providers";
import { activeSponsors, cancelSubscription, closeAccountBilling, confirmOrder, decideSponsor, entitlement, handleWebhook, listSponsorships, ordersOf, paymentsOf, processEvent, reconcile, refundPayment, requestSponsor, startCheckout, syncOrder } from "@/lib/server/billing/service";
import { MemoryStore } from "@/lib/server/store";
import type { Actor } from "@/lib/server/api";

const DAY = 86_400_000;
const at = (days: number) => new Date(Date.now() + days * DAY).toISOString();
const actor = (uid = "u1"): Actor => ({ uid, name: "Asha", email: "a@b.test", emailVerified: true, role: null, signedInAt: Date.now() });
const finance: Actor = { ...actor("fin"), role: "finance" };

/** A provider whose truth the test controls. */
class Fake implements Provider {
  id = "razorpay" as const; currency = "INR" as const;
  states = new Map<string, ProviderState>(); cancelled: string[] = []; refunds: Array<[string, number, string]> = []; n = 0;
  problem: string | null = null; refundError: ProviderError | null = null; down = false;
  async create(o: Order) { if (this.down) throw new ProviderError("x", 0, true); const ref = `ref_${++this.n}`; this.states.set(ref, { status: "created", periodEnd: null, payments: [], amount: o.amount, currency: o.currency }); return { ref, checkout: { type: "redirect" as const, url: "https://pay.test" } }; }
  async finalize() {}
  async fetch(o: Order) { if (this.down) throw new ProviderError("Provider did not answer.", 0, true); return structuredClone(this.states.get(o.ref)!); }
  async cancel(o: Order) { this.cancelled.push(o.id); }
  async refund(id: string, amount: number, _c: string, key: string) { if (this.refundError) throw this.refundError; this.refunds.push([id, amount, key]); for (const s of this.states.values()) for (const p of s.payments) if (p.id === id) p.refunded += amount; return { id: `rf${this.refunds.length}` }; }
  async verifyWebhook() { return null; }
  async planProblem() { return this.problem; }
  pay(ref: string, over: Partial<ProviderState> = {}, amount?: number) { const s = this.states.get(ref)!; const p = { id: `pay_${ref}_${s.payments.length}`, amount: amount ?? s.amount!, currency: s.currency!, status: "captured" as const, fee: 1000, refunded: 0, at: new Date().toISOString() }; this.states.set(ref, { ...s, status: "active", periodEnd: at(30), payments: [...s.payments, p], ...over }); return p.id; }
}
let store: MemoryStore; let fake: Fake; let all: { razorpay: Provider };
beforeEach(() => { store = new MemoryStore(); fake = new Fake(); all = { razorpay: fake }; });
let req = 0;
const buy = (who = actor(), sku: Order["sku"] = "maker_pro_monthly", extra = {}) => startCheckout(store, all, who, { sku, provider: "razorpay", requestId: `request-${++req}`, ...extra });
const refOf = async (id: string) => (await store.get<Order>("billingOrders", id))!.ref;
async function subscribe(who = actor()) { const { orderId } = await buy(who); fake.pay(await refOf(orderId)); await confirmOrder(store, all, who, orderId); return orderId; }
async function sponsor(who = actor(), slug = "canva") {
  await store.set("listingClaims", `${slug}__${who.uid}`, { status: "verified", toolName: slug, uid: who.uid });
  const s = await requestSponsor(store, who, slug, "Design anything, quickly");
  await decideSponsor(store, { ...actor("ed"), role: "editor" }, s.id, true, "");
  const { orderId } = await buy(who, "sponsor_30d", { sponsorshipId: s.id });
  return { s, orderId, ref: await refOf(orderId) };
}

describe("access", () => {
  it("is never granted by asking: only by the provider reporting an active, paid plan", async () => {
    const { orderId } = await buy();
    expect((await confirmOrder(store, all, actor(), orderId)).status).toBe("created");
    expect((await entitlement(store, "u1")).pro).toBe(false);
    fake.pay(await refOf(orderId));
    await confirmOrder(store, all, actor(), orderId);
    expect((await entitlement(store, "u1")).pro).toBe(true);
  });
  it("follows the paid period, with a short grace for renewals only", () => {
    const o = { sku: "maker_pro_monthly", accessEnded: false } as const;
    expect(hasAccess({ ...o, status: "active", periodEnd: at(-2) })).toBe(true);
    expect(hasAccess({ ...o, status: "past_due", periodEnd: at(-4) })).toBe(false);
    expect(hasAccess({ ...o, status: "cancelled", periodEnd: at(1) })).toBe(true);
    expect(hasAccess({ ...o, status: "cancelled", periodEnd: at(-0.1) })).toBe(false);
    expect(hasAccess({ ...o, status: "active", periodEnd: at(9), accessEnded: true })).toBe(false);
    expect(hasAccess({ ...o, status: "pending", periodEnd: null })).toBe(false);
    expect(hasAccess({ ...o, sku: "sponsor_30d", status: "paid", periodEnd: at(9) })).toBe(false);
  });
  it("refuses other people's orders, unverified emails, wrong prices and missing plans", async () => {
    const { orderId } = await buy();
    await expect(confirmOrder(store, all, actor("thief"), orderId)).rejects.toThrow(/does not exist/);
    await expect(cancelSubscription(store, all, actor("thief"), orderId)).rejects.toThrow(/does not exist/);
    await expect(buy({ ...actor("x"), emailVerified: false })).rejects.toThrow(/Confirm your email/);
    fake.problem = "The Razorpay plan does not match our price";
    await expect(buy(actor("y"))).rejects.toThrow(/cannot be bought/);
    await expect(startCheckout(store, {}, actor("z"), { sku: "maker_pro_monthly", provider: "paypal", requestId: "abcdefgh" })).rejects.toThrow(/not available/);
  });
  it("flags a payment in the wrong amount or currency instead of granting anything", async () => {
    const { orderId, ref } = await sponsor();
    fake.states.set(ref, { status: "paid", periodEnd: null, amount: 100, currency: "INR", payments: [{ id: "p", amount: 100, currency: "INR", status: "captured", fee: 0, refunded: 0, at: at(0) }] });
    const o = await syncOrder(store, all, orderId);
    expect(o.status).toBe("created");
    expect(o.problem).toMatch(/does not match/);
    expect(await activeSponsors(store)).toEqual([]);
  });
});

describe("checkout", () => {
  it("one button press makes one order, however often it is sent", async () => {
    const input = { sku: "maker_pro_monthly", provider: "razorpay", requestId: "same-request" } as const;
    const r = await Promise.allSettled([1, 2, 3].map(() => startCheckout(store, all, actor(), input)));
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(fake.n).toBe(1);
  });
  it("tells the customer they were not charged when the provider is down", async () => {
    fake.down = true;
    await expect(buy()).rejects.toThrow(/not been charged/);
    expect((await ordersOf(store, "u1"))[0]!.status).toBe("failed");
  });
  it("blocks buying the same plan twice", async () => {
    await subscribe();
    await expect(buy()).rejects.toThrow(/already have this plan/);
  });
  it("switches plan at the end of the paid period, then stops the old one", async () => {
    const old = await subscribe();
    const { orderId } = await buy(actor(), "maker_pro_yearly");
    const o = (await store.get<Order>("billingOrders", orderId))!;
    expect(o.startsAt).toBe((await store.get<Order>("billingOrders", old))!.periodEnd);
    expect(fake.cancelled).toEqual([]);
    fake.states.set(o.ref, { ...fake.states.get(o.ref)!, status: "pending" });
    await confirmOrder(store, all, actor(), orderId);
    expect(fake.cancelled).toEqual([old]);
    await syncOrder(store, all, orderId);
    expect(fake.cancelled).toEqual([old]);
    const e = await entitlement(store, "u1");
    expect([e.pro, e.order!.id, e.upcoming!.id]).toEqual([true, old, orderId]);
    await expect(buy(actor(), "maker_pro_monthly")).rejects.toThrow(/plan change booked/);
  });
  it("keeps the old plan if the switch is abandoned", async () => {
    await subscribe();
    const { orderId } = await buy(actor(), "maker_pro_yearly");
    await confirmOrder(store, all, actor(), orderId);
    expect(fake.cancelled).toEqual([]);
  });
});

describe("cancellation", () => {
  it("keeps access until the paid period ends, and is safe to repeat", async () => {
    const id = await subscribe();
    await cancelSubscription(store, all, actor(), id);
    await cancelSubscription(store, all, actor(), id);
    expect(fake.cancelled).toEqual([id]);
    expect((await entitlement(store, "u1")).pro).toBe(true);
    const ref = await refOf(id);
    // PayPal stops reporting a next date after cancelling. The date already paid for must survive.
    fake.states.set(ref, { ...fake.states.get(ref)!, status: "cancelled", periodEnd: null });
    await syncOrder(store, all, id);
    expect((await entitlement(store, "u1")).pro).toBe(true);
  });
  it("cancels everything before an account is deleted", async () => {
    const id = await subscribe();
    await closeAccountBilling(store, all, actor());
    expect(fake.cancelled).toEqual([id]);
  });
});

describe("refunds", () => {
  it("allows partial refunds up to the amount paid, and no further", async () => {
    await subscribe();
    const [p] = await paymentsOf(store, "u1");
    const go = (amount: number, endAccess = false) => refundPayment(store, all, finance, { paymentId: p!.id, amount, reason: "Customer asked", endAccess });
    expect((await go(20000)).refunded).toBe(20000);
    await expect(go(30000)).rejects.toThrow(/At most ₹299/);
    await expect(go(50)).rejects.toThrow(/at least/);
    await expect(go(100.5)).rejects.toThrow();
    expect((await go(29900, true)).refunded).toBe(49900);
    expect((await entitlement(store, "u1")).pro).toBe(false);
    expect(new Set(fake.refunds.map((r) => r[2])).size).toBe(2);
  });
  it("two people refunding at once cannot pay out twice", async () => {
    await subscribe();
    const [p] = await paymentsOf(store, "u1");
    const r = await Promise.allSettled([1, 2, 3].map(() => refundPayment(store, all, finance, { paymentId: p!.id, amount: 49900, reason: "Customer asked", endAccess: false })));
    expect(r.filter((x) => x.status === "fulfilled")).toHaveLength(1);
    expect(fake.refunds).toHaveLength(1);
  });
  it("holds the money when the provider's answer is lost, and settles once it is known", async () => {
    const id = await subscribe();
    const [p] = await paymentsOf(store, "u1");
    fake.refundError = new ProviderError("Razorpay did not answer.", 0, true);
    await expect(refundPayment(store, all, finance, { paymentId: p!.id, amount: 10000, reason: "Customer asked", endAccess: false })).rejects.toThrow(/may still have gone through/);
    fake.refundError = null;
    await expect(refundPayment(store, all, finance, { paymentId: p!.id, amount: 10000, reason: "Customer asked", endAccess: false })).rejects.toThrow(/still being confirmed/);
    fake.states.get(await refOf(id))!.payments[0]!.refunded = 10000;
    await syncOrder(store, all, id);
    expect((await paymentsOf(store, "u1"))[0]).toMatchObject({ refunded: 10000, refundPending: 0 });
  });
  it("releases the hold when the provider clearly refuses", async () => {
    await subscribe();
    const [p] = await paymentsOf(store, "u1");
    fake.refundError = new ProviderError("Refused (400).", 400, false);
    await expect(refundPayment(store, all, finance, { paymentId: p!.id, amount: 10000, reason: "Customer asked", endAccess: false })).rejects.toThrow(/refused/i);
    expect(refundable((await paymentsOf(store, "u1"))[0]!)).toBe(49900);
  });
});

describe("webhooks", () => {
  const ev = (id: string, ref: string, type = "x") => ({ id, type, refs: [ref] });
  it("processes an event once, ignores repeats, and out-of-order events change nothing", async () => {
    const { orderId } = await buy();
    const ref = await refOf(orderId);
    fake.pay(ref);
    expect((await processEvent(store, all, "razorpay", ev("e1", ref))).result).toBe("done");
    expect((await processEvent(store, all, "razorpay", ev("e1", ref))).result).toBe("duplicate");
    await processEvent(store, all, "razorpay", ev("e0", ref, "subscription.cancelled (old)"));
    expect((await entitlement(store, "u1")).pro).toBe(true);
    expect(await paymentsOf(store, "u1")).toHaveLength(1);
  });
  it("asks for a retry when something fails, then succeeds on that retry", async () => {
    const { orderId } = await buy();
    const ref = await refOf(orderId);
    fake.pay(ref);
    fake.down = true;
    expect(await processEvent(store, all, "razorpay", ev("e2", ref))).toEqual({ status: 500, result: "failed" });
    fake.down = false;
    expect(await processEvent(store, all, "razorpay", ev("e2", ref))).toEqual({ status: 200, result: "done" });
  });
  it("accepts unknown orders without retry loops, and records disputes", async () => {
    expect(await processEvent(store, all, "razorpay", ev("e3", "nope"))).toEqual({ status: 200, result: "ignored" });
    await subscribe();
    const [p] = await paymentsOf(store, "u1");
    const d = (id: string, open: boolean, won: boolean) => processEvent(store, all, "razorpay", { id, type: "dispute", refs: [], dispute: { paymentId: p!.providerPaymentId, open, won } });
    await d("d1", true, false);
    expect((await paymentsOf(store, "u1"))[0]!.status).toBe("disputed");
    await expect(refundPayment(store, all, finance, { paymentId: p!.id, amount: 100, reason: "Customer asked", endAccess: false })).rejects.toThrow();
    await d("d2", false, true);
    expect((await paymentsOf(store, "u1"))[0]!.status).toBe("captured");
  });
  it("gives each payment one receipt number, even when synced in parallel", async () => {
    const id = await subscribe();
    await Promise.all([1, 2, 3, 4].map(() => syncOrder(store, all, id)));
    fake.pay(await refOf(id));
    await syncOrder(store, all, id);
    expect(new Set((await paymentsOf(store, "u1")).map((p) => p.receipt)).size).toBe(2);
    expect((await paymentsOf(store, "u1")).every((p) => /^LL-\d{4}-\d{6}$/.test(p.receipt))).toBe(true);
  });
});

describe("daily check", () => {
  it("finds payments whose webhook never arrived and closes abandoned checkouts", async () => {
    const { orderId } = await buy();
    fake.pay(await refOf(orderId));
    const { orderId: left } = await buy(actor("u2"));
    await store.tx<Order>("billingOrders", left, (o) => ({ ...o!, createdAt: at(-8) }));
    const r = await reconcile(store, all);
    expect(r.changed).toHaveLength(1);
    expect((await entitlement(store, "u1")).pro).toBe(true);
    expect((await ordersOf(store, "u2"))[0]!.status).toBe("expired");
  });
  it("reports provider failures without stopping", async () => {
    await buy();
    fake.down = true;
    expect((await reconcile(store, all)).failed).toHaveLength(1);
  });
});

describe("sponsored placements", () => {
  it("needs a verified maker, an editor's approval, then payment", async () => {
    await expect(requestSponsor(store, actor(), "canva", "x")).rejects.toThrow(/Verify that you make/);
    await store.set("listingClaims", "canva__u1", { status: "verified", toolName: "Canva" });
    const s = await requestSponsor(store, actor(), "canva", "Design anything, quickly");
    await expect(buy(actor(), "sponsor_30d", { sponsorshipId: s.id })).rejects.toThrow(/editor needs to approve/);
    await expect(buy(actor("other"), "sponsor_30d", { sponsorshipId: s.id })).rejects.toThrow(/Request a placement/);
  });
  it("runs for 30 days from payment, and ends when fully refunded", async () => {
    const { orderId, ref } = await sponsor();
    fake.pay(ref, { status: "paid", periodEnd: null });
    await syncOrder(store, all, orderId);
    await syncOrder(store, all, orderId);
    expect(await activeSponsors(store)).toHaveLength(1);
    const [p] = await paymentsOf(store, "u1");
    await refundPayment(store, all, finance, { paymentId: p!.id, amount: p!.amount, reason: "Not delivered", endAccess: false });
    expect(await activeSponsors(store)).toHaveLength(0);
  });
  it("queues the fourth booking behind the first to end", async () => {
    const made = [];
    for (const u of ["a", "b", "c", "d"]) made.push(await sponsor(actor(u), `tool-${u}`));
    for (const m of made) fake.pay(m.ref, { status: "paid", periodEnd: null });
    await Promise.all(made.map((m) => syncOrder(store, all, m.orderId)));
    expect(await activeSponsors(store)).toHaveLength(3);
    const starts = (await listSponsorships(store)).map((s) => s.startsAt!).sort();
    expect(Date.parse(starts[3]!) - Date.parse(starts[0]!)).toBeGreaterThan(29 * DAY);
  });
  it("finds windows without overbooking", () => {
    const b = [0, 1, 2].map((d) => ({ startsAt: at(d - 10), endsAt: at(d + 20) }));
    expect(Date.parse(nextSponsorWindow(b).startsAt)).toBe(Date.parse(b[0]!.endsAt));
  });
});

describe("figures", () => {
  const o = (over: Partial<Order>): Order => ({ id: "o", uid: "u", email: "", sku: "maker_pro_monthly", provider: "razorpay", currency: "INR", amount: 49900, ref: "r", status: "active", periodEnd: at(10), startsAt: null, cancelAtPeriodEnd: false, accessEnded: false, replaces: null, sponsorshipId: null, problem: "", createdAt: at(-60), updatedAt: at(0), ...over });
  const p = (over: Partial<Payment>): Payment => ({ id: "p", orderId: "o", uid: "u", provider: "razorpay", providerPaymentId: "x", sku: "maker_pro_monthly", currency: "INR", amount: 49900, fee: 1178, status: "captured", refunded: 0, refundPending: 0, refunds: [], receipt: "", at: at(-1), ...over });
  it("counts yearly plans as a twelfth and leaves out plans that will not renew", () => {
    const [inr] = revenue([o({}), o({ id: "2", sku: "maker_pro_yearly", amount: 499000 }), o({ id: "3", cancelAtPeriodEnd: true }), o({ id: "4", status: "created", periodEnd: null })], [p({}), p({ id: "b", refunded: 10000 }), p({ id: "c", status: "failed" }), p({ id: "d", fee: null })], at(-30), at(1));
    expect(inr).toMatchObject({ subscribers: 2, mrr: 49900 + 41583, gross: 149700, refunded: 10000, net: 139700, failed: 1, feesUnknown: 1, payments: 3 });
  });
  it("does not count a plan switch as churn", () => {
    const old = o({ id: "old", status: "cancelled", periodEnd: at(-5) });
    expect(churn([old], at(-30), at(0))).toMatchObject({ lost: 1, atStart: 1, rate: 1 });
    expect(churn([old, o({ id: "new", replaces: "old", createdAt: at(-6) })], at(-30), at(0)).lost).toBe(0);
    expect(churn([], at(-30), at(0)).rate).toBeNull();
  });
  it("shows no margin until real costs are entered", () => {
    const c = { hosting: 100000, database: 0, services: 0, marketing: 50000, support: 0, other: 0, ads: 20000, newCustomers: 5 };
    expect(contribution({ net: 1, fees: 0 }, { net: 0, fees: 0 }, null, null)).toBeNull();
    expect(contribution({ net: 1, fees: 0 }, { net: 900, fees: 0 }, null, c)).toBeNull();
    expect(contribution({ net: 500000, fees: 10000 }, { net: 900, fees: 100 }, 90, c)).toEqual({ income: 601000, costs: 169000, result: 432000, margin: 432000 / 601000, cac: 10000 });
  });
  it("formats money and splits inclusive tax without losing a paisa", () => {
    expect(money(499000, "INR")).toBe("₹4,990");
    expect(money(950, "USD")).toBe("$9.50");
    expect(taxInside(49900, 18)).toEqual({ net: 42288, tax: 7612 });
    expect(entitlementOf([]).pro).toBe(false);
  });
});

describe("Razorpay adapter", () => {
  const env = { RAZORPAY_KEY_ID: "rzp_test_k", RAZORPAY_KEY_SECRET: "s", RAZORPAY_WEBHOOK_SECRET: "hook", RAZORPAY_PLAN_MONTHLY: "plan_M", RAZORPAY_PLAN_YEARLY: "plan_Y" };
  const order = { id: "ord_1", sku: "maker_pro_monthly", ref: "sub_1", amount: 49900, currency: "INR", startsAt: null, status: "active", createdAt: at(-1) } as Order;
  const mock = (routes: Record<string, unknown>) => vi.fn(async (url: string) => { const k = Object.keys(routes).find((r) => url.replace("https://api.razorpay.com/v1/", "").startsWith(r)); return k ? Response.json(routes[k]) : new Response("{}", { status: 404 }); });
  it("is off unless all three secrets exist", () => { expect(razorpay({ ...env, RAZORPAY_WEBHOOK_SECRET: "" })).toBeNull(); });
  it("reads a subscription and its payments", async () => {
    const f = mock({ "subscriptions/sub_1": { status: "active", current_end: 1900000000, plan_id: "plan_M" }, invoices: { items: [{ payment_id: "pay_1" }, { payment_id: null }] }, "payments/pay_1": { id: "pay_1", status: "captured", amount: 49900, currency: "INR", fee: 1178, tax: 180, amount_refunded: 0, created_at: 1700000000 } });
    const s = await razorpay(env, f as unknown as typeof fetch)!.fetch(order);
    expect(s).toMatchObject({ status: "active", periodEnd: "2030-03-17T17:46:40.000Z", planId: "plan_M", payments: [{ id: "pay_1", amount: 49900, fee: 1178, status: "captured" }] });
  });
  it("sends a repeat-safe refund and an end-of-cycle cancellation", async () => {
    const f = mock({ "payments/pay_1/refund": { id: "rfnd_1" }, "subscriptions/sub_1/cancel": { id: "sub_1" } });
    const r = razorpay(env, f as unknown as typeof fetch)!;
    await r.refund("pay_1", 500, "INR", "rf-key-123456");
    await r.cancel(order);
    const calls = f.mock.calls as unknown as Array<[string, RequestInit]>;
    expect((calls[0]![1].headers as Record<string, string>)["X-Refund-Idempotency"]).toBe("rf-key-123456");
    expect(JSON.parse(calls[1]![1].body as string)).toEqual({ cancel_at_cycle_end: 1 });
  });
  it("checks webhook signatures against the exact body", async () => {
    const r = razorpay(env, mock({}) as unknown as typeof fetch)!;
    const raw = '{"event":"subscription.charged","payload":{"subscription":{"entity":{"id":"sub_1"}},"payment":{"entity":{"id":"pay_1","order_id":"order_1"}}}}';
    const sig = createHmac("sha256", "hook").update(raw).digest("hex");
    const h = (s: string) => new Headers({ "x-razorpay-signature": s, "x-razorpay-event-id": "ev_1" });
    expect(await r.verifyWebhook(raw, h(sig))).toEqual({ id: "ev_1", type: "subscription.charged", refs: ["sub_1", "order_1"] });
    expect(await r.verifyWebhook(`${raw} `, h(sig))).toBeNull();
    expect(await r.verifyWebhook(raw, h("0".repeat(64)))).toBeNull();
    expect(await r.verifyWebhook(raw, new Headers())).toBeNull();
    expect(await handleWebhook(store, { razorpay: r }, "razorpay", raw, h("bad"))).toEqual({ status: 400, result: "invalid signature" });
  });
  it("notices when the provider's plan price differs from ours", async () => {
    const plan = (amount: number, period = "monthly") => razorpay(env, mock({ plans: { period, interval: 1, item: { amount, currency: "INR" } } }) as unknown as typeof fetch)!.planProblem("maker_pro_monthly");
    expect(await plan(PRODUCTS.maker_pro_monthly.price.INR)).toBeNull();
    expect(await plan(100)).toMatch(/does not match/);
    expect(await plan(49900, "yearly")).toMatch(/does not match/);
  });
});

describe("PayPal adapter", () => {
  const env = { PAYPAL_CLIENT_ID: "c", PAYPAL_CLIENT_SECRET: "s", PAYPAL_WEBHOOK_ID: "wh", PAYPAL_PLAN_MONTHLY: "P-1", PAYPAL_PLAN_YEARLY: "P-2" };
  const order = { id: "ord_1", sku: "sponsor_30d", ref: "PO1", amount: 4900, currency: "USD", startsAt: null, status: "created", createdAt: at(-1) } as Order;
  const mock = (routes: Array<[string, unknown]>) => vi.fn(async (url: string, init?: RequestInit) => { void init; if (url.endsWith("/oauth2/token")) return Response.json({ access_token: "t", expires_in: 3600 }); const r = routes.find(([k]) => url.replace("https://api-m.sandbox.paypal.com", "").startsWith(k)); return r ? Response.json(r[1]) : new Response("{}", { status: 404 }); });
  it("uses the sandbox unless told otherwise, and only redirects to PayPal", async () => {
    const good = paypal(env, mock([["/v2/checkout/orders", { id: "PO1", links: [{ rel: "approve", href: "https://www.sandbox.paypal.com/checkoutnow?token=PO1" }] }]]) as unknown as typeof fetch)!;
    expect(await good.create(order)).toEqual({ ref: "PO1", checkout: { type: "redirect", url: "https://www.sandbox.paypal.com/checkoutnow?token=PO1" } });
    for (const href of ["https://evil.test/paypal.com/", "https://paypal.com.evil.test/x", "javascript:alert(1)"]) {
      const bad = paypal(env, mock([["/v2/checkout/orders", { id: "PO1", links: [{ rel: "approve", href }] }]]) as unknown as typeof fetch)!;
      await expect(bad.create(order)).rejects.toThrow(/payment page/);
    }
  });
  it("captures only after approval, with a repeat-safe key", async () => {
    const f = mock([["/v2/checkout/orders/PO1", { status: "APPROVED" }]]);
    await paypal(env, f as unknown as typeof fetch)!.finalize(order);
    const cap = f.mock.calls.find(([u]) => u.endsWith("/capture"))!;
    expect((cap[1]!.headers as Record<string, string>)["PayPal-Request-Id"]).toBe("cap-ord_1");
    const g = mock([["/v2/checkout/orders/PO1", { status: "CREATED" }]]);
    await paypal(env, g as unknown as typeof fetch)!.finalize(order);
    expect(g.mock.calls.some(([u]) => u.endsWith("/capture"))).toBe(false);
  });
  it("reads captures, fees and refunds in cents", async () => {
    const f = mock([["/v2/checkout/orders/PO1", { purchase_units: [{ amount: { value: "49.00", currency_code: "USD" }, payments: { captures: [{ id: "C1", status: "PARTIALLY_REFUNDED", amount: { value: "49.00", currency_code: "USD" }, create_time: "2026-12-01T00:00:00Z", seller_receivable_breakdown: { paypal_fee: { value: "2.46" } } }], refunds: [{ status: "COMPLETED", amount: { value: "10.10" } }] } }] }]]);
    expect(await paypal(env, f as unknown as typeof fetch)!.fetch(order)).toMatchObject({ status: "paid", amount: 4900, currency: "USD", payments: [{ id: "C1", amount: 4900, fee: 246, refunded: 1010, status: "captured" }] });
  });
  it("asks PayPal to confirm every webhook", async () => {
    const raw = JSON.stringify({ id: "WH1", event_type: "PAYMENT.SALE.COMPLETED", resource: { id: "S1", billing_agreement_id: "I-1" } });
    const h = new Headers({ "paypal-transmission-id": "1", "paypal-transmission-sig": "x", "paypal-transmission-time": new Date().toISOString(), "paypal-auth-algo": "a", "paypal-cert-url": "https://api.paypal.com/cert" });
    const say = (v: string) => paypal(env, mock([["/v1/notifications/verify-webhook-signature", { verification_status: v }]]) as unknown as typeof fetch)!;
    expect(await say("SUCCESS").verifyWebhook(raw, h)).toMatchObject({ id: "WH1", refs: ["S1", "I-1"] });
    expect(await say("FAILURE").verifyWebhook(raw, h)).toBeNull();
    expect(await say("SUCCESS").verifyWebhook(raw, new Headers())).toBeNull();
  });
});
