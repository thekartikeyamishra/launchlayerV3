"use client";
// File: src/components/ops/Small.tsx
// Purpose: Costs, sponsors, safety queue, team and activity log.
import { useState } from "react";
import { COST_FIELDS } from "@/lib/billing/logic";
import { money } from "@/lib/billing/plans";
import { formatDay, formatStamp } from "@/lib/dates";
import { ROLE_INFO, STAFF_ROLES, type StaffRole } from "@/lib/roles";
import type { AuditEntry } from "@/lib/server/audit";
import type { Sponsorship } from "@/lib/server/billing/service";
import type { CostMonth, moderationQueue } from "@/lib/server/ops";
import { Button, EmptyState, TextInput } from "../ui";
import { NoticeBar, panel, useAction } from "../studio/client";
import { useArea } from "./Ops";

const list = `${panel} divide-y divide-[var(--line)] text-sm`;
const row = "flex flex-wrap items-center justify-between gap-3 px-4 py-3";
const LABELS: Record<(typeof COST_FIELDS)[number], string> = { hosting: "Hosting", database: "Database and storage", services: "AI and other services", marketing: "Marketing", support: "Support", other: "Everything else" };

export function Costs() {
  const { data, load, wait, call } = useArea<{ months: CostMonth[] }>("costs");
  const { busy, notice, run } = useAction();
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [f, setF] = useState<Record<string, string>>({});
  if (!data) return wait;
  const saved = data.months.find((m) => m.id === month);
  const val = (k: string) => f[k] ?? (saved ? String((saved[k as keyof CostMonth] as number | null) ?? "") : "");
  const major = (k: string) => f[k] ?? (saved ? String((saved[k as (typeof COST_FIELDS)[number]] ?? 0) / 100) : "");
  const minor = (k: string) => Math.round(Number(major(k) || 0) * 100);
  return (
    <form className="max-w-2xl space-y-5" onSubmit={(e) => { e.preventDefault(); void run("save", async () => { await call("/api/ops/costs", { id: month, ...Object.fromEntries([...COST_FIELDS, "ads"].map((k) => [k, minor(k)])), newCustomers: Math.floor(Number(val("newCustomers") || 0)), usdInr: Number(val("usdInr")) || null }); setF({}); await load(); return "Saved. The overview now uses these figures."; }); }}>
      <p className="text-sm text-[var(--muted)]">Enter what the bills say, in rupees. Payment fees are added for you. If AI is billed in dollars, convert it at the rate on your card statement.</p><NoticeBar notice={notice} />
      <label className="block max-w-48 text-sm font-medium">Month<TextInput type="month" value={month} onChange={(e) => { setMonth(e.target.value); setF({}); }} /></label>
      <div className="grid gap-4 sm:grid-cols-2">{COST_FIELDS.map((k) => <label key={k} className="text-sm font-medium">{LABELS[k]}<TextInput inputMode="decimal" value={major(k)} placeholder="0" onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>)}<label className="text-sm font-medium">Income from ads<TextInput inputMode="decimal" value={major("ads")} placeholder="0" onChange={(e) => setF({ ...f, ads: e.target.value })} /></label><label className="text-sm font-medium">New paying customers<TextInput inputMode="numeric" value={val("newCustomers")} placeholder="0" onChange={(e) => setF({ ...f, newCustomers: e.target.value })} /></label><label className="text-sm font-medium">Rupees for one dollar<TextInput inputMode="decimal" value={val("usdInr")} placeholder="Only if you had dollar sales" onChange={(e) => setF({ ...f, usdInr: e.target.value })} /></label></div>
      <Button type="submit" disabled={Boolean(busy) || Object.values(f).some((v) => v !== "" && !(Number(v) >= 0))}>Save month</Button>
      {data.months.length > 0 && <ul className={list}>{data.months.map((m) => <li key={m.id} className={row}><span className="font-medium">{m.id}</span><span className="tabular-nums">{money(COST_FIELDS.reduce((n, k) => n + m[k], 0), "INR")}, entered by {m.by}</span></li>)}</ul>}
    </form>
  );
}

const SP: Record<Sponsorship["status"], string> = { requested: "Waiting for a decision", approved: "Approved, not paid", rejected: "Sent back", paid: "Booked", refunded: "Refunded", withdrawn: "Withdrawn" };
export function Sponsors() {
  const { data, load, wait, call } = useArea<{ sponsorships: Sponsorship[] }>("sponsors");
  const { busy, notice, run } = useAction();
  const [notes, setNotes] = useState<Record<string, string>>({});
  if (!data) return wait;
  const decide = (s: Sponsorship, approve: boolean) => run(s.id, async () => { await call("/api/ops/sponsor", { id: s.id, approve, note: notes[s.id] ?? "" }); await load(); return approve ? "Approved. The maker can pay now." : "Sent back."; });
  return (
    <div className="space-y-5"><p className="max-w-xl text-sm text-[var(--muted)]">Approve only plain, true wording from a product we would list anyway. Three run at a time, always labelled “Sponsored”.</p><NoticeBar notice={notice} />
      {data.sponsorships.length === 0 ? <EmptyState title="No requests yet" body="Verified makers can ask for a placement from Manage your listing." /> : <ul className={list}>{data.sponsorships.map((s) => <li key={s.id} className="px-4 py-3"><div className="flex flex-wrap justify-between gap-2"><span><a href={`/tools/${s.slug}`} target="_blank" rel="noopener" className="font-medium hover:underline">{s.toolName}</a><span className="block">“{s.blurb}”</span></span><span className="text-right"><span className="font-medium">{SP[s.status]}</span>{s.startsAt && <span className="block text-[var(--muted)]">{formatDay(s.startsAt)} to {formatDay(s.endsAt!)}</span>}</span></div>{s.status === "requested" && <div className="mt-3 flex flex-wrap gap-2"><Button disabled={Boolean(busy)} onClick={() => void decide(s, true)}>Approve</Button><div className="min-w-48 flex-1"><TextInput aria-label={`Reason for ${s.toolName}`} placeholder="Reason, if you send it back" value={notes[s.id] ?? ""} onChange={(e) => setNotes({ ...notes, [s.id]: e.target.value })} /></div><Button variant="secondary" disabled={Boolean(busy) || (notes[s.id] ?? "").trim().length < 5} onClick={() => void decide(s, false)}>Send back</Button></div>}{s.note && <p className="mt-1 text-[var(--muted)]">{s.note}</p>}</li>)}</ul>}
    </div>
  );
}

export function Safety() {
  const { data, load, wait, call } = useArea<Awaited<ReturnType<typeof moderationQueue>>>("safety");
  const { busy, notice, run } = useAction();
  if (!data) return wait;
  const act = (body: object, done: string) => run("act", async () => { await call("/api/ops/safety", body); await load(); return done; });
  return (
    <div className="space-y-8"><NoticeBar notice={notice} />
      <section><h2 className="font-display text-lg font-bold">Reported content</h2>{data.reports.length === 0 ? <p className="mt-2 text-sm text-[var(--muted)]">Nothing to review.</p> : <ul className={`${list} mt-3`}>{data.reports.map((r) => { const [, kind, post] = /^(demandPosts|stacks)\/([\w-]+)$/.exec(r.targetPath) ?? []; return <li key={r.id} className={row}><span className="min-w-0"><span className="font-medium">{r.targetLabel || r.targetPath}</span><span className="block text-[var(--muted)]">{r.reason}</span></span><span className="flex gap-2">{post && <><a href={`/${kind === "stacks" ? "stacks" : "demand"}/${post}`} target="_blank" rel="noopener" className="self-center font-medium underline">Open</a><Button variant="danger" disabled={Boolean(busy)} onClick={() => { if (window.confirm("Take this post down?")) void act({ action: "report", id: r.id, takeDown: true }, "Taken down."); }}>Take down</Button></>}<Button variant="secondary" disabled={Boolean(busy)} onClick={() => void act({ action: "report", id: r.id, takeDown: false }, "Closed with no action.")}>No action</Button></span></li>; })}</ul>}</section>
      <section><h2 className="font-display text-lg font-bold">Reported links</h2>{data.links.length === 0 ? <p className="mt-2 text-sm text-[var(--muted)]">Nothing to review.</p> : <ul className={`${list} mt-3`}>{data.links.map((l) => <li key={l.id} className={row}><span className="min-w-0"><span className="break-all font-medium">{l.host}</span><span className="block break-all text-[var(--muted)]">{l.kind === "unsafe" ? "Reported as unsafe" : "Our warning is said to be wrong"}: {l.url}</span></span><Button variant="secondary" disabled={Boolean(busy)} onClick={() => void act({ action: "link", id: l.id }, "Closed.")}>Mark as handled</Button></li>)}</ul>}<p className="mt-2 max-w-xl text-sm text-[var(--muted)]">Do not open these on a work device without care. Appeals against suspensions arrive in Support.</p></section>
    </div>
  );
}

export function Team() {
  const { data, load, wait, call } = useArea<{ team: Array<{ uid: string; role: StaffRole; name: string; email: string }> }>("team");
  const { busy, notice, run } = useAction();
  const [f, setF] = useState({ uid: "", role: "support" as StaffRole, name: "", email: "" });
  if (!data) return wait;
  const set = (b: { uid: string; role: StaffRole | null; name: string; email: string }, done: string) => run("team", async () => { await call("/api/ops/team", b); await load(); return done; });
  const select = (v: StaffRole, on: (r: StaffRole) => void, l: string) => <select aria-label={l} value={v} disabled={Boolean(busy)} onChange={(e) => on(e.target.value as StaffRole)} className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm">{STAFF_ROLES.map((r) => <option key={r} value={r}>{ROLE_INFO[r].label}</option>)}</select>;
  return (
    <div className="space-y-8"><NoticeBar notice={notice} />
      {data.team.length > 0 && <ul className={list}>{data.team.map((m) => <li key={m.uid} className={row}><span><span className="font-medium">{m.name || "No name"}</span><span className="block text-[var(--muted)]">{m.email || m.uid}</span></span><span className="flex gap-2">{select(m.role, (role) => { if (window.confirm(`Make ${m.name || m.uid} ${ROLE_INFO[role].label}?`)) void set({ ...m, role }, "Role changed."); }, `Role for ${m.name || m.uid}`)}<Button variant="danger" disabled={Boolean(busy)} onClick={() => { if (window.confirm(`Remove ${m.name || m.uid} from the team?`)) void set({ ...m, role: null }, "Removed."); }}>Remove</Button></span></li>)}</ul>}
      <form className="max-w-2xl space-y-4" onSubmit={(e) => { e.preventDefault(); void set(f, "Added. They have access the next time they load the site.").then((ok) => { if (ok) setF({ uid: "", role: "support", name: "", email: "" }); }); }}><h2 className="font-display text-lg font-bold">Add someone</h2><p className="text-sm text-[var(--muted)]">They create an ordinary account first. Find their user ID in People.</p><div className="grid gap-4 sm:grid-cols-2">{(["uid", "name", "email"] as const).map((k) => <label key={k} className="text-sm font-medium">{{ uid: "User ID", name: "Name", email: "Email, for your records" }[k]}<TextInput required={k !== "email"} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} /></label>)}<div className="text-sm font-medium">Role<div>{select(f.role, (role) => setF({ ...f, role }), "Role for the new person")}</div><p className="mt-1 font-normal text-[var(--muted)]">{ROLE_INFO[f.role].summary}</p></div></div><Button type="submit" disabled={Boolean(busy)}>Add to team</Button></form>
      <section><h2 className="font-display text-lg font-bold">What each role can do</h2><dl className="mt-3 grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">{STAFF_ROLES.map((r) => <div key={r}><dt className="font-medium">{ROLE_INFO[r].label}</dt><dd className="text-[var(--muted)]">{ROLE_INFO[r].summary}</dd></div>)}</dl></section>
    </div>
  );
}

export function AuditLog() {
  const { data, wait } = useArea<{ log: AuditEntry[] }>("audit");
  if (!data) return wait;
  return data.log.length === 0 ? <p className="text-[var(--muted)]">Nothing recorded yet.</p> : <ul className={list}>{data.log.map((e) => <li key={e.id} className="px-4 py-2.5"><span className="font-medium">{e.name}</span> <span className="text-[var(--muted)]">({e.role})</span> {e.action.replace(/[._]/g, " ")}: {e.target}{e.detail && <span className="text-[var(--muted)]">, {e.detail}</span>}<span className="block text-[var(--muted)]">{formatStamp(e.at)}</span></li>)}</ul>;
}
