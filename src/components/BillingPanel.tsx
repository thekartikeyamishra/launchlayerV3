// File: src/components/BillingPanel.tsx
// Purpose: Plan, checkout, cancellation and receipts.

"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { taxInside, type Order, type Payment } from "@/lib/billing/logic";
import { money, PRODUCTS, type ProviderId, type Sku } from "@/lib/billing/plans";
import { logEvent } from "@/lib/analytics";
import { formatDay } from "@/lib/dates";
import type { Checkout } from "@/lib/server/billing/providers";
import type { Sponsorship } from "@/lib/server/billing/service";
import { Button, Skeleton } from "./ui";
import { NoticeBar, panel, useAction, useApi } from "./studio/client";

type Receipt = Omit<Payment, "fee" | "refunds"> & { refunds: Array<{ at: string; amount: number }> };
interface Data { plus: { plus: boolean; until: string | null; bought: boolean }; plan: { pro: boolean; until: string | null; order: Order | null; upcoming: Order | null }; orders: Order[]; payments: Receipt[]; sponsorships: Sponsorship[]; methods: ProviderId[]; seller: { name: string; gstin: string; address: string; gstRate: number | null } }
const METHOD: Record<ProviderId, string> = { razorpay: "India: UPI, card or netbanking (Razorpay)", paypal: "Another country: PayPal", sim: "Test payment" };

declare global { interface Window { Razorpay?: new (o: object) => { open(): void }; Capacitor?: { isNativePlatform?: () => boolean } } }

function loadRazorpay(): Promise<void> {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((ok, no) => { const s = document.createElement("script"); s.src = "https://checkout.razorpay.com/v1/checkout.js"; s.onload = () => ok(); s.onerror = () => no(new Error("The payment window could not load. Check your connection or ad blocker. You have not been charged.")); document.head.appendChild(s); });
}

export default function BillingPanel() { return <Suspense fallback={<Skeleton className="h-64" />}><Panel /></Suspense>; }

function Panel() {
  const { call } = useApi();
  const { busy, notice, setNotice, run } = useAction();
  const params = useSearchParams();
  const returned = params.get("order");
  const left = params.get("left");
  const [d, setD] = useState<Data | null>(null);
  const [method, setMethod] = useState<ProviderId | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [app, setApp] = useState(false);
  const [unfinished, setUnfinished] = useState<Order[]>([]);
  const request = useRef<Record<string, string>>({});
  const checked = useRef(false);

  const load = useCallback(async () => { const x = await call<Data>("/api/billing"); setD(x); setUnfinished(x.orders.filter((o) => o.status === "created" && o.ref && Date.now() - Date.parse(o.createdAt) < 86_400_000).slice(0, 3)); setMethod((m) => m ?? x.methods[0] ?? null); return x; }, [call]);
  const confirm = useCallback(async (id: string) => {
    const { order } = await call<{ order: Order }>("/api/billing", { action: "confirm", id });
    await load();
    if (order.problem) throw new Error("This payment does not match the order, so we have not activated it. Please contact support.");
    if (order.status === "active" || order.status === "paid") return "Payment confirmed. Thank you.";
    if (order.status === "pending") return order.startsAt ? `Booked. It starts on ${formatDay(order.startsAt)}.` : "The payment company is still processing this. It can take a few minutes.";
    throw new Error("No payment has arrived for this order. If money left your account, wait a few minutes and check again.");
  }, [call, load]);

  useEffect(() => {
    if (checked.current) return;
    checked.current = true;
    setApp(Boolean(window.Capacitor?.isNativePlatform?.()));
    void (async () => {
      try { await load(); } catch (e) { setNotice({ tone: "error", text: (e as Error).message }); return; }
      if (returned && !left) await run("confirm", () => confirm(returned));
      else if (left) setNotice({ tone: "warn", text: "You left before paying. Nothing was charged." });
    })();
  }, [confirm, left, load, returned, run, setNotice]);

  if (!d) return <div className="space-y-4"><NoticeBar notice={notice} />{!notice && <Skeleton className="h-64" />}</div>;
  if (receipt) return <ReceiptView r={receipt} seller={d.seller} back={() => setReceipt(null)} />;

  const pay = (sku: Sku, sponsorshipId?: string) => run(sku, async () => {
    if (!method) throw new Error("Choose how to pay.");
    // One ID per intention. It is replaced only after an attempt finishes, so double clicks cannot make two orders.
    const key = `${sku}|${method}|${sponsorshipId ?? ""}`;
    const requestId = (request.current[key] ??= crypto.randomUUID());
    let r: { orderId: string; checkout: Checkout };
    try { r = await call("/api/billing", { action: "checkout", sku, provider: method, requestId, sponsorshipId }); } finally { delete request.current[key]; }
    logEvent("checkout.started.v1", { sku });
    if (r.checkout.type === "redirect") { window.location.assign(r.checkout.url); return new Promise<void>(() => undefined); }
    const c = r.checkout;
    await loadRazorpay();
    await new Promise<void>((ok, no) => new window.Razorpay!({ key: c.keyId, ...(c.orderId ? { order_id: c.orderId } : { subscription_id: c.subscriptionId }), name: "LaunchLayer", description: PRODUCTS[sku].name, theme: { color: "#0e7c66" }, handler: () => ok(), modal: { ondismiss: () => no(new Error("You closed the payment window. If you did pay, choose “Check again” below.")) } }).open());
    return confirm(r.orderId);
  });

  const cur = method === "paypal" ? "USD" : "INR";
  const { plan } = d;
  const live = plan.order;
  const ending = live && (live.cancelAtPeriodEnd || live.status === "cancelled");
  const unpaid = d.sponsorships.filter((s) => s.status === "approved");
  const h = "font-display text-xl font-bold";

  return (
    <div className="space-y-10">
      <NoticeBar notice={notice} />
      <section aria-labelledby="plan"><h2 id="plan" className={h}>Your plan</h2>
        {live ? (
          <div className={`${panel} mt-3 p-5`}>
            <p className="font-display text-lg font-bold">{PRODUCTS[live.sku].name}</p>
            <p className="mt-1 text-[var(--muted)]">{live.status === "past_due" ? `Your last payment did not go through. The payment company will try again. Access continues until 3 days after ${formatDay(plan.until!)}.` : ending ? `Ends on ${formatDay(plan.until!)}. You will not be charged again.` : `Renews on ${formatDay(plan.until!)} for ${money(live.amount, live.currency)}.`}</p>
            {plan.upcoming && <p className="mt-2 font-medium">Changing to {PRODUCTS[plan.upcoming.sku].name} on {formatDay(plan.upcoming.startsAt!)}.</p>}
            <div className="mt-4 flex flex-wrap gap-3">
              {!ending && <Button variant="secondary" disabled={Boolean(busy)} onClick={() => { if (window.confirm(`Cancel your plan? You keep access until ${formatDay(plan.until!)}.`)) void run("cancel", async () => { await call("/api/billing", { action: "cancel", id: live.id }); await load(); return `Cancelled. You keep access until ${formatDay(plan.until!)}.`; }); }}>{busy === "cancel" ? "Cancelling…" : "Cancel plan"}</Button>}
              {plan.upcoming && <Button variant="secondary" disabled={Boolean(busy)} onClick={() => void run("undo", async () => { await call("/api/billing", { action: "cancel", id: plan.upcoming!.id }); await load(); return "The plan change is cancelled. Your current plan will end on its date unless you choose one again."; })}>Cancel the change</Button>}
            </div>
          </div>
        ) : d.plus.bought ? <div className={`${panel} mt-3 p-5`}><p className="font-display text-lg font-bold">Plus</p><p className="mt-1 text-[var(--muted)]">Yours until {formatDay(d.plus.until!)}. It ends by itself and never charges you again.</p></div> : <p className="mt-2 text-[var(--muted)]">You are on the free plan. <Link href="/pricing" className="font-medium text-[var(--trust-strong)] underline underline-offset-2">Compare plans</Link></p>}
      </section>

      {app ? <p className="text-[var(--muted)]">Plans cannot be bought in this app.</p> : d.methods.length === 0 ? (!live && <p className="text-[var(--muted)]">Paid plans are not open yet.</p>) : (!plan.upcoming || unpaid.length > 0) && (
        <section aria-labelledby="buy"><h2 id="buy" className={h}>{live ? "Change plan" : "Choose a plan"}</h2>
          <fieldset className="mt-3 space-y-2 text-sm"><legend className="font-medium">Where do you pay from?</legend>{d.methods.map((m) => <label key={m} className="flex items-center gap-2"><input type="radio" name="method" className="h-4 w-4 accent-[var(--trust)]" checked={method === m} onChange={() => setMethod(m)} />{METHOD[m]}</label>)}</fieldset>
          <ul className="mt-5 divide-y divide-[var(--line)] border-y border-[var(--line)]">
            {!plan.order && <li className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p className="font-semibold">Plus, one year</p><p className="text-sm text-[var(--muted)]">{money(PRODUCTS.plus_year.price[cur], cur)} once. For people who use AI tools. No renewal. {d.plus.bought ? "Adds a year to the one you have." : "Full refund within 7 days."}</p></div><Button disabled={Boolean(busy)} onClick={() => void pay("plus_year")}>{busy === "plus_year" ? "Opening…" : d.plus.bought ? "Add a year" : "Get Plus"}</Button></li>}
            {!plan.upcoming && (["maker_pro_monthly", "maker_pro_yearly"] as const).filter((s) => !(live?.sku === s && !ending)).map((s) => <li key={s} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p className="font-semibold">{PRODUCTS[s].name}</p><p className="text-sm text-[var(--muted)]">{money(PRODUCTS[s].price[cur], cur)} every {PRODUCTS[s].interval}{live && plan.until ? `, starting ${formatDay(plan.until)}` : ", starting today"}. Renews until you cancel.</p></div><Button disabled={Boolean(busy)} onClick={() => void pay(s)}>{busy === s ? "Opening…" : ending ? "Choose" : live ? "Switch" : "Subscribe"}</Button></li>)}
            {unpaid.map((s) => <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div><p className="font-semibold">Sponsored placement for {s.toolName}</p><p className="text-sm text-[var(--muted)]">{money(PRODUCTS.sponsor_30d.price[cur], cur)} once, for 30 days. Wording approved.</p></div><Button disabled={Boolean(busy)} onClick={() => void pay("sponsor_30d", s.id)}>{busy === "sponsor_30d" ? "Opening…" : "Pay"}</Button></li>)}
          </ul>
        </section>
      )}

      {unfinished.length > 0 && <section aria-labelledby="open"><h2 id="open" className={h}>Unfinished</h2><ul className="mt-3 space-y-2 text-sm">{unfinished.map((o) => <li key={o.id} className="flex flex-wrap items-center gap-3">{PRODUCTS[o.sku].name}, {formatDay(o.createdAt)}. No payment seen yet.<Button variant="secondary" disabled={Boolean(busy)} onClick={() => void run(o.id, () => confirm(o.id))}>{busy === o.id ? "Checking…" : "Check again"}</Button></li>)}</ul></section>}

      <section aria-labelledby="pays"><h2 id="pays" className={h}>Payments</h2>
        {d.payments.length === 0 ? <p className="mt-2 text-[var(--muted)]">None yet.</p> : <ul className={`${panel} mt-3 divide-y divide-[var(--line)] text-sm`}>{d.payments.map((p) => <li key={p.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3"><span><span className="font-medium">{PRODUCTS[p.sku].name}</span><span className="block text-[var(--muted)]">{formatDay(p.at)}{p.receipt ? `, ${p.receipt}` : ""}</span></span><span className="flex items-center gap-4"><span className="text-right tabular-nums">{money(p.amount, p.currency)}{p.status === "failed" && <span className="block text-red-700">Failed</span>}{p.refunded > 0 && <span className="block text-[var(--muted)]">{money(p.refunded, p.currency)} refunded</span>}</span>{p.receipt && <Button variant="secondary" onClick={() => setReceipt(p)}>Receipt</Button>}</span></li>)}</ul>}
        <p className="mt-4 text-sm text-[var(--muted)]">Something wrong with a charge? <Link href="/support?topic=payment" className="font-medium text-[var(--trust-strong)] underline underline-offset-2">Ask a person</Link>.</p>
      </section>
    </div>
  );
}

function ReceiptView({ r, seller, back }: { r: Receipt; seller: Data["seller"]; back: () => void }) {
  const tax = seller.gstRate !== null && r.currency === "INR" ? taxInside(r.amount, seller.gstRate) : null;
  const row = "flex justify-between gap-6 py-2";
  return (
    <div><div className="flex gap-3 print:hidden"><Button variant="secondary" onClick={back}>Back</Button><Button onClick={() => window.print()}>Print or save as PDF</Button></div>
      <article className="mt-6 bg-white p-6 sm:p-10 print:p-0"><h2 className="font-display text-2xl font-bold">Payment receipt</h2><p className="mt-1 text-[var(--muted)]">{r.receipt}, {formatDay(r.at)}</p>
        <div className="mt-6 text-sm"><p className="font-semibold">{seller.name || "LaunchLayer"}</p>{seller.address && <p className="whitespace-pre-line">{seller.address}</p>}{seller.gstin && <p>GSTIN {seller.gstin}</p>}</div>
        <dl className="mt-6 divide-y divide-[var(--line)] border-y border-[var(--line)] text-sm"><div className={row}><dt>{PRODUCTS[r.sku].name}</dt><dd className="tabular-nums">{money(tax ? tax.net : r.amount, r.currency)}</dd></div>{tax && <div className={row}><dt>GST at {seller.gstRate}%, included in the price</dt><dd className="tabular-nums">{money(tax.tax, r.currency)}</dd></div>}<div className={`${row} font-semibold`}><dt>Paid</dt><dd className="tabular-nums">{money(r.amount, r.currency)}</dd></div>{r.refunds.map((x) => <div key={x.at} className={row}><dt>Refunded {formatDay(x.at)}</dt><dd className="tabular-nums">−{money(x.amount, r.currency)}</dd></div>)}</dl>
        <p className="mt-6 text-sm text-[var(--muted)]">Paid through {r.provider === "paypal" ? "PayPal" : r.provider === "razorpay" ? "Razorpay" : "a test payment"}, reference {r.providerPaymentId}. This is a receipt, not a tax invoice.</p>
      </article></div>
  );
}
