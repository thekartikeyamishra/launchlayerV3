// File: src/lib/interests.ts
// Purpose: What someone chose to see first. Kept on their device only: user documents in the
// database can be read by anyone, so interests never go there.

const KEY = "ll.interests.v1";
export const MAX_INTERESTS = 5;

export function readInterests(): string[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown; return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, MAX_INTERESTS) : []; } catch { return []; }
}
export function saveInterests(list: string[]): void {
  try { if (list.length) localStorage.setItem(KEY, JSON.stringify(list.slice(0, MAX_INTERESTS))); else localStorage.removeItem(KEY); } catch { /* private mode: the choice lasts for this page only */ }
}

/** One item from each list, moving on by one each day. The same day always gives the same picks. */
export function picksFor<T extends { slug: string }>(lists: T[][], day: string, max = 3): T[] {
  const n = Math.floor(Date.parse(`${day}T00:00:00Z`) / 86_400_000);
  const out: T[] = [];
  for (let round = 0; out.length < max && round < 10; round++) {
    let any = false;
    for (const l of lists) {
      if (round >= l.length || out.length >= max) continue;
      any = true;
      const t = l[(n + round) % l.length]!;
      if (!out.some((o) => o.slug === t.slug)) out.push(t);
    }
    if (!any) break;
  }
  return out;
}
