"use client";
// File: src/components/QuickPick.tsx
// Purpose: One tap from opening the page to a useful answer. The answers arrive with the page, so
// there is nothing to wait for.
import Link from "next/link";
import { useState } from "react";
import { logEvent } from "@/lib/analytics";
import { count } from "@/lib/beacon";
import { rememberOpened } from "@/lib/check-back";
import { sfx } from "@/lib/sfx";
import LumiFace from "./LumiFace";

export interface Pick { task: string; title: string; tip: string; tool: { slug: string; name: string; url: string; bestFor: string; limit: string; price: string }; others: number }

export default function QuickPick({ picks }: { picks: Pick[] }) {
  const [at, setAt] = useState<string | null>(null);
  const p = picks.find((x) => x.task === at);
  return (
    <div id="quick-pick" className="mx-auto mt-6 max-w-3xl">
      <p className="text-sm font-medium">Or tap a job and get one answer now</p>
      <div className="mt-3 flex flex-wrap justify-center gap-2" role="group" aria-label="Jobs">{picks.map((x) => <button key={x.task} type="button" aria-pressed={at === x.task} onClick={() => { setAt(at === x.task ? null : x.task); if (at !== x.task) { sfx("happy"); logEvent("quickpick.shown.v1", { task: x.task }); } }} className={`press min-h-10 rounded-full border px-4 py-2 text-sm font-medium ${at === x.task ? "border-[var(--trust)] bg-[var(--trust)] text-white" : "border-[var(--line)] bg-white hover:border-[var(--trust)]"}`}>{x.title}</button>)}</div>
      <div aria-live="polite">{p && (
        <article key={p.task} className="anim-pop mt-5 flex gap-4 rounded-2xl bg-white p-5 text-left shadow-[0_18px_40px_-24px_rgba(20,33,61,0.45)] sm:p-6">
          <div className="hidden shrink-0 sm:block"><LumiFace mood="pointing" size={84} body /></div>
          <div className="min-w-0 flex-1">
            <p className="text-sm text-[var(--muted)]">Start with</p>
            <h2 className="font-display text-2xl font-bold">{p.tool.name} <span className="ml-1 align-middle text-sm font-medium text-[var(--trust-strong)]">{p.tool.price}</span></h2>
            <p className="mt-2"><strong>Good for:</strong> {p.tool.bestFor}</p>
            <p className="mt-1"><strong>Watch out:</strong> {p.tool.limit}</p>
            <p className="mt-1 text-[var(--muted)]">Tip: {p.tip}</p>
            <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2"><a href={p.tool.url} target="_blank" rel="noopener" onClick={() => { count(p.tool.slug, "click"); rememberOpened(p.tool.slug, p.tool.name, p.task); logEvent("tool.visited.v1", { slug: p.tool.slug, from: "quick" }); }} className="press rounded-lg bg-[var(--trust)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--trust-strong)]">Open {p.tool.name}</a><Link href={`/tasks/${p.task}`} className="text-sm font-semibold text-[var(--trust-strong)] hover:underline">{p.others > 0 ? `Compare with ${p.others} more` : "Read the guide"}</Link></div>
          </div>
        </article>
      )}</div>
    </div>
  );
}
