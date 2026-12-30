// File: src/app/api/studio/questions/route.ts
// Purpose: Question inbox: list, add, import, sync from connected sources, reject.
import { z } from "zod";
import { MAX_IMPORT_ROWS, parseImport } from "@/lib/content/import";
import { json, readJson, route, UserError } from "@/lib/server/api";
import { audit } from "@/lib/server/audit";
import { addQuestions, listQuestions, rejectQuestions, syncSources } from "@/lib/server/content-service";

export const maxDuration = 60;

export const GET = route("seo", async ({ store }) => json({ questions: await listQuestions(store) }));

const body = z.discriminatedUnion("action", [
  z.object({ action: z.literal("add"), text: z.string().trim().min(3, "Type a question first.").max(300) }),
  z.object({ action: z.literal("import"), data: z.string().min(3, "Paste a list or choose a file.").max(2_000_000) }),
  z.object({ action: z.literal("sync") }),
  z.object({ action: z.literal("reject"), ids: z.array(z.string().max(80)).min(1).max(50) }),
]);

export const POST = route("content", async ({ req, store, actor }) => {
  const b = await readJson(req, body, 2_100_000);
  if (b.action === "add") {
    const r = await addQuestions(store, "manual", [{ text: b.text, impressions: null, clicks: null, position: null }], "add");
    if (r.skipped) throw new UserError("That looks like personal data or a link, so it was not saved.", 422);
    return json(r);
  }
  if (b.action === "import") {
    const rows = parseImport(b.data);
    if (!rows.length) throw new UserError("No questions found in that file.", 422);
    const r = await addQuestions(store, "import", rows, "replace");
    await audit(store, actor, "questions.imported", "import", `${r.added} new, ${r.updated} updated, ${r.skipped} skipped`);
    return json({ ...r, truncated: rows.length === MAX_IMPORT_ROWS });
  }
  if (b.action === "sync") return json({ results: await syncSources(store, actor) });
  await rejectQuestions(store, actor, b.ids);
  return json({ ok: true });
});
