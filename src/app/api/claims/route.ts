// File: src/app/api/claims/route.ts
// Purpose: Makers claim a listing, prove ownership, propose corrections, see saves, withdraw.
import { z } from "zod";
import { fetchSaveCounts, getAllTools } from "@/lib/directory";
import { json, readJson, route } from "@/lib/server/api";
import { entitlement } from "@/lib/server/billing/service";
import { requireFlag } from "@/lib/server/flags";
import { listingSeries } from "@/lib/server/activity";
import { listOpportunities } from "@/lib/server/content-service";
import { searchTools } from "@/lib/directory";
import { deleteClaim, listingEditSchema, listMine, proposeEdit, startClaim, verifyClaim } from "@/lib/server/claims-service";

export const maxDuration = 30;
const id = z.string().min(3).max(200);

export const GET = route("member", async ({ store, actor }) => {
  const [claims, tools, saves] = await Promise.all([listMine(store, actor), getAllTools(), fetchSaveCounts()]);
  const by = new Map(tools.map((t) => [t.slug, t]));
  const verified = claims.some((c) => c.status === "verified");
  const pro = verified && (await entitlement(store, actor.uid)).pro;
  // Topics are shared as wording and a rough count only, never who asked.
  const topics = pro ? (await listOpportunities(store)).filter((o) => o.status === "new" || o.status === "approved").slice(0, 200) : [];
  return json({
    pro,
    claims: await Promise.all(claims.map(async (c) => {
      const t = by.get(c.slug) ?? null;
      return {
        ...c, current: t, saves: saves.get(c.slug) ?? 0,
        series: c.status === "verified" ? await listingSeries(store, c.slug, pro ? 90 : 7) : [],
        demand: t && pro ? topics.filter((o) => searchTools([t], o.topic).length > 0).sort((a, b) => b.observations - a.observations).slice(0, 8).map((o) => ({ topic: o.topic, asked: o.observations })) : [],
      };
    })),
  });
});

export const POST = route("member", async ({ req, store, actor }) => {
  const b = await readJson(req, z.discriminatedUnion("action", [
    z.object({ action: z.literal("start"), slug: z.string().regex(/^[a-z0-9-]{1,90}$/, "Choose a product from the list.") }),
    z.object({ action: z.literal("verify"), id }),
    z.object({ action: z.literal("edit"), id, edit: listingEditSchema }),
    z.object({ action: z.literal("withdraw"), id }),
    z.object({ action: z.literal("withdrawAll") }),
  ]));
  if (b.action === "start") await requireFlag(store, "claims");
  if (b.action === "start") return json({ claim: await startClaim(store, actor, b.slug) }, 201);
  if (b.action === "verify") return json({ claim: await verifyClaim(store, actor, b.id) });
  if (b.action === "edit") return json({ claim: await proposeEdit(store, actor, b.id, b.edit) });
  // Part of account deletion.
  if (b.action === "withdrawAll") {
    await store.delete("listingClaims", (await listMine(store, actor)).map((c) => c.id));
    return json({ ok: true });
  }
  await deleteClaim(store, actor, b.id);
  return json({ ok: true });
});
