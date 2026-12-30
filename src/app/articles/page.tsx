// File: src/app/articles/page.tsx
// Purpose: Article index. Not indexed until there is something to read.

import type { Metadata } from "next";
import Link from "next/link";
import { KIND_LABELS } from "@/lib/content/types";
import { formatDay } from "@/lib/dates";
import { listPublished } from "@/lib/server/published";

export const revalidate = 3600;

export async function generateMetadata(): Promise<Metadata> {
  const any = (await listPublished()).length > 0;
  return {
    title: "Articles: researched, sourced, checked by a person",
    description: "Guides, comparisons and explainers on choosing software and AI tools. Every article lists its sources, its limits and the date its facts were last checked.",
    alternates: { canonical: "/articles", types: { "application/rss+xml": "/feed.xml" } },
    ...(any ? {} : { robots: { index: false, follow: true } }),
  };
}

export default async function ArticlesPage() {
  const articles = await listPublished();
  const [lead, ...rest] = articles;
  return (
    <div>
      <header className="max-w-2xl">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Articles</h1>
        <p className="mt-3 text-[var(--muted)]">Answers to questions people actually asked, with sources you can open. A person approves each one before it goes live.</p>
      </header>
      {!lead ? (
        <div className="mt-10 max-w-2xl border-t border-[var(--line)] pt-8">
          <h2 className="font-display text-xl font-bold">Nothing published yet</h2>
          <p className="mt-2 text-[var(--muted)]">We publish when we have something worth adding. Tell us what to look into, or start with a task guide.</p>
          <p className="mt-5 flex flex-wrap gap-x-6 gap-y-3 font-semibold text-[var(--trust-strong)]">
            <Link href="/ask" className="hover:underline">Ask a question</Link>
            <Link href="/tasks" className="hover:underline">Browse task guides</Link>
          </p>
        </div>
      ) : (
        <>
          <Link href={`/articles/${lead.slug}`} className="group mt-10 block border-t-2 border-[var(--ink)] pt-6">
            <p className="text-sm font-semibold text-[var(--trust-strong)]">{KIND_LABELS[lead.kind]}</p>
            <h2 className="font-display mt-2 max-w-3xl text-2xl font-bold leading-tight group-hover:underline sm:text-4xl">{lead.title}</h2>
            <p className="mt-3 max-w-2xl text-lg text-[var(--muted)]">{lead.description}</p>
            <p className="mt-4 text-sm text-[var(--muted)]">{lead.authorName}, {formatDay(lead.publishedAt)}</p>
          </Link>
          <ul className="mt-12 divide-y divide-[var(--line)] border-t border-[var(--line)]">
            {rest.map((a) => (
              <li key={a.slug}>
                <Link href={`/articles/${a.slug}`} className="group grid gap-1 py-6 sm:grid-cols-[9rem_1fr] sm:gap-6">
                  <p className="text-sm text-[var(--muted)]"><span className="font-semibold text-[var(--trust-strong)]">{KIND_LABELS[a.kind]}</span><span className="sm:block"><span className="sm:hidden">, </span>{formatDay(a.publishedAt)}</span></p>
                  <div>
                    <h2 className="font-display text-xl font-bold group-hover:underline">{a.title}</h2>
                    <p className="mt-1 max-w-2xl text-[var(--muted)]">{a.description}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
