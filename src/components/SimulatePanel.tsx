"use client";
// File: src/components/SimulatePanel.tsx
import Link from "next/link";
import { Button } from "./ui";
import { NoticeBar, useAction, useApi } from "./studio/client";

export default function SimulatePanel({ payRef, order }: { payRef: string; order: string }) {
  const { call } = useApi();
  const { busy, notice, run } = useAction();
  const go = (step: string, done: string) => run(step, async () => { await call("/api/ops/simulate", { ref: payRef, step }); return done; });
  return (
    <div className="mx-auto max-w-md space-y-5"><h1 className="font-display text-2xl font-bold">Test payment</h1><p className="text-[var(--muted)]">No money moves. Each button changes the pretend provider and sends us its message.</p><NoticeBar notice={notice} />
      <div className="flex flex-col gap-2"><Button disabled={Boolean(busy)} onClick={() => void go("pay", "Paid.")}>Pay</Button>{([["fail", "Decline the payment"], ["renew", "Renew for another period"], ["miss", "Miss a renewal"]] as const).map(([s, l]) => <Button key={s} variant="secondary" disabled={Boolean(busy)} onClick={() => void go(s, `Done: ${l.toLowerCase()}.`)}>{l}</Button>)}</div>
      <Link href={`/billing?order=${order}`} className="font-semibold text-[var(--trust-strong)] underline underline-offset-2">Return to Billing</Link></div>
  );
}
