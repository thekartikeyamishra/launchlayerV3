"use client";
// File: src/components/ops/People.tsx
import { useState } from "react";
import { money, PRODUCTS } from "@/lib/billing/plans";
import { formatDay } from "@/lib/dates";
import { can } from "@/lib/roles";
import type { Person, personDetail } from "@/lib/server/ops";
import { Button, TextInput } from "../ui";
import { NoticeBar, panel, useAction, useApi } from "../studio/client";
import { Figure } from "./Overview";
import { useArea } from "./Ops";

type Detail = Awaited<ReturnType<typeof personDetail>>;

export default function People() {
  const { call } = useApi();
  const { busy, notice, run } = useAction();
  const [term, setTerm] = useState("");
  const [people, setPeople] = useState<Person[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  return (
    <div className="space-y-5">
      <form className="flex max-w-lg gap-2" onSubmit={(e) => { e.preventDefault(); setOpen(null); void run("find", async () => { setPeople((await call<{ people: Person[] }>("/api/ops/people", { term })).people); }); }}><TextInput aria-label="Email, user ID or exact name" placeholder="Email, user ID or exact name" value={term} onChange={(e) => setTerm(e.target.value)} /><Button type="submit" disabled={Boolean(busy) || term.trim().length < 3}>Find</Button></form>
      <p className="max-w-xl text-sm text-[var(--muted)]">Every search and profile you open is recorded in the activity log. Look people up only when you need to help them.</p>
      <NoticeBar notice={notice} />
      {people && people.length === 0 && <p className="text-[var(--muted)]">Nobody found.</p>}
      {people?.map((p) => <article key={p.uid} className={panel}><button type="button" aria-expanded={open === p.uid} onClick={() => setOpen(open === p.uid ? null : p.uid)} className="flex w-full flex-wrap justify-between gap-2 p-4 text-left"><span className="font-semibold">{p.name}</span><span className="text-sm text-[var(--muted)]">{p.email ?? p.uid}</span></button>{open === p.uid && <Profile uid={p.uid} />}</article>)}
    </div>
  );
}

function Profile({ uid }: { uid: string }) {
  const { data: d, load, wait, call } = useArea<Detail>(`person?uid=${encodeURIComponent(uid)}`);
  const { role } = useApi();
  const { busy, notice, run } = useAction();
  const [reason, setReason] = useState("");
  if (!d) return <div className="border-t border-[var(--line)] p-4">{wait}</div>;
  const set = (r: string | null) => run("suspend", async () => { await call("/api/ops/suspend", { uid, reason: r }); setReason(""); await load(); return r ? "Suspended." : "Restored."; });
  return (
    <div className="space-y-5 border-t border-[var(--line)] p-4 text-sm">
      <NoticeBar notice={notice} />
      <dl className="grid grid-cols-2 gap-6 sm:grid-cols-4"><Figure label="Joined" value={<span className="text-base">{d.joined ? formatDay(d.joined) : "Unknown"}</span>} /><Figure label="Last seen" value={<span className="text-base">{d.activity ? formatDay(d.activity.lastDay) : "Not since tracking began"}</span>} note={d.activity ? `${d.activity.days} days in all` : undefined} /><Figure label="Email" value={<span className="text-base">{d.emailVerified === null ? "Unknown" : d.emailVerified ? "Verified" : "Not verified"}</span>} /><Figure label="Contribution" value={d.contribution.score} note={d.contribution.level} /></dl>
      <details><summary className="cursor-pointer font-medium">How the contribution figure is made up</summary><ul className="mt-2 space-y-1">{d.contribution.parts.map((p) => <li key={p.label}>{p.label}: {p.points} of {p.max}</li>)}</ul></details>
      {d.plan && <p><span className="font-medium">Plan:</span> {d.plan.order ? `${PRODUCTS[d.plan.order.sku].name}, until ${formatDay(d.plan.until!)}` : "Free"}</p>}
      {d.payments && d.payments.length > 0 && <ul className="space-y-1">{d.payments.map((p) => <li key={p.id}>{formatDay(p.at)}: {money(p.amount, p.currency)} {p.status}{p.refunded ? `, ${money(p.refunded, p.currency)} refunded` : ""}</li>)}</ul>}
      {d.suspension && <p className="font-medium text-red-700">Suspended: {d.suspension.reason}</p>}
      {can(role, "people.manage") && (d.suspension ? <Button variant="secondary" disabled={Boolean(busy)} onClick={() => void set(null)}>Restore account</Button> : <form className="flex max-w-lg gap-2" onSubmit={(e) => { e.preventDefault(); void set(reason); }}><TextInput aria-label="Reason for suspending" placeholder="Reason. The person will see it" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} /><Button type="submit" variant="danger" disabled={Boolean(busy) || reason.trim().length < 5}>Suspend</Button></form>)}
      <p className="text-[var(--muted)]">User ID {d.uid}</p>
    </div>
  );
}
