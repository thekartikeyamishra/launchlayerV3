// File: src/components/studio/Settings.tsx
// Purpose: Connections, crawler policy, score weights, AI spending and the audit log.

"use client";

import { useCallback, useEffect, useState } from "react";
import { CRAWLERS } from "@/lib/content/seo";
import { DIMENSION_LABELS, SCORE_DIMENSIONS } from "@/lib/content/types";
import { formatStamp } from "@/lib/dates";
import type { AuditEntry } from "@/lib/server/audit";
import type { Settings as SettingsData } from "@/lib/server/settings";
import { Button, Skeleton } from "../ui";
import { NoticeBar, panel, useAction, useApi } from "./client";

interface Usage { date: string; calls: number; failed: number; inputTokens: number; outputTokens: number; cachedTokens: number; costUsd: number | null }
interface Data { settings: SettingsData; usage: Usage[]; log: AuditEntry[]; limits: { callsPerDay: number; callsPerUser: number; tokensPerDay: number }; providers: Array<{ id: string; small: string; large: string }>; connectors: Array<{ id: string; name: string; access: string; limits: string; freshness: string; terms: string; setup: string; status: "ready" | "needs_setup" | "not_built" }> }
const STATUS = { ready: ["Connected", "text-[var(--trust-strong)]"], needs_setup: ["Needs setup", "text-[var(--demand)]"], not_built: ["Not offered", "text-[var(--muted)]"] } as const;
const PURPOSE = { search: "Search engines and AI search", user: "Opened when a person asks", training: "May be used to train models" } as const;

export default function Settings() {
  const { call } = useApi();
  const { busy, notice, setNotice, run } = useAction();
  const [d, setD] = useState<Data | null>(null);
  const [s, setS] = useState<SettingsData | null>(null);
  const load = useCallback(async () => {
    try { const x = await call<Data>("/api/studio/settings"); setD(x); setS(x.settings); } catch (e) { setNotice({ tone: "error", text: (e as Error).message }); }
  }, [call, setNotice]);
  useEffect(() => { void load(); }, [load]);
  if (!d || !s) return <div className="space-y-4"><NoticeBar notice={notice} />{!notice && <Skeleton className="h-64" />}</div>;
  const sum = SCORE_DIMENSIONS.reduce((n, k) => n + s.weights[k], 0);
  const dirty = JSON.stringify(s) !== JSON.stringify(d.settings);
  const save = () => run("save", async () => { await call("/api/studio/settings", s, "PUT"); await load(); return "Saved. robots.txt updates within a few minutes."; });
  const h = "font-display text-lg font-bold";

  return (
    <div className="space-y-10">
      <section aria-labelledby="conn"><h2 id="conn" className={h}>Demand sources</h2>
        <ul className={`${panel} mt-3 divide-y divide-[var(--line)] text-sm`}>{d.connectors.map((c) => <li key={c.id}><details className="px-4 py-3"><summary className="cursor-pointer"><span className="font-medium">{c.name}</span> <span className={STATUS[c.status][1]}>{STATUS[c.status][0]}</span></summary><dl className="mt-3 grid gap-x-6 gap-y-1.5 text-[var(--muted)] sm:grid-cols-[7rem_1fr]">{([["Access", c.access], ["Limits", c.limits], ["Freshness", c.freshness], ["Terms", c.terms], ["Setup", c.setup]] as const).map(([k, v]) => <div key={k} className="contents"><dt className="font-medium text-[var(--ink)]">{k}</dt><dd>{v}</dd></div>)}</dl></details></li>)}</ul>
      </section>

      <form className="space-y-10" onSubmit={(e) => { e.preventDefault(); void save(); }}>
        <section aria-labelledby="crawl"><h2 id="crawl" className={h}>Crawler access</h2><p className="mt-1 max-w-2xl text-sm text-[var(--muted)]">Published in robots.txt. Turning off a training crawler does not remove you from that company&apos;s search. Crawlers follow this voluntarily.</p>
          <div className="mt-4 grid gap-8 lg:grid-cols-3">{(["search", "user", "training"] as const).map((p) => <fieldset key={p}><legend className="font-semibold">{PURPOSE[p]}</legend><div className="mt-2 space-y-3">{CRAWLERS.filter((c) => c.purpose === p).map((c) => <label key={c.id} className="flex items-start gap-2.5 text-sm"><input type="checkbox" className="mt-0.5 h-4 w-4 accent-[var(--trust)]" checked={c.locked || s.crawlers[c.id] !== false} disabled={c.locked} onChange={(e) => setS({ ...s, crawlers: { ...s.crawlers, [c.id]: e.target.checked } })} /><span><span className="font-medium">{c.id}</span>{c.locked && <span className="text-[var(--muted)]"> (always on)</span>}<span className="block text-[var(--muted)]">{c.note}</span></span></label>)}</div></fieldset>)}</div>
        </section>
        <section aria-labelledby="weights"><h2 id="weights" className={h}>Topic score weights</h2><p className="mt-1 text-sm text-[var(--muted)]">What matters most when choosing topics. Applied the next time you group questions.</p>
          <div className="mt-4 grid max-w-2xl gap-x-10 gap-y-3 sm:grid-cols-2">{SCORE_DIMENSIONS.map((k) => <label key={k} className="flex items-center justify-between gap-4 text-sm">{DIMENSION_LABELS[k]}<input type="number" min={0} max={100} value={s.weights[k]} onChange={(e) => setS({ ...s, weights: { ...s.weights, [k]: Math.max(0, Math.min(100, Math.floor(Number(e.target.value)) || 0)) } })} className="w-20 rounded-lg border border-[var(--line)] bg-white px-2 py-1.5 text-right tabular-nums" /></label>)}</div>
          <p className={`mt-3 text-sm font-medium ${sum === 100 ? "text-[var(--muted)]" : "text-red-700"}`}>Total {sum}{sum === 100 ? "" : ". Must be 100"}</p>
        </section>
        <div className="space-y-3"><NoticeBar notice={notice} /><Button type="submit" disabled={!dirty || sum !== 100 || Boolean(busy)}>{busy ? "Saving…" : "Save settings"}</Button></div>
      </form>

      <section aria-labelledby="ai"><h2 id="ai" className={h}>AI use</h2>
        <p className="mt-1 max-w-2xl text-sm text-[var(--muted)]">{d.providers.length ? `Connected, in fallback order: ${d.providers.map((p) => `${p.id} (${p.large})`).join(", ")}.` : "No provider is connected. Every feature except AI drafts works without one."} Hard limits: {d.limits.callsPerDay} calls and {d.limits.tokensPerDay.toLocaleString("en-IN")} tokens a day, {d.limits.callsPerUser} calls per person.</p>
        {d.usage.length > 0 && <div className={`${panel} relative mt-3 overflow-x-auto`} tabIndex={0} role="region" aria-label="AI use by day"><table className="w-full min-w-[34rem] text-left text-sm"><thead className="border-b border-[var(--line)] text-[var(--muted)]"><tr>{["Day (UTC)", "Calls", "Failed", "Tokens in", "From cache", "Tokens out", "Cost"].map((x, i) => <th key={x} scope="col" className={`px-4 py-2.5 font-medium ${i ? "text-right" : ""}`}>{x}</th>)}</tr></thead><tbody className="divide-y divide-[var(--line)] tabular-nums">{d.usage.map((u) => <tr key={u.date}><td className="px-4 py-2.5">{u.date}</td>{[u.calls, u.failed, u.inputTokens, u.cachedTokens, u.outputTokens].map((n, i) => <td key={i} className="px-4 py-2.5 text-right">{n.toLocaleString("en-IN")}</td>)}<td className="px-4 py-2.5 text-right">{u.costUsd === null ? "Set prices" : `$${u.costUsd.toFixed(4)}`}</td></tr>)}</tbody></table></div>}
      </section>

      <section aria-labelledby="log"><h2 id="log" className={h}>Activity log</h2>
        {d.log.length === 0 ? <p className="mt-2 text-sm text-[var(--muted)]">Nothing yet.</p> : <ul className={`${panel} mt-3 max-h-[28rem] divide-y divide-[var(--line)] overflow-y-auto text-sm`} tabIndex={0}>{d.log.map((e) => <li key={e.id} className="px-4 py-2.5"><span className="font-medium">{e.name}</span> {e.action.replace(/[._]/g, " ")} <span className="text-[var(--muted)]">{e.detail}</span><span className="block text-[var(--muted)]">{formatStamp(e.at)}</span></li>)}</ul>}
      </section>
    </div>
  );
}
