// File: src/lib/server/billing/service.ts
// Purpose: Billing use cases. One rule keeps this safe: a browser or webhook can only say "look
// again". Access is granted from what the provider's API reports, never from the message itself.
// So late, repeated, reordered or forged messages cannot create or extend anything.

import "server-only";
import { createHash } from "node:crypto";
import { entitlementOf, nextSponsorWindow, plusOf, refundable, type Entitlement, type Order, type Payment } from "@/lib/billing/logic";
import { money, PRODUCTS, type ProviderId, type Sku } from "@/lib/billing/plans";
import { UnverifiedError, UserError, type Actor } from "../api";
import { audit } from "../audit";
import type { Store } from "../store";
import { needProvider, ProviderError, type Checkout, type Provider, type WebhookEvent } from "./providers";

export type Providers = Partial<Record<ProviderId, Provider>>;
const O = "billingOrders";
const P = "billingPayments";
const E = "billingEvents";
const S = "sponsorships";

export interface Sponsorship {
  id: string; uid: string; slug: string; toolName: string; blurb: string;
  status: "requested" | "approved" | "rejected" | "paid" | "refunded" | "withdrawn";
  note: string; orderId: string | null; startsAt: string | null; endsAt: string | null; createdAt: string; updatedAt: string;
}
export interface EventLog { id: string; provider: ProviderId; type: string; status: "working" | "done" | "failed" | "ignored"; at: string; doneAt: string | null; note: string; tries: number }

const now = () => new Date().toISOString();
const short = (s: string) => createHash("sha256").update(s).digest("hex").slice(0, 20);
const isSub = (sku: Sku) => PRODUCTS[sku].kind === "subscription";

export const ordersOf = (store: Store, uid: string) => store.list<Order>(O, { where: ["uid", uid], orderBy: "createdAt" });
export const paymentsOf = (store: Store, uid: string) => store.list<Payment>(P, { where: ["uid", uid], orderBy: "at" });
export const entitlement = async (store: Store, uid: string): Promise<Entitlement> => entitlementOf(await ordersOf(store, uid));

export const plus = async (store: Store, uid: string) => plusOf(await ordersOf(store, uid));

async function getOrder(store: Store, id: string, uid?: string): Promise<Order> {
  const o = await store.get<Order>(O, id);
  if (!o || (uid && o.uid !== uid)) throw new UserError("That order does not exist.", 404);
  return o;
}

export interface CheckoutInput { sku: Sku; provider: ProviderId; requestId: string; sponsorshipId?: string }

export async function startCheckout(store: Store, all: Providers, actor: Actor, input: CheckoutInput): Promise<{ orderId: string; checkout: Checkout }> {
  if (!actor.emailVerified) throw new UnverifiedError();
  const provider = needProvider(all, input.provider);
  const product = PRODUCTS[input.sku];
  const mine = await ordersOf(store, actor.uid);
  let startsAt: string | null = null;
  let replaces: string | null = null;

  if (isSub(input.sku)) {
    const e = entitlementOf(mine);
    if (e.upcoming) throw new UserError("You already have a plan change booked. Cancel it first if you want a different one.", 409);
    if (e.order) {
      if (e.order.sku === input.sku && !e.order.cancelAtPeriodEnd && e.order.status !== "cancelled") throw new UserError("You already have this plan.", 409);
      // Changing plan never charges twice for the same days: the new one starts when the old one ends.
      if (Date.parse(e.until!) > Date.now() + 3_600_000) startsAt = e.until;
      replaces = e.order.id;
    }
    const problem = await provider.planProblem(input.sku);
    if (problem) {
      console.error(JSON.stringify({ level: "error", message: `Checkout blocked: ${problem}` }));
      throw new UserError("This plan cannot be bought right now. We have been told. Please try again later.", 503);
    }
  } else if (!product.days) {
    const s = input.sponsorshipId ? await store.get<Sponsorship>(S, input.sponsorshipId) : null;
    if (!s || s.uid !== actor.uid) throw new UserError("Request a placement first.", 409);
    if (s.status !== "approved") throw new UserError(s.status === "paid" ? "This placement is already paid for." : "An editor needs to approve this placement before you pay.", 409);
  }

  // Each attempt opens an order at the payment company, so a stuck script must not open thousands.
  if (mine.filter((o) => o.createdAt > new Date(Date.now() - 86_400_000).toISOString() && !["active", "paid"].includes(o.status)).length >= 10) throw new UserError("You have started many checkouts today. Please contact support so we can help you pay.", 429);

  // The same button press (or a network retry) always maps to the same order.
  const id = `ord_${short(`${actor.uid}|${input.requestId}`)}`;
  const at = now();
  const fresh: Order = {
    id, uid: actor.uid, email: actor.email, sku: input.sku, provider: provider.id, currency: provider.currency, amount: product.price[provider.currency], ref: "", status: "created",
    periodEnd: null, startsAt, cancelAtPeriodEnd: false, accessEnded: false, replaces, sponsorshipId: input.sponsorshipId ?? null, problem: "", createdAt: at, updatedAt: at,
  };
  if (!(await store.tx<Order>(O, id, (c) => (c ? null : fresh)))) throw new UserError("That checkout already started. Refresh the page and try again.", 409);
  try {
    const r = await provider.create(fresh);
    await store.set<Order>(O, id, { ...fresh, ref: r.ref });
    return { orderId: id, checkout: r.checkout };
  } catch (e) {
    await store.set<Order>(O, id, { ...fresh, status: "failed", problem: e instanceof Error ? e.message : "Unknown" });
    if (e instanceof ProviderError) throw new UserError("The payment page could not be opened. You have not been charged. Please try again.", 502);
    throw e;
  }
}

async function nextReceipt(store: Store): Promise<string> {
  const year = new Date().getUTCFullYear();
  const c = await store.tx<{ n: number }>("counters", `receipts-${year}`, (x) => ({ n: (x?.n ?? 0) + 1 }));
  return `LL-${year}-${String(c!.n).padStart(6, "0")}`;
}

/** Brings one order in line with the provider. Safe to call any number of times, from anywhere. */
export async function syncOrder(store: Store, all: Providers, orderId: string): Promise<Order> {
  let o = await getOrder(store, orderId);
  const provider = all[o.provider];
  if (!provider || !o.ref) return o;
  await provider.finalize(o);
  const s = await provider.fetch(o);
  const env = o.provider === "sim" ? undefined : process.env[`${o.provider.toUpperCase()}_PLAN_${o.sku === "maker_pro_yearly" ? "YEARLY" : "MONTHLY"}`];
  const wrong =
    (s.amount !== undefined && (s.amount !== o.amount || s.currency !== o.currency)) ||
    (s.planId !== undefined && env !== undefined && s.planId !== env && o.createdAt > new Date(Date.now() - 86_400_000).toISOString()) ||
    s.payments.some((p) => p.currency !== o.currency || (!isSub(o.sku) && p.status === "captured" && p.amount !== o.amount));

  for (const p of s.payments) {
    const id = `${o.provider}_${p.id}`;
    const doc: Payment = { id, orderId: o.id, uid: o.uid, provider: o.provider, providerPaymentId: p.id, sku: o.sku, currency: o.currency, amount: p.amount, fee: p.fee, status: p.status, refunded: p.refunded, refundPending: 0, refunds: [], receipt: "", at: p.at };
    const saved = await store.tx<Payment>(P, id, (c) => {
      if (!c) return doc;
      const refunded = Math.max(c.refunded, p.refunded);
      // A pending refund is settled once the provider's own total has moved by that much.
      const settled = Math.max(0, p.refunded - c.refunded);
      return { ...c, status: c.status === "disputed" ? "disputed" : p.status, fee: p.fee ?? c.fee, refunded, refundPending: Math.max(0, c.refundPending - settled) };
    });
    if (saved && saved.status !== "failed" && !saved.receipt) {
      const receipt = await nextReceipt(store);
      await store.tx<Payment>(P, id, (c) => (c && !c.receipt ? { ...c, receipt } : null));
    }
  }

  // A year of Plus starts when it is paid for, or when the current year ends, so buying early loses nothing.
  let passEnd: string | null = null;
  const days = PRODUCTS[o.sku].days;
  if (days && !o.periodEnd && s.status === "paid") {
    const others = (await ordersOf(store, o.uid)).filter((x) => x.id !== o.id && x.sku === o.sku && x.status === "paid" && !x.accessEnded && x.periodEnd).map((x) => Date.parse(x.periodEnd!));
    passEnd = new Date(Math.max(Date.now(), ...others) + days * 86_400_000).toISOString();
  }

  const captured = s.payments.filter((p) => p.status === "captured");
  const allRefunded = captured.length > 0 && captured.every((p) => p.refunded >= p.amount);
  const next = await store.tx<Order>(O, o.id, (c) => {
    if (!c) return null;
    if (wrong) return { ...c, problem: "The amount, currency or plan at the provider does not match this order. Access was not granted.", updatedAt: now() };
    let status = s.status;
    if (!isSub(c.sku) && allRefunded) status = "refunded";
    // An abandoned checkout stays closed unless money really arrived.
    if (c.status === "expired" && status === "created") status = "expired";
    return { ...c, status, periodEnd: s.periodEnd ?? c.periodEnd ?? (status === "paid" ? passEnd : null), problem: "", updatedAt: now() };
  });
  if (!next || wrong) return next ?? o;
  o = next;

  if (o.replaces && (o.status === "active" || o.status === "pending")) await retire(store, all, o.replaces);
  if (o.sponsorshipId && o.status === "paid") await activateSponsor(store, o);
  if (o.sponsorshipId && o.status === "refunded") await store.tx<Sponsorship>(S, o.sponsorshipId, (c) => (c?.status === "paid" ? { ...c, status: "refunded", endsAt: now() < (c.endsAt ?? "") ? now() : c.endsAt, updatedAt: now() } : null));
  return o;
}

/** Stops the old subscription once its replacement is confirmed. A failure is picked up by the daily check. */
async function retire(store: Store, all: Providers, oldId: string): Promise<void> {
  const old = await store.get<Order>(O, oldId);
  if (!old || old.cancelAtPeriodEnd || !["active", "past_due"].includes(old.status)) return;
  await needProvider(all, old.provider).cancel(old);
  await store.tx<Order>(O, oldId, (c) => (c ? { ...c, cancelAtPeriodEnd: true, updatedAt: now() } : null));
}

async function activateSponsor(store: Store, o: Order): Promise<void> {
  // Bookings change under one lock, so two payments at once cannot take the same slot.
  await store.tx<{ list: Array<{ id: string; startsAt: string; endsAt: string }> }>("counters", "sponsor-calendar", (c) => {
    const list = (c?.list ?? []).filter((b) => b.endsAt > new Date(Date.now() - 86_400_000).toISOString());
    if (list.some((b) => b.id === o.sponsorshipId)) return null;
    return { list: [...list, { id: o.sponsorshipId!, ...nextSponsorWindow(list) }] };
  });
  const slot = (await store.get<{ list: Array<{ id: string; startsAt: string; endsAt: string }> }>("counters", "sponsor-calendar"))?.list.find((b) => b.id === o.sponsorshipId);
  if (slot) await store.tx<Sponsorship>(S, o.sponsorshipId!, (c) => (c && c.status === "approved" ? { ...c, status: "paid", orderId: o.id, startsAt: slot.startsAt, endsAt: slot.endsAt, updatedAt: now() } : null));
}

export async function confirmOrder(store: Store, all: Providers, actor: Actor, id: string): Promise<Order> {
  await getOrder(store, id, actor.uid);
  return syncOrder(store, all, id);
}

export async function cancelSubscription(store: Store, all: Providers, actor: Actor, id: string): Promise<Order> {
  const o = await syncOrder(store, all, (await getOrder(store, id, actor.uid)).id);
  if (!isSub(o.sku)) throw new UserError("This is not a subscription.");
  if (o.cancelAtPeriodEnd || o.status === "cancelled") return o;
  if (!["active", "past_due", "pending"].includes(o.status)) throw new UserError("There is nothing to cancel.", 409);
  await needProvider(all, o.provider).cancel(o);
  const next = await store.tx<Order>(O, id, (c) => (c ? { ...c, cancelAtPeriodEnd: true, status: c.status === "pending" ? "cancelled" : c.status, updatedAt: now() } : null));
  await audit(store, actor, "subscription.cancelled", id, o.sku);
  return next!;
}

export async function refundPayment(store: Store, all: Providers, actor: Actor, input: { paymentId: string; amount: number; reason: string; endAccess: boolean }): Promise<Payment> {
  const { amount } = input;
  if (!Number.isInteger(amount) || amount < 100) throw new UserError("Enter an amount of at least 1.");
  if (input.reason.trim().length < 5) throw new UserError("Give a reason (at least 5 characters).");
  let problem = "";
  // Reserve first, so two people refunding at once cannot return more than was paid.
  const held = await store.tx<Payment>(P, input.paymentId, (p) => {
    problem = !p ? "That payment does not exist." : p.refundPending > 0 ? "A refund on this payment is still being confirmed. Check with the provider before trying again." : amount > refundable(p) ? `At most ${money(refundable(p), p.currency)} can be refunded.` : "";
    return problem || !p ? null : { ...p, refundPending: amount };
  });
  if (!held) throw new UserError(problem, 409);
  const key = `rf-${short(`${held.id}|${held.refunded}|${amount}`)}`;
  let providerRefundId: string;
  try {
    providerRefundId = (await needProvider(all, held.provider).refund(held.providerPaymentId, amount, held.currency, key)).id;
  } catch (e) {
    // Only release the hold when the provider clearly said no.
    if (e instanceof ProviderError && e.unknown) {
      await audit(store, actor, "refund.unconfirmed", held.id, `${money(amount, held.currency)}: ${e.message}`);
      throw new UserError("The provider did not confirm the refund. It may still have gone through, so it is on hold. Check the provider's dashboard, then use “Check with provider”.", 502);
    }
    await store.tx<Payment>(P, held.id, (p) => (p ? { ...p, refundPending: 0 } : null));
    throw new UserError(`Refund refused. ${e instanceof Error ? e.message : ""}`, 502);
  }
  const done = await store.tx<Payment>(P, held.id, (p) => (p ? { ...p, refunded: Math.min(p.amount, Math.max(p.refunded, held.refunded + amount)), refundPending: 0, refunds: [...p.refunds, { at: now(), amount, reason: input.reason.trim().slice(0, 300), by: actor.name, providerRefundId }] } : null));
  await audit(store, actor, "refund.sent", held.id, `${money(amount, held.currency)}: ${input.reason}`);
  if (input.endAccess && (isSub(held.sku) || PRODUCTS[held.sku].days)) {
    const o = await store.get<Order>(O, held.orderId);
    if (o && isSub(o.sku) && ["active", "past_due"].includes(o.status) && !o.cancelAtPeriodEnd) await needProvider(all, o.provider).cancel(o).catch(() => undefined);
    await store.tx<Order>(O, held.orderId, (c) => (c ? { ...c, accessEnded: true, cancelAtPeriodEnd: true, updatedAt: now() } : null));
  } else {
    await syncOrder(store, all, held.orderId).catch(() => undefined);
  }
  return done!;
}

/** Returns the HTTP status to send. 5xx asks the provider to try again later. */
export async function handleWebhook(store: Store, all: Providers, id: ProviderId, raw: string, headers: Headers): Promise<{ status: number; result: string }> {
  const provider = all[id];
  if (!provider) return { status: 503, result: "not configured" };
  let e: WebhookEvent | null;
  try { e = await provider.verifyWebhook(raw, headers); } catch (x) { return x instanceof ProviderError ? { status: 503, result: "could not verify" } : { status: 400, result: "invalid" }; }
  if (!e) return { status: 400, result: "invalid signature" };
  return processEvent(store, all, id, e);
}

export async function processEvent(store: Store, all: Providers, id: ProviderId, e: WebhookEvent): Promise<{ status: number; result: string }> {
  const key = `${id}_${short(e.id)}`;
  const claimed = await store.tx<EventLog>(E, key, (c) => {
    if (c && (c.status === "done" || c.status === "ignored")) return null;
    // Another copy is being handled right now. After two minutes, assume that one died.
    if (c?.status === "working" && Date.now() - Date.parse(c.at) < 120_000) return null;
    return { id: key, provider: id, type: e.type, status: "working", at: now(), doneAt: null, note: "", tries: (c?.tries ?? 0) + 1 };
  });
  if (!claimed) return { status: 200, result: "duplicate" };
  const finish = (status: EventLog["status"], note: string) => store.set<EventLog>(E, key, { ...claimed, status, note, doneAt: now() });
  try {
    if (e.dispute) {
      const d = e.dispute;
      const p = await store.tx<Payment>(P, `${id}_${d.paymentId}`, (c) => (c ? { ...c, status: d.open || !d.won ? "disputed" : "captured" } : null));
      await finish("done", p ? `Dispute ${d.open ? "opened" : d.won ? "won" : "lost"}` : "Dispute on an unknown payment");
      return { status: 200, result: "done" };
    }
    let found: Order | undefined;
    for (const ref of e.refs) found ??= (await store.list<Order>(O, { where: ["ref", ref], limit: 1 }))[0];
    if (!found) { await finish("ignored", "No matching order"); return { status: 200, result: "ignored" }; }
    const o = await syncOrder(store, all, found.id);
    await finish("done", `${o.id}: ${o.status}`);
    return { status: 200, result: "done" };
  } catch (x) {
    await finish("failed", x instanceof Error ? x.message.slice(0, 200) : "Unknown");
    return { status: 500, result: "failed" };
  }
}

/** Daily safety net for missed webhooks. Also closes abandoned checkouts. */
export async function reconcile(store: Store, all: Providers, limit = 60, budgetMs = 40_000): Promise<{ checked: number; waiting: number; changed: string[]; failed: string[] }> {
  const t = Date.now();
  // Asked for by status, so finished orders from years ago are never read, and none is out of reach.
  const orders = (await Promise.all((["created", "pending", "past_due", "active", "paid"] as const).map((status) => store.list<Order>(O, { where: ["status", status] })))).flat();
  const age = (iso: string) => (t - Date.parse(iso)) / 86_400_000;
  const due = orders.filter((o) => o.ref && (
    (o.status === "created" && age(o.createdAt) < 7) || o.status === "pending" || o.status === "past_due" || Boolean(o.problem) ||
    (o.status === "active" && (age(o.updatedAt) > 1 || (o.periodEnd !== null && Date.parse(o.periodEnd) < t + 86_400_000))) ||
    (o.status === "paid" && age(o.createdAt) < 60 && age(o.updatedAt) > 7)))
    // Trouble first, then whoever has waited longest. Newest first would never reach the oldest.
    .sort((a, b) => Number(Boolean(b.problem)) - Number(Boolean(a.problem)) || a.updatedAt.localeCompare(b.updatedAt));
  const changed: string[] = [];
  const failed: string[] = [];
  let checked = 0;
  for (const o of due.slice(0, limit)) {
    if (Date.now() - t > budgetMs) break; // the rest are first in line tomorrow
    checked++;
    try { const n = await syncOrder(store, all, o.id); if (n.status !== o.status || n.periodEnd !== o.periodEnd) changed.push(`${o.id}: ${o.status} → ${n.status}`); }
    catch (e) {
      failed.push(`${o.id}: ${e instanceof Error ? e.message : "failed"}`);
      // To the back of the line, so orders that cannot be checked never block the others.
      await store.tx<Order>(O, o.id, (c) => (c ? { ...c, updatedAt: now() } : null)).catch(() => undefined);
    }
  }
  for (const o of orders.filter((x) => x.status === "created" && age(x.createdAt) >= 7)) await store.tx<Order>(O, o.id, (c) => (c?.status === "created" ? { ...c, status: "expired", updatedAt: now() } : null));
  await store.set("counters", "reconcile", { at: now(), checked, waiting: due.length - checked, changed, failed });
  return { checked, waiting: due.length - checked, changed, failed };
}

// ---------- sponsored placements ----------

export async function requestSponsor(store: Store, actor: Actor, slug: string, blurb: string): Promise<Sponsorship> {
  const claim = await store.get<{ status: string; toolName: string }>("listingClaims", `${slug}__${actor.uid}`);
  if (claim?.status !== "verified") throw new UserError("Verify that you make this product first.", 403);
  const open = (await store.list<Sponsorship>(S, { where: ["uid", actor.uid] })).find((s) => s.slug === slug && (s.status === "requested" || s.status === "approved" || (s.status === "paid" && (s.endsAt ?? "") > now())));
  if (open) throw new UserError("You already have an open placement for this product.", 409);
  const at = now();
  const s: Sponsorship = { id: `sp_${crypto.randomUUID().slice(0, 12)}`, uid: actor.uid, slug, toolName: claim.toolName, blurb, status: "requested", note: "", orderId: null, startsAt: null, endsAt: null, createdAt: at, updatedAt: at };
  await store.set(S, s.id, s);
  return s;
}
export async function decideSponsor(store: Store, actor: Actor, id: string, approve: boolean, note: string): Promise<Sponsorship> {
  if (!approve && note.trim().length < 5) throw new UserError("Tell the maker why (at least 5 characters).", 422);
  const s = await store.tx<Sponsorship>(S, id, (c) => (c?.status === "requested" ? { ...c, status: approve ? "approved" : "rejected", note: note.trim(), updatedAt: now() } : null));
  if (!s) throw new UserError("That request was already decided.", 409);
  await audit(store, actor, approve ? "sponsor.approved" : "sponsor.rejected", s.slug, note);
  return s;
}
export const listSponsorships = (store: Store, uid?: string) => store.list<Sponsorship>(S, uid ? { where: ["uid", uid], orderBy: "createdAt" } : { orderBy: "createdAt" });
export async function activeSponsors(store: Store, t = now()): Promise<Sponsorship[]> {
  return (await store.list<Sponsorship>(S, { where: ["status", "paid"], orderBy: "startsAt", dir: "asc" })).filter((s) => s.startsAt! <= t && s.endsAt! > t).slice(0, 3);
}

/** Before an account is deleted: nothing may keep charging someone who has left. */
export async function closeAccountBilling(store: Store, all: Providers, actor: Actor): Promise<void> {
  for (const o of await ordersOf(store, actor.uid)) if (isSub(o.sku) && ["active", "past_due", "pending"].includes(o.status) && !o.cancelAtPeriodEnd) await cancelSubscription(store, all, actor, o.id);
}
