"use client";
// File: src/components/GapDeck.tsx
// Purpose: Five things our directory does not have yet, one card at a time. "I need this" becomes a real
// vote. Without an account it waits on the device, and we say so: it is not counted until they join.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { logEvent } from "@/lib/analytics";
import type { Gap } from "@/lib/gaps";
import { addNeed, loadNeeds, NEEDS_EVENT, type Mark } from "@/lib/needs";
import { sfx } from "@/lib/sfx";
import Lamps from "./Lamps";
import LumiFace, { type Mood } from "./LumiFace";
import ShareNeed from "./ShareNeed";

export type DeckGap = Gap & { votes: number };
const FLY = 280;
const howMany = (n: number) => (n === 0 ? "Nobody yet. You would be first." : `${n} ${n === 1 ? "person needs" : "people need"} it`);

export default function GapDeck({ gaps }: { gaps: DeckGap[] }) {
  const { user } = useAuth();
  const [at, setAt] = useState(0);
  const [drag, setDrag] = useState<{ x0: number; dx: number } | null>(null);
  const [leaving, setLeaving] = useState<0 | 1 | -1>(0);
  const [yes, setYes] = useState<string[]>([]);
  const [marks, setMarks] = useState<Record<string, Mark>>({});
  const [error, setError] = useState("");
  const [mood, setMood] = useState<Mood>("hello");

  useEffect(() => {
    const had = loadNeeds().map((n) => n.id).filter((id) => gaps.some((g) => g.id === id));
    // The device's memory is only known after the page has loaded.
     
    if (had.length) setYes((y) => [...new Set([...y, ...had])]);
    const counted = (e: Event) => { const m = Object.fromEntries((e as CustomEvent<Map<string, Mark>>).detail); setMarks((x) => ({ ...x, ...m })); setYes((y) => [...new Set([...y, ...Object.keys(m).filter((id) => gaps.some((g) => g.id === id))])]); setMood("celebrate"); };
    window.addEventListener(NEEDS_EVENT, counted);
    return () => window.removeEventListener(NEEDS_EVENT, counted);
  }, [gaps]);

  const top = gaps[at];
  const answer = (need: boolean) => {
    if (!top || leaving) return;
    const g = top;
    setError(""); setDrag(null); setLeaving(need ? 1 : -1); setMood(need ? "excited" : "wink"); sfx(need ? "happy" : "tap");
    setTimeout(() => { setAt((n) => n + 1); setLeaving(0); }, FLY);
    if (!need) return;
    logEvent("need.tapped.v1");
    setYes((y) => (y.includes(g.id) ? y : [...y, g.id]));
    addNeed({ id: g.id, title: g.title, from: "" });
    if (user) void import("@/lib/needs").then(({ sendNeeds }) => sendNeeds()).then((m) => { if (m.size) setMarks((x) => ({ ...x, ...Object.fromEntries(m) })); else setError(user.emailVerified ? "That did not save yet. We will try again on your next visit." : "Confirm your email and we will count it. Until then it waits on this device."); });
  };
  const chosen = gaps.filter((g) => yes.includes(g.id));
  const waiting = chosen.filter((g) => !marks[g.id]);
  const best = chosen.filter((g) => marks[g.id]).at(-1);

  // Beside the cards while they last, then where the last card was: on a phone that is what is on screen.
  const join = waiting.length > 0 && !user && <div className="anim-rise mt-5"><Link href="/sign-in?mode=signup&for=need&next=/demand" className="press inline-flex min-h-12 items-center rounded-xl bg-[#ffc247] px-6 font-semibold text-[var(--ink)]">Join free and count my {waiting.length}</Link><p className={`mt-2 text-sm ${top ? "text-white/75" : "text-[var(--muted)]"}`}>Saved on this device. Only confirmed people are counted, so the numbers stay true.</p></div>;

  return (
    <section aria-labelledby="gaps" className="relative isolate overflow-hidden rounded-3xl bg-[var(--ink)] p-5 text-white sm:p-8">
      <div className="grid items-center gap-8 md:grid-cols-[1fr_minmax(0,25rem)]">
        <div>
          <div className="flex items-center gap-3"><LumiFace mood={mood} size={64} /><p className="font-semibold text-[#ffc247]">This week&apos;s five</p></div>
          <h2 id="gaps" className="font-display mt-3 text-3xl font-bold leading-tight sm:text-4xl">Our list is missing these.</h2>
          <p className="mt-3 max-w-md text-white/80">We counted what each tool we list can do, and found the holes. Need one of these? Say so. At ten people, every builder we have verified is told.</p>
          <div aria-live="polite">
            {top && join}
            {error && <p role="alert" className="mt-4 text-sm text-[#ffc247]">{error}</p>}
          </div>
        </div>

        <div>
          {top ? <>
            <div className="relative h-72 select-none">
              {gaps.slice(at, at + 3).map((g, i) => {
                const front = i === 0;
                const x = front ? (leaving ? leaving * 520 : drag?.dx ?? 0) : 0;
                const up = leaving ? 1 : 0;
                return (
                  <article key={g.id} aria-hidden={!front || undefined} data-drag={front && drag ? 1 : undefined} className="deck-card absolute inset-x-0 top-0 flex h-60 flex-col justify-between rounded-2xl bg-white p-5 text-[var(--ink)] shadow-xl"
                    style={{ zIndex: 3 - i, opacity: front && leaving ? 0 : 1, transform: front ? `translateX(${x}px) rotate(${x / 26}deg)` : `translateY(${(i - up) * 16}px) scale(${1 - (i - up) * 0.05})` }}
                    onPointerDown={front ? (e) => { if (e.button === 0 && !(e.target as HTMLElement).closest("a")) { e.currentTarget.setPointerCapture(e.pointerId); setDrag({ x0: e.clientX, dx: 0 }); } } : undefined}
                    onPointerMove={front && drag ? (e) => setDrag({ ...drag, dx: e.clientX - drag.x0 }) : undefined}
                    onPointerUp={front && drag ? () => { if (Math.abs(drag.dx) > 90) answer(drag.dx > 0); else setDrag(null); } : undefined}
                    onPointerCancel={front ? () => setDrag(null) : undefined}>
                    <div><h3 className="font-display text-xl font-bold leading-snug sm:text-2xl">{g.title}</h3><p className="mt-2 text-sm text-[var(--muted)]">{g.fact}</p></div>
                    <div className="flex items-end justify-between gap-3"><div><Lamps count={marks[g.id]?.count ?? g.votes} size={17} /><p className="mt-1.5 text-sm font-medium tabular-nums">{howMany(marks[g.id]?.count ?? g.votes)}</p></div>{front && <Link href={`/demand/${g.id}`} className="inline-flex min-h-6 items-center text-sm font-semibold text-[var(--trust-strong)] underline underline-offset-4">Details</Link>}</div>
                  </article>
                );
              })}
            </div>
            <div className="flex items-center gap-3">
              <button type="button" onClick={() => answer(false)} className="press min-h-12 flex-1 rounded-xl border border-white/35 font-semibold">Not me</button>
              <button type="button" onClick={() => answer(true)} className="press min-h-12 flex-[1.6] rounded-xl bg-[#ffc247] font-semibold text-[var(--ink)]">I need this</button>
            </div>
            <p className="mt-3 text-center text-sm text-white/75 tabular-nums">{at + 1} of {gaps.length}</p>
          </> : (
            <div className="anim-pop rounded-2xl bg-white p-5 text-[var(--ink)]">
              <h3 className="font-display text-xl font-bold">{chosen.length ? "You need" : "None of these? Good to know."}</h3>
              {chosen.length > 0 ? <ul className="mt-3 space-y-3">{chosen.map((g) => <li key={g.id}><Link href={`/demand/${g.id}`} className="font-semibold underline-offset-4 hover:underline">{g.title}</Link><div className="mt-1.5"><Lamps count={marks[g.id]?.count ?? g.votes} waiting={!marks[g.id]} size={17} /></div></li>)}</ul> : <p className="mt-2 text-[var(--muted)]">Then tell us what you could not find. That is what the board is for.</p>}
              {join}
              <div className="mt-4 flex flex-wrap gap-x-5 gap-y-2"><Link href="/demand/new" className="inline-flex min-h-6 items-center font-semibold text-[var(--trust-strong)] underline underline-offset-4">Ask for something else</Link><button type="button" onClick={() => setAt(0)} className="min-h-6 font-semibold text-[var(--muted)] underline underline-offset-4">See the five again</button></div>
            </div>
          )}
        </div>
      </div>
      {best && <div className="mt-6 text-[var(--ink)]"><ShareNeed id={best.id} title={best.title} count={marks[best.id]!.count} code={marks[best.id]!.code} brought={marks[best.id]!.brought} /></div>}
    </section>
  );
}
