// File: src/app/api/studio/articles/route.ts
// Purpose: Article list and creation.
import { z } from "zod";
import { ARTICLE_KINDS } from "@/lib/content/types";
import { json, readJson, route } from "@/lib/server/api";
import { createArticle, listArticles, publishDue } from "@/lib/server/content-service";
import { afterPublicChange } from "@/lib/server/publish-effects";

export const GET = route("seo", async ({ store }) => {
  const due = await publishDue(store);
  if (due.length) await afterPublicChange(store, due);
  const articles = (await listArticles(store)).map(({ body: _b, sources, brief: _r, ...a }) => ({ ...a, sourceCount: sources.length }));
  return json({ articles });
});

export const POST = route("content", async ({ req, store, actor }) => {
  const b = await readJson(req, z.object({ title: z.string().trim().min(5, "Give it a working title (at least 5 characters).").max(120), kind: z.enum(ARTICLE_KINDS), opportunityId: z.string().max(80).optional() }));
  return json({ article: await createArticle(store, actor, b) }, 201);
});
