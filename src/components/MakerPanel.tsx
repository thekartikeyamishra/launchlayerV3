// File: src/components/MakerPanel.tsx
// Purpose: Claim → verify → correct, for one or more products.

"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { logEvent } from "@/lib/analytics";
import { PRICING_LABELS, type PricingModel, type Tool } from "@/lib/directory-types";
import type { MySubmission } from "@/lib/server/submissions";
import type { Claim, ListingEdit } from "@/lib/server/claims-service";
import { Button, Field, Skeleton, TextArea, TextInput } from "./ui";
import { LineChart } from "./ops/charts";
import { NoticeBar, panel, useAction, useApi } from "./studio/client";

type Row = Claim & { current: Tool | null; saves: number; series: Array<{ day: string; views: number; clicks: number }>; demand: Array<{ topic: string; asked: number }> };
interface Data { claims: Row[]; pro: boolean }

export default function MakerPanel({ tools }: { tools: Array<{ slug: string; name: string }> }) {
  const { call } = useApi();
  const { busy, notice, setNotice, run } = useAction();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [pro, setPro] = useState(false);
  const [name, setName] = useState("");
  const [sent, setSent] = useState<MySubmission[]>([]);
  const load = useCallback(async () => { void call<{ submissions: MySubmission[] }>("/api/submissions").then((r) => setSent(r.submissions)).catch(() => undefined); try { const d = await call<Data>("/api/claims"); setRows(d.claims); setPro(d.pro); } catch (e) { setNotice({ tone: "error", text: (e as Error).message }); setRows([]); } }, [call, setNotice]);
  useEffect(() => { void load(); }, [load]);
  const chosen = tools.find((t) => t.name.toLowerCase() === name.trim().toLowerCase());
  return (
    <div className="space-y-6">
      <NoticeBar notice={notice} />
      {rows !== null && sent.filter((s) => !rows.some((r) => r.slug && r.slug === s.slug)).length > 0 && <section aria-labelledby="sent" className={`${panel} p-5`}><h2 id="sent" className="font-display text-xl font-bold">What you sent us</h2><ul className="mt-3 divide-y divide-[var(--line)]">{sent.filter((s) => !rows.some((r) => r.slug && r.slug === s.slug)).map((s) => (
        <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><span><span className="font-semibold">{s.name}</span><span className="block text-[var(--muted)]">{s.status === "pending" ? "A person is going to read it. You will get a notification here either way." : s.status === "approved" ? "Live. Claim it to see how many people looked and clicked." : `Sent back: ${s.note || "it did not fit our policy."}`}</span></span>
          {s.status === "approved" ? <span className="flex gap-2"><Link href={`/tools/${s.slug}`} className="press rounded-lg border border-[var(--line)] px-4 py-2 text-sm font-semibold">See it</Link><Button disabled={Boolean(busy)} onClick={() => void run("start", async () => { await call("/api/claims", { action: "start", slug: s.slug }); logEvent("listing.claimed.v1"); await load(); return `Next: prove you control ${s.name}'s website.`; })}>Claim it</Button></span> : s.status === "rejected" ? <Link href="/submit" className="press rounded-lg border border-[var(--line)] px-4 py-2 text-sm font-semibold">Send it again</Link> : null}</li>))}</ul></section>}
      {rows === null ? <Skeleton className="h-40" /> : rows.map((r) => <ClaimCard key={r.id} r={r} pro={pro} busy={busy} run={run} call={call} reload={load} />)}
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); if (chosen) void run("start", async () => { await call("/api/claims", { action: "start", slug: chosen.slug }); logEvent("listing.claimed.v1"); setName(""); await load(); return `Next: prove you control ${chosen.name}'s website.`; }); }}>
        <div className="min-w-60 flex-1"><Field label={rows?.length ? "Claim another product" : "Which product do you make?"} htmlFor="pick" hint={name.trim().length > 2 && !chosen ? "Pick a name from the list." : undefined}><TextInput id="pick" list="tools" value={name} autoComplete="off" onChange={(e) => setName(e.target.value)} placeholder="Start typing its name" /></Field><datalist id="tools">{tools.map((t) => <option key={t.slug} value={t.name} />)}</datalist></div>
        <Button type="submit" disabled={!chosen || Boolean(busy)}>{busy === "start" ? "Starting…" : "Claim it"}</Button>
      </form>
      <p className="text-sm text-[var(--muted)]">Not listed yet? <Link href="/submit" className="font-medium text-[var(--trust-strong)] hover:underline">Submit it for free</Link>.</p>
    </div>
  );
}

function ClaimCard({ r, pro, busy, run, call, reload }: { r: Row; pro: boolean; busy: string; run: ReturnType<typeof useAction>["run"]; call: ReturnType<typeof useApi>["call"]; reload: () => Promise<void> }) {
  const [editing, setEditing] = useState(false);
  const tag = `<meta name="launchlayer-verification" content="${r.token}">`;
  const post = (b: object) => call("/api/claims", b);
  const code = "mt-1.5 block overflow-x-auto rounded-lg bg-[var(--ink)] px-3 py-2.5 font-mono text-[13px] text-white";
  return (
    <section className={`${panel} p-5`} aria-label={r.toolName}>
      <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="font-display text-xl font-bold">{r.toolName}</h2><p className={`text-sm font-medium ${r.status === "verified" ? "text-[var(--trust-strong)]" : "text-[var(--demand)]"}`}>{r.status === "verified" ? "Ownership verified" : "Not verified yet"}</p></div>
      {r.status === "pending" ? (
        <div className="mt-4 space-y-4 text-sm">
          <p>Do <strong>one</strong> of these on {r.host}, publish it, then check.</p>
          <div>Add this tag inside the <code>&lt;head&gt;</code> of the page your listing links to:<code className={code} tabIndex={0}>{tag}</code></div>
          <div>Or put only this code in a text file at <span className="break-all font-medium">https://{r.host}/.well-known/launchlayer-verification.txt</span>:<code className={code} tabIndex={0}>{r.token}</code></div>
          <Button disabled={Boolean(busy)} onClick={() => void run("verify", async () => { await post({ action: "verify", id: r.id }); await reload(); return `${r.toolName} is verified. You can remove the code now.`; })}>{busy === "verify" ? "Checking your site…" : "Check now"}</Button>
        </div>
      ) : (
        <div className="mt-3 text-sm">
          <p className="text-[var(--muted)]">{r.saves === 1 ? "1 person has" : `${r.saves} people have`} saved it. <Link href={`/tools/${r.slug}`} className="font-medium text-[var(--trust-strong)] hover:underline">View listing</Link></p>
          {r.editStatus === "pending" && <p className="mt-2 font-medium">Your changes are waiting for an editor.</p>}
          {r.editStatus === "approved" && <p className="mt-2 font-medium text-[var(--trust-strong)]">Your last changes were approved.</p>}
          {r.editStatus === "rejected" && <p className="mt-2 font-medium text-[var(--demand)]">An editor sent your changes back: {r.editNote}</p>}
          {editing && r.current ? <EditForm initial={r.edit ?? r.current} busy={Boolean(busy)} cancel={() => setEditing(false)} submit={(edit) => void run("edit", async () => { await post({ action: "edit", id: r.id, edit }); setEditing(false); await reload(); return "Sent to an editor."; })} /> : <div className="mt-4"><Button variant="secondary" onClick={() => setEditing(true)}>{r.editStatus === "pending" ? "Change my request" : "Correct details"}</Button></div>}
          <Insights r={r} pro={pro} />
          <SponsorRequest r={r} busy={busy} run={run} call={call} />
        </div>
      )}
      <button type="button" disabled={Boolean(busy)} className="mt-4 text-sm font-medium text-[var(--muted)] hover:text-red-700" onClick={() => { if (window.confirm(`Withdraw your claim on ${r.toolName}? The listing stays as it is.`)) void run("withdraw", async () => { await post({ action: "withdraw", id: r.id }); await reload(); return "Claim withdrawn."; }); }}>Withdraw claim</button>
    </section>
  );
}

function EditForm({ initial, busy, submit, cancel }: { initial: ListingEdit | Tool; busy: boolean; submit: (e: ListingEdit) => void; cancel: () => void }) {
  const [f, setF] = useState<ListingEdit>({ tagline: initial.tagline, description: initial.description, bestFor: initial.bestFor, pricing: initial.pricing, api: initial.api, openSource: initial.openSource, platforms: initial.platforms });
  const [platforms, setPlatforms] = useState(initial.platforms.join(", "));
  return (
    <form className="mt-4 space-y-4" onSubmit={(e) => { e.preventDefault(); submit({ ...f, platforms: platforms.split(",").map((s) => s.trim()).filter(Boolean) }); }}>
      <Field label="One-line summary" htmlFor="e-tag"><TextInput id="e-tag" value={f.tagline} minLength={10} maxLength={120} required onChange={(e) => setF({ ...f, tagline: e.target.value })} /></Field>
      <Field label="Description" htmlFor="e-desc" hint="Plain facts. Editors remove marketing claims."><TextArea id="e-desc" rows={5} value={f.description} minLength={60} maxLength={1200} required onChange={(e) => setF({ ...f, description: e.target.value })} /></Field>
      <Field label="Best for" htmlFor="e-best"><TextInput id="e-best" value={f.bestFor} maxLength={200} onChange={(e) => setF({ ...f, bestFor: e.target.value })} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Pricing" htmlFor="e-price"><select id="e-price" value={f.pricing} onChange={(e) => setF({ ...f, pricing: e.target.value as PricingModel })} className="w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm">{(Object.keys(PRICING_LABELS) as PricingModel[]).map((p) => <option key={p} value={p}>{PRICING_LABELS[p]}</option>)}</select></Field>
        <Field label="Platforms" htmlFor="e-plat" hint="Separate with commas."><TextInput id="e-plat" value={platforms} required onChange={(e) => setPlatforms(e.target.value)} /></Field>
      </div>
      <div className="flex flex-wrap gap-6"><label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-[var(--trust)]" checked={f.api} onChange={(e) => setF({ ...f, api: e.target.checked })} />Has an API</label><label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-[var(--trust)]" checked={f.openSource} onChange={(e) => setF({ ...f, openSource: e.target.checked })} />Open source or open weights</label></div>
      <div className="flex gap-2"><Button type="submit" disabled={busy}>Send for review</Button><Button type="button" variant="ghost" onClick={cancel}>Cancel</Button></div>
    </form>
  );
}

function Insights({ r, pro }: { r: Row; pro: boolean }) {
  const total = (k: "views" | "clicks") => r.series.reduce((n, d) => n + d[k], 0);
  const save = () => {
    const url = URL.createObjectURL(new Blob([["day,views,visits", ...r.series.map((d) => `${d.day},${d.views},${d.clicks}`)].join("\n")], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `launchlayer-${r.slug}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };
  return (
    <section className="mt-6 border-t border-[var(--line)] pt-5" aria-label={`Figures for ${r.toolName}`}>
      <p><strong className="tabular-nums">{total("views").toLocaleString("en-IN")}</strong> views and <strong className="tabular-nums">{total("clicks").toLocaleString("en-IN")}</strong> visits to your site in the last {r.series.length} days.</p>
      <div className="mt-4 grid gap-8 md:grid-cols-2"><LineChart title="Listing views" unit="views" points={r.series.map((d) => ({ day: d.day, value: d.views }))} /><LineChart title="Visits to your site" unit="visits" points={r.series.map((d) => ({ day: d.day, value: d.clicks }))} /></div>
      {pro ? <div className="mt-5 space-y-4"><Button variant="secondary" onClick={save}>Download as a spreadsheet</Button><div><h3 className="font-semibold">What people ask that fits {r.toolName}</h3>{r.demand.length === 0 ? <p className="mt-1 text-[var(--muted)]">Nothing yet. This fills up as people search and ask.</p> : <ul className="mt-2 space-y-1">{r.demand.map((d) => <li key={d.topic} className="flex justify-between gap-4"><span>{d.topic}</span><span className="tabular-nums text-[var(--muted)]">{d.asked}</span></li>)}</ul>}</div></div> : <p className="mt-4 text-[var(--muted)]">Maker Pro shows 90 days and the questions people ask that fit your product. <Link href="/pricing" className="font-medium text-[var(--trust-strong)] underline underline-offset-2">See pricing</Link></p>}
    </section>
  );
}

function SponsorRequest({ r, busy, run, call }: { r: Row; busy: string; run: ReturnType<typeof useAction>["run"]; call: ReturnType<typeof useApi>["call"] }) {
  const [open, setOpen] = useState(false);
  const [blurb, setBlurb] = useState("");
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="mt-5 font-medium text-[var(--trust-strong)] underline underline-offset-2">Request a sponsored placement</button>;
  return (
    <form className="mt-5 max-w-lg space-y-3 border-t border-[var(--line)] pt-5" onSubmit={(e) => { e.preventDefault(); void run("sponsor", async () => { await call("/api/billing", { action: "sponsor", slug: r.slug, blurb }); logEvent("sponsor.requested.v1"); setOpen(false); setBlurb(""); return "Sent to an editor. If they approve it, you can pay in Billing. Nothing is charged before that."; }); }}>
      <Field label="Your line, up to 90 characters" htmlFor={`sp-${r.slug}`} hint="Say plainly what it does. No prices, superlatives or links. It appears under a “Sponsored” label for 30 days."><TextInput id={`sp-${r.slug}`} value={blurb} minLength={15} maxLength={90} required onChange={(e) => setBlurb(e.target.value)} /></Field>
      <div className="flex gap-2"><Button type="submit" disabled={Boolean(busy)}>Send for review</Button><Button type="button" variant="ghost" onClick={() => setOpen(false)}>Cancel</Button></div>
    </form>
  );
}
