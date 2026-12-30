// File: src/lib/server/publish-effects.ts
// Purpose: What must happen after a public article changes: refresh cached pages, notify engines.

import "server-only";
import { revalidatePath } from "next/cache";
import { SITE_URL } from "@/lib/site";
import { submitUrls, type Submission } from "./indexnow";
import type { Store } from "./store";

export async function afterPublicChange(store: Store, slugs: string[]): Promise<Submission | null> {
  for (const s of slugs) revalidatePath(`/articles/${s}`);
  for (const p of ["/articles", "/", "/sitemap.xml", "/feed.xml", "/llms.txt"]) revalidatePath(p);
  return submitUrls(store, slugs.map((s) => `${SITE_URL}/articles/${s}`));
}
