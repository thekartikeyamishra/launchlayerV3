"use client";
// File: src/components/CheckBackCard.tsx
// Purpose: The question, and something useful back for every answer.
import Link from "next/link";
import { useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { logEvent } from "@/lib/analytics";
import { answered, dropped, later, load, save, type Answer, type Opened } from "@/lib/check-back";
import { sfx } from "@/lib/sfx";
import LumiFace, { type Mood } from "./LumiFace";

const LABEL: Array<[Answer, string]> = [["yes", "Yes"], ["partly", "Partly"], ["no", "No"]];

export default function CheckBackCard({ about: o, close }: { about: Opened; close: () => void }) {
  const { user } = useAuth();
  const [got, setGot] = useState<Answer | null>(null);
  const [sent, setSent] = useState(false);

  const answer = async (a: Answer) => {
    setGot(a);
    sfx(a === "yes" ? "happy" : "tap");
    logEvent("checkback.answered.v1", { answer: a });
    // Kept on the device first, so a lost connection cannot lose the answer.
    save(answered(load(), o, a, true));
    if (!user) return;
    const { sendWaiting } = await import("@/lib/check-back-send");
    setSent((await sendWaiting()) > 0);
  };
  const mood: Mood = got === null ? "listening" : got === "yes" ? "celebrate" : got === "partly" ? "happy" : "pointing";
  const link = "font-semibold text-[var(--trust-strong)] underline underline-offset-2";

  return (
    <section role="region" aria-label="A question about a tool you opened" className="anim-rise fixed bottom-[calc(1rem+env(safe-area-inset-bottom))] left-4 z-30 w-[min(22rem,calc(100vw-6.5rem))] rounded-2xl bg-white p-4 shadow-[0_24px_60px_-20px_rgba(20,33,61,0.45)] print:hidden">
      <div className="flex gap-3">
        <div className="shrink-0"><LumiFace mood={mood} size={48} /></div>
        <div className="min-w-0 flex-1" aria-live="polite">
          {got === null ? <>
            <p className="pr-6 font-semibold">{o.task ? `Did ${o.name} do the job?` : `Did ${o.name} work for you?`}</p>
            <p className="mt-0.5 text-sm text-[var(--muted)]">You opened it from here. Your answer helps the next person.</p>
            <div className="mt-3 flex gap-2">{LABEL.map(([a, t]) => <button key={a} type="button" onClick={() => void answer(a)} className="press min-h-10 flex-1 rounded-lg border border-[var(--line)] px-2 text-sm font-semibold hover:border-[var(--trust)]">{t}</button>)}</div>
            <p className="mt-2 flex flex-wrap gap-x-4 text-sm text-[var(--muted)]"><button type="button" onClick={() => { save(later(load(), o, Date.now())); close(); }} className="min-h-10 underline underline-offset-2">Not tried yet</button><button type="button" onClick={() => { save(dropped(load(), o)); close(); }} className="min-h-10 underline underline-offset-2">Don&apos;t ask about this</button></p>
          </> : <>
            <p className="pr-6 font-semibold">{got === "yes" ? "Good to hear." : got === "partly" ? "Thanks, that is useful to know." : `Sorry about that. ${o.name} is not the only one.`}</p>
            <p className="mt-1 text-sm">{got === "yes" ? <Link href="/stacks/new" className={link}>Show others how you did it</Link> : <Link href={o.task ? `/tasks/${o.task}` : `/tools/${o.slug}#alts`} className={link}>See what else does this job</Link>}</p>
            <p className="mt-2 text-sm text-[var(--muted)]">{user ? (sent ? "Your answer is counted." : "Your answer will be counted shortly.") : <><Link href="/sign-in?mode=signup" prefetch={false} className={link}>Join free</Link> to add your answer to the total. One each keeps it honest.</>}</p>
          </>}
        </div>
      </div>
      <button type="button" onClick={close} aria-label="Close" className="press absolute right-2 top-2 grid size-9 place-items-center rounded-full text-[var(--muted)] hover:bg-[var(--bg)]"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg></button>
    </section>
  );
}
