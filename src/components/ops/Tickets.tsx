"use client";
// File: src/components/ops/Tickets.tsx
import { useState } from "react";
import { formatStamp } from "@/lib/dates";
import type { supportStats, Ticket } from "@/lib/server/support";
import { Messages } from "../SupportPanel";
import { Button, EmptyState, TextArea } from "../ui";
import { NoticeBar, panel, Tabs, useAction } from "../studio/client";
import { useArea } from "./Ops";

export default function Tickets() {
  const { data, load, wait, call } = useArea<{ tickets: Ticket[]; stats: ReturnType<typeof supportStats> }>("support");
  const { busy, notice, run } = useAction();
  const [tab, setTab] = useState<Ticket["status"]>("open");
  const [open, setOpen] = useState<string | null>(null);
  const [text, setText] = useState("");
  if (!data) return wait;
  const of = (s: Ticket["status"]) => data.tickets.filter((t) => t.status === s);
  // Waiting tickets: urgent first, then whoever has waited longest.
  const list = tab === "open" ? of("open").sort((a, b) => (a.priority === b.priority ? a.updatedAt.localeCompare(b.updatedAt) : a.priority === "high" ? -1 : 1)) : of(tab);
  const send = (id: string, resolve: boolean) => run("send", async () => { await call("/api/ops/ticket", { id, text, resolve }); setText(""); setOpen(null); await load(); return resolve ? "Sent and resolved." : "Sent."; });
  return (
    <div className="space-y-5"><NoticeBar notice={notice} />
      <Tabs label="Ticket status" value={tab} onChange={(t) => { setTab(t); setOpen(null); }} tabs={[["open", "Waiting for us", of("open").length], ["answered", "Waiting for them", of("answered").length], ["resolved", "Resolved", of("resolved").length]]} />
      {list.length === 0 ? <EmptyState title="Nothing here" body={tab === "open" ? "Nobody is waiting for a reply." : "No tickets in this list."} /> : <ul className="space-y-3">{list.map((t) => <li key={t.id} className={panel}><button type="button" aria-expanded={open === t.id} onClick={() => { setOpen(open === t.id ? null : t.id); setText(""); }} className="flex w-full flex-wrap items-baseline justify-between gap-x-4 gap-y-1 p-4 text-left"><span><span className="font-medium">{t.subject}</span><span className="block text-sm text-[var(--muted)]">{t.name}, {t.email}, {t.category}</span></span><span className="text-sm text-[var(--muted)]">{t.priority === "high" && t.status === "open" && <span className="mr-2 font-semibold text-[var(--demand)]">Urgent</span>}{formatStamp(t.updatedAt)}</span></button>
        {open === t.id && <div className="space-y-4 border-t border-[var(--line)] p-4"><Messages t={t} /><TextArea aria-label="Reply" rows={4} value={text} maxLength={4000} onChange={(e) => setText(e.target.value)} placeholder="Write to the person. Do not promise a refund here: finance decides." /><div className="flex flex-wrap gap-2"><Button disabled={Boolean(busy) || text.trim().length < 10} onClick={() => void send(t.id, true)}>Reply and resolve</Button><Button variant="secondary" disabled={Boolean(busy) || text.trim().length < 10} onClick={() => void send(t.id, false)}>Reply, keep open</Button></div></div>}</li>)}</ul>}
    </div>
  );
}
