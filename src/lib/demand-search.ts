// File: src/lib/demand-search.ts
// Purpose: Small pure helpers shared by the demand board, kept free of the Firebase SDK.

import type { DemandPost } from "./types";

/** Open requests from our own cached API, so the home page needs no database connection. */
export async function fetchPostsForSearch(): Promise<DemandPost[]> {
  const res = await fetch("/api/v1/demand/pool");
  if (!res.ok) throw new Error("pool unavailable");
  const { posts } = (await res.json()) as { posts: Array<Omit<DemandPost, "createdAt" | "updatedAt"> & { createdAt: unknown; updatedAt: unknown }> };
  // Only .seconds is read from these timestamps in the UI (DemandCard), so the plain shape is safe.
  return posts.map((p) => ({ ...p, createdAt: p.createdAt as DemandPost["createdAt"], updatedAt: p.updatedAt as DemandPost["updatedAt"] }) as DemandPost);
}

export function searchPosts(posts: DemandPost[], rawQuery: string): DemandPost[] {
  const tokens = rawQuery.toLowerCase().split(/\s+/).filter((t) => t.length >= 2);
  if (tokens.length === 0) return [];
  return posts
    .map((p) => {
      const haystack = `${p.title} ${p.description} ${p.tags.join(" ")} ${p.category}`.toLowerCase();
      const hits = tokens.filter((t) => haystack.includes(t)).length;
      return { p, score: hits / tokens.length };
    })
    .filter((r) => r.score >= 0.5)
    .sort((a, b) => b.score - a.score || b.p.voteCount - a.p.voteCount)
    .map((r) => r.p);
}

export function slugify(name: string): string {
  return name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}
