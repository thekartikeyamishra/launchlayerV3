// File: src/components/studio/Claims.tsx
// Purpose: Review corrections from makers who proved they control the product's website.

"use client";

import { useCallback, useEffect, useState } from "react";
import type { Tool } from "@/lib/directory-types";
import type { Claim } from "@/lib/server/claims-service";
import { Button, EmptyState, Skeleton, TextInput } from "../ui";
import { NoticeBar, panel, useAction, useApi } from "./client";

type Row = Omit<Claim, "token"> & { current: Tool | null };
const FIELDS = [["tagline", "Tagline"], ["description", "Description"], ["bestFor", "Best for"], ["pricing", "Pricing"], ["api", "API"], ["openSource", "Open source"], ["platforms", "Platforms"]] as const;
const show = (v: unknown) => (Array.isArray(v) ? v.join(", ") : typeof v === "boolean" ? (v ? "Yes" : "No") : String(v || "—"));

export default function Claims() {
  const { call } = useApi();
  const { busy, notice, setNotice, run } = useAction();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const load = useCallback(async () => { try { setRows((await call<{ claims: Row[] }>("/api/studio/claims")).claims); } catch (e) { setNotice({ tone: "error", text: (e as Error).message }); setRows([]); } }, [call, setNotice]);
  useEffect(() => { void load(); }, [load]);
  const decide = (r: Row, approve: boolean) => run(r.id, async () => { await call("/api/studio/claims", { id: r.id, approve, note: notes[r.id] ?? "" }); await load(); return approve ? "Approved. The listing updates within about 10 minutes." : "Sent back to the maker."; });
  if (!rows) return <Skeleton className="h-64" />;
  const pending = rows.filter((r) => r.editStatus === "pending" && r.edit);
  return (
    <div className="space-y-5">
      <p className="max-w-xl text-sm text-[var(--muted)]">These makers proved they control the product&apos;s website. Check each change against that site. Claiming never changes ranking.</p>
      <NoticeBar notice={notice} />
      {pending.length === 0 ? <EmptyState title="No changes to review" body={`${rows.filter((r) => r.status === "verified").length} verified makers so far. Their corrections appear here.`} /> : pending.map((r) => (
        <article key={r.id} className={`${panel} p-4`}>
          <h2 className="font-display text-lg font-semibold">{r.toolName} <span className="text-sm font-normal text-[var(--muted)]">from {r.userName}, <a className="underline" href={`https://${r.host}`} target="_blank" rel="noopener nofollow">{r.host}</a></span></h2>
          <dl className="mt-3 divide-y divide-[var(--line)] text-sm">{FIELDS.filter(([k]) => show(r.edit![k]) !== show(r.current?.[k])).map(([k, name]) => <div key={k} className="grid gap-x-6 gap-y-1 py-2.5 sm:grid-cols-[7rem_1fr_1fr]"><dt className="font-medium">{name}</dt><dd className="text-[var(--muted)]"><span className="font-medium">Now: </span>{show(r.current?.[k])}</dd><dd><span className="font-medium">Change to: </span>{show(r.edit![k])}</dd></div>)}</dl>
          <div className="mt-4 flex flex-wrap items-center gap-2"><Button disabled={Boolean(busy)} onClick={() => void decide(r, true)}>Approve</Button><div className="min-w-56 flex-1"><TextInput aria-label={`Reason for ${r.toolName}`} placeholder="Reason, if you send it back" value={notes[r.id] ?? ""} maxLength={500} onChange={(e) => setNotes({ ...notes, [r.id]: e.target.value })} /></div><Button variant="secondary" disabled={Boolean(busy) || (notes[r.id] ?? "").trim().length < 5} onClick={() => void decide(r, false)}>Send back</Button></div>
        </article>
      ))}
    </div>
  );
}
