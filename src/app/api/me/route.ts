// File: src/app/api/me/route.ts
// Purpose: The signed-in person's contribution record, the once-a-day visit count, and the
// removal of server-side personal records when an account is deleted.
import { json, route } from "@/lib/server/api";
import { ping, type UserActivity } from "@/lib/server/activity";
import { plus } from "@/lib/server/billing/service";
import { forgetBoard } from "@/lib/server/board";
import { forgetCommunity } from "@/lib/server/community";
import { signalsFor } from "@/lib/server/ops";
import { myTickets } from "@/lib/server/support";

export const GET = route("member", async ({ store, actor }) => json({ contribution: await signalsFor(store, actor.uid, actor.emailVerified), activity: await store.get<UserActivity>("userActivity", actor.uid) }));

export const POST = route("member", async ({ req, store, actor }) => {
  const body = (await req.text()).slice(0, 200);
  if (body.includes('"forget"')) {
    await store.delete("tickets", (await myTickets(store, actor.uid)).map((t) => t.id));
    await store.delete("userActivity", [actor.uid]);
    await forgetCommunity(store, actor.uid);
    await forgetBoard(store, actor.uid);
    return json({ ok: true });
  }
  await ping(store, actor.uid);
  return json({ pro: (await plus(store, actor.uid)).plus });
});
