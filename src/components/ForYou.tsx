// File: src/components/ForYou.tsx
// Purpose: Choose what you use AI for, see three picks that change daily. Works without an account.

"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { logEvent } from "@/lib/analytics";
import { MAX_INTERESTS, picksFor, readInterests, saveInterests } from "@/lib/interests";
import { Skeleton } from "./ui";

interface Item { slug: string; name: string; tagline: string }

export default function ForYou({ tasks }: { tasks: Array<{ slug: string; title: string }> }) {
  const [mine, setMine] = useState<string[] | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [draft, setDraft] = useState<string[]>([]);
  const [picks, setPicks] = useState<Item[] | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { const known = readInterests().filter((s) => tasks.some((t) => t.slug === s)); setMine(known); }, [tasks]);
  useEffect(() => {
    if (!mine?.length) return;
    const stop = new AbortController();
    setPicks(null);
    setFailed(false);
    void Promise.all(mine.map(async (slug) => { const r = await fetch(`/api/v1/tools?limit=10&q=${encodeURIComponent(tasks.find((t) => t.slug === slug)!.title)}`, { signal: stop.signal }); if (!r.ok) throw new Error(); return ((await r.json()) as { tools: Item[] }).tools; }))
      .then((lists) => setPicks(picksFor(lists, new Date().toISOString().slice(0, 10))))
      .catch(() => { if (!stop.signal.aborted) setFailed(true); });
    return () => stop.abort();
  }, [mine, tasks]);

  const open = () => { setDraft(mine ?? []); setChoosing(true); };
  const save = () => { saveInterests(draft); setMine(draft); setChoosing(false); if (draft.length) logEvent("interests.saved.v1", { count: draft.length }); };
  const has = Boolean(mine?.length);
  return (
    <section aria-labelledby="you" className="border-y border-[var(--line)] py-8">
      <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2"><h2 id="you" className="font-display text-2xl font-bold">{has ? "Picks for you today" : "Three picks a day, for your work"}</h2>{has && !choosing && <button type="button" onClick={open} className="text-sm font-medium text-[var(--trust-strong)] hover:underline">Change my interests</button>}</div>
      {!choosing && !has ? (
        <div className="mt-2 flex flex-wrap items-center justify-between gap-4"><p className="text-[var(--muted)]">Pick up to {MAX_INTERESTS} kinds of work and see three tools for them each day. No account needed.</p><button type="button" onClick={open} className="press rounded-lg border border-[var(--trust)] bg-white px-4 py-2 text-sm font-semibold text-[var(--trust-strong)]">Choose my interests</button></div>
      ) : choosing ? (
        <div className="mt-4">
          <p className="text-[var(--muted)]">Choose up to {MAX_INTERESTS}. Saved on this device only.</p>
          <div className="mt-4 flex flex-wrap gap-2">{tasks.map((t) => { const on = draft.includes(t.slug); return <button key={t.slug} type="button" aria-pressed={on} disabled={!on && draft.length >= MAX_INTERESTS} onClick={() => setDraft(on ? draft.filter((s) => s !== t.slug) : [...draft, t.slug])} className={`press rounded-full border px-3.5 py-2 text-sm disabled:opacity-50 ${on ? "border-[var(--trust)] bg-[var(--trust)] text-white" : "border-[var(--line)] bg-white hover:border-[var(--trust)]"}`}>{t.title}</button>; })}</div>
          <div className="mt-5 flex items-center gap-4"><button type="button" onClick={save} className="press rounded-lg bg-[var(--trust)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--trust-strong)]">{draft.length ? "Show my picks" : "Clear my interests"}</button><button type="button" onClick={() => setChoosing(false)} className="text-sm font-medium text-[var(--muted)] hover:text-[var(--ink)]">Cancel</button></div>
        </div>
      ) : failed ? <p className="mt-3 text-[var(--muted)]">Your picks could not load. Check your connection and refresh.</p> : !picks ? <Skeleton className="mt-4 h-24" /> : picks.length === 0 ? <p className="mt-3 text-[var(--muted)]">Nothing fits those yet. Try different interests.</p> : (
        <ul className="mt-5 grid gap-x-8 gap-y-5 sm:grid-cols-3">{picks.map((p) => <li key={p.slug} className="border-t-2 border-[var(--trust)] pt-3"><Link href={`/tools/${p.slug}`} className="font-display text-lg font-bold hover:underline">{p.name}</Link><p className="mt-1 text-[var(--muted)]">{p.tagline}</p></li>)}</ul>
      )}
    </section>
  );
}
