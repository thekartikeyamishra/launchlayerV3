// File: src/app/stacks/page.tsx
// Purpose: Community Stacks — moderated, first-hand AI workflows with stated outcomes.

import type { Metadata } from "next";
import Link from "next/link";
import { jsonLd } from "@/lib/json-ld";
import StackCard from "@/components/StackCard";
import { fetchApprovedStacks } from "@/lib/stacks-server";
import { getAllTools } from "@/lib/directory";
import { SITE_URL } from "@/lib/site";

export const revalidate = 600;

export const metadata: Metadata = {
  title: "AI stacks — real workflows from real people",
  description: "How real people use AI tools in their work: the exact tools, the steps, and what changed — reviewed by a moderator before publishing.",
  alternates: { canonical: "/stacks" },
};

export default async function StacksPage() {
  const [stacks, tools] = await Promise.all([fetchApprovedStacks(), getAllTools()]);
  const names = new Map(tools.map((t) => [t.slug, t.name]));
  const hours = stacks.reduce((n, s) => n + s.hoursSaved, 0);
  const ld = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "AI stacks from the LaunchLayer community",
    itemListElement: stacks.slice(0, 30).map((s, i) => ({ "@type": "ListItem", position: i + 1, url: `${SITE_URL}/stacks/${s.id}`, name: s.title })),
  };

  return (
    <div className="space-y-8">
      {stacks.length > 0 && <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="max-w-2xl">
          <h1 className="font-display text-3xl font-bold tracking-tight">AI stacks from real people</h1>
          <p className="mt-2 text-[var(--muted)]">
            Not &ldquo;top 10 tools&rdquo; lists — the exact tools someone uses for a real job, how, and what changed. Every stack is read by a moderator before it&apos;s published.
          </p>
          {stacks.length > 0 && (
            <p className="mt-2 text-sm text-[var(--muted)] tabular-nums">{stacks.length} stacks · ~{hours} hours a week saved, as reported by their authors</p>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/stacks/new" className="press rounded-xl bg-[var(--trust)] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[var(--trust-strong)]">Share your stack</Link>
          <Link href="/account#digest" className="press rounded-xl border border-[var(--line)] bg-white px-4 py-2.5 text-sm font-semibold hover:border-[var(--trust)]">Get new stacks weekly</Link>
        </div>
      </header>
      {stacks.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--line)] bg-white p-10 text-center">
          <h2 className="font-display text-lg font-semibold">The first stacks are being written</h2>
          <p className="mx-auto mt-2 max-w-md text-sm text-[var(--muted)]">
            Using AI for something real — your shop, your clients, your studies? Share how. The first contributors appear here first and shape what the community copies.
          </p>
          <Link href="/stacks/new" className="press mt-5 inline-block rounded-xl bg-[var(--trust)] px-4 py-2.5 text-sm font-semibold text-white">Share the first stack</Link>
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{stacks.map((s) => <StackCard key={s.id} stack={s} names={names} />)}</div>
      )}
    </div>
  );
}
