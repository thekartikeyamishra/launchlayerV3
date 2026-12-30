"use client";
// File: src/components/ops/Developer.tsx
// Purpose: Is everything connected and working? Shows whether a setting exists, never its value.
import { useState } from "react";
import { formatStamp } from "@/lib/dates";
import { can } from "@/lib/roles";
import type { EventLog } from "@/lib/server/billing/service";
import { Button } from "../ui";
import { NoticeBar, panel, useAction, useApi } from "../studio/client";
import { Figure } from "./Overview";
import { useArea } from "./Ops";

interface Data { dbMs: number; memoryMb: number; node: string; sim: boolean; mode: { razorpay: string; paypal: string }; events: EventLog[]; errors: Array<{ id: string; at: string; message: string }>; plans: Array<{ name: string; state: string; ok: boolean | null }>; env: Array<{ name: string; set: boolean }>; flags: Array<{ id: string; about: string; on: boolean }> }
interface Probe { name: string; ms: number; ok: boolean; note: string }

/** Read-only checks of our own public addresses, run from this browser. */
async function probe(): Promise<Probe[]> {
  const checks: Array<[string, string, (t: string, r: Response) => string | null]> = [
    ["Health", "/api/health", (t) => (t.includes('"ok"') ? null : "Database is not ready")],
    ["Search API", "/api/v1/tools?q=pdf&limit=1", (t) => (t.includes('"tools"') ? null : "Unexpected answer")],
    ["Articles API", "/api/v1/articles", (t) => (t.includes('"articles"') ? null : "Unexpected answer")],
    ["Sitemap", "/sitemap.xml", (t) => (/example\.(com|org)/.test(t) ? "Contains a placeholder address" : t.includes("<urlset") ? null : "Not a sitemap")],
    ["robots.txt", "/robots.txt", (t) => (/example\.(com|org)/.test(t) ? "Contains a placeholder address" : t.includes("Sitemap:") ? null : "No sitemap line")],
    ["ads.txt", "/ads.txt", (t) => (t.includes("google.com, pub-") ? null : "No publisher line. Set NEXT_PUBLIC_ADSENSE_CLIENT and redeploy")],
    ["Private data stays private", "/api/ops/money", (_t, r) => (r.status === 401 ? null : `Expected 401, got ${r.status}`)],
  ];
  return Promise.all(checks.map(async ([name, url, test]) => { const t0 = performance.now(); try { const r = await fetch(url, { cache: "no-store" }); const problem = test(await r.text(), r); return { name, ms: Math.round(performance.now() - t0), ok: !problem, note: problem ?? "Fine" }; } catch { return { name, ms: 0, ok: false, note: "Did not answer" }; } }));
}

export default function Developer() {
  const { data: d, load, wait, call } = useArea<Data>("dev");
  const { role } = useApi();
  const { busy, notice, run } = useAction();
  const [probes, setProbes] = useState<Probe[] | null>(null);
  if (!d) return wait;
  const h = "font-display text-lg font-bold";
  const state = (ok: boolean | null, t: string) => <span className={`font-medium ${ok ? "text-[var(--trust-strong)]" : ok === null ? "text-[var(--muted)]" : "text-red-700"}`}>{t}</span>;
  const list = `${panel} mt-3 divide-y divide-[var(--line)] text-sm`;
  const row = "flex flex-wrap justify-between gap-x-6 gap-y-1 px-4 py-2.5";
  return (
    <div className="space-y-10"><NoticeBar notice={notice} />
      <dl className="grid grid-cols-2 gap-6 sm:grid-cols-4"><Figure label="Database answer" value={`${d.dbMs} ms`} /><Figure label="Memory in use" value={`${d.memoryMb} MB`} /><Figure label="Razorpay" value={d.mode.razorpay} /><Figure label="PayPal" value={d.mode.paypal} /></dl>
      <section><div className="flex flex-wrap items-center justify-between gap-3"><h2 className={h}>Checks</h2><Button variant="secondary" disabled={Boolean(busy)} onClick={() => void run("probe", async () => { setProbes(await probe()); })}>{busy === "probe" ? "Checking…" : "Run checks"}</Button></div>{probes ? <ul className={list}>{probes.map((p) => <li key={p.name} className={row}><span className="font-medium">{p.name}</span><span>{state(p.ok, p.note)} <span className="tabular-nums text-[var(--muted)]">{p.ms} ms</span></span></li>)}</ul> : <p className="mt-2 text-sm text-[var(--muted)]">Reads your public pages and confirms private data is refused. Changes nothing.</p>}</section>
      <section><h2 className={h}>Switches</h2><ul className={list}>{d.flags.map((f) => <li key={f.id}><label className="flex cursor-pointer items-center justify-between gap-4 px-4 py-3"><span><span className="font-medium">{f.id}</span><span className="block text-[var(--muted)]">{f.about}</span></span><input type="checkbox" role="switch" className="h-5 w-5 accent-[var(--trust)]" checked={f.on} disabled={!can(role, "flags") || Boolean(busy)} onChange={(e) => { const on = e.target.checked; if (!on && !window.confirm(`Turn off ${f.id} for everyone?`)) return; void run("flag", async () => { await call("/api/ops/flag", { id: f.id, on }); await load(); return `${f.id} is ${on ? "on" : "off"}.`; }); }} /></label></li>)}</ul></section>
      <section><h2 className={h}>Payment plans at the providers</h2><ul className={list}>{d.plans.map((p) => <li key={p.name} className={row}><span>{p.name}</span>{state(p.ok, p.state)}</li>)}</ul>{d.sim && <p className="mt-2 text-sm text-[var(--muted)]">Local mode: <a className="underline" href="/billing">Billing</a> offers a test payment that can succeed, fail, renew or miss.</p>}</section>
      <section><h2 className={h}>Payment messages</h2>{d.events.length === 0 ? <p className="mt-2 text-sm text-[var(--muted)]">None received. After connecting a provider, send a test event from its dashboard.</p> : <ul className={list}>{d.events.map((e) => <li key={e.id} className={row}><span><span className="font-medium">{e.type}</span> <span className="text-[var(--muted)]">{e.provider}, {formatStamp(e.at)}</span></span><span>{state(e.status === "failed" ? false : e.status === "done" ? true : null, e.status)} <span className="text-[var(--muted)]">{e.note}</span></span></li>)}</ul>}</section>
      <section><h2 className={h}>Server errors</h2>{d.errors.length === 0 ? <p className="mt-2 text-sm text-[var(--muted)]">None recorded.</p> : <ul className={list}>{d.errors.map((e) => <li key={e.id} className="px-4 py-2.5"><span className="break-words font-mono text-[13px]">{e.message}</span><span className="block text-[var(--muted)]">{formatStamp(e.at)}, reference {e.id}</span></li>)}</ul>}</section>
      <section><h2 className={h}>Settings</h2><ul className={list}>{d.env.map((e) => <li key={e.name} className={row}><code className="break-all">{e.name}</code>{state(e.set ? true : null, e.set ? "Set" : "Not set")}</li>)}</ul></section>
    </div>
  );
}
