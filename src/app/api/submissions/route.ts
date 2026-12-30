// File: src/app/api/submissions/route.ts
// Purpose: A maker sees where their submissions stand. Staff approve them or send them back.
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { TOOLS_TAG } from "@/lib/directory";
import { json, readJson, requireStaff, route } from "@/lib/server/api";
import { mySubmissions, reviewSubmission } from "@/lib/server/submissions";

export const GET = route("member", async ({ store, actor }) => json({ submissions: await mySubmissions(store, actor.uid) }));
export const POST = route("member", async ({ req, store, actor }) => {
  await requireStaff(store, actor, "submissions");
  const b = await readJson(req, z.object({ id: z.string().regex(/^[A-Za-z0-9_-]{1,64}$/), approve: z.boolean(), note: z.string().max(500).default("") }), 3_000);
  const r = await reviewSubmission(store, actor, b.id, b.approve, b.note);
  if (b.approve) revalidateTag(TOOLS_TAG, { expire: 0 });
  return json(r);
});
