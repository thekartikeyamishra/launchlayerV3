// File: src/app/api/board/route.ts
// Purpose: A signed-in person's public contributions. See src/lib/server/board.ts.
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { BOARD_TAG } from "@/lib/demand-server";
import { getAllTools } from "@/lib/directory";
import { claimSchema, commentSchema, demandPostSchema, reportSchema, toolReviewSchema, toolSubmissionSchema } from "@/lib/schemas";
import { json, readJson, route, UserError } from "@/lib/server/api";
import { addClaim, addComment, addPost, myMark, needGap, report, saveReview, setMember, setSaved, submitTool, withdrawPost } from "@/lib/server/board";
import { requireFlag } from "@/lib/server/flags";

const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const slug = z.string().regex(/^[a-z0-9-]{1,90}$/);
const on = z.boolean();
const code = z.string().regex(/^[a-f0-9]{0,12}$/).default("");

export const POST = route("member", async ({ req, store, actor }) => {
  const b = await readJson(req, z.discriminatedUnion("action", [
    z.object({ action: z.literal("post"), post: demandPostSchema }),
    z.object({ action: z.literal("withdraw"), id }),
    z.object({ action: z.literal("vote"), id, on, from: code }),
    z.object({ action: z.literal("need"), id, from: code }),
    z.object({ action: z.literal("mine"), id }),
    z.object({ action: z.literal("follow"), id, on }),
    z.object({ action: z.literal("comment"), id }).extend(commentSchema.shape),
    z.object({ action: z.literal("claim"), id, claim: claimSchema }),
    z.object({ action: z.literal("save"), slug, on }),
    z.object({ action: z.literal("review"), slug, review: toolReviewSchema }),
    z.object({ action: z.literal("submit"), tool: toolSubmissionSchema }),
    z.object({ action: z.literal("report"), targetType: z.enum(["demandPost", "comment", "claim", "tool"]), targetPath: z.string().regex(/^[\w/-]{3,200}$/), targetLabel: z.string().max(120) }).extend(reportSchema.shape),
  ]), 16_000);
  if (b.action === "mine") return json(await myMark(store, actor, b.id));
  // Reports keep working during an emergency stop: that is when they matter most.
  if (b.action === "report") { await report(store, actor, { targetType: b.targetType, targetPath: b.targetPath, targetLabel: b.targetLabel, reason: b.reason }); return json({ ok: true }, 201); }
  if (b.action === "withdraw") { await withdrawPost(store, actor, b.id); revalidateTag(BOARD_TAG, "max"); return json({ ok: true }); }
  await requireFlag(store, "contributions");
  const tool = async (s: string) => { const t = (await getAllTools()).find((x) => x.slug === s); if (!t) throw new UserError("That tool is not in the directory.", 404); return t; };
  switch (b.action) {
    case "post": { const made = await addPost(store, actor, b.post); revalidateTag(BOARD_TAG, "max"); return json({ id: made }, 201); }
    case "vote": return json(await setMember(store, actor, b.id, "votes", b.on, b.from));
    case "need": { const m = await needGap(store, actor, await getAllTools(), b.id, b.from); if (m.count === 1) revalidateTag(BOARD_TAG, "max"); return json(m); }
    case "follow": return json(await setMember(store, actor, b.id, "follows", b.on));
    case "comment": return json({ id: await addComment(store, actor, b.id, b.body) }, 201);
    case "claim": return json({ id: await addClaim(store, actor, b.id, b.claim) }, 201);
    case "save": { const t = b.on ? await tool(b.slug) : { slug: b.slug, name: "" }; return json(await setSaved(store, actor, { slug: t.slug, name: t.name }, b.on)); }
    case "review": await tool(b.slug); await saveReview(store, actor, b.slug, b.review); return json({ ok: true }, 201);
    case "submit": await submitTool(store, actor, b.tool); return json({ ok: true }, 201);
  }
});
