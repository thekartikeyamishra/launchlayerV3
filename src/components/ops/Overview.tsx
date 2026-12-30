// File: src/components/ops/Overview.tsx
// Purpose: How the business is doing. Unknown figures say why, and nothing is estimated.

"use client";

import { useState, type ReactNode } from "react";
import { money } from "@/lib/billing/plans";
import type { Overview as Data } from "@/lib/server/ops";
import { LineChart } from "./charts";
import { useArea } from "./Ops";

const n = (x: number) => x.toLocaleString("en-IN");
const pct = (x: number | null) => (x === null ? "—" : `${(x * 100).toFixed(x > 0 && x < 0.1 ? 1 : 0)}%`);

export function Figure({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) {
  return <div><dt className="text-sm text-[var(--muted)]">{label}</dt><dd className="font-display text-2xl font-bold tabular-nums">{value}</dd>{note && <dd className="text-sm text-[var(--muted)]">{note}</dd>}</div>;
}
const grid = "mt-3 grid grid-cols-2 gap-x-8 gap-y-6 sm:grid-cols-3 lg:grid-cols-5";
const h = "font-display text-lg font-bold";

export default function Overview() {
  const [days, setDays] = useState(30);
  return (
    <div className="space-y-10">
      <label className="flex items-center gap-2 text-sm">Period<select value={days} onChange={(e) => setDays(Number(e.target.value))} className="rounded-lg border border-[var(--line)] bg-white px-2 py-1.5"><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option></select></label>
      <Body key={days} days={days} />
    </div>
  );
}

function Body({ days }: { days: number }) {
  const { data: d, wait } = useArea<Data>(`overview?days=${days}`);
  if (!d) return wait;
  const before = `in the ${days} days before`;
  const r = d.retention;
  const kept = (x: { rate: number | null; people: number }) => (x.rate === null ? "Too early to know" : `of ${n(x.people)} people`);
  const c = d.month.result;
  return (
    <>
      {(!d.job || d.job.late || d.job.failed.length > 0 || d.down.length > 0 || d.moved.length > 0) && <section aria-labelledby="o-attention" className="rounded-2xl bg-[#fff4d6] p-5"><h2 id="o-attention" className={h}>Needs a look</h2><ul className="mt-2 list-disc space-y-1 pl-5">
        {!d.job && <li>The daily check has not run yet. It checks payments, scheduled articles and tool websites. Set CRON_SECRET and the three timers (docs/DEPLOYMENT.md).</li>}
        {d.job?.late && <li>The daily check has not run for more than 36 hours. Look at Cloud Scheduler, or Cron Jobs if you are on Vercel.</li>}
        {d.job && d.job.failed.length > 0 && <li>Part of the last daily check failed: {d.job.failed.join(", ")}. The other parts finished.</li>}
        {d.down.map((t) => <li key={t.slug}>The site of <a href={`/tools/${t.slug}`} className="font-medium underline">{t.name}</a> did not answer three times in a row. Check it, then hide or fix the listing.</li>)}
        {d.moved.map((t) => <li key={t.slug}><a href={`/tools/${t.slug}`} className="font-medium underline">{t.name}</a> now leads to {t.to}. Check that it is the same product.</li>)}
      </ul></section>}
      <section aria-labelledby="o-people"><h2 id="o-people" className={h}>People</h2>
        <dl className={grid}>
          <Figure label="Active today" value={n(d.people.dau)} /><Figure label="Active in 7 days" value={n(d.people.wau)} /><Figure label="Active in 30 days" value={n(d.people.mau)} note={d.people.mau ? `${pct(d.people.dau / d.people.mau)} of them today` : undefined} />
          <Figure label="New" value={n(d.people.fresh)} note={`${n(d.people.freshBefore)} ${before}`} /><Figure label="All accounts" value={n(d.people.users)} />
          <Figure label="Back after 1 day" value={pct(r.d1.rate)} note={kept(r.d1)} /><Figure label="After 7 days" value={pct(r.d7.rate)} note={kept(r.d7)} /><Figure label="After 30 days" value={pct(r.d30.rate)} note={kept(r.d30)} /><Figure label="After 90 days" value={pct(r.d90.rate)} note={kept(r.d90)} />
        </dl>
        <p className="mt-3 max-w-2xl text-sm text-[var(--muted)]">Signed-in people only. Visitors without an account are counted in Google Analytics.</p>
        <div className="mt-6 grid gap-10 lg:grid-cols-2"><LineChart title="Active people a day" unit="people" points={d.daily.map((x) => ({ day: x.day, value: x.active }))} /><LineChart title="Visits sent to makers" note={`${n(d.people.clicks)} in this period, ${n(d.people.clicksBefore)} in the one before. This is the main measure of usefulness.`} unit="visits" points={d.daily.map((x) => ({ day: x.day, value: x.clicks }))} /></div>
      </section>
      <section aria-labelledby="o-money"><h2 id="o-money" className={h}>Revenue</h2>
        {d.revenue.map((x, i) => {
          const p = d.previous[i]!;
          return <div key={x.currency} className="mt-4"><h3 className="font-semibold">{x.currency === "INR" ? "India, in rupees" : "Elsewhere, in dollars"}</h3>
            <dl className={grid}><Figure label="Monthly recurring" value={money(x.mrr, x.currency)} note={`${money(x.arr, x.currency)} a year`} /><Figure label="Subscribers" value={n(x.subscribers)} /><Figure label="Received, less refunds" value={money(x.net, x.currency)} note={`${money(p.net, x.currency)} before`} /><Figure label="Refunded" value={money(x.refunded, x.currency)} note={x.gross ? `${pct(x.refunded / x.gross)} of sales` : undefined} /><Figure label="Per paying person" value={d.arppu[i]!.value === null ? "—" : money(d.arppu[i]!.value!, x.currency)} /><Figure label="Failed payments" value={n(x.failed)} note={x.failed + x.payments ? pct(x.failed / (x.failed + x.payments)) : undefined} /><Figure label="Disputes" value={n(x.disputed)} /><Figure label="Payment fees" value={money(x.fees, x.currency)} note={x.feesUnknown ? `${x.feesUnknown} not reported yet` : undefined} /></dl></div>;
        })}
        <dl className={grid}><Figure label="Lost subscribers" value={d.churn.rate === null ? "—" : pct(d.churn.rate)} note={d.churn.rate === null ? "No subscribers at the start" : `${d.churn.lost} of ${d.churn.atStart}`} /><Figure label="AI calls" value={n(d.ai.calls)} note={d.ai.costUsd === null ? "Set prices to see cost" : `$${d.ai.costUsd.toFixed(2)}`} /></dl>
      </section>
      <section aria-labelledby="o-loop"><h2 id="o-loop" className={h}>Does sharing bring people?</h2>
        <dl className={grid}><Figure label="Requests shared" value={n(d.loop.shared)} /><Figure label="Came through a shared link" value={n(d.loop.arrived)} /><Figure label="Of those, joined in" value={n(d.loop.joined)} note={d.loop.arrived ? pct(d.loop.joined / d.loop.arrived) : undefined} /><Figure label="People for every 10 shares" value={d.loop.shared ? ((d.loop.joined / d.loop.shared) * 10).toFixed(1) : "—"} /></dl>
        <p className="mt-3 max-w-2xl text-sm text-[var(--muted)]">Growth feeds itself only when each new person brings at least one more. If few arrive, work on the words people send. If many arrive and few join, work on the request page. Visitors who block analytics may be missing, so treat these as a direction.</p>
      </section>
      {d.events.length > 0 && <section aria-labelledby="o-events"><h2 id="o-events" className={h}>What people did</h2><dl className={grid}>{d.events.map((e) => <Figure key={e.name} label={e.name} value={n(e.count)} />)}</dl><p className="mt-3 max-w-2xl text-sm text-[var(--muted)]">Totals only. No names, addresses or searches are kept.</p></section>}
      <section aria-labelledby="o-margin"><h2 id="o-margin" className={h}>What is left this month</h2>
        {c ? <dl className={grid}><Figure label="Income" value={money(c.income, "INR")} note="Payments, less refunds, plus ads" /><Figure label="Costs" value={money(c.costs, "INR")} note="Fees and entered costs" /><Figure label="Contribution" value={money(c.result, "INR")} note={c.margin === null ? undefined : `${pct(c.margin)} of income`} /><Figure label="Cost to win a customer" value={c.cac === null ? "—" : money(c.cac, "INR")} note={c.cac === null ? "Enter new customers" : "Marketing ÷ new customers"} /></dl> : <p className="mt-2 max-w-xl text-sm text-[var(--muted)]">Enter this month&apos;s costs{d.month.costs ? " and a dollar rate" : ""} in Costs to see this. We do not guess it.</p>}
        <p className="mt-3 max-w-2xl text-sm text-[var(--muted)]">Lifetime value needs several months of real renewals and cancellations, so it is not shown yet.</p>
      </section>
      <section aria-labelledby="o-support"><h2 id="o-support" className={h}>Support</h2><dl className={grid}><Figure label="Waiting for us" value={n(d.support.open)} /><Figure label="First reply, typical" value={d.support.firstReplyHours === null ? "—" : `${d.support.firstReplyHours.toFixed(1)} h`} /><Figure label="Resolved, typical" value={d.support.resolutionHours === null ? "—" : `${d.support.resolutionHours.toFixed(1)} h`} /><Figure label="Solved in one reply" value={pct(d.support.firstContact)} /><Figure label="Rating" value={d.support.satisfaction === null ? "—" : `${d.support.satisfaction.toFixed(1)} / 5`} note={d.support.rated ? `from ${d.support.rated}` : undefined} /></dl></section>
      {d.partial && <p className="text-sm font-medium text-[var(--demand)]">Figures cover the latest 1,000 orders and payments only. It is time to add stored monthly totals (see docs/ARCHITECTURE.md).</p>}
    </>
  );
}
