// File: src/lib/site.ts
// Purpose: Canonical site URL + server-side public reads over the Firestore REST API
// (used by sitemap and per-post metadata; reads are public per firestore.rules).

/** Official origin. Canonicals, sitemap, robots, feeds and social tags all derive from this one value. */
const DEFAULT_SITE_URL = "https://www.launchlayer.me";

/** A missing, malformed or placeholder value must never reach a canonical tag (it de-indexes the site). */
export function resolveSiteUrl(raw: string | undefined): string {
  try {
    const u = new URL((raw ?? "").trim());
    const placeholder = /(^|\.)example\.(com|org|net)$/i.test(u.hostname);
    const local = u.hostname === "localhost" || u.hostname === "127.0.0.1";
    if (placeholder || (u.protocol !== "https:" && !local)) return DEFAULT_SITE_URL;
    return u.origin;
  } catch {
    return DEFAULT_SITE_URL;
  }
}

export const SITE_URL = resolveSiteUrl(process.env.NEXT_PUBLIC_SITE_URL);
export const SITE_NAME = "LaunchLayer";
/** The legal operator of the service. Change to your company name once incorporated. */
export const LEGAL_ENTITY = process.env.NEXT_PUBLIC_LEGAL_ENTITY || "Kartikeya Mishra (sole proprietor), India";
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "support@launchlayer.me";
export const SITE_TAGLINE = "Find the right AI tool for the job — or post the one that doesn't exist yet.";

const PROJECT_ID = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;

interface RestDoc {
  name?: string;
  fields?: Record<string, { stringValue?: string; integerValue?: string; timestampValue?: string }>;
}

export interface PublicPostMeta {
  id: string;
  title: string;
  description: string;
  category: string;
  voteCount: number;
  status: string;
  updatedAt: string | null;
}

function docToMeta(doc: RestDoc): PublicPostMeta | null {
  const f = doc.fields;
  const id = doc.name?.split("/").pop();
  if (!f || !id) return null;
  return {
    id,
    title: f.title?.stringValue ?? "",
    description: f.description?.stringValue ?? "",
    category: f.category?.stringValue ?? "",
    voteCount: Number(f.voteCount?.integerValue ?? 0),
    status: f.status?.stringValue ?? "active",
    updatedAt: f.updatedAt?.timestampValue ?? null,
  };
}

export async function fetchPostMeta(id: string): Promise<PublicPostMeta | null> {
  if (!PROJECT_ID || !API_KEY) return null;
  try {
    const res = await fetch(
      `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/demandPosts/${encodeURIComponent(id)}?key=${API_KEY}`,
      { next: { revalidate: 300 }, signal: AbortSignal.timeout(6000) },
    );
    if (!res.ok) return null;
    const meta = docToMeta((await res.json()) as RestDoc);
    return meta && meta.status === "active" ? meta : null;
  } catch {
    return null;
  }
}

export async function fetchRecentPostMetas(max = 500): Promise<PublicPostMeta[]> {
  if (!PROJECT_ID || !API_KEY) return [];
  try {
    const res = await fetch(
      `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents:runQuery?key=${API_KEY}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: "demandPosts" }],
            where: {
              fieldFilter: {
                field: { fieldPath: "status" },
                op: "EQUAL",
                value: { stringValue: "active" },
              },
            },
            orderBy: [{ field: { fieldPath: "createdAt" }, direction: "DESCENDING" }],
            limit: max,
          },
        }),
        next: { revalidate: 3600, tags: ["board"] },
        signal: AbortSignal.timeout(6000),
      },
    );
    if (!res.ok) return [];
    const rows = (await res.json()) as Array<{ document?: RestDoc }>;
    return rows
      .map((r) => (r.document ? docToMeta(r.document) : null))
      .filter((m): m is PublicPostMeta => m !== null);
  } catch {
    return [];
  }
}

/** Pages that set their own Open Graph fields replace the site-wide ones, image included, so they need this. */
export const OG_IMAGE = { url: "/opengraph-image", width: 1200, height: 630, alt: "LaunchLayer: find the right AI tool for any task" };

/** Drops the " · LaunchLayer" ending when it would push the useful part of a title out of view. */
export const fitTitle = (t: string): string | { absolute: string } => (t.length > 46 ? { absolute: t } : t);
