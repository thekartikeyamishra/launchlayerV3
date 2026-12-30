// File: src/lib/billing/logic.ts
// Purpose: Billing rules as pure functions: who has access, what can be refunded, what we earn.

import { GRACE_DAYS, PRODUCTS, SPONSOR_DAYS, SPONSOR_SLOTS, type Currency, type ProviderId, type Sku } from "./plans";

export type OrderStatus = "created" | "pending" | "paid" | "active" | "past_due" | "cancelled" | "expired" | "failed" | "refunded";

export interface Order {
  id: string;
  uid: string;
  email: string;
  sku: Sku;
  provider: ProviderId;
  currency: Currency;
  amount: number;
  /** The provider's order or subscription ID. */
  ref: string;
  status: OrderStatus;
  /** Subscriptions only. */
  periodEnd: string | null;
  startsAt: string | null;
  cancelAtPeriodEnd: boolean;
  /** Set when a refund ends access early. */
  accessEnded: boolean;
  /** This subscription takes over from another when it starts. */
  replaces: string | null;
  sponsorshipId: string | null;
  problem: string;
  createdAt: string;
  updatedAt: string;
}

export interface Payment {
  id: string;
  orderId: string;
  uid: string;
  provider: ProviderId;
  providerPaymentId: string;
  sku: Sku;
  currency: Currency;
  amount: number;
  /** Provider fee including its tax. null = the provider has not told us yet. */
  fee: number | null;
  status: "captured" | "failed" | "disputed";
  refunded: number;
  refundPending: number;
  refunds: Array<{ at: string; amount: number; reason: string; by: string; providerRefundId: string }>;
  receipt: string;
  at: string;
}

const DAY = 86_400_000;

export function hasAccess(o: Pick<Order, "sku" | "status" | "periodEnd" | "accessEnded">, now = Date.now()): boolean {
  if (PRODUCTS[o.sku].kind !== "subscription" || o.accessEnded || !o.periodEnd) return false;
  const end = Date.parse(o.periodEnd);
  if (o.status === "cancelled") return now < end;
  if (o.status === "active" || o.status === "past_due") return now < end + GRACE_DAYS * DAY;
  return false;
}

export interface Entitlement { pro: boolean; until: string | null; order: Order | null; upcoming: Order | null }

export function entitlementOf(orders: Order[], now = Date.now()): Entitlement {
  const subs = orders.filter((o) => PRODUCTS[o.sku].kind === "subscription");
  const live = subs.filter((o) => hasAccess(o, now)).sort((a, b) => (b.periodEnd ?? "").localeCompare(a.periodEnd ?? ""));
  const upcoming = subs.find((o) => o.status === "pending" && o.startsAt && Date.parse(o.startsAt) > now) ?? null;
  return { pro: live.length > 0, until: live[0]?.periodEnd ?? null, order: live[0] ?? null, upcoming };
}

/** Plus: bought for a year at a time, and included with Maker Pro. */
export function plusOf(orders: Order[], now = Date.now()): { plus: boolean; until: string | null; bought: boolean } {
  const ends = orders.filter((o) => o.sku === "plus_year" && o.status === "paid" && !o.accessEnded && o.periodEnd).map((o) => o.periodEnd!).sort();
  const until = ends.at(-1) ?? null;
  const bought = until !== null && Date.parse(until) > now;
  const maker = entitlementOf(orders, now);
  return { plus: bought || maker.pro, until: bought ? until : maker.until, bought };
}

export const refundable = (p: Payment) => (p.status === "captured" ? Math.max(0, p.amount - p.refunded - p.refundPending) : 0);

/** The next free sponsored slot: now if one is open, otherwise when the earliest booking ends. */
export function nextSponsorWindow(booked: Array<{ startsAt: string; endsAt: string }>, now = Date.now()): { startsAt: string; endsAt: string } {
  let start = now;
  for (let i = 0; i <= booked.length; i++) {
    const end = start + SPONSOR_DAYS * DAY;
    const clash = booked.filter((b) => Date.parse(b.startsAt) < end && Date.parse(b.endsAt) > start);
    if (clash.length < SPONSOR_SLOTS) break;
    start = Math.min(...clash.map((b) => Date.parse(b.endsAt)));
  }
  return { startsAt: new Date(start).toISOString(), endsAt: new Date(start + SPONSOR_DAYS * DAY).toISOString() };
}

/** Prices include tax. Splits the tax out for a receipt. */
export function taxInside(amount: number, ratePercent: number): { net: number; tax: number } {
  const net = Math.round(amount / (1 + ratePercent / 100));
  return { net, tax: amount - net };
}

export interface Revenue {
  currency: Currency;
  subscribers: number;
  mrr: number;
  arr: number;
  /** Money received in the window, less refunds. */
  net: number;
  gross: number;
  refunded: number;
  fees: number;
  feesUnknown: number;
  payments: number;
  failed: number;
  disputed: number;
}

export function revenue(orders: Order[], payments: Payment[], from: string, to: string, now = Date.now()): Revenue[] {
  return (["INR", "USD"] as const).map((currency) => {
    const subs = orders.filter((o) => o.currency === currency && (o.status === "active" || o.status === "past_due") && !o.cancelAtPeriodEnd && hasAccess(o, now));
    const mrr = Math.round(subs.reduce((n, o) => n + (PRODUCTS[o.sku].interval === "year" ? o.amount / 12 : o.amount), 0));
    const inWindow = payments.filter((p) => p.currency === currency && p.at >= from && p.at < to);
    const ok = inWindow.filter((p) => p.status !== "failed");
    const gross = ok.reduce((n, p) => n + p.amount, 0);
    const refunded = ok.reduce((n, p) => n + p.refunded, 0);
    return {
      currency, subscribers: subs.length, mrr, arr: mrr * 12, gross, refunded, net: gross - refunded,
      fees: ok.reduce((n, p) => n + (p.fee ?? 0), 0), feesUnknown: ok.filter((p) => p.fee === null).length,
      payments: ok.length, failed: inWindow.length - ok.length, disputed: ok.filter((p) => p.status === "disputed").length,
    };
  });
}

/** Subscriptions lost in the window ÷ subscriptions that had access when it began. null = nobody to lose yet. */
export function churn(orders: Order[], from: string, to: string): { lost: number; atStart: number; rate: number | null } {
  const subs = orders.filter((o) => PRODUCTS[o.sku].kind === "subscription" && o.periodEnd);
  const replaced = new Set(subs.map((o) => o.replaces).filter(Boolean));
  const start = subs.filter((o) => o.createdAt < from && (o.periodEnd! >= from || o.status === "active"));
  const lost = start.filter((o) => !replaced.has(o.id) && (o.accessEnded || (["cancelled", "expired", "refunded"].includes(o.status) && o.periodEnd! < to)));
  return { lost: lost.length, atStart: start.length, rate: start.length ? lost.length / start.length : null };
}

export interface MonthCosts { hosting: number; database: number; services: number; marketing: number; support: number; other: number; ads: number; newCustomers: number }
export const COST_FIELDS = ["hosting", "database", "services", "marketing", "support", "other"] as const;

/** Contribution in rupees for one month. Only uses numbers someone entered or a provider reported. */
export function contribution(inr: Pick<Revenue, "net" | "fees">, usd: Pick<Revenue, "net" | "fees">, usdInr: number | null, costs: MonthCosts | null): { income: number; costs: number; result: number; margin: number | null; cac: number | null } | null {
  if (!costs || (usd.net !== 0 && !usdInr)) return null;
  const rate = usdInr ?? 0;
  const income = inr.net + Math.round(usd.net * rate) + costs.ads;
  const spend = inr.fees + Math.round(usd.fees * rate) + COST_FIELDS.reduce((n, k) => n + costs[k], 0);
  return { income, costs: spend, result: income - spend, margin: income > 0 ? (income - spend) / income : null, cac: costs.newCustomers > 0 ? Math.round(costs.marketing / costs.newCustomers) : null };
}
