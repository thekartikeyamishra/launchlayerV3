// File: src/lib/server/billing/providers.ts
// Purpose: Razorpay and PayPal behind one interface. Every method returns the provider's current
// truth in our own terms. Nothing outside this file knows a provider's field names.

import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import type { Order, OrderStatus } from "@/lib/billing/logic";
import { PRODUCTS, type Currency, type ProviderId, type Sku } from "@/lib/billing/plans";
import { SITE_URL } from "@/lib/site";
import { UserError } from "../api";
import { isLocalStudio, type Store } from "../store";

type Env = Record<string, string | undefined>;
type Json = Record<string, unknown>;

export interface ProviderPayment { id: string; amount: number; currency: string; status: "captured" | "failed"; fee: number | null; refunded: number; at: string }
export interface ProviderState {
  status: OrderStatus;
  /** null = the provider no longer reports it, so keep what we have. */
  periodEnd: string | null;
  payments: ProviderPayment[];
  /** What the customer actually agreed to, for comparison with our order. */
  planId?: string;
  amount?: number;
  currency?: string;
}
export type Checkout = { type: "razorpay"; keyId: string; orderId?: string; subscriptionId?: string } | { type: "redirect"; url: string };
export interface WebhookEvent { id: string; type: string; refs: string[]; dispute?: { paymentId: string; open: boolean; won: boolean } }

export interface Provider {
  id: ProviderId;
  currency: Currency;
  create(o: Order): Promise<{ ref: string; checkout: Checkout }>;
  /** Takes the money for an approved one-time order where the provider needs a second step. */
  finalize(o: Order): Promise<void>;
  fetch(o: Order): Promise<ProviderState>;
  cancel(o: Order): Promise<void>;
  refund(paymentId: string, amount: number, currency: string, key: string): Promise<{ id: string }>;
  verifyWebhook(raw: string, headers: Headers): Promise<WebhookEvent | null>;
  /** Compares the plan at the provider with our price book. */
  planProblem(sku: Sku): Promise<string | null>;
}

export class ProviderError extends Error {
  /** `unknown`: we cannot tell whether the provider acted, so never retry blindly. */
  constructor(message: string, readonly status: number, readonly unknown: boolean) { super(message); }
}

async function call(f: typeof fetch, name: string, url: string, init: RequestInit): Promise<Json> {
  let res: Response;
  try { res = await f(url, { ...init, signal: AbortSignal.timeout(15_000), cache: "no-store" }); }
  catch { throw new ProviderError(`${name} did not answer.`, 0, true); }
  const j = (await res.json().catch(() => ({}))) as Json;
  if (!res.ok) {
    const e = j.error as Json | undefined;
    const detail = String(e?.description ?? j.message ?? "").slice(0, 200);
    throw new ProviderError(`${name} refused the request (${res.status})${detail ? `: ${detail}` : ""}.`, res.status, res.status >= 500);
  }
  return j;
}

const iso = (unix: unknown) => (typeof unix === "number" && unix > 0 ? new Date(unix * 1000).toISOString() : null);
const items = (j: Json) => (Array.isArray(j.items) ? (j.items as Json[]) : []);
const num = (v: unknown) => (typeof v === "number" ? v : 0);

export const planEnv = (p: "razorpay" | "paypal", sku: Sku) => `${p === "razorpay" ? "RAZORPAY" : "PAYPAL"}_PLAN_${sku === "maker_pro_monthly" ? "MONTHLY" : "YEARLY"}`;

export function razorpay(env: Env, f: typeof fetch = fetch): Provider | null {
  const { RAZORPAY_KEY_ID: key, RAZORPAY_KEY_SECRET: secret, RAZORPAY_WEBHOOK_SECRET: hook } = env;
  if (!key || !secret || !hook) return null;
  const api = (path: string, body?: Json, headers: Record<string, string> = {}) => call(f, "Razorpay", `https://api.razorpay.com/v1/${path}`, {
    method: body ? "POST" : "GET", headers: { Authorization: `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}`, "Content-Type": "application/json", ...headers }, body: body ? JSON.stringify(body) : undefined,
  });
  const pay = (p: Json): ProviderPayment | null => {
    const status = p.status === "captured" || p.status === "refunded" ? "captured" : p.status === "failed" ? "failed" : null;
    // Razorpay's `fee` already includes its `tax`.
    return status && { id: String(p.id), amount: num(p.amount), currency: String(p.currency), status, fee: typeof p.fee === "number" ? p.fee : null, refunded: num(p.amount_refunded), at: iso(p.created_at) ?? new Date().toISOString() };
  };
  const STATUS: Record<string, OrderStatus> = { created: "created", authenticated: "pending", active: "active", pending: "past_due", halted: "past_due", paused: "past_due", cancelled: "cancelled", completed: "expired", expired: "expired" };
  return {
    id: "razorpay", currency: "INR",
    async create(o) {
      const p = PRODUCTS[o.sku];
      const notes = { order: o.id };
      if (p.kind === "one_time") {
        const r = await api("orders", { amount: o.amount, currency: "INR", receipt: o.id, notes });
        return { ref: String(r.id), checkout: { type: "razorpay", keyId: key, orderId: String(r.id) } };
      }
      const plan = env[planEnv("razorpay", o.sku)];
      const r = await api("subscriptions", { plan_id: plan, total_count: p.interval === "year" ? 10 : 120, customer_notify: true, notes, ...(o.startsAt ? { start_at: Math.floor(Date.parse(o.startsAt) / 1000) } : {}) });
      return { ref: String(r.id), checkout: { type: "razorpay", keyId: key, subscriptionId: String(r.id) } };
    },
    async finalize() { /* Orders capture automatically (see docs/PAYMENTS.md). */ },
    async fetch(o) {
      if (PRODUCTS[o.sku].kind === "one_time") {
        const [ord, pays] = await Promise.all([api(`orders/${o.ref}`), api(`orders/${o.ref}/payments`)]);
        const payments = items(pays).map(pay).filter((x) => x !== null);
        return { status: payments.some((x) => x.status === "captured") ? "paid" : "created", periodEnd: null, payments, amount: num(ord.amount), currency: String(ord.currency) };
      }
      const [s, inv] = await Promise.all([api(`subscriptions/${o.ref}`), api(`invoices?subscription_id=${encodeURIComponent(o.ref)}&count=100`)]);
      const ids = items(inv).filter((x) => x.payment_id).map((x) => String(x.payment_id)).slice(0, 24);
      const payments = (await Promise.all(ids.map((x) => api(`payments/${x}`)))).map(pay).filter((x) => x !== null);
      return { status: STATUS[String(s.status)] ?? "pending", periodEnd: iso(s.current_end), payments, planId: String(s.plan_id) };
    },
    async cancel(o) { await api(`subscriptions/${o.ref}/cancel`, { cancel_at_cycle_end: o.status === "active" ? 1 : 0 }); },
    async refund(id, amount, _c, idem) { return { id: String((await api(`payments/${id}/refund`, { amount, notes: { key: idem } }, { "X-Refund-Idempotency": idem })).id) }; },
    async verifyWebhook(raw, h) {
      const given = Buffer.from(h.get("x-razorpay-signature") ?? "");
      const want = Buffer.from(createHmac("sha256", hook).update(raw).digest("hex"));
      if (given.length !== want.length || !timingSafeEqual(given, want)) return null;
      const e = JSON.parse(raw) as { event?: string; payload?: Record<string, { entity?: Json }> };
      const ent = (k: string) => e.payload?.[k]?.entity;
      const refs = [ent("subscription")?.id, ent("order")?.id, ent("payment")?.order_id, ent("invoice")?.subscription_id].filter((x): x is string => typeof x === "string");
      const type = String(e.event);
      const d = ent("dispute");
      // The event ID header lets us drop repeats. Without it, the body's hash does the same job.
      return { id: h.get("x-razorpay-event-id") ?? createHmac("sha256", hook).update(`id:${raw}`).digest("hex"), type, refs, ...(d ? { dispute: { paymentId: String(d.payment_id), open: !/won|lost|closed/.test(type), won: type.endsWith("won") } } : {}) };
    },
    async planProblem(sku) {
      const p = PRODUCTS[sku];
      if (p.kind === "one_time") return null;
      const id = env[planEnv("razorpay", sku)];
      if (!id) return `${planEnv("razorpay", sku)} is not set`;
      const r = await api(`plans/${encodeURIComponent(id)}`);
      const it = (r.item ?? {}) as Json;
      return it.amount === p.price.INR && it.currency === "INR" && r.period === (p.interval === "year" ? "yearly" : "monthly") && num(r.interval) === 1 ? null : `The Razorpay plan ${id} does not match our price`;
    },
  };
}

const toMinor = (v: unknown) => Math.round(Number(v ?? 0) * 100);
const toMajor = (n: number) => (n / 100).toFixed(2);

export function paypal(env: Env, f: typeof fetch = fetch): Provider | null {
  const { PAYPAL_CLIENT_ID: id, PAYPAL_CLIENT_SECRET: secret, PAYPAL_WEBHOOK_ID: hook } = env;
  if (!id || !secret || !hook) return null;
  const base = env.PAYPAL_ENV === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
  let token = { value: "", until: 0 };
  const auth = async () => {
    if (Date.now() < token.until) return token.value;
    const r = await call(f, "PayPal", `${base}/v1/oauth2/token`, { method: "POST", headers: { Authorization: `Basic ${Buffer.from(`${id}:${secret}`).toString("base64")}`, "Content-Type": "application/x-www-form-urlencoded" }, body: "grant_type=client_credentials" });
    token = { value: String(r.access_token), until: Date.now() + (num(r.expires_in) - 60) * 1000 };
    return token.value;
  };
  const api = async (path: string, body?: Json, key?: string) => call(f, "PayPal", `${base}${path}`, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${await auth()}`, "Content-Type": "application/json", ...(key ? { "PayPal-Request-Id": key } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const urls = (o: Order) => ({ return_url: `${SITE_URL}/billing?order=${o.id}`, cancel_url: `${SITE_URL}/billing?order=${o.id}&left=1` });
  const approve = (r: Json) => {
    const l = (Array.isArray(r.links) ? (r.links as Json[]) : []).find((x) => x.rel === "approve" || x.rel === "payer-action");
    const url = String(l?.href ?? "");
    // Only ever send the customer to PayPal itself.
    if (!/^https:\/\/([a-z-]+\.)*paypal\.com\//.test(url)) throw new ProviderError("PayPal did not return a payment page.", 502, false);
    return url;
  };
  const STATUS: Record<string, OrderStatus> = { APPROVAL_PENDING: "created", APPROVED: "pending", ACTIVE: "active", SUSPENDED: "past_due", CANCELLED: "cancelled", EXPIRED: "expired" };
  return {
    id: "paypal", currency: "USD",
    async create(o) {
      const p = PRODUCTS[o.sku];
      const ctx = { brand_name: "LaunchLayer", shipping_preference: "NO_SHIPPING", ...urls(o) };
      const r = p.kind === "one_time"
        ? await api("/v2/checkout/orders", { intent: "CAPTURE", purchase_units: [{ reference_id: o.id, custom_id: o.id, description: p.name, amount: { currency_code: "USD", value: toMajor(o.amount) } }], application_context: { ...ctx, user_action: "PAY_NOW" } }, o.id)
        : await api("/v1/billing/subscriptions", { plan_id: env[planEnv("paypal", o.sku)], custom_id: o.id, ...(o.startsAt ? { start_time: o.startsAt } : {}), application_context: { ...ctx, user_action: "SUBSCRIBE_NOW" } }, o.id);
      return { ref: String(r.id), checkout: { type: "redirect", url: approve(r) } };
    },
    async finalize(o) {
      if (PRODUCTS[o.sku].kind !== "one_time") return;
      const r = await api(`/v2/checkout/orders/${o.ref}`);
      // The same request ID makes a repeated capture return the first result instead of charging twice.
      if (r.status === "APPROVED") await api(`/v2/checkout/orders/${o.ref}/capture`, {}, `cap-${o.id}`);
    },
    async fetch(o) {
      if (PRODUCTS[o.sku].kind === "one_time") {
        const r = await api(`/v2/checkout/orders/${o.ref}`);
        const unit = ((r.purchase_units as Json[]) ?? [])[0] ?? {};
        const pays = (unit.payments ?? {}) as { captures?: Json[]; refunds?: Json[] };
        const refunded = (pays.refunds ?? []).filter((x) => x.status === "COMPLETED" || x.status === "PENDING").reduce((n, x) => n + toMinor((x.amount as Json)?.value), 0);
        const payments: ProviderPayment[] = (pays.captures ?? []).filter((c) => ["COMPLETED", "PARTIALLY_REFUNDED", "REFUNDED", "DECLINED", "FAILED"].includes(String(c.status))).map((c) => {
          const amt = c.amount as Json;
          const fee = ((c.seller_receivable_breakdown as Json)?.paypal_fee as Json)?.value;
          const bad = c.status === "DECLINED" || c.status === "FAILED";
          return { id: String(c.id), amount: toMinor(amt?.value), currency: String(amt?.currency_code), status: bad ? "failed" : "captured", fee: fee === undefined ? null : toMinor(fee), refunded: c.status === "REFUNDED" ? toMinor(amt?.value) : refunded, at: String(c.create_time ?? new Date().toISOString()) };
        });
        const amt = (unit.amount ?? {}) as Json;
        return { status: payments.some((x) => x.status === "captured") ? "paid" : "created", periodEnd: null, payments, amount: toMinor(amt.value), currency: String(amt.currency_code) };
      }
      const s = await api(`/v1/billing/subscriptions/${o.ref}`);
      const info = (s.billing_info ?? {}) as Json;
      const from = new Date(Date.parse(o.createdAt) - 86_400_000).toISOString();
      const tx = s.status === "APPROVAL_PENDING" ? {} : await api(`/v1/billing/subscriptions/${o.ref}/transactions?start_time=${encodeURIComponent(from)}&end_time=${encodeURIComponent(new Date().toISOString())}`);
      const payments: ProviderPayment[] = ((tx.transactions as Json[]) ?? []).filter((t) => ["COMPLETED", "PARTIALLY_REFUNDED", "REFUNDED", "DECLINED"].includes(String(t.status))).map((t) => {
        const b = (t.amount_with_breakdown ?? {}) as Record<string, Json>;
        const amount = toMinor(b.gross_amount?.value);
        return { id: String(t.id), amount, currency: String(b.gross_amount?.currency_code), status: t.status === "DECLINED" ? "failed" : "captured", fee: b.fee_amount ? Math.abs(toMinor(b.fee_amount.value)) : null, refunded: t.status === "REFUNDED" ? amount : 0, at: String(t.time) };
      });
      return { status: STATUS[String(s.status)] ?? "pending", periodEnd: info.next_billing_time ? new Date(String(info.next_billing_time)).toISOString() : null, payments, planId: String(s.plan_id) };
    },
    async cancel(o) {
      // PayPal stops billing at once. Our own record keeps access until the paid period ends.
      await fetchNoBody(f, `${base}/v1/billing/subscriptions/${o.ref}/cancel`, { Authorization: `Bearer ${await auth()}`, "Content-Type": "application/json" }, { reason: "Cancelled by the customer" });
    },
    async refund(pid, amount, currency, key) { return { id: String((await api(`/v2/payments/captures/${pid}/refund`, { amount: { value: toMajor(amount), currency_code: currency } }, key)).id) }; },
    async verifyWebhook(raw, h) {
      const e = JSON.parse(raw) as { id?: string; event_type?: string; resource?: Json };
      const head = (n: string) => h.get(`paypal-${n}`) ?? "";
      const sent = Date.parse(head("transmission-time"));
      if (!e.id || !head("transmission-sig") || !Number.isFinite(sent)) return null;
      const r = await api("/v1/notifications/verify-webhook-signature", { auth_algo: head("auth-algo"), cert_url: head("cert-url"), transmission_id: head("transmission-id"), transmission_sig: head("transmission-sig"), transmission_time: head("transmission-time"), webhook_id: hook, webhook_event: e as Json });
      if (r.verification_status !== "SUCCESS") return null;
      const x = e.resource ?? {};
      const related = ((x.supplementary_data as Json)?.related_ids ?? {}) as Json;
      const refs = [x.id, x.billing_agreement_id, related.order_id].filter((v): v is string => typeof v === "string");
      const type = String(e.event_type);
      const dtx = ((x.disputed_transactions as Json[]) ?? [])[0];
      return { id: e.id, type, refs, ...(type.startsWith("CUSTOMER.DISPUTE") && dtx ? { dispute: { paymentId: String(dtx.seller_transaction_id), open: type !== "CUSTOMER.DISPUTE.RESOLVED", won: String((x.dispute_outcome as Json)?.outcome_code ?? "").includes("SELLER") } } : {}) };
    },
    async planProblem(sku) {
      const p = PRODUCTS[sku];
      if (p.kind === "one_time") return null;
      const plan = env[planEnv("paypal", sku)];
      if (!plan) return `${planEnv("paypal", sku)} is not set`;
      const r = await api(`/v1/billing/plans/${encodeURIComponent(plan)}`);
      const c = ((r.billing_cycles as Json[]) ?? []).find((x) => x.tenure_type === "REGULAR") ?? {};
      const price = ((c.pricing_scheme as Json)?.fixed_price ?? {}) as Json;
      const freq = (c.frequency ?? {}) as Json;
      return r.status === "ACTIVE" && toMinor(price.value) === p.price.USD && price.currency_code === "USD" && freq.interval_unit === (p.interval === "year" ? "YEAR" : "MONTH") && num(freq.interval_count) === 1 ? null : `The PayPal plan ${plan} does not match our price`;
    },
  };
}

/** PayPal's cancel call answers 204 with no body. */
async function fetchNoBody(f: typeof fetch, url: string, headers: Record<string, string>, body: Json) {
  let res: Response;
  try { res = await f(url, { method: "POST", headers, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000), cache: "no-store" }); } catch { throw new ProviderError("PayPal did not answer.", 0, true); }
  if (!res.ok) throw new ProviderError(`PayPal refused the request (${res.status}).`, res.status, res.status >= 500);
}

export interface SimState { id: string; order: string; state: ProviderState; refundFails?: boolean }

/** A pretend provider for `next dev` only. Lets the whole flow be clicked through without money. */
export function simulator(store: Store): Provider {
  const get = async (ref: string) => { const s = await store.get<SimState>("simPayments", ref); if (!s) throw new ProviderError("Unknown simulated payment.", 404, false); return s; };
  return {
    id: "sim", currency: "INR",
    async create(o) {
      const ref = `sim_${o.id}`;
      await store.set<SimState>("simPayments", ref, { id: ref, order: o.id, state: { status: "created", periodEnd: null, payments: [], amount: o.amount, currency: o.currency } });
      return { ref, checkout: { type: "redirect", url: `/billing/simulate?ref=${ref}&order=${o.id}` } };
    },
    async finalize() {},
    async fetch(o) { return (await get(o.ref)).state; },
    async cancel(o) { const s = await get(o.ref); await store.set("simPayments", o.ref, { ...s, state: { ...s.state, status: "cancelled" } }); },
    async refund(id, amount) {
      const all = await store.list<SimState>("simPayments");
      const s = all.find((x) => x.state.payments.some((p) => p.id === id));
      if (!s) throw new ProviderError("Unknown simulated payment.", 404, false);
      await store.set("simPayments", s.id, { ...s, state: { ...s.state, payments: s.state.payments.map((p) => (p.id === id ? { ...p, refunded: p.refunded + amount } : p)) } });
      return { id: `rf_${crypto.randomUUID().slice(0, 8)}` };
    },
    async verifyWebhook() { return null; },
    async planProblem() { return null; },
  };
}

let cached: { razorpay: Provider | null; paypal: Provider | null } | null = null;
export function providers(store: Store): Partial<Record<ProviderId, Provider>> {
  cached ??= { razorpay: razorpay(process.env), paypal: paypal(process.env) };
  return { ...(cached.razorpay ? { razorpay: cached.razorpay } : {}), ...(cached.paypal ? { paypal: cached.paypal } : {}), ...(isLocalStudio() ? { sim: simulator(store) } : {}) };
}

export function needProvider(all: Partial<Record<ProviderId, Provider>>, id: ProviderId): Provider {
  const p = all[id];
  if (!p) throw new UserError("That payment method is not available right now.", 409);
  return p;
}
