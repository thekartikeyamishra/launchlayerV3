// File: src/app/api/ai-stack/route.ts
// Purpose: Plus members' AI stack: saved to the account, as a calendar, or as a spreadsheet.
import { PLUS_ITEMS, renewalCalendar, stackCsv, stackFile, type StackFile } from "@/lib/ai-stack";
import { getAllTools } from "@/lib/directory";
import { json, readJson, route, UserError } from "@/lib/server/api";
import { plus } from "@/lib/server/billing/service";
import { SITE_URL } from "@/lib/site";

const names = async () => new Map((await getAllTools()).map((t) => [t.slug, t.name]));
const file = (body: string, type: string, name: string) => new Response(body, { headers: { "Content-Type": `${type}; charset=utf-8`, "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "private, no-store" } });

export const GET = route("member", async ({ req, store, actor }) => {
  const as = new URL(req.url).searchParams.get("as");
  const [saved, p] = await Promise.all([store.get<{ stack: StackFile; at: string }>("aiStacks", actor.uid), plus(store, actor.uid)]);
  // People can always read what they saved, even after Plus ends.
  if (!as) return json({ plus: p.plus, stack: saved?.stack ?? null, at: saved?.at ?? null });
  if (!p.plus) throw new UserError("Calendar and spreadsheet are part of Plus.", 402);
  if (!saved?.stack.items.length) throw new UserError("Save your stack first.", 409);
  return as === "ics" ? file(renewalCalendar(saved.stack, await names(), SITE_URL), "text/calendar", "ai-renewals.ics") : file(stackCsv(saved.stack, await names()), "text/csv", "ai-stack.csv");
});

export const POST = route("member", async ({ req, store, actor }) => {
  const stack = await readJson(req, stackFile, 20_000);
  if (!(await plus(store, actor.uid)).plus) throw new UserError("Saving to your account is part of Plus. Your list is still kept on this device.", 402);
  const known = await names();
  const items = stack.items.filter((i) => known.has(i.slug)).slice(0, PLUS_ITEMS);
  const at = new Date().toISOString();
  await store.set("aiStacks", actor.uid, { stack: { ...stack, items }, at });
  return json({ stack: { ...stack, items }, at });
});
