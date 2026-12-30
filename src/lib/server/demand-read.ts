// File: src/lib/server/demand-read.ts
// Purpose: One request with its comments and solutions, read once for everybody. Pages used to read these
// from the database in each visitor's browser, so a popular link would have cost the most.

import "server-only";
import { cache } from "react";
import { getAllTools } from "@/lib/directory";
import type { PublicPost } from "@/lib/demand-server";
import { closedBy, gapOf, isGapId } from "@/lib/gaps";
import { getStore, storeReady, type Doc } from "./store";

const s = (v: unknown) => (typeof v === "string" ? v : "");
const n = (v: unknown) => Math.max(0, Number(v) || 0);
type When = { seconds: number; nanoseconds: number } | null;
/** The database, a test store and a file each hand back a date in their own shape. */
export function when(v: unknown): When {
  if (v && typeof v === "object" && "seconds" in v) return { seconds: Number(v.seconds), nanoseconds: 0 };
  const ms = v instanceof Date ? v.getTime() : typeof v === "string" ? Date.parse(v) : NaN;
  return Number.isNaN(ms) ? null : { seconds: Math.floor(ms / 1000), nanoseconds: 0 };
}
export const toPost = (id: string, d: Doc): PublicPost => ({
  id, title: s(d.title), description: s(d.description), category: s(d.category), budgetBand: s(d.budgetBand) || "unspecified", urgency: s(d.urgency) || "exploring",
  tags: Array.isArray(d.tags) ? d.tags.map(String) : [], authorId: s(d.authorId), authorName: s(d.authorName), status: s(d.status),
  voteCount: n(d.voteCount), followCount: n(d.followCount), commentCount: n(d.commentCount), claimCount: n(d.claimCount), createdAt: when(d.createdAt), updatedAt: when(d.updatedAt),
});

export interface Thread {
  post: PublicPost;
  /** A listing that now does what a gap was missing. */
  closedBy: { slug: string; name: string } | null;
  comments: Array<{ id: string; authorId: string; authorName: string; body: string; createdAt: When }>;
  claims: Array<{ id: string; creatorId: string; creatorName: string; title: string; description: string; listingUrl: string; createdAt: When }>;
}

/** Null when there is no such request. A gap has a page before anyone has asked for it, with a true count of zero. */
export const readThread = cache(async (id: string): Promise<Thread | null> => {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return null;
  const tools = isGapId(id) ? await getAllTools() : [];
  const gap = gapOf(tools, id);
  const doc = storeReady() ? await (await getStore()).get<Doc>("demandPosts", id) : null;
  if (doc ? doc.status !== "active" : !gap) return null;
  const done = closedBy(tools, id);
  const closed = done ? { slug: done.slug, name: done.name } : null;
  if (!doc) return { post: toPost(id, { title: gap!.title, description: `${gap!.fact} We counted this from our own listings.`, category: gap!.category, authorName: "Found in our directory", status: "active" }), closedBy: closed, comments: [], claims: [] };
  const store = await getStore();
  type Row = Doc & { _id: string };
  const [c, k] = await Promise.all([
    n(doc.commentCount) ? store.list<Row>(`demandPosts/${id}/comments`, { orderBy: "createdAt", dir: "asc", limit: 200, withId: true }) : [],
    n(doc.claimCount) ? store.list<Row>(`demandPosts/${id}/claims`, { orderBy: "createdAt", limit: 100, withId: true }) : [],
  ]);
  return {
    // The numbers in a gap's text come from the listings as they are now, not as they were.
    post: { ...toPost(id, doc), ...(gap ? { description: `${gap.fact} We counted this from our own listings.` } : {}) }, closedBy: closed,
    comments: c.map((x) => ({ id: x._id, authorId: s(x.authorId), authorName: s(x.authorName), body: s(x.body), createdAt: when(x.createdAt) })),
    claims: k.map((x) => ({ id: x._id, creatorId: s(x.creatorId), creatorName: s(x.creatorName), title: s(x.title), description: s(x.description), listingUrl: s(x.listingUrl), createdAt: when(x.createdAt) })),
  };
});
