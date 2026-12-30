// File: src/lib/server/published.ts
// Purpose: The public site's only window onto articles: approved snapshots, never drafts.

import "server-only";
import { cache } from "react";
import type { PublishedArticle } from "@/lib/content/types";
import { getStore, storeReady } from "./store";

/** Lists swallow outages (home, sitemap and feed must still render). */
export const listPublished = cache(async (): Promise<PublishedArticle[]> => {
  if (!storeReady()) return [];
  try {
    return (await (await getStore()).list<PublishedArticle>("publishedArticles", { where: ["withdrawn", false], orderBy: "publishedAt", dir: "desc" }));
  } catch {
    return [];
  }
});

/** Single pages do not: throwing keeps the last good cached page instead of replacing it with a 404. */
export const getPublished = cache(async (slug: string): Promise<PublishedArticle | null> => {
  if (!storeReady()) return null;
  const a = await (await getStore()).get<PublishedArticle>("publishedArticles", slug);
  return a && !a.withdrawn ? a : null;
});

export const articleSummary = (a: PublishedArticle, site: string) => ({
  slug: a.slug, title: a.title, description: a.description, kind: a.kind, author: a.authorName, publishedAt: a.publishedAt, modifiedAt: a.modifiedAt, lastVerified: a.lastVerified, aiAssisted: a.aiAssistance.length > 0, url: `${site}/articles/${a.slug}`,
});
