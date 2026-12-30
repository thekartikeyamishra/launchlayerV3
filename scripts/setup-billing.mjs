// File: scripts/setup-billing.mjs
// Purpose: Create the Maker Pro plans at Razorpay and PayPal from the prices in our code, and print
// the settings to paste. Creating a plan charges nobody. Plans cannot be edited or deleted at the
// providers, so an existing setting is left alone.
//
// Usage (PowerShell), with TEST keys first:
//   $env:RAZORPAY_KEY_ID="rzp_test_..."; $env:RAZORPAY_KEY_SECRET="..."
//   $env:PAYPAL_CLIENT_ID="..."; $env:PAYPAL_CLIENT_SECRET="..."; $env:PAYPAL_ENV="sandbox"
//   npm run billing:setup
// Live keys also need: npm run billing:setup -- --live

import { readFileSync } from "node:fs";

const env = process.env;
const src = readFileSync(new URL("../src/lib/billing/plans.ts", import.meta.url), "utf8");
const plan = (sku) => { const m = src.match(new RegExp(`${sku}: \\{[^\\n]*INR: (\\d+), USD: (\\d+)`)); if (!m) throw new Error(`No price for ${sku} in plans.ts`); return { INR: Number(m[1]), USD: Number(m[2]) }; };
const PLANS = [["MONTHLY", "Maker Pro, monthly", "monthly", "MONTH", plan("maker_pro_monthly")], ["YEARLY", "Maker Pro, yearly", "yearly", "YEAR", plan("maker_pro_yearly")]];
const live = env.RAZORPAY_KEY_ID?.startsWith("rzp_live_") || env.PAYPAL_ENV === "live";
if (live && !process.argv.includes("--live")) { console.error("These are LIVE keys. Test with test keys first, then add --live."); process.exit(1); }

async function api(url, headers, body) {
  const res = await fetch(url, { method: "POST", headers, body: typeof body === "string" ? body : JSON.stringify(body), signal: AbortSignal.timeout(20_000) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${new URL(url).host} answered ${res.status}: ${j.error?.description ?? j.message ?? "no detail"}`);
  return j;
}
const basic = (a, b) => `Basic ${Buffer.from(`${a}:${b}`).toString("base64")}`;
const out = [];
let failed = false;

async function step(name, fn) { try { await fn(); } catch (e) { failed = true; console.error(`${name}: ${e.message}`); } }

if (env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET) await step("Razorpay", async () => {
  const base = env.RAZORPAY_API ?? "https://api.razorpay.com";
  for (const [key, name, period, , price] of PLANS) {
    if (env[`RAZORPAY_PLAN_${key}`]) { console.log(`RAZORPAY_PLAN_${key} is already set, so it was left alone.`); continue; }
    const r = await api(`${base}/v1/plans`, { Authorization: basic(env.RAZORPAY_KEY_ID, env.RAZORPAY_KEY_SECRET), "Content-Type": "application/json" }, { period, interval: 1, item: { name: `LaunchLayer ${name}`, amount: price.INR, currency: "INR" } });
    out.push(`RAZORPAY_PLAN_${key}=${r.id}`);
  }
}); else console.log("Razorpay skipped: RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET are not set.");

if (env.PAYPAL_CLIENT_ID && env.PAYPAL_CLIENT_SECRET) await step("PayPal", async () => {
  const base = env.PAYPAL_API ?? (env.PAYPAL_ENV === "live" ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com");
  const todo = PLANS.filter(([key]) => !env[`PAYPAL_PLAN_${key}`]);
  if (!todo.length) return console.log("PayPal plans are already set, so they were left alone.");
  const { access_token } = await api(`${base}/v1/oauth2/token`, { Authorization: basic(env.PAYPAL_CLIENT_ID, env.PAYPAL_CLIENT_SECRET), "Content-Type": "application/x-www-form-urlencoded" }, "grant_type=client_credentials");
  const h = { Authorization: `Bearer ${access_token}`, "Content-Type": "application/json" };
  const product = await api(`${base}/v1/catalogs/products`, h, { name: "LaunchLayer Maker Pro", type: "SERVICE", category: "SOFTWARE" });
  for (const [key, name, , unit, price] of todo) {
    const r = await api(`${base}/v1/billing/plans`, h, { product_id: product.id, name: `LaunchLayer ${name}`, status: "ACTIVE", billing_cycles: [{ frequency: { interval_unit: unit, interval_count: 1 }, tenure_type: "REGULAR", sequence: 1, total_cycles: 0, pricing_scheme: { fixed_price: { value: (price.USD / 100).toFixed(2), currency_code: "USD" } } }], payment_preferences: { auto_bill_outstanding: true, payment_failure_threshold: 3 } });
    out.push(`PAYPAL_PLAN_${key}=${r.id}`);
  }
}); else console.log("PayPal skipped: PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET are not set.");

if (out.length) console.log(`\nAdd these to Vercel (Settings, Environment Variables), then redeploy:\n\n${out.join("\n")}\n`);
process.exitCode = failed ? 1 : 0;
