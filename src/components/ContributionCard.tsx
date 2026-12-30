"use client";
// File: src/components/ContributionCard.tsx
// Purpose: What you have added, and exactly how the number is made.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import type { Contribution } from "@/lib/contributions";

export default function ContributionCard() {
  const { user } = useAuth();
  const [c, setC] = useState<Contribution | null>(null);
  useEffect(() => {
    if (!user) return;
    void (async () => { const r = await fetch("/api/me", { headers: { Authorization: `Bearer ${await user.getIdToken()}` } }); if (r.ok) setC(((await r.json()) as { contribution: Contribution }).contribution); })().catch(() => undefined);
  }, [user]);
  if (!c) return null;
  return (
    <section aria-labelledby="contrib"><h2 id="contrib" className="font-display text-lg font-bold">Your contribution</h2>
      <div className="mt-3 rounded-xl border border-[var(--line)] bg-white p-5"><p><span className="font-display text-3xl font-bold tabular-nums">{c.score}</span> <span className="text-[var(--muted)]">of 100, {c.level}</span></p>
        <ul className="mt-4 space-y-2 text-sm">{c.parts.map((p) => <li key={p.label} className="flex justify-between gap-6"><span><span className="font-medium">{p.label}</span><span className="block text-[var(--muted)]">{p.how}</span></span><span className="shrink-0 tabular-nums">{p.points} of {p.max}</span></li>)}</ul>
        <p className="mt-4 text-sm font-medium">Milestones: {c.milestones.filter((m) => m.done).map((m) => m.label).join(", ") || "none yet"}</p>
        <p className="mt-3 text-sm text-[var(--muted)]">Only you and our staff can see this. It never affects ranking, and taking a break never lowers it. Looks wrong? <Link href="/support?topic=appeal" className="underline underline-offset-2">Ask us to check it</Link>.</p></div>
    </section>
  );
}
