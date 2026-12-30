// File: src/app/api/ops/[area]/route.ts
// Purpose: Every operations action, each with its own server-checked permission.
import { revalidateTag } from "next/cache";
import { z } from "zod";
import { hasServiceAccount } from "@/lib/server/firebase-admin";
import { revenue, type Order, type Payment } from "@/lib/billing/logic";
import { PRODUCTS, SKUS } from "@/lib/billing/plans";
import { TOOLS_TAG } from "@/lib/directory";
import { STAFF_ROLES, type Permission } from "@/lib/roles";
import { json, readJson, requireRecentSignIn, route, UserError, type Ctx } from "@/lib/server/api";
import { audit, type AuditEntry } from "@/lib/server/audit";
import { planEnv, providers, type SimState } from "@/lib/server/billing/providers";
import { decideSponsor, listSponsorships, processEvent, reconcile, refundPayment, syncOrder, type EventLog } from "@/lib/server/billing/service";
import { FLAGS, flagsChanged, readFlags } from "@/lib/server/flags";
import { closeReport, costSchema, findPeople, listingAdmin, listingSchema, listTeam, moderationQueue, overview, personDetail, saveListing, setListingHidden, setRole, setSuspension, type CostMonth, type LinkComplaint } from "@/lib/server/ops";
import { isLocalStudio } from "@/lib/server/store";
import { allTickets, reply, staffReply, supportStats } from "@/lib/server/support";
import { can } from "@/lib/roles";

export const maxDuration = 60;
type P = { area: string };
type Handler = [Permission, (c: Ctx<P>) => Promise<unknown>];

const uid = z.string().regex(/^[\w-]{3,128}$/, "That is not a user ID.");
const note = z.string().trim().max(500).default("");
const toolsChanged = () => revalidateTag(TOOLS_TAG, { expire: 0 });

const GETS: Record<string, Handler> = {
  overview: ["ops", async ({ req, store }) => { const d = Number(new URL(req.url).searchParams.get("days")); return overview(store, [7, 30, 90].includes(d) ? d : 30); }],
  person: ["people.view", ({ req, store, actor }) => personDetail(store, actor, uid.parse(new URL(req.url).searchParams.get("uid")), can(actor.role, "billing.view"))],
  listings: ["listings", ({ store }) => listingAdmin(store)],
  money: ["billing.view", async ({ store }) => {
    const [orders, payments] = await Promise.all([store.list<Order>("billingOrders", { orderBy: "createdAt", limit: 300 }), store.list<Payment>("billingPayments", { orderBy: "at", limit: 300 })]);
    return { orders, payments, totals: revenue(orders, payments, "2000", "2100"), reconcile: await store.get("counters", "reconcile") };
  }],
  sponsors: ["sponsors", async ({ store }) => ({ sponsorships: await listSponsorships(store) })],
  support: ["support", async ({ store }) => { const tickets = await allTickets(store); return { tickets, stats: supportStats(tickets) }; }],
  safety: ["moderation", ({ store }) => moderationQueue(store)],
  costs: ["costs", async ({ store }) => ({ months: await store.list<CostMonth>("costs", { orderBy: "id", limit: 24 }) })],
  team: ["team.manage", async ({ store }) => ({ team: await listTeam(store) })],
  audit: ["audit", async ({ store }) => ({ log: await store.list<AuditEntry>("auditLogs", { orderBy: "at", limit: 200 }) })],
  dev: ["dev", async ({ store }) => {
    const started = Date.now();
    await store.get("appSettings", "flags");
    const dbMs = Date.now() - started;
    const [events, errors, flags] = await Promise.all([store.list<EventLog>("billingEvents", { orderBy: "at", limit: 30 }), store.list<{ id: string; at: string; message: string }>("errorLogs", { orderBy: "at", limit: 30 }), readFlags(store)]);
    const all = providers(store);
    const plans = await Promise.all((["razorpay", "paypal"] as const).flatMap((p) => SKUS.filter((s) => PRODUCTS[s].kind === "subscription").map(async (sku) => {
      if (!all[p]) return { name: `${p}: ${PRODUCTS[sku].name}`, state: "Not connected", ok: null };
      const problem = await all[p].planProblem(sku).catch((e: unknown) => (e instanceof Error ? e.message : "Could not check"));
      return { name: `${p}: ${PRODUCTS[sku].name}`, state: problem ?? "Price matches", ok: problem === null };
    })));
    const set = (k: string) => Boolean(process.env[k]);
    // Whether a setting exists, never its value.
    const env = ["NEXT_PUBLIC_SITE_URL", "NEXT_PUBLIC_FIREBASE_API_KEY", "FIREBASE_SERVICE_ACCOUNT", "CRON_SECRET", "INDEXNOW_KEY", "RAZORPAY_KEY_ID", "RAZORPAY_KEY_SECRET", "RAZORPAY_WEBHOOK_SECRET", planEnv("razorpay", "maker_pro_monthly"), planEnv("razorpay", "maker_pro_yearly"), "PAYPAL_CLIENT_ID", "PAYPAL_CLIENT_SECRET", "PAYPAL_WEBHOOK_ID", planEnv("paypal", "maker_pro_monthly"), planEnv("paypal", "maker_pro_yearly"), "WEB_RISK_API_KEY", "NEXT_PUBLIC_ADSENSE_CLIENT", "NEXT_PUBLIC_ADSENSE_SLOT_TOOL", "NEXT_PUBLIC_ADSENSE_SLOT_TASK", "NEXT_PUBLIC_ADSENSE_SLOT_ARTICLE", "NEXT_PUBLIC_GA_MEASUREMENT_ID"].map((k) => ({ name: k, set: k === "FIREBASE_SERVICE_ACCOUNT" ? hasServiceAccount() : set(k) }));
    const mode = { razorpay: process.env.RAZORPAY_KEY_ID?.startsWith("rzp_live_") ? "live" : set("RAZORPAY_KEY_ID") ? "test" : "off", paypal: set("PAYPAL_CLIENT_ID") ? (process.env.PAYPAL_ENV === "live" ? "live" : "sandbox") : "off" };
    return { dbMs, events, errors, plans, env, mode, flags: Object.entries(FLAGS).map(([id, about]) => ({ id, about, on: flags[id as keyof typeof FLAGS] })), memoryMb: Math.round(process.memoryUsage().heapUsed / 1e6), node: process.version, sim: isLocalStudio() };
  }],
};

const POSTS: Record<string, Handler> = {
  people: ["people.view", async ({ req, store, actor }) => ({ people: await findPeople(store, actor, (await readJson(req, z.object({ term: z.string().max(200) }))).term) })],
  suspend: ["people.manage", async ({ req, store, actor }) => { const b = await readJson(req, z.object({ uid, reason: z.string().max(500).nullable() })); await setSuspension(store, actor, b.uid, b.reason); }],
  listing: ["listings", async ({ req, store, actor }) => {
    const b = await readJson(req, z.discriminatedUnion("action", [z.object({ action: z.literal("save"), create: z.boolean(), listing: listingSchema }), z.object({ action: z.literal("hide"), slug: z.string().max(90), hidden: z.boolean(), reason: note })]));
    if (b.action === "save") await saveListing(store, actor, b.listing, b.create); else await setListingHidden(store, actor, b.slug, b.hidden, b.reason);
    toolsChanged();
  }],
  refund: ["billing.refund", async ({ req, store, actor }) => { requireRecentSignIn(actor); const b = await readJson(req, z.object({ paymentId: z.string().max(120), amount: z.number().int(), reason: z.string().max(300), endAccess: z.boolean() })); return { payment: await refundPayment(store, providers(store), actor, b) }; }],
  sync: ["billing.view", async ({ req, store }) => ({ order: await syncOrder(store, providers(store), (await readJson(req, z.object({ id: z.string().max(40) }))).id) })],
  reconcile: ["billing.refund", ({ store }) => reconcile(store, providers(store))],
  sponsor: ["sponsors", async ({ req, store, actor }) => { const b = await readJson(req, z.object({ id: z.string().max(40), approve: z.boolean(), note })); return { sponsorship: await decideSponsor(store, actor, b.id, b.approve, b.note) }; }],
  ticket: ["support", async ({ req, store, actor }) => { const b = await readJson(req, z.object({ id: z.string().max(40), text: reply, resolve: z.boolean() })); return { ticket: await staffReply(store, actor, b.id, b.text, b.resolve) }; }],
  safety: ["moderation", async ({ req, store, actor }) => {
    const b = await readJson(req, z.discriminatedUnion("action", [z.object({ action: z.literal("report"), id: z.string().max(80), takeDown: z.boolean() }), z.object({ action: z.literal("link"), id: z.string().max(80) })]));
    if (b.action === "report") return closeReport(store, actor, b.id, b.takeDown);
    await store.tx<LinkComplaint>("linkReports", b.id, (c) => (c ? { ...c, status: "closed" } : null));
    await audit(store, actor, "link_report.closed", b.id);
  }],
  costs: ["costs", async ({ req, store, actor }) => { const b = await readJson(req, costSchema); await store.set("costs", b.id, { ...b, by: actor.name, at: new Date().toISOString() }); await audit(store, actor, "costs.saved", b.id); }],
  team: ["team.manage", async ({ req, store, actor }) => { requireRecentSignIn(actor); const b = await readJson(req, z.object({ uid, role: z.enum(STAFF_ROLES).nullable(), name: z.string().trim().max(60).default(""), email: z.string().trim().max(120).default("") })); await setRole(store, actor, b.uid, b.role, b); }],
  flag: ["flags", async ({ req, store, actor }) => {
    const b = await readJson(req, z.object({ id: z.enum(Object.keys(FLAGS) as [keyof typeof FLAGS, ...Array<keyof typeof FLAGS>]), on: z.boolean() }));
    await store.tx<Record<string, boolean>>("appSettings", "flags", (c) => ({ ...c, [b.id]: b.on }));
    flagsChanged(store);
    await audit(store, actor, "flag.changed", b.id, b.on ? "on" : "off");
  }],
  // Pretend payments. Only exists under `next dev` with LOCAL_STUDIO=1.
  simulate: ["ops", async ({ req, store }) => {
    if (!isLocalStudio()) throw new UserError("Not available here.", 404);
    const b = await readJson(req, z.object({ ref: z.string().max(60), step: z.enum(["pay", "fail", "renew", "miss", "webhook"]) }));
    const s = await store.get<SimState>("simPayments", b.ref);
    if (!s) throw new UserError("Unknown simulated payment.", 404);
    const o = (await store.get<Order>("billingOrders", s.order))!;
    const p = PRODUCTS[o.sku];
    const later = (from: number) => new Date(from + (p.interval === "year" ? 365 : 30) * 86_400_000).toISOString();
    const pay = (status: "captured" | "failed") => ({ id: `pay_${crypto.randomUUID().slice(0, 8)}`, amount: o.amount, currency: o.currency, status, fee: Math.round(o.amount * 0.0236), refunded: 0, at: new Date().toISOString() });
    const st = s.state;
    const future = o.startsAt && Date.parse(o.startsAt) > Date.now();
    if (b.step === "pay") s.state = p.kind === "one_time" ? { ...st, status: "paid", payments: [...st.payments, pay("captured")] } : future ? { ...st, status: "pending" } : { ...st, status: "active", periodEnd: later(Date.now()), payments: [...st.payments, pay("captured")] };
    if (b.step === "fail") s.state = { ...st, payments: [...st.payments, pay("failed")] };
    if (b.step === "renew") s.state = { ...st, status: "active", periodEnd: later(Date.parse(st.periodEnd ?? new Date().toISOString())), payments: [...st.payments, pay("captured")] };
    if (b.step === "miss") s.state = { ...st, status: "past_due", payments: [...st.payments, pay("failed")] };
    await store.set("simPayments", s.id, s);
    return { result: await processEvent(store, providers(store), "sim", { id: crypto.randomUUID(), type: `simulated.${b.step}`, refs: [o.ref] }) };
  }],
};

const dispatch = (table: Record<string, Handler>) => async (req: Request, ctx: { params: Promise<P> }) => {
  const h = table[(await ctx.params).area];
  return h && Object.hasOwn(table, (await ctx.params).area) ? route<P>(h[0], h[1])(req, ctx) : json({ error: "Not found" }, 404);
};
export const GET = dispatch(GETS);
export const POST = dispatch(POSTS);
