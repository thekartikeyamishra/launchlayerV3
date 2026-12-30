// File: src/app/changes/page.tsx
// Purpose: What changed in the AI tools we list, with dates. Kept out of search until there is something to read.
import type { Metadata } from "next";
import Link from "next/link";
import { formatDay } from "@/lib/dates";
import { fetchWatched } from "@/lib/stacks-server";
import { changeText } from "@/lib/watch";

export const revalidate = 3600;
const recent = async () => { const all = await fetchWatched(); return { since: all.map((w) => w.since).filter(Boolean).sort()[0] ?? null, tools: all.length, list: all.flatMap((w) => w.log.map((c) => ({ ...c, slug: w.slug, name: w.name }))).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 150) }; };

export async function generateMetadata(): Promise<Metadata> {
  const { list } = await recent();
  return { title: "What changed in AI tools", description: "Dated changes to the AI tools we list: pricing models, new APIs, platforms, moved or dead sites. Checked by us, not copied from announcements.", alternates: { canonical: "/changes" }, ...(list.length < 5 ? { robots: { index: false, follow: true } } : {}) };
}

export default async function ChangesPage() {
  const { list, since, tools } = await recent();
  const days = [...new Set(list.map((c) => c.at.slice(0, 10)))];
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">What changed</h1>
      <p className="mt-3 max-w-xl text-[var(--muted)]">{since ? `We have watched ${tools} AI ${tools === 1 ? "tool" : "tools"} since ${formatDay(since)}. When a pricing model, a platform or a website changes, it is written down here with the date.` : "Every day we look at the official sites of the tools we list and write down what changed. The first check has not run yet."}</p>
      {since && list.length === 0 && <p className="mt-8 rounded-2xl bg-white p-6">Nothing has changed since we started. That is good news. <Link href="/tools" className="font-semibold text-[var(--trust-strong)] underline underline-offset-2">Browse the tools</Link></p>}
      <div className="mt-10 space-y-8">{days.map((d) => (
        <section key={d} aria-labelledby={`d-${d}`} className="grid gap-x-8 gap-y-2 sm:grid-cols-[9rem_1fr]">
          <h2 id={`d-${d}`} className="font-display font-bold">{formatDay(d)}</h2>
          <ul className="divide-y divide-[var(--line)] border-y border-[var(--line)]">{list.filter((c) => c.at.startsWith(d)).map((c, i) => <li key={i} className="py-3">{c.kind === "left" ? <span className="font-semibold">{c.name}</span> : <Link href={`/tools/${c.slug}`} className="font-semibold hover:underline">{c.name}</Link>}<span className="block text-[var(--muted)]">{changeText(c)}</span></li>)}</ul>
        </section>
      ))}</div>
    </div>
  );
}
