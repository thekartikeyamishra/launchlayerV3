// File: src/app/api/community/route.ts
// Purpose: A signed-in person's stacks, circle, digest settings, reports and "did it work?" answers.
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { looksPersonal, looksSpam } from "@/lib/content/text";
import { getAllTools, getTask } from "@/lib/directory";
import { stackSchema } from "@/lib/stack-schema";
import { json, readJson, requireStaff, route, UserError } from "@/lib/server/api";
import { answerOutcome, createStack, digestPrefs, joinCircle, listStacks, markedHelpful, myCircle, myOutcome, reviewStack, saveDigest, toggleHelpful } from "@/lib/server/community";
import { requireFlag } from "@/lib/server/flags";

const id = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
const slug = z.string().regex(/^[a-z0-9-]{1,90}$/);

export const GET = route("member", async ({ req, store, actor }) => {
  const p = new URL(req.url).searchParams;
  const what = p.get("what");
  if (what === "circle") { const m = await myCircle(store, actor.uid); return json({ circle: m && { city: m.city, role: m.role } }); }
  if (what === "digest") return json({ digest: await digestPrefs(store, actor.uid) });
  const bad = new UserError("Unknown request.");
  if (what === "helpful") { const x = id.safeParse(p.get("id")); if (!x.success) throw bad; return json({ on: await markedHelpful(store, x.data, actor.uid) }); }
  if (what === "outcome") { const x = slug.safeParse(p.get("slug")); if (!x.success) throw bad; return json({ answer: await myOutcome(store, actor.uid, x.data) }); }
  if (what === "pending") {
    await requireStaff(store, actor, "moderation");
    return json({ stacks: await listStacks(store, "pending") });
  }
  throw bad;
});

export const POST = route("member", async ({ req, store, actor }) => {
  const b = await readJson(req, z.discriminatedUnion("action", [
    z.object({ action: z.literal("stack"), stack: stackSchema }),
    z.object({ action: z.literal("review"), id, status: z.enum(["approved", "rejected"]) }),
    z.object({ action: z.literal("report"), id, label: z.string().max(120), reason: z.string().trim().min(10).max(1000) }),
    z.object({ action: z.literal("helpful"), id }),
    z.object({ action: z.literal("circle"), city: z.string().max(80), role: z.string().max(20) }),
    z.object({ action: z.literal("digest"), active: z.boolean(), topics: z.array(slug).max(5) }),
    z.object({ action: z.literal("outcome"), slug, answer: z.enum(["yes", "partly", "no"]), task: slug.optional() }),
  ]), 12_000);
  switch (b.action) {
    case "stack": {
      await requireFlag(store, "contributions");
      await requireFlag(store, "community");
      const known = new Set((await getAllTools()).map((t) => t.slug));
      if (b.stack.tools.some((t) => !known.has(t))) throw new UserError("One of those tools is not in the directory.");
      const text = `${b.stack.title} ${b.stack.steps} ${b.stack.outcome}`;
      if (looksPersonal(text) || looksSpam(text)) throw new UserError("Please leave out links, phone numbers and email addresses.");
      return json({ id: await createStack(store, actor, b.stack) }, 201);
    }
    case "review":
      await requireStaff(store, actor, "moderation");
      await reviewStack(store, actor, b.id, b.status);
      revalidateTag("stacks", "max");
      return json({ ok: true });
    case "report": {
      // One open report per person per stack.
      const key = `stack__${b.id}__${actor.uid}`;
      await store.set("reports", key, { reporterId: actor.uid, targetType: "stack", targetPath: `stacks/${b.id}`, targetLabel: b.label, reason: b.reason, status: "open", createdAt: new Date().toISOString() });
      return json({ ok: true }, 201);
    }
    case "helpful": return json({ on: await toggleHelpful(store, actor, b.id) });
    case "circle": await joinCircle(store, actor.uid, b.city, b.role); return json({ ok: true });
    case "digest": await saveDigest(store, actor, b); return json({ ok: true });
    case "outcome":
      await requireFlag(store, "contributions");
      await requireFlag(store, "outcomes");
      if (!(await getAllTools()).some((t) => t.slug === b.slug)) throw new UserError("That tool is not in the directory.", 404);
      return json({ outcomes: await answerOutcome(store, actor.uid, b.slug, b.answer, b.task && getTask(b.task) ? b.task : undefined) });
  }
});
