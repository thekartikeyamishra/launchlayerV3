// File: src/lib/stacks-server.ts
// Purpose: Public reads for Stacks and Circle counts. Cached for 10 minutes, so visitors share one read.

import { unstable_cache } from "next/cache";
import { allOutcomes, listStacks } from "./server/community";
import { readWatch } from "./server/watch";
import { getStore, storeReady } from "./server/store";
import type { Stack } from "./stacks";

const DEV = process.env.NODE_ENV !== "production";
const readStacks = async () => (await listStacks(await getStore(), "approved")).slice(0, 300);
const readCounts = async () => (await (await getStore()).list<{ city: string; count: number }>("circleCounts")).map((c) => ({ city: c.city, count: Number(c.count) || 0 })).filter((c) => c.city && c.count > 0).sort((a, b) => b.count - a.count);
const cachedStacks = unstable_cache(readStacks, ["stacks-v2"], { revalidate: 600, tags: ["stacks"] });
const cachedCounts = unstable_cache(readCounts, ["circle-counts-v2"], { revalidate: 600 });

async function safe<T>(fn: () => Promise<T[]>): Promise<T[]> {
  if (!storeReady()) return [];
  // These are extras on a page that is useful without them, so they get four seconds and no more.
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, no) => { timer = setTimeout(() => no(new Error("took too long")), 4000); });
  try { return await Promise.race([fn(), late]); } catch (e) { console.error("community read failed", e instanceof Error ? e.message : e); return []; } finally { clearTimeout(timer); }
}
/** All approved stacks, most helpful first. */
export const fetchApprovedStacks = (): Promise<Stack[]> => safe(DEV ? readStacks : cachedStacks);
export const fetchCircleCounts = () => safe(DEV ? readCounts : cachedCounts);
export async function fetchStack(id: string): Promise<Stack | null> {
  return /^[A-Za-z0-9_-]{1,64}$/.test(id) ? ((await fetchApprovedStacks()).find((s) => s.id === id) ?? null) : null;
}
export const stacksUsingTool = async (slug: string, max = 3) => (await fetchApprovedStacks()).filter((s) => s.tools.includes(slug)).slice(0, max);

export interface Tally { yes: number; partly: number; no: number }
export type Outcome = Tally & { byTask: Record<string, Tally> };
/** Below this, a share would say more than we know. */
export const ENOUGH = 5;
export const answers = (t: Tally) => t.yes + t.partly + t.no;

// One read of every total, shared by the whole site for 30 minutes, instead of one read per page.
const readOutcomes = async (): Promise<Array<[string, Outcome]>> => (await allOutcomes(await getStore())).map((o) => [o.slug, { yes: o.yes, partly: o.partly, no: o.no, byTask: o.byTask ?? {} }]);
const cachedOutcomes = unstable_cache(readOutcomes, ["outcomes-v2"], { revalidate: 1800 });
export const fetchOutcomes = async (): Promise<Map<string, Outcome>> => new Map(await safe(DEV ? readOutcomes : cachedOutcomes));
export const toolOutcomes = async (slug: string): Promise<Outcome | null> => (await fetchOutcomes()).get(slug) ?? null;

const readWatched = async () => (await readWatch(await getStore())).map(({ slug, name, since, okAt, fails, log }) => ({ slug, name, since, okAt, fails, log }));
const cachedWatched = unstable_cache(readWatched, ["watch-v1"], { revalidate: 3600, tags: ["watch"] });
export const fetchWatched = () => safe(DEV ? readWatched : cachedWatched);
