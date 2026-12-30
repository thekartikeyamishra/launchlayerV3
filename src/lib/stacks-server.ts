// File: src/lib/stacks-server.ts
// Purpose: Server-side public reads for Stacks and Circle counts via the Firestore REST API.
// Cost model: one cached query per 10 minutes serves every visitor (ISR), not one per visitor.

import type { Stack } from "./stacks";

const PROJECT_ID = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;

type V = {
  stringValue?: string;
  integerValue?: string;
  doubleValue?: number;
  timestampValue?: string;
  arrayValue?: { values?: V[] };
};
interface RestDoc {
  name?: string;
  fields?: Record<string, V>;
}

const str = (v?: V) => v?.stringValue ?? "";
const num = (v?: V) => Number(v?.integerValue ?? v?.doubleValue ?? 0);

function toStack(d: RestDoc): Stack | null {
  const f = d.fields;
  const id = d.name?.split("/").pop();
  if (!f || !id || str(f.status) !== "approved") return null;
  return {
    id,
    authorId: str(f.authorId),
    authorName: str(f.authorName) || "Member",
    title: str(f.title),
    role: str(f.role),
    city: str(f.city),
    task: str(f.task),
    tools: (f.tools?.arrayValue?.values ?? []).map((x) => x.stringValue ?? "").filter(Boolean),
    steps: str(f.steps),
    outcome: str(f.outcome),
    hoursSaved: num(f.hoursSaved),
    helpfulCount: num(f.helpfulCount),
    status: "approved",
    createdAt: f.createdAt?.timestampValue ?? null,
    approvedAt: f.reviewedAt?.timestampValue ?? f.createdAt?.timestampValue ?? null,
  };
}

/** All approved stacks, most helpful first (cached 10 min). */
export async function fetchApprovedStacks(): Promise<Stack[]> {
  if (!PROJECT_ID || !API_KEY) return [];
  try {
    const res = await fetch(`${BASE}:runQuery?key=${API_KEY}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: "stacks" }],
          where: { fieldFilter: { field: { fieldPath: "status" }, op: "EQUAL", value: { stringValue: "approved" } } },
          orderBy: [{ field: { fieldPath: "helpfulCount" }, direction: "DESCENDING" }],
          limit: 300,
        },
      }),
      next: { revalidate: 600, tags: ["stacks"] },
    });
    if (!res.ok) return [];
    const rows = (await res.json()) as Array<{ document?: RestDoc }>;
    return rows.map((r) => (r.document ? toStack(r.document) : null)).filter((s): s is Stack => s !== null);
  } catch {
    return [];
  }
}

export async function fetchStack(id: string): Promise<Stack | null> {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(id)) return null;
  return (await fetchApprovedStacks()).find((s) => s.id === id) ?? null;
}

export async function stacksUsingTool(slug: string, max = 3): Promise<Stack[]> {
  return (await fetchApprovedStacks()).filter((s) => s.tools.includes(slug)).slice(0, max);
}

/** Public per-city Circle counts (cached 10 min). */
export async function fetchCircleCounts(): Promise<Array<{ city: string; count: number }>> {
  if (!PROJECT_ID || !API_KEY) return [];
  try {
    const res = await fetch(`${BASE}/circleCounts?pageSize=300&key=${API_KEY}`, { next: { revalidate: 600 } });
    if (!res.ok) return [];
    const json = (await res.json()) as { documents?: RestDoc[] };
    return (json.documents ?? [])
      .map((d) => ({ city: str(d.fields?.city), count: num(d.fields?.count) }))
      .filter((c) => c.city && c.count > 0)
      .sort((a, b) => b.count - a.count);
  } catch {
    return [];
  }
}
