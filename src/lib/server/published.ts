// File: src/lib/server/published.ts
// Purpose: The public site's only window onto articles: approved snapshots, never drafts.

import "server-only";
import { cache } from "react";
import type { PublishedArticle } from "@/lib/content/types";
import { memo } from "./memo";
import { getStore, storeReady, type Store } from "./store";

const read = (store: Store) => store.list<PublishedArticle>("publishedArticles", { where: ["withdrawn", false], orderBy: "publishedAt", dir: "desc" });

/**
 * For the public API and AI assistants, where every search used to read every article from the
 * database. A minute's delay is fine there. Pages read directly, because they are kept for an hour.
 */
export async function publishedForApi(): Promise<PublishedArticle[]> {
  if (!storeReady()) return [];
  try { const s = await getStore(); return await memo(s, "published", 60_000, () => read(s)); } catch { return []; }
}

/** Lists swallow outages (home, sitemap and feed must still render). */
export const listPublished = cache(async (): Promise<PublishedArticle[]> => {
  if (!storeReady()) return [];
  try {
    return await read(await getStore());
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
