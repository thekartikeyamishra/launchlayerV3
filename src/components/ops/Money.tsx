"use client";
// File: src/components/ops/Money.tsx
// Purpose: Subscriptions, payments and refunds.
import { useMemo, useState } from "react";
import { refundable, type Order, type Payment, type Revenue } from "@/lib/billing/logic";
import { money, PRODUCTS } from "@/lib/billing/plans";
import { formatDay, formatStamp } from "@/lib/dates";
import { can } from "@/lib/roles";
import { Button, TextInput } from "../ui";
import { NoticeBar, panel, Tabs, useAction, useApi } from "../studio/client";
import { useArea } from "./Ops";

interface Data { orders: Order[]; payments: Payment[]; totals: Revenue[]; reconcile: { at: string; checked: number; waiting?: number; changed: string[]; failed: string[] } | null }
const STATUS: Record<Order["status"], string> = { created: "Not paid", pending: "Processing", paid: "Paid", active: "Active", past_due: "Payment overdue", cancelled: "Cancelled", expired: "Ended", failed: "Failed", refunded: "Refunded" };

export default function Money() {
  const { data, load, wait, call } = useArea<Data>("money");
  const { role } = useApi();
  const { busy, notice, run } = useAction();
  const [tab, setTab] = useState<"payments" | "orders">("payments");
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const match = (...s: string[]) => s.join(" ").toLowerCase().includes(q.trim().toLowerCase());
  const orders = useMemo(() => new Map((data?.orders ?? []).map((o) => [o.id, o])), [data]);
  if (!data) return wait;
  const pays = data.payments.filter((p) => match(p.receipt, p.uid, p.providerPaymentId, orders.get(p.orderId)?.email ?? ""));
  const ords = data.orders.filter((o) => (!status || o.status === status) && match(o.id, o.uid, o.email, o.ref));
  const r = data.reconcile;
  const sync = (id: string) => run(id, async () => { const { order } = await call<{ order: Order }>("/api/ops/sync", { id }); await load(); return `${order.id} is ${STATUS[order.status].toLowerCase()} at the provider.`; });
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="max-w-xl text-sm text-[var(--muted)]">{r ? `Last checked against the providers ${formatStamp(r.at)}: orders checked: ${r.checked}, corrected: ${r.changed.length}, could not be checked: ${r.failed.length}${r.waiting ? `, waiting for tomorrow: ${r.waiting}` : ""}.` : "Not checked against the providers yet. This also runs every day."}</p>{can(role, "billing.refund") && <Button variant="secondary" disabled={Boolean(busy)} onClick={() => void run("reconcile", async () => { const x = await call<NonNullable<Data["reconcile"]>>("/api/ops/reconcile", {}); await load(); return `${x.checked} checked, ${x.changed.length} corrected, ${x.failed.length} failed.`; })}>{busy === "reconcile" ? "Checking…" : "Check all with providers"}</Button>}</div>
      <NoticeBar notice={notice} />
      <Tabs label="Payments sections" value={tab} onChange={setTab} tabs={[["payments", "Payments", data.payments.length], ["orders", "Orders and plans", data.orders.length]]} />
      <div className="flex flex-wrap gap-2"><div className="min-w-52 flex-1"><TextInput type="search" aria-label="Find a payment" placeholder="Receipt, order, email or user ID" value={q} onChange={(e) => setQ(e.target.value)} /></div>{tab === "orders" && <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm"><option value="">Any status</option>{Object.entries(STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>}</div>
      {tab === "payments" ? (pays.length === 0 ? <p className="text-[var(--muted)]">No payments{q ? " match" : " yet"}.</p> : <ul className={`${panel} divide-y divide-[var(--line)] text-sm`}>{pays.map((p) => (
        <li key={p.id} className="px-4 py-3"><div className="flex flex-wrap items-center justify-between gap-3"><span><span className="font-medium">{p.receipt || p.providerPaymentId}</span> {orders.get(p.orderId)?.email}<span className="block text-[var(--muted)]">{PRODUCTS[p.sku].name}, {formatDay(p.at)}, {p.provider}{p.fee === null ? "" : `, fee ${money(p.fee, p.currency)}`}</span></span><span className="flex items-center gap-3"><span className="text-right tabular-nums">{money(p.amount, p.currency)}{p.refunded > 0 && <span className="block text-[var(--muted)]">{money(p.refunded, p.currency)} refunded</span>}{p.refundPending > 0 && <span className="block font-medium text-[var(--demand)]">Refund unconfirmed</span>}{p.status !== "captured" && <span className="block font-medium text-red-700">{p.status === "failed" ? "Failed" : "Disputed"}</span>}</span>{p.refundPending > 0 ? <Button variant="secondary" disabled={Boolean(busy)} onClick={() => void sync(p.orderId)}>Check with provider</Button> : can(role, "billing.refund") && refundable(p) > 0 && <Button variant="secondary" aria-expanded={open === p.id} onClick={() => setOpen(open === p.id ? null : p.id)}>Refund</Button>}</span></div>
          {open === p.id && <Refund p={p} busy={busy} submit={(b) => run("refund", async () => { await call("/api/ops/refund", { paymentId: p.id, ...b }); setOpen(null); await load(); return "Refund sent."; })} />}
          {p.refunds.map((x) => <p key={x.at} className="mt-1 text-[var(--muted)]">{formatDay(x.at)}: {money(x.amount, p.currency)} by {x.by}. {x.reason}</p>)}</li>
      ))}</ul>) : (ords.length === 0 ? <p className="text-[var(--muted)]">No orders{q || status ? " match" : " yet"}.</p> : <ul className={`${panel} divide-y divide-[var(--line)] text-sm`}>{ords.map((o) => <li key={o.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"><span><span className="font-medium">{o.email || o.uid}</span><span className="block text-[var(--muted)]">{PRODUCTS[o.sku].name}, {o.provider}, {o.id}</span>{o.problem && <span className="block font-medium text-red-700">{o.problem}</span>}</span><span className="flex items-center gap-3"><span className="text-right"><span className="font-medium">{STATUS[o.status]}</span>{o.periodEnd && <span className="block text-[var(--muted)]">{o.cancelAtPeriodEnd || o.status === "cancelled" ? "Ends" : "Until"} {formatDay(o.periodEnd)}</span>}</span><Button variant="secondary" disabled={Boolean(busy) || !o.ref} onClick={() => void sync(o.id)}>Check</Button></span></li>)}</ul>)}
    </div>
  );
}

function Refund({ p, busy, submit }: { p: Payment; busy: string; submit: (b: { amount: number; reason: string; endAccess: boolean }) => Promise<boolean> }) {
  const max = refundable(p);
  const [amount, setAmount] = useState((max / 100).toFixed(2));
  const [reason, setReason] = useState("");
  const [end, setEnd] = useState(false);
  const minor = Math.round(Number(amount) * 100);
  const ok = Number.isFinite(minor) && minor >= 100 && minor <= max && reason.trim().length >= 5;
  return <form className="mt-4 grid gap-3 border-t border-[var(--line)] pt-4 sm:grid-cols-[9rem_1fr_auto] sm:items-end" onSubmit={(e) => { e.preventDefault(); if (window.confirm(`Refund ${money(minor, p.currency)}? This cannot be undone.`)) void submit({ amount: minor, reason, endAccess: end }); }}><label className="font-medium">Amount, up to {money(max, p.currency)}<TextInput inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label><label className="font-medium">Reason<TextInput value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} /></label><Button type="submit" variant="danger" disabled={!ok || Boolean(busy)}>{busy === "refund" ? "Sending…" : "Send refund"}</Button>{(PRODUCTS[p.sku].kind === "subscription" || PRODUCTS[p.sku].days) && <label className="flex items-center gap-2 sm:col-span-3"><input type="checkbox" checked={end} onChange={(e) => setEnd(e.target.checked)} className="h-4 w-4 accent-[var(--trust)]" />Also end the plan now</label>}</form>;
}
