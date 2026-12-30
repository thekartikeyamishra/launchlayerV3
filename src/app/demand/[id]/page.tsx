// File: src/app/demand/[id]/page.tsx
// Purpose: Server wrapper for the demand detail page — per-post SEO metadata
// (title, description, OpenGraph, canonical) and DiscussionForumPosting JSON-LD.
// Interactivity lives in DetailClient.tsx; nothing about the UX changes.

import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { isGapId } from "@/lib/gaps";
import { readThread } from "@/lib/server/demand-read";
import { SITE_URL } from "@/lib/site";
import DetailClient from "./DetailClient";
import { jsonLd as serializeJsonLd } from "@/lib/json-ld";

/** Built when first opened, then kept for a minute, so a link that spreads costs one read a minute. */
export const revalidate = 60;
export const generateStaticParams = () => [];

interface Props {
  params: Promise<{ id: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const post = (await readThread(id))?.post;
  if (!post) {
    return { title: "Demand request", robots: { index: false } };
  }
  const description = post.description.slice(0, 155).trim() + (post.description.length > 155 ? "…" : "");
  const url = `${SITE_URL}/demand/${post.id}`;
  const image = { url: `/api/og/need?id=${post.id}`, width: 1200, height: 630, alt: `${post.title}. ${post.voteCount} ${post.voteCount === 1 ? "person needs" : "people need"} this.` };
  return {
    title: `${post.title}: who needs it`,
    // A gap nobody has asked for yet is a card, not a page worth a search result.
    ...(isGapId(post.id) && post.voteCount === 0 ? { robots: { index: false, follow: true } } : {}),
    description,
    alternates: { canonical: url },
    openGraph: {
      images: [image],
      title: post.title,
      description,
      url,
      type: "article",
      siteName: "LaunchLayer",
    },
    twitter: {
      card: "summary_large_image",
      images: [image],
      title: post.title,
      description,
    },
  };
}

export default async function DemandDetailPage({ params }: Props) {
  const { id } = await params;
  const thread = await readThread(id);
  if (!thread) notFound();
  const post = thread.post;

  const jsonLd = post.voteCount > 0
    ? {
        "@context": "https://schema.org",
        "@type": "DiscussionForumPosting",
        headline: post.title,
        text: post.description.slice(0, 500),
        url: `${SITE_URL}/demand/${post.id}`,
        interactionStatistic: {
          "@type": "InteractionCounter",
          interactionType: "https://schema.org/LikeAction",
          userInteractionCount: post.voteCount,
        },
        ...(post.createdAt ? { datePublished: new Date(post.createdAt.seconds * 1000).toISOString() } : {}),
        author: isGapId(post.id) ? { "@type": "Organization", name: "LaunchLayer", url: SITE_URL } : { "@type": "Person", name: post.authorName },
        about: post.category,
        isPartOf: { "@type": "WebSite", name: "LaunchLayer", url: SITE_URL },
      }
    : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: serializeJsonLd(jsonLd) }}
        />
      )}
      <DetailClient id={id} initial={thread} />
    </>
  );
}
