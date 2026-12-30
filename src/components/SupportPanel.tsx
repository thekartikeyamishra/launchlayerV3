// File: src/components/SupportPanel.tsx
// Purpose: Open a request, see replies, answer, rate.

"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { formatStamp } from "@/lib/dates";
import { searchHelp } from "@/lib/help-data";
import type { Category, Ticket } from "@/lib/server/support";
import { Button, Field, Skeleton, TextArea, TextInput } from "./ui";
import { NoticeBar, panel, useAction, useApi } from "./studio/client";

const CATS: Array<[Category, string]> = [["payment", "Payment or invoice"], ["refund", "Refund request"], ["account", "Account or sign-in"], ["listing", "My listing"], ["bug", "Something is broken"], ["safety", "Safety or a scam"], ["appeal", "Appeal a decision"], ["idea", "Idea or feedback"], ["other", "Something else"]];
const STATUS = { open: "Waiting for us", answered: "We replied", resolved: "Resolved" };

export default function SupportPanel() { return <Suspense fallback={<Skeleton className="h-64" />}><Panel /></Suspense>; }

function Panel() {
  const { call } = useApi();
  const { busy, notice, setNotice, run } = useAction();
  const params = useSearchParams();
  const about = params.get("about");
  const [tickets, setTickets] = useState<Ticket[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [f, setF] = useState({ category: (CATS.find(([c]) => c === params.get("topic"))?.[0] ?? "") as Category | "", subject: about ? `About ${about.slice(0, 60)}` : "", text: "" });
  const [reply, setReply] = useState("");
  const load = useCallback(async () => {
    let list: Ticket[] = [];
    try { list = (await call<{ tickets: Ticket[] }>("/api/support")).tickets; } catch (e) { setNotice({ tone: "error", text: (e as Error).message }); }
    setTickets(list);
  }, [call, setNotice, setTickets]);
  useEffect(() => { void load(); }, [load]);
  const hints = f.subject.trim().length > 4 ? searchHelp(f.subject).slice(0, 3) : [];
  const put = (t: Ticket) => setTickets((l) => (l ?? []).map((x) => (x.id === t.id ? t : x)));

  return (
    <div className="space-y-10">
      <NoticeBar notice={notice} />
      {tickets === null ? <Skeleton className="h-32" /> : tickets.length > 0 && (
        <section aria-labelledby="mine"><h2 id="mine" className="font-display text-xl font-bold">Your requests</h2>
          <ul className="mt-3 space-y-3">{tickets.map((t) => (
            <li key={t.id} className={panel}>
              <button type="button" aria-expanded={open === t.id} onClick={() => { setOpen(open === t.id ? null : t.id); setReply(""); }} className="flex w-full flex-wrap items-baseline justify-between gap-x-4 gap-y-1 p-4 text-left"><span className="font-medium">{t.subject}</span><span className={`text-sm font-medium ${t.status === "answered" ? "text-[var(--trust-strong)]" : "text-[var(--muted)]"}`}>{STATUS[t.status]}</span></button>
              {open === t.id && (
                <div className="space-y-4 border-t border-[var(--line)] p-4">
                  <Messages t={t} />
                  <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void run("reply", async () => { put((await call<{ ticket: Ticket }>("/api/support", { action: "reply", id: t.id, text: reply })).ticket); setReply(""); return "Sent."; }); }}><TextArea aria-label="Your reply" rows={3} value={reply} maxLength={4000} onChange={(e) => setReply(e.target.value)} placeholder={t.status === "resolved" ? "Not solved? Reply to reopen it." : "Add a reply"} /><Button type="submit" variant="secondary" disabled={Boolean(busy) || reply.trim().length < 10}>Send reply</Button></form>
                  {t.status === "resolved" && (t.rating ? <p className="text-sm text-[var(--muted)]">You rated this {t.rating} out of 5. Thank you.</p> : <fieldset className="text-sm"><legend className="font-medium">How did we do?</legend><div className="mt-2 flex flex-wrap gap-2">{[1, 2, 3, 4, 5].map((n) => <Button key={n} variant="secondary" disabled={Boolean(busy)} aria-label={`${n} out of 5`} onClick={() => void run("rate", async () => { put((await call<{ ticket: Ticket }>("/api/support", { action: "rate", id: t.id, rating: n })).ticket); })}>{n}</Button>)}</div></fieldset>)}
                  <p className="text-sm text-[var(--muted)]">Reference {t.id}</p>
                </div>
              )}
            </li>
          ))}</ul>
        </section>
      )}
      <section aria-labelledby="new"><h2 id="new" className="font-display text-xl font-bold">New request</h2>
        <form className="mt-4 max-w-xl space-y-4" onSubmit={(e) => { e.preventDefault(); void run("open", async () => { await call("/api/support", { action: "open", ...f }); setF({ category: "", subject: "", text: "" }); await load(); return "Sent. Our reply will appear on this page."; }); }}>
          <Field label="What is it about?" htmlFor="s-cat"><select id="s-cat" required value={f.category} onChange={(e) => setF({ ...f, category: e.target.value as Category })} className="w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm"><option value="" disabled>Choose one</option>{CATS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></Field>
          <Field label="Subject" htmlFor="s-sub"><TextInput id="s-sub" required minLength={5} maxLength={120} value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} /></Field>
          {hints.length > 0 && <div className="text-sm"><p className="font-medium">This may already be answered:</p><ul className="mt-1 space-y-1">{hints.map((h) => <li key={h.id}><Link href={`/help#${h.id}`} target="_blank" className="text-[var(--trust-strong)] underline underline-offset-2">{h.q}</Link></li>)}</ul></div>}
          <Field label="Details" htmlFor="s-text" hint="Never send passwords, one-time codes or full card numbers. For a payment, include the receipt or order number."><TextArea id="s-text" required minLength={10} maxLength={4000} rows={6} value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} /></Field>
          <Button type="submit" disabled={Boolean(busy) || !f.category}>{busy === "open" ? "Sending…" : "Send"}</Button>
        </form>
      </section>
    </div>
  );
}

export function Messages({ t }: { t: Ticket }) {
  return <ol className="space-y-4">{t.messages.map((m, i) => <li key={i} className={`border-l-2 pl-4 ${m.from === "staff" ? "border-[var(--trust)]" : "border-[var(--line)]"}`}><p className="text-sm"><span className="font-semibold">{m.from === "staff" ? `${m.name}, LaunchLayer` : m.name}</span> <span className="text-[var(--muted)]">{formatStamp(m.at)}</span></p><p className="mt-1 whitespace-pre-wrap break-words">{m.text}</p></li>)}</ol>;
}
