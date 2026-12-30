// File: src/lib/server/settings.ts
// Purpose: Studio settings kept in the store: score weights and the AI crawler policy.

import "server-only";
import { z } from "zod";
import { CRAWLERS, DEFAULT_CRAWLER_POLICY, type CrawlerPolicy } from "@/lib/content/seo";
import { DEFAULT_WEIGHTS, SCORE_DIMENSIONS, type ScoreDimension, type ScoreWeights } from "@/lib/content/types";
import { getStore, storeReady, type Store } from "./store";

export interface Settings { weights: ScoreWeights; crawlers: CrawlerPolicy }

const weightShape = Object.fromEntries(SCORE_DIMENSIONS.map((d) => [d, z.number().int().min(0).max(100)])) as Record<ScoreDimension, z.ZodNumber>;
const crawlerShape = Object.fromEntries(CRAWLERS.map((c) => [c.id, z.boolean()]));
export const settingsSchema = z.object({
  weights: z.object(weightShape).refine((w) => Object.values(w).reduce((a, b) => a + b, 0) === 100, "Weights must add up to 100."),
  crawlers: z.object(crawlerShape),
});

export async function readSettings(store: Store): Promise<Settings> {
  const s = await store.get<Partial<Settings>>("appSettings", "studio");
  return { weights: { ...DEFAULT_WEIGHTS, ...s?.weights }, crawlers: { ...DEFAULT_CRAWLER_POLICY, ...s?.crawlers } };
}

/** For robots.txt: falls back to the default policy rather than failing the route. */
export async function publicCrawlerPolicy(): Promise<CrawlerPolicy> {
  if (!storeReady()) return DEFAULT_CRAWLER_POLICY;
  try { return (await readSettings(await getStore())).crawlers; } catch { return DEFAULT_CRAWLER_POLICY; }
}
