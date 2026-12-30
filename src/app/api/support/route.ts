// File: src/app/api/support/route.ts
// Purpose: A signed-in person's own support requests.
import { z } from "zod";
import { json, readJson, route } from "@/lib/server/api";
import { requireFlag } from "@/lib/server/flags";
import { myTickets, newTicket, openTicket, rateTicket, reply, userReply } from "@/lib/server/support";

const id = z.string().max(40);
export const GET = route("member", async ({ store, actor }) => json({ tickets: await myTickets(store, actor.uid) }));
export const POST = route("member", async ({ req, store, actor }) => {
  const b = await readJson(req, z.discriminatedUnion("action", [
    newTicket.extend({ action: z.literal("open") }),
    z.object({ action: z.literal("reply"), id, text: reply }),
    z.object({ action: z.literal("rate"), id, rating: z.number().int().min(1).max(5) }),
  ]), 10_000);
  if (b.action === "open") { await requireFlag(store, "support"); return json({ ticket: await openTicket(store, actor, b) }, 201); }
  if (b.action === "reply") return json({ ticket: await userReply(store, actor, b.id, b.text) });
  return json({ ticket: await rateTicket(store, actor, b.id, b.rating) });
});
