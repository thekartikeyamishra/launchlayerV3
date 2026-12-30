// File: src/app/api/studio/opportunities/route.ts
// Purpose: Ranked topics: list, regroup, rate, decide, merge.
import { z } from "zod";
import { json, readJson, route } from "@/lib/server/api";
import { decideOpportunity, listOpportunities, mergeOpportunity, rateOpportunity, refreshOpportunities } from "@/lib/server/content-service";

export const maxDuration = 60;
const id = z.string().min(3).max(80);
const stars = z.number().int().min(0).max(5).optional();

export const GET = route("seo", async ({ store }) => json({ opportunities: await listOpportunities(store) }));

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("refresh") }),
  z.object({ action: z.literal("rate"), id, ratings: z.object({ originalPotential: stars, userUsefulness: stars, competitiveFeasibility: stars }) }),
  z.object({ action: z.literal("decide"), id, status: z.enum(["new", "approved", "rejected", "deferred"]), note: z.string().trim().max(500).default("") }),
  z.object({ action: z.literal("merge"), id, into: id }),
]);

export const POST = route("content", async ({ req, store, actor }) => {
  const b = await readJson(req, body);
  if (b.action === "refresh") return json(await refreshOpportunities(store, actor));
  if (b.action === "rate") return json({ opportunity: await rateOpportunity(store, actor, b.id, b.ratings) });
  if (b.action === "decide") return json({ opportunity: await decideOpportunity(store, actor, b.id, b.status, b.note) });
  return json({ opportunity: await mergeOpportunity(store, actor, b.id, b.into) });
});
