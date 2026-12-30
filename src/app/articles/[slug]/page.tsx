// File: src/app/articles/[slug]/page.tsx
// Purpose: One published article, rendered on the server from its approved snapshot.

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import AdSlot from "@/components/AdSlot";
import ArticleBody from "@/components/ArticleBody";
import ShareLink from "@/components/ShareLink";
import ToolCard from "@/components/ToolCard";
import { analyseBody } from "@/lib/content/markdown";
import { KIND_LABELS } from "@/lib/content/types";
import { formatDay } from "@/lib/dates";
import { getAllTools, hostOf } from "@/lib/directory";
import { jsonLd } from "@/lib/json-ld";
import { getPublished } from "@/lib/server/published";
import { OG_IMAGE, SITE_NAME, SITE_URL } from "@/lib/site";

export const revalidate = 3600;
export const generateStaticParams = () => [];

interface Props { params: Promise<{ slug: string }> }

const load = async (slug: string) => (/^[a-z0-9-]{1,90}$/.test(slug) ? getPublished(slug) : null);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = await load((await params).slug);
  if (!a) return { title: "Article not found", robots: { index: false } };
  const path = `/articles/${a.slug}`;
  return {
    title: a.title,
    description: a.description,
    authors: [{ name: a.authorName }],
    alternates: { canonical: path },
    openGraph: { images: [OG_IMAGE], title: a.title, description: a.description, url: `${SITE_URL}${path}`, siteName: SITE_NAME, type: "article", publishedTime: a.publishedAt, modifiedTime: a.modifiedAt, authors: [a.authorName] },
    twitter: { card: "summary_large_image", title: a.title, description: a.description },
  };
}

export default async function ArticlePage({ params }: Props) {
  const a = await load((await params).slug);
  if (!a) notFound();
  const url = `${SITE_URL}/articles/${a.slug}`;
  const toc = analyseBody(a.body).headings.filter((h) => h.level === 2);
  const tools = (await getAllTools()).filter((t) => a.relatedTools.includes(t.slug));
  const updated = a.modifiedAt.slice(0, 10) !== a.publishedAt.slice(0, 10);
  const org = { "@type": "Organization", name: SITE_NAME, url: SITE_URL, logo: { "@type": "ImageObject", url: `${SITE_URL}/icons/icon-512.png` } };
  const ld = [
    {
      "@context": "https://schema.org", "@type": "Article", headline: a.title, description: a.description, url, mainEntityOfPage: url, image: `${SITE_URL}/opengraph-image`, inLanguage: "en",
      datePublished: a.publishedAt, dateModified: a.modifiedAt, author: { "@type": "Person", name: a.authorName, url: `${SITE_URL}/about` }, editor: { "@type": "Person", name: a.editorName }, publisher: org,
      citation: a.sources.map((s) => ({ "@type": "CreativeWork", name: s.title, url: s.url })),
    },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [{ "@type": "ListItem", position: 1, name: "Articles", item: `${SITE_URL}/articles` }, { "@type": "ListItem", position: 2, name: a.title, item: url }] },
  ];

  return (
    <article>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <header className="max-w-3xl">
        <nav aria-label="Breadcrumb" className="text-sm text-[var(--muted)]"><Link href="/articles" className="hover:underline">Articles</Link> <span aria-hidden="true">/</span> {KIND_LABELS[a.kind]}</nav>
        <h1 className="font-display mt-4 text-3xl font-bold leading-[1.12] tracking-tight sm:text-5xl">{a.title}</h1>
        <p className="mt-5 text-lg text-[var(--muted)] sm:text-xl">{a.description}</p>
        <dl className="mt-6 flex flex-wrap gap-x-6 gap-y-1 text-sm [&_dt]:inline [&_dt]:text-[var(--muted)] [&_dd]:inline [&_dd]:font-medium">
          <div><dt>By </dt><dd>{a.authorName}</dd></div>
          <div><dt>Approved by </dt><dd>{a.editorName}</dd></div>
          <div><dt>Published </dt><dd><time dateTime={a.publishedAt}>{formatDay(a.publishedAt)}</time></dd></div>
          {updated && <div><dt>Updated </dt><dd><time dateTime={a.modifiedAt}>{formatDay(a.modifiedAt)}</time></dd></div>}
          {a.lastVerified && <div><dt>Facts checked </dt><dd><time dateTime={a.lastVerified}>{formatDay(a.lastVerified)}</time></dd></div>}
        </dl>
      </header>

      <div className="mt-10 grid gap-x-14 gap-y-10 border-t border-[var(--line)] pt-10 lg:grid-cols-[minmax(0,42rem)_minmax(0,1fr)]">
        <div className="min-w-0">
          <ArticleBody body={a.body} sources={a.sources.length} />

          <AdSlot slot={process.env.NEXT_PUBLIC_ADSENSE_SLOT_ARTICLE} />

          <section aria-labelledby="sources" className="mt-14 border-t border-[var(--line)] pt-6">
            <h2 id="sources" className="font-display text-xl font-bold">Sources</h2>
            <ol className="mt-4 list-decimal space-y-3 pl-6 text-[15px] marker:font-semibold marker:text-[var(--muted)]">
              {a.sources.map((s, i) => (
                <li key={s.url + i} id={`source-${i + 1}`} className="scroll-mt-28 pl-1">
                  <a href={s.url} target="_blank" rel="noopener" className="font-medium text-[var(--trust-strong)] underline underline-offset-2">{s.title}</a>
                  <span className="text-[var(--muted)]">. {s.publisher || hostOf(s.url)}{s.publishedOn ? `, ${formatDay(s.publishedOn)}` : ""}. Opened {formatDay(s.accessedOn)}.</span>
                </li>
              ))}
            </ol>
          </section>

          <section aria-labelledby="made" className="mt-10 text-[15px]">
            <h2 id="made" className="font-display text-xl font-bold">How this was made</h2>
            <div className="mt-3 space-y-3 text-[var(--muted)]">
              <p>{a.originalContribution}</p>
              {a.testEvidence && <p><strong className="text-[var(--ink)]">Testing.</strong> {a.testEvidence}</p>}
              <p>{a.aiAssistance.length ? `AI helped with the ${a.aiAssistance.map((r) => (r === "brief" ? "outline" : "first draft")).join(" and the ")}. ` : "No AI writing tools in our studio were used. "}{a.editorName} read the final text and approved it against the sources. <Link href="/editorial-policy" className="text-[var(--trust-strong)] underline underline-offset-2">Editorial policy</Link></p>
            </div>
          </section>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <ShareLink title={a.title} path={`/articles/${a.slug}`} />
            <Link href="/contact" className="text-sm font-medium text-[var(--muted)] hover:text-[var(--ink)] hover:underline">Something wrong? Tell us</Link>
          </div>
        </div>

        <aside className="min-w-0 space-y-10 lg:sticky lg:top-24 lg:self-start">
          {toc.length > 2 && (
            <nav aria-label="On this page" className="hidden text-sm lg:block">
              <p className="font-semibold">On this page</p>
              <ul className="mt-3 space-y-2 border-l border-[var(--line)]">{toc.map((h) => <li key={h.id}><a href={`#${h.id}`} className="block pl-4 text-[var(--muted)] hover:text-[var(--ink)]">{h.text}</a></li>)}</ul>
            </nav>
          )}
          {tools.length > 0 && (
            <section aria-labelledby="mentioned">
              <h2 id="mentioned" className="text-sm font-semibold">Tools for this</h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-1">{tools.slice(0, 5).map((t) => <ToolCard key={t.slug} tool={t} />)}</div>
            </section>
          )}
        </aside>
      </div>
    </article>
  );
}
