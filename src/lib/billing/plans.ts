// File: src/lib/billing/plans.ts
// Purpose: The price book. One place for what is sold, to whom, in which currency.
// Amounts are in the smallest unit (paise, cents). No exchange rates: each market has its own
// published price, so nobody's price moves without a deliberate change here.

export type ProviderId = "razorpay" | "paypal" | "sim";
export type Currency = "INR" | "USD";
export type Sku = "maker_pro_monthly" | "maker_pro_yearly" | "sponsor_30d" | "plus_year";

export interface Product {
  sku: Sku;
  name: string;
  kind: "subscription" | "one_time";
  interval?: "month" | "year";
  /** One-time purchases that open access for a fixed time. They never renew by themselves. */
  days?: number;
  price: Record<Currency, number>;
}

/** Starting prices to test with real customers. They are hypotheses, not market research. */
export const PRODUCTS: Record<Sku, Product> = {
  maker_pro_monthly: { sku: "maker_pro_monthly", name: "Maker Pro, monthly", kind: "subscription", interval: "month", price: { INR: 49900, USD: 900 } },
  maker_pro_yearly: { sku: "maker_pro_yearly", name: "Maker Pro, yearly", kind: "subscription", interval: "year", price: { INR: 499000, USD: 9000 } },
  sponsor_30d: { sku: "sponsor_30d", name: "Sponsored placement, 30 days", kind: "one_time", price: { INR: 299900, USD: 4900 } },
  plus_year: { sku: "plus_year", name: "Plus, one year", kind: "one_time", days: 365, price: { INR: 29900, USD: 1200 } },
};
export const SKUS = Object.keys(PRODUCTS) as Sku[];

/** Razorpay serves India in rupees, PayPal serves everyone else in dollars. */
export const PROVIDER_CURRENCY: Record<Exclude<ProviderId, "sim">, Currency> = { razorpay: "INR", paypal: "USD" };

export function money(minor: number, currency: Currency | string): string {
  const whole = minor % 100 === 0;
  return new Intl.NumberFormat(currency === "INR" ? "en-IN" : "en-US", { style: "currency", currency, minimumFractionDigits: whole ? 0 : 2, maximumFractionDigits: 2 }).format(minor / 100);
}

export const SPONSOR_SLOTS = 3;
export const SPONSOR_DAYS = 30;
/** Access continues this long after a missed renewal while the provider retries the charge. */
export const GRACE_DAYS = 3;
