// File: src/components/FilmPage.tsx
// Purpose: A film on its own page, with captions and the full words. Search engines only list a video when
// it is the main thing on a page. Plain HTML player: nothing loads until play is pressed.

import type { Metadata } from "next";
import Link from "next/link";
import { FILMS, type Film } from "@/lib/film";
import { jsonLd } from "@/lib/json-ld";
import { SITE_URL } from "@/lib/site";

export function filmMetadata(f: Film, title: string): Metadata {
  const image = { url: f.poster, width: f.width, height: f.height, alt: f.alt };
  return {
    title, description: f.description, alternates: { canonical: f.page },
    openGraph: { type: "video.other", title: f.title, description: f.description, url: f.page, images: [image], videos: [{ url: `${SITE_URL}${f.mp4}`, type: "video/mp4", width: f.width, height: f.height }] },
    twitter: { card: "summary_large_image", title: f.title, description: f.description, images: [image] },
  };
}

export default function FilmPage({ film: f }: { film: Film }) {
  const other = FILMS.find((x) => x.id !== f.id)!;
  const ld = {
    "@context": "https://schema.org", "@type": "VideoObject", name: f.title, description: f.description,
    thumbnailUrl: [`${SITE_URL}${f.poster}`], uploadDate: f.uploaded, duration: `PT${f.seconds}S`,
    contentUrl: `${SITE_URL}${f.mp4}`, width: f.width, height: f.height, inLanguage: "en", transcript: f.words.join(" "),
    publisher: { "@type": "Organization", name: "LaunchLayer", url: SITE_URL },
  };
  return (
    <article className="mx-auto max-w-5xl">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-5xl">{f.heading}</h1>
      <p className="mt-3 max-w-2xl text-[var(--muted)] sm:text-lg">{f.intro}</p>
      <video controls playsInline preload="none" poster={f.poster} width={f.width} height={f.height} aria-label={f.title} className="mt-6 aspect-video h-auto w-full rounded-3xl bg-[#ffc247]">
        <source src={f.small} type={f.smallType} />
        <source src={f.mp4} type="video/mp4" />
        <track kind="captions" src={f.captions} srcLang="en" label="English" />
        <a href={f.mp4}>Download the film</a>
      </video>
      <p className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3"><Link href={f.cta.href} className="press inline-flex min-h-12 items-center rounded-xl bg-[var(--trust)] px-6 font-semibold text-white">{f.cta.label}</Link><span className="text-sm text-[var(--muted)]">{f.cta.line}</span></p>
      <section aria-labelledby="words" className="mt-12 max-w-2xl">
        <h2 id="words" className="font-display text-2xl font-bold">The words</h2>
        <div className="mt-4 space-y-3 leading-relaxed">{f.words.map((w) => <p key={w}>{w}</p>)}</div>
        <p className="mt-8 text-sm text-[var(--muted)]">{f.small_print}</p>
        <p className="mt-6"><Link href={other.page} className="font-semibold text-[var(--trust-strong)] underline underline-offset-4">Watch the other film: {other.heading}</Link></p>
      </section>
    </article>
  );
}
