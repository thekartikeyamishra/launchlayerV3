"use client";
// File: src/components/Outcome.tsx
// Purpose: "Did it work for you?" One tap, one answer per person. Real results from people are the
// part of this directory that no AI can write.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { logEvent } from "@/lib/analytics";
import { sfx } from "@/lib/sfx";

type A = "yes" | "partly" | "no";
interface Totals { yes: number; partly: number; no: number }
const LABEL: Record<A, string> = { yes: "Yes", partly: "Partly", no: "No" };
/** Below this, a percentage would say more than we know. */
const MIN = 5;

export default function Outcome({ slug, name, totals }: { slug: string; name: string; totals: Totals | null }) {
  const { user } = useAuth();
  const [mine, setMine] = useState<A | null>(null);
  const [t, setT] = useState<Totals>(totals ?? { yes: 0, partly: 0, no: 0 });
  const [error, setError] = useState("");
  useEffect(() => { if (user) void import("@/lib/community-client").then(({ api }) => api<{ answer: A | null }>(`/api/community?what=outcome&slug=${slug}`)).then((r) => setMine(r.answer)).catch(() => undefined); }, [user, slug]);
  const all = t.yes + t.partly + t.no;
  const send = async (answer: A) => {
    const before = mine;
    setMine(answer); setError("");
    try {
      const { api } = await import("@/lib/community-client");
      setT((await api<{ outcomes: Totals }>("/api/community", { action: "outcome", slug, answer })).outcomes);
      sfx(answer === "yes" ? "happy" : "tap");
      logEvent("outcome.answered.v1", { answer });
    } catch (e) { setMine(before); setError(e instanceof Error ? e.message : "That did not save."); }
  };
  return (
    <section aria-labelledby="worked" className="border-y border-[var(--line)] py-6">
      <h2 id="worked" className="font-display text-lg font-bold">Did {name} do the job for you?</h2>
      <p className="mt-1 text-[var(--muted)]">{all >= MIN ? <><strong className="tabular-nums text-[var(--ink)]">{Math.round((t.yes / all) * 100)}%</strong> of {all} people said yes.</> : all > 0 ? `${all} ${all === 1 ? "person has" : "people have"} answered. We show a result from ${MIN}.` : "Nobody has answered yet. You would be the first."}</p>
      {user ? <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Your answer">{(Object.keys(LABEL) as A[]).map((a) => <button key={a} type="button" aria-pressed={mine === a} onClick={() => void send(a)} className={`press min-h-10 min-w-20 rounded-lg border px-4 py-2 text-sm font-semibold ${mine === a ? "border-[var(--trust)] bg-[var(--trust)] text-white" : "border-[var(--line)] bg-white hover:border-[var(--trust)]"}`}>{LABEL[a]}</button>)}</div> : <p className="mt-3"><Link href={`/sign-in?next=/tools/${slug}`} prefetch={false} className="font-semibold text-[var(--trust-strong)] underline underline-offset-2">Sign in to answer</Link>. One answer each keeps it honest.</p>}
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </section>
  );
}
