// File: src/app/api/billing/route.ts
// Purpose: A signed-in person's own billing: plan, orders, receipts, checkout, cancel, placements.
import { z } from "zod";
import { SKUS, type Sku } from "@/lib/billing/plans";
import { looksPersonal, looksSpam } from "@/lib/content/text";
import { json, readJson, route, UserError } from "@/lib/server/api";
import { cancelSubscription, closeAccountBilling, confirmOrder, entitlement, plus, listSponsorships, ordersOf, paymentsOf, requestSponsor, startCheckout } from "@/lib/server/billing/service";
import { providers } from "@/lib/server/billing/providers";
import { readFlags, requireFlag } from "@/lib/server/flags";

export const maxDuration = 60;
const id = z.string().regex(/^ord_[a-f0-9]{20}$/, "Unknown order.");

export const GET = route("member", async ({ store, actor }) => {
  const [pass, plan, orders, payments, sponsorships, flags] = await Promise.all([plus(store, actor.uid), entitlement(store, actor.uid), ordersOf(store, actor.uid), paymentsOf(store, actor.uid), listSponsorships(store, actor.uid), readFlags(store)]);
  return json({
    plan: { pro: plan.pro, until: plan.until, order: plan.order, upcoming: plan.upcoming },
    plus: pass, orders, payments: payments.map(({ fee: _f, refunds, ...p }) => ({ ...p, refunds: refunds.map(({ at, amount }) => ({ at, amount })) })), sponsorships,
    methods: flags.payments ? Object.keys(providers(store)) : [],
    seller: { name: process.env.NEXT_PUBLIC_LEGAL_ENTITY ?? "", gstin: process.env.BILLING_GSTIN ?? "", address: process.env.BILLING_ADDRESS ?? "", gstRate: process.env.BILLING_GSTIN ? Number(process.env.BILLING_GST_RATE ?? 18) : null },
  });
});

export const POST = route("member", async ({ req, store, actor }) => {
  const all = providers(store);
  const b = await readJson(req, z.discriminatedUnion("action", [
    z.object({ action: z.literal("checkout"), sku: z.enum(SKUS as [Sku, ...Sku[]]), provider: z.enum(["razorpay", "paypal", "sim"]), requestId: z.string().min(8).max(64), sponsorshipId: z.string().max(40).optional() }),
    z.object({ action: z.literal("confirm"), id }),
    z.object({ action: z.literal("cancel"), id }),
    z.object({ action: z.literal("sponsor"), slug: z.string().regex(/^[a-z0-9-]{1,90}$/), blurb: z.string().trim().min(15, "Write at least 15 characters.").max(90, "Keep it to 90 characters.") }),
    z.object({ action: z.literal("closeAll") }),
  ]), 5_000);
  if (b.action === "checkout") { await requireFlag(store, "payments"); return json(await startCheckout(store, all, actor, b), 201); }
  if (b.action === "confirm") return json({ order: await confirmOrder(store, all, actor, b.id) });
  if (b.action === "cancel") return json({ order: await cancelSubscription(store, all, actor, b.id) });
  if (b.action === "closeAll") { await closeAccountBilling(store, all, actor); return json({ ok: true }); }
  await requireFlag(store, "sponsors");
  if (looksPersonal(b.blurb) || looksSpam(b.blurb)) throw new UserError("Please leave out links and contact details.");
  return json({ sponsorship: await requestSponsor(store, actor, b.slug, b.blurb) }, 201);
});
