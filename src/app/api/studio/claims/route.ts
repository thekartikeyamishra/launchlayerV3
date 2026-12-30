// File: src/app/api/studio/claims/route.ts
// Purpose: Editors review corrections proposed by verified makers.
import { revalidatePath, revalidateTag } from "next/cache";
import { z } from "zod";
import { json, readJson, route } from "@/lib/server/api";
import { decideEdit, listForReview } from "@/lib/server/claims-service";
import { getAllTools, TOOLS_TAG } from "@/lib/directory";

export const GET = route("submissions", async ({ store }) => {
  const claims = await listForReview(store);
  const tools = new Map((await getAllTools()).map((t) => [t.slug, t]));
  return json({ claims: claims.map((c) => ({ ...c, current: tools.get(c.slug) ?? null })) });
});

export const POST = route("submissions", async ({ req, store, actor }) => {
  const b = await readJson(req, z.object({ id: z.string().max(200), approve: z.boolean(), note: z.string().max(500).default("") }));
  await decideEdit(store, actor, b.id, b.approve, b.note);
  const slug = b.id.split("__")[0] ?? "";
  if (b.approve) revalidateTag(TOOLS_TAG, { expire: 0 });
  if (b.approve) revalidatePath(`/tools/${slug}`);
  return json({ ok: true });
});
