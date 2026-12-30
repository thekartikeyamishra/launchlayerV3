// File: src/app/stacks/[id]/page.tsx
// Purpose: One community Stack. Only approved stacks render (others 404), so nothing
// unmoderated is ever indexed.

import type { Metadata } from "next";
import Link from "next/link";
import { jsonLd } from "@/lib/json-ld";
import { notFound } from "next/navigation";
import ToolCard from "@/components/ToolCard";
import HelpfulButton from "@/components/HelpfulButton";
import ReportButton from "@/components/ReportButton";
import { fetchStack } from "@/lib/stacks-server";
import { getAllTools, getTask } from "@/lib/directory";
import { OG_IMAGE, SITE_URL } from "@/lib/site";

export const revalidate = 600;

interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const s = await fetchStack((await params).id);
  if (!s) return { title: "Stack not found", robots: { index: false } };
  const description = `${s.role}${s.city ? ` in ${s.city}` : ""}: ${s.outcome}`.slice(0, 158);
  return {
    title: s.title.slice(0, 60),
    description,
    alternates: { canonical: `/stacks/${s.id}` },
    openGraph: { images: [OG_IMAGE], title: s.title, description, url: `${SITE_URL}/stacks/${s.id}`, type: "article" },
  };
}

export default async function StackPage({ params }: Props) {
  const s = await fetchStack((await params).id);
  if (!s) notFound();
  const all = await getAllTools();
  const tools = s.tools.map((slug) => all.find((t) => t.slug === slug)).filter((t) => t !== undefined);
  const task = s.task ? getTask(s.task) : null;
  const ld = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: s.title,
    author: { "@type": "Person", name: s.authorName },
    datePublished: s.createdAt ?? undefined,
    url: `${SITE_URL}/stacks/${s.id}`,
    mentions: tools.map((t) => ({ "@type": "SoftwareApplication", name: t.name, url: t.url })),
    publisher: { "@type": "Organization", name: "LaunchLayer", url: SITE_URL },
  };

  return (
    <article className="mx-auto max-w-3xl space-y-8">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <nav aria-label="Breadcrumb" className="text-xs text-[var(--muted)]">
        <Link href="/stacks" className="hover:text-[var(--ink)]">Stacks</Link> <span aria-hidden="true">/</span> <span className="text-[var(--ink)]">{s.title}</span>
      </nav>
      <header>
        <p className="text-sm text-[var(--muted)]">
          {s.authorName} · {s.role}{s.city ? ` · ${s.city}` : ""}
          {task && <> · <Link href={`/tasks/${task.slug}`} className="text-[var(--trust-strong)] hover:underline">{task.title}</Link></>}
        </p>
        <h1 className="font-display mt-2 text-3xl font-bold tracking-tight">{s.title}</h1>
      </header>
      <section className="rounded-2xl border border-[var(--trust)]/25 bg-[var(--trust)]/5 p-5">
        <h2 className="font-display font-semibold text-[var(--trust-strong)]">What changed</h2>
        <p className="mt-1 text-[15px]">{s.outcome}</p>
        {s.hoursSaved > 0 && <p className="mt-1 text-sm text-[var(--muted)] tabular-nums">About {s.hoursSaved} hours a week saved, as reported by the author.</p>}
      </section>
      <section>
        <h2 className="font-display text-lg font-bold">How it works</h2>
        <div className="mt-2 whitespace-pre-line text-[15px] leading-relaxed">{s.steps}</div>
      </section>
      {tools.length > 0 && (
        <section>
          <h2 className="font-display mb-3 text-lg font-bold">Tools in this stack</h2>
          <div className="grid gap-3 sm:grid-cols-2">{tools.map((t) => <ToolCard key={t.slug} tool={t} />)}</div>
        </section>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--line)] pt-5">
        <HelpfulButton stackId={s.id} initial={s.helpfulCount} authorId={s.authorId} />
        <ReportButton targetType="stack" targetPath={`stacks/${s.id}`} targetLabel={s.title} label="Report this stack" />
      </div>
      <p className="text-xs text-[var(--muted)]">Results are the author&apos;s own experience, not a guarantee. Stacks are moderated, but LaunchLayer doesn&apos;t verify every claim.</p>
      <section className="rounded-2xl border border-dashed border-[var(--line)] bg-white p-6 text-center">
        <p className="font-display font-semibold">Use AI for something real?</p>
        <p className="mt-1 text-sm text-[var(--muted)]">Share your stack — it helps the next person skip the trial and error.</p>
        <Link href="/stacks/new" className="press mt-4 inline-block rounded-xl bg-[var(--trust)] px-4 py-2.5 text-sm font-semibold text-white">Share your stack</Link>
      </section>
    </article>
  );
}
