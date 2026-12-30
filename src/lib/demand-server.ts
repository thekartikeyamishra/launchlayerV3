// File: src/lib/demand-server.ts
// Purpose: Server-side, cached reads of the public demand board via the Firestore REST API.
// Cost: one batched read per cache window per server region, instead of hundreds of document
// reads per visitor. This is the single biggest lever on our Firestore bill.

import { failed, resting } from "./rest-guard";

/** Cleared when a request is posted or taken down, so copies can be kept for longer. */
export const BOARD_TAG = "board";
/** One size for every caller: they all share one cached read. */
const POOL = 500;
let lastGood: PublicPost[] = [];

const PROJECT_ID = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;

type V = {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  timestampValue?: string;
  arrayValue?: { values?: V[] };
};

export interface PublicPost {
  id: string;
  title: string;
  description: string;
  category: string;
  budgetBand: string;
  urgency: string;
  tags: string[];
  authorId: string;
  authorName: string;
  status: string;
  voteCount: number;
  followCount: number;
  commentCount: number;
  claimCount: number;
  createdAt: { seconds: number; nanoseconds: number } | null;
  updatedAt: { seconds: number; nanoseconds: number } | null;
}

const num = (v?: V) => Number(v?.integerValue ?? v?.doubleValue ?? 0);
const ts = (v?: V) => {
  if (!v?.timestampValue) return null;
  const ms = Date.parse(v.timestampValue);
  return Number.isNaN(ms) ? null : { seconds: Math.floor(ms / 1000), nanoseconds: 0 };
};

export async function fetchActivePosts(max: number): Promise<PublicPost[]> {
  if (process.env.NODE_ENV === "development" && process.env.LOCAL_STUDIO === "1") {
    const [{ getStore }, { toPost }] = await Promise.all([import("./server/store"), import("./server/demand-read")]);
    const rows = await (await getStore()).list<Record<string, unknown> & { _id: string }>("demandPosts", { withId: true });
    return rows.filter((r) => r.status === "active").map((r) => toPost(r._id, r)).sort((a, b) => (b.createdAt?.seconds ?? 0) - (a.createdAt?.seconds ?? 0)).slice(0, max);
  }
  if (!PROJECT_ID || !API_KEY) return [];
  const got = await readPool();
  if (got) lastGood = got;
  return lastGood.slice(0, max);
}

/** Null when the database did not answer: callers then keep the last good copy. */
async function readPool(): Promise<PublicPost[] | null> {
  if (resting()) return null;
  try {
    const res = await fetch(
      `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents:runQuery?key=${API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: "demandPosts" }],
            where: { fieldFilter: { field: { fieldPath: "status" }, op: "EQUAL", value: { stringValue: "active" } } },
            orderBy: [{ field: { fieldPath: "createdAt" }, direction: "DESCENDING" }],
            limit: POOL,
          },
        }),
        next: { revalidate: 1800, tags: [BOARD_TAG] },
        signal: AbortSignal.timeout(6000),
      },
    );
    if (!res.ok) { failed(); return null; }
    const rows = (await res.json()) as Array<{ document?: { name?: string; fields?: Record<string, V> } }>;
    const out: PublicPost[] = [];
    for (const r of rows) {
      const f = r.document?.fields;
      const id = r.document?.name?.split("/").pop();
      if (!f || !id) continue;
      out.push({
        id,
        title: f.title?.stringValue ?? "",
        description: f.description?.stringValue ?? "",
        category: f.category?.stringValue ?? "",
        budgetBand: f.budgetBand?.stringValue ?? "unspecified",
        urgency: f.urgency?.stringValue ?? "exploring",
        tags: (f.tags?.arrayValue?.values ?? []).map((x) => x.stringValue ?? "").filter(Boolean),
        authorId: f.authorId?.stringValue ?? "",
        authorName: f.authorName?.stringValue ?? "",
        status: "active",
        voteCount: num(f.voteCount),
        followCount: num(f.followCount),
        commentCount: num(f.commentCount),
        claimCount: num(f.claimCount),
        createdAt: ts(f.createdAt),
        updatedAt: ts(f.updatedAt),
      });
    }
    return out;
  } catch {
    failed();
    return null;
  }
}
