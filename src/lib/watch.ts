// File: src/lib/watch.ts
// Purpose: The dated record of each listing: when its site last answered and what changed. It is
// written once a day as things happen, so nobody can produce it afterwards.

export type ChangeKind = "added" | "pricing" | "api" | "openSource" | "platforms" | "site_down" | "site_back" | "moved" | "left";
export interface Change { at: string; kind: ChangeKind; from: string; to: string }
export interface Facts { pricing: string; api: boolean; openSource: boolean; platforms: string }
export interface Watched { slug: string; name: string; since: string; checkedAt: string; okAt: string; fails: number; movedTo: string; seen: Facts; log: Change[] }

const YES = (b: boolean) => (b ? "yes" : "no");
export function factChanges(a: Facts, b: Facts, at: string): Change[] {
  const out: Change[] = [];
  if (a.pricing !== b.pricing) out.push({ at, kind: "pricing", from: a.pricing, to: b.pricing });
  if (a.api !== b.api) out.push({ at, kind: "api", from: YES(a.api), to: YES(b.api) });
  if (a.openSource !== b.openSource) out.push({ at, kind: "openSource", from: YES(a.openSource), to: YES(b.openSource) });
  if (a.platforms !== b.platforms) out.push({ at, kind: "platforms", from: a.platforms, to: b.platforms });
  return out;
}

const PRICE: Record<string, string> = { free: "free", freemium: "free plan and paid", paid: "paid only", "free-trial": "free trial, then paid" };
export function changeText(c: Change): string {
  switch (c.kind) {
    case "added": return "Added to LaunchLayer";
    case "pricing": return `Pricing went from ${PRICE[c.from] ?? c.from} to ${PRICE[c.to] ?? c.to}`;
    case "api": return c.to === "yes" ? "Now has an API" : "No longer offers an API";
    case "openSource": return c.to === "yes" ? "Now open source or open weights" : "No longer open source or open weights";
    case "platforms": return `Works on: ${c.to} (before: ${c.from})`;
    case "site_down": return "The official site stopped answering";
    case "site_back": return "The official site answers again";
    case "moved": return `The official address now leads to ${c.to}`;
    case "left": return "Removed from LaunchLayer";
  }
}
