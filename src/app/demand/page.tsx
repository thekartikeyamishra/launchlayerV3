// File: src/app/demand/page.tsx
// Purpose: The demand board. The heading, explanation and latest requests are in the HTML, so they
// can be read before (or without) the interactive board.

import Link from "next/link";
import { Suspense } from "react";
import DemandBoard from "@/components/DemandBoard";
import { LinkButton } from "@/components/ui";
import { fetchActivePosts } from "@/lib/demand-server";

export const revalidate = 600;

export default async function DemandPage() {
  const latest = await fetchActivePosts(20, 600);
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="font-display text-3xl font-bold tracking-tight">AI tools people want built</h1>
          <p className="mt-2 text-[var(--muted)]">Real requests from people who could not find an AI tool for their task. Vote for the ones you need too.</p>
        </div>
        <LinkButton href="/demand/new">Post a request</LinkButton>
      </div>
      <div className="min-h-[42rem]">
      <Suspense fallback={<ul className="space-y-3">{latest.map((p) => <li key={p.id}><Link href={`/demand/${p.id}`} className="font-medium hover:underline">{p.title}</Link></li>)}</ul>}>
        <DemandBoard />
      </Suspense>
      </div>
      <section aria-labelledby="how" className="max-w-2xl border-t border-[var(--line)] pt-8">
        <h2 id="how" className="font-display text-xl font-bold">How the board works</h2>
        <p className="mt-3">Describe the task, not the product: what goes in, what should come out, and how often you do it. Others who need the same thing add a vote, so one clear request can show a builder that a real group of people is waiting.</p>
        <p className="mt-3">Creators we have checked by hand can reply with something that solves it. They pay nothing to reply, and we take no share of any sale. Links they post open through a short safety check first.</p>
        <p className="mt-3">Before posting, it is worth a quick look through the <Link href="/tools" className="font-medium text-[var(--trust-strong)] underline underline-offset-2">directory</Link> and the <Link href="/tasks" className="font-medium text-[var(--trust-strong)] underline underline-offset-2">task guides</Link>. Builders can start with the <Link href="/opportunities" className="font-medium text-[var(--trust-strong)] underline underline-offset-2">requests nobody has answered</Link>.</p>
      </section>
    </div>
  );
}
