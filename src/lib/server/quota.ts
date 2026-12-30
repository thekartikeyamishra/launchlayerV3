// File: src/lib/server/quota.ts
// Purpose: How much one account may add per day. Kept in the same atomic change as the thing being
// added, so many requests at once cannot slip past, and it costs one extra document.

import "server-only";
import { UserError } from "./api";
import type { Doc } from "./store";

export const DAILY = { post: 5, comment: 40, claim: 10, vote: 200, follow: 200, save: 300, review: 15, submission: 5, report: 20, outcome: 60 } as const;
export type Kind = keyof typeof DAILY;
const WORDS: Record<Kind, string> = { post: "requests", comment: "comments", claim: "solutions", vote: "votes", follow: "follows", save: "saves", review: "reviews", submission: "tool submissions", report: "reports", outcome: "answers" };

export const quotaRef = (uid: string): [string, string] => ["userQuota", uid];
export function spend(doc: Doc | null, uid: string, kind: Kind, now = new Date()): Doc {
  const day = now.toISOString().slice(0, 10);
  const used = doc?.day === day ? (doc.used as Partial<Record<Kind, number>>) : {};
  const n = (used[kind] ?? 0) + 1;
  if (n > DAILY[kind]) throw new UserError(`You have reached today's limit of ${DAILY[kind]} ${WORDS[kind]}. It resets at midnight UTC.`, 429);
  return { uid, day, used: { ...used, [kind]: n } };
}
