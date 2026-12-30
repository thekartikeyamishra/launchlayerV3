// File: src/lib/server/activity.ts
// Purpose: First-party activity counts. One small write per person per day; totals per listing.
// No page history, IP address or device is stored.

import "server-only";
import type { Store } from "./store";

export interface UserActivity { uid: string; firstDay: string; lastDay: string; days: number; weeks: number; lastWeek: string }
export interface DayMetrics { id: string; day: string; active: number; fresh: number; clicks: number; orders: number }
export interface Cohort { id: string; day: string; size: number; d1: number; d7: number; d30: number; d90: number }
export interface ListingMonth { id: string; slug: string; month: string; days: Record<string, { v: number; c: number }> }

const dayOf = (d: Date) => d.toISOString().slice(0, 10);
const gap = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
const weekOf = (day: string) => String(Math.floor((Date.parse(`${day}T00:00:00Z`) / 86_400_000 + 3) / 7));

export const bump = (store: Store, day: string, add: Partial<Record<"active" | "fresh" | "clicks" | "orders", number>>) =>
  store.tx<DayMetrics>("metricsDaily", day, (c) => {
    const d = c ?? { id: day, day, active: 0, fresh: 0, clicks: 0, orders: 0 };
    return { ...d, active: d.active + (add.active ?? 0), fresh: d.fresh + (add.fresh ?? 0), clicks: d.clicks + (add.clicks ?? 0), orders: d.orders + (add.orders ?? 0) };
  });

/** Returns false when this person was already counted today. */
export async function ping(store: Store, uid: string, now = new Date()): Promise<boolean> {
  const today = dayOf(now);
  let first = false;
  let since = 0;
  const saved = await store.tx<UserActivity>("userActivity", uid, (c) => {
    if (c?.lastDay === today) return null;
    first = !c;
    since = c ? gap(c.firstDay, today) : 0;
    const week = weekOf(today);
    return { uid, firstDay: c?.firstDay ?? today, lastDay: today, days: (c?.days ?? 0) + 1, weeks: (c?.weeks ?? 0) + (c?.lastWeek === week ? 0 : 1), lastWeek: week };
  });
  if (!saved) return false;
  await bump(store, today, { active: 1, fresh: first ? 1 : 0 });
  const key = ({ 1: "d1", 7: "d7", 30: "d30", 90: "d90" } as Record<number, "d1" | "d7" | "d30" | "d90">)[since];
  if (first || key) await store.tx<Cohort>("cohorts", saved.firstDay, (c) => {
    const x = c ?? { id: saved.firstDay, day: saved.firstDay, size: 0, d1: 0, d7: 0, d30: 0, d90: 0 };
    return first ? { ...x, size: x.size + 1 } : { ...x, [key!]: x[key!] + 1 };
  });
  return true;
}

/** Share of people seen exactly N days after their first visit, over cohorts old enough to know. */
export function retention(cohorts: Cohort[], today: string): Record<"d1" | "d7" | "d30" | "d90", { rate: number | null; people: number }> {
  const one = (k: "d1" | "d7" | "d30" | "d90", n: number) => {
    const old = cohorts.filter((c) => gap(c.day, today) > n);
    const people = old.reduce((s, c) => s + c.size, 0);
    return { people, rate: people ? old.reduce((s, c) => s + c[k], 0) / people : null };
  };
  return { d1: one("d1", 1), d7: one("d7", 7), d30: one("d30", 30), d90: one("d90", 90) };
}

const recent = new Map<string, number>();
let writes = { day: "", n: 0 };
export async function countListing(store: Store, slug: string, type: "view" | "click", visitor: string, now = new Date()): Promise<boolean> {
  const today = dayOf(now);
  const key = `${today}|${visitor}|${slug}|${type}`;
  if (recent.has(key)) return false;
  if (recent.size > 20_000) recent.clear();
  recent.set(key, 1);
  if (writes.day !== today) writes = { day: today, n: 0 };
  if (++writes.n > 5000) return false;
  const month = today.slice(0, 7);
  const d = today.slice(8);
  const id = `${slug}__${month}`;
  await store.tx<ListingMonth>("listingStats", id, (c) => {
    const days = c?.days ?? {};
    const x = days[d] ?? { v: 0, c: 0 };
    return { id, slug, month, days: { ...days, [d]: type === "view" ? { ...x, v: x.v + 1 } : { ...x, c: x.c + 1 } } };
  });
  if (type === "click") await bump(store, today, { clicks: 1 });
  return true;
}

/** Spread over a few documents: one document takes about one write a second. */
const PARTS = 4;
let events = { day: "", n: 0 };
export interface EventDay { id: string; day: string; counts: Record<string, number> }
export async function countEvents(store: Store, counts: Partial<Record<string, number>>, now = new Date()): Promise<boolean> {
  const day = dayOf(now);
  if (events.day !== day) events = { day, n: 0 };
  if (++events.n > 5000) return false;
  const id = `${day}-${Math.floor(Math.random() * PARTS)}`;
  await store.tx<EventDay>("eventsDaily", id, (c) => {
    const next = { ...c?.counts };
    // A dot in a field name means a path in some database tools, so names are stored with dashes.
    for (const [k, v] of Object.entries(counts)) { const key = k.replace(/\./g, "-"); next[key] = (next[key] ?? 0) + (v ?? 0); }
    return { id, day, counts: next };
  });
  return true;
}
export async function eventTotals(store: Store, days: number, now = new Date()): Promise<Array<{ name: string; count: number }>> {
  const from = dayOf(new Date(now.getTime() - (days - 1) * 86_400_000));
  const sum: Record<string, number> = {};
  for (const d of await store.list<EventDay>("eventsDaily", { orderBy: "day", limit: days * PARTS })) if (d.day >= from) for (const [k, v] of Object.entries(d.counts)) sum[k] = (sum[k] ?? 0) + v;
  return Object.entries(sum).map(([k, count]) => ({ name: k.replace(/-v(\d+)$/, "").replace(/-/g, " ").replace(/_/g, " "), count })).sort((a, b) => b.count - a.count);
}

export async function listingSeries(store: Store, slug: string, days: number, now = new Date()): Promise<Array<{ day: string; views: number; clicks: number }>> {
  const months = new Map((await store.list<ListingMonth>("listingStats", { where: ["slug", slug] })).map((m) => [m.month, m]));
  return Array.from({ length: days }, (_, i) => {
    const day = dayOf(new Date(now.getTime() - (days - 1 - i) * 86_400_000));
    const x = months.get(day.slice(0, 7))?.days[day.slice(8)];
    return { day, views: x?.v ?? 0, clicks: x?.c ?? 0 };
  });
}
