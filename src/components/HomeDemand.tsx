// File: src/components/HomeDemand.tsx
// Purpose: Live demand section on the home page (client island). Shows real requests only;
// in the cold-start phase it invites the founding cohort instead of faking activity.

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { fetchPostsForSearch } from "@/lib/demand-search";
import type { DemandPost } from "@/lib/types";
import DemandCard from "./DemandCard";
import type { DeckGap } from "./GapDeck";
import Lamps from "./Lamps";
import { LinkButton, Skeleton } from "./ui";
import HeroAsk from "./HeroAsk";
import GettingStarted from "./GettingStarted";
import { hasDraft } from "@/lib/useDraft";

export default function HomeDemand({ gaps }: { gaps: DeckGap[] }) {
  const [trending, setTrending] = useState<DemandPost[] | null>(null);
  const [draft, setDraft] = useState(false);

  useEffect(() => {
    setDraft(hasDraft("demand"));
  }, []);

  useEffect(() => {
    void fetchPostsForSearch()
      .then((p) => setTrending([...p].sort((a, b) => b.voteCount - a.voteCount).slice(0, 4)))
      .catch(() => setTrending([]));
  }, []);

  return (
    <section aria-labelledby="demand-heading" className="rounded-3xl border border-[var(--demand)]/20 bg-gradient-to-b from-[var(--demand)]/[0.06] to-white p-6 sm:p-10">
      <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr]">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[var(--demand)]">The part other directories don&apos;t have</p>
          <h2 id="demand-heading" className="font-display mt-2 text-2xl font-bold sm:text-3xl">No AI for that yet? Post it.</h2>
          <p className="mt-3 text-[15px] text-[var(--muted)]">
            Describe the task. Others vote if they need it too. Verified builders see the demand and reply with
            solutions — so the directory grows toward what people actually ask for.
          </p>
          {draft && (
            <Link href="/demand/new" className="anim-rise mt-5 flex items-center justify-between gap-3 rounded-xl border border-[var(--demand)]/30 bg-white px-4 py-3 text-sm font-medium hover:border-[var(--demand)]">
              <span>You have an unfinished request saved on this device.</span>
              <span className="shrink-0 font-semibold text-[var(--demand)]">Finish it →</span>
            </Link>
          )}
          <HeroAsk />
          <div className="mt-5 flex flex-wrap gap-2">
            <LinkButton href="/demand" variant="secondary">Browse the demand board</LinkButton>
            <LinkButton href="/opportunities" variant="secondary">For builders: opportunities</LinkButton>
          </div>
        </div>
        <div>
          <div className="mb-3 flex items-end justify-between">
            <h3 className="font-display text-base font-semibold">{trending?.length ? "Most needed right now" : "Be the first to ask"}</h3>
            <Link href="/demand" className="text-sm font-medium text-[var(--trust-strong)] hover:underline">All requests →</Link>
          </div>
          {trending === null ? (
            <div className="space-y-3"><Skeleton className="h-24" /><Skeleton className="h-24" /></div>
          ) : trending.length === 0 ? (
            <div className="rounded-2xl bg-[var(--ink)] p-5 text-white">
              <p className="font-semibold text-[#ffc247]">Missing from our own list this week</p>
              <ul className="mt-3 divide-y divide-white/15">{gaps.slice(0, 3).map((g) => <li key={g.id}><Link href={`/demand/${g.id}`} prefetch={false} className="block py-3 hover:underline"><span className="font-display text-lg font-bold">{g.title}</span><span className="mt-1.5 flex items-center gap-3 text-sm text-white/75"><Lamps count={g.votes} dark size={14} />Nobody yet</span></Link></li>)}</ul>
              <Link href="/demand" prefetch={false} className="press mt-3 inline-flex min-h-11 items-center rounded-xl bg-[#ffc247] px-5 font-semibold text-[var(--ink)]">Do you need one of these?</Link>
            </div>
          ) : (
            <div className="space-y-3">{trending.map((p) => <DemandCard key={p.id} post={p} />)}</div>
          )}
        </div>
      </div>
      <div className="mt-8"><GettingStarted /></div>
    </section>
  );
}
