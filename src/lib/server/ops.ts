// File: src/lib/server/ops.ts
// Purpose: The operations dashboard: figures, people, listings, moderation and team.

import "server-only";
import { z } from "zod";
import { churn, contribution as marginOf, revenue, type MonthCosts, type Order, type Payment } from "@/lib/billing/logic";
import { cleanText } from "@/lib/content/text";
import { contribution } from "@/lib/contributions";
import { getAllTools } from "@/lib/directory";
import { TOOL_CATEGORIES } from "@/lib/directory-types";
import { ROLE_INFO, STAFF_ROLES, type StaffRole } from "@/lib/roles";
import { EDITORIAL_TOOLS } from "@/lib/tools-data";
import { eventTotals, retention, type Cohort, type DayMetrics, type UserActivity } from "./activity";
import type { UsageDay } from "./ai/budget";
import { UserError, type Actor } from "./api";
import { audit } from "./audit";
import { entitlement, ordersOf, paymentsOf } from "./billing/service";
import { adminApp, hasServiceAccount } from "./firebase-admin";
import type { Store } from "./store";
import { allTickets, supportStats } from "./support";
import { readWatch } from "./watch";

const day = (offset: number) => new Date(Date.now() - offset * 86_400_000).toISOString().slice(0, 10);

export interface CostMonth extends MonthCosts { id: string; usdInr: number | null; by: string; at: string }

export async function overview(store: Store, days: number) {
  const from = day(days - 1);
  const prevFrom = day(days * 2 - 1);
  const [users, dau, wau, mau, series, cohorts, orders, payments, tickets, ai, cost, events, job, watched] = await Promise.all([
    store.count("users"), store.count("userActivity", "lastDay", day(0)), store.count("userActivity", "lastDay", day(6)), store.count("userActivity", "lastDay", day(29)),
    store.list<DayMetrics>("metricsDaily", { orderBy: "day", limit: 370 }), store.list<Cohort>("cohorts", { orderBy: "day", limit: 370 }),
    store.list<Order>("billingOrders", { orderBy: "createdAt" }), store.list<Payment>("billingPayments", { orderBy: "at" }),
    allTickets(store), store.list<UsageDay>("aiUsage", { orderBy: "date", limit: 370 }), store.get<CostMonth>("costs", day(0).slice(0, 7)),
    eventTotals(store, days), store.get<{ at: string; failed: string[] }>("counters", "daily"), readWatch(store),
  ]);
  const happened = (name: string) => events.find((e) => e.name === name)?.count ?? 0;
  const by = new Map(series.map((d) => [d.day, d]));
  const daily = Array.from({ length: days }, (_, i) => { const d = day(days - 1 - i); const x = by.get(d); return { day: d, active: x?.active ?? 0, fresh: x?.fresh ?? 0, clicks: x?.clicks ?? 0 }; });
  const sum = (a: string, b: string, k: "active" | "fresh" | "clicks") => series.filter((d) => d.day >= a && d.day < b).reduce((n, d) => n + d[k], 0);
  const tomorrow = day(-1);
  const month = `${day(0).slice(0, 7)}-01`;
  const rev = revenue(orders, payments, from, tomorrow);
  const [mInr, mUsd] = revenue(orders, payments, month, tomorrow);
  const c = churn(orders, from, tomorrow);
  const aiCost = ai.filter((x) => x.date >= from);
  const known = aiCost.filter((x) => x.costUsd !== null);
  const paying = new Set(payments.filter((p) => p.status !== "failed" && p.at >= from).map((p) => p.uid)).size;
  return {
    people: { users, dau, wau, mau, fresh: sum(from, tomorrow, "fresh"), freshBefore: sum(prevFrom, from, "fresh"), clicks: sum(from, tomorrow, "clicks"), clicksBefore: sum(prevFrom, from, "clicks") },
    daily, retention: retention(cohorts, day(0)), revenue: rev, previous: revenue(orders, payments, prevFrom, from), churn: c, paying,
    arppu: rev.map((r) => ({ currency: r.currency, value: r.payments ? Math.round(r.net / Math.max(1, new Set(payments.filter((p) => p.currency === r.currency && p.status !== "failed" && p.at >= from).map((p) => p.uid)).size)) : null })),
    ai: { calls: aiCost.reduce((n, x) => n + x.calls, 0), costUsd: known.length === aiCost.length ? known.reduce((n, x) => n + (x.costUsd ?? 0), 0) : null },
    support: supportStats(tickets.filter((t) => t.createdAt >= from)),
    month: { id: month.slice(0, 7), costs: cost, result: marginOf(mInr!, mUsd!, cost?.usdInr ?? null, cost) },
    loop: { shared: happened("demand post shared"), arrived: happened("need arrived"), joined: happened("need joined") },
    events: events.slice(0, 12), job: job ? { at: job.at, failed: job.failed, late: Date.now() - Date.parse(job.at) > 36 * 3_600_000 } : null,
    down: watched.filter((w) => w.fails >= 3).map((w) => ({ slug: w.slug, name: w.name })), moved: watched.filter((w) => w.movedTo).map((w) => ({ slug: w.slug, name: w.name, to: w.movedTo })),
    partial: orders.length >= 1000 || payments.length >= 1000,
  };
}
export type Overview = Awaited<ReturnType<typeof overview>>;

const amount = z.number().int().min(0).max(1_000_000_000);
export const costSchema = z.object({ id: z.string().regex(/^20\d\d-(0[1-9]|1[0-2])$/, "Use a month such as 2026-12."), hosting: amount, database: amount, services: amount, marketing: amount, support: amount, other: amount, ads: amount, newCustomers: z.number().int().min(0).max(1_000_000), usdInr: z.number().min(1).max(1000).nullable() });

// ---------- people ----------

interface ProfileDoc { displayName?: string; verifiedCreator?: boolean; createdAt?: unknown }
export interface Person { uid: string; name: string; email: string | null; verifiedCreator: boolean; joined: string | null }
const toIso = (v: unknown): string | null => {
  if (typeof v === "string") return v;
  const f = (v as { toDate?: () => Date } | null)?.toDate;
  return typeof f === "function" ? (v as { toDate: () => Date }).toDate().toISOString() : null;
};
async function authUser(q: { uid?: string; email?: string }) {
  if (!hasServiceAccount()) return null;
  const { getAuth } = await import("firebase-admin/auth");
  const a = getAuth(await adminApp());
  try { return q.uid ? await a.getUser(q.uid) : await a.getUserByEmail(q.email!); } catch { return null; }
}

/** Search by email, user ID or exact display name. Listing everyone is deliberately not offered. */
export async function findPeople(store: Store, actor: Actor, term: string): Promise<Person[]> {
  const q = term.trim();
  if (q.length < 3) throw new UserError("Type at least 3 characters.");
  const out: Person[] = [];
  const add = async (uid: string, p: ProfileDoc | null, email: string | null) => { if (!out.some((x) => x.uid === uid)) out.push({ uid, name: p?.displayName ?? "Unnamed", email, verifiedCreator: p?.verifiedCreator === true, joined: toIso(p?.createdAt) }); };
  if (q.includes("@")) { const u = await authUser({ email: q.toLowerCase() }); if (u) await add(u.uid, await store.get<ProfileDoc>("users", u.uid), u.email ?? null); }
  else {
    const direct = /^[\w-]{3,128}$/.test(q) ? await store.get<ProfileDoc>("users", q) : null;
    if (direct) await add(q, direct, (await authUser({ uid: q }))?.email ?? null);
    for (const p of await store.list<ProfileDoc & { _id: string }>("users", { where: ["displayName", q], limit: 20, withId: true })) await add(p._id, p, null);
  }
  await audit(store, actor, "people.searched", "users", q);
  return out;
}

export async function signalsFor(store: Store, uid: string, emailVerified: boolean) {
  const [act, reviews, posts, claims, suspended] = await Promise.all([
    store.get<UserActivity>("userActivity", uid), store.list<object>("toolReviews", { where: ["authorId", uid], limit: 100 }),
    store.list<{ voteCount?: number; status?: string }>("demandPosts", { where: ["authorId", uid], limit: 100 }), store.list<{ status: string }>("listingClaims", { where: ["uid", uid] }), store.get("suspensions", uid),
  ]);
  const live = posts.filter((p) => p.status !== "removed");
  return contribution({ emailVerified, productsVerified: claims.filter((c) => c.status === "verified").length, reviews: reviews.length, demandPosts: live.length, votesReceived: live.reduce((n, p) => n + (p.voteCount ?? 0), 0), activeWeeks: act?.weeks ?? 0, suspended: Boolean(suspended) });
}

export async function personDetail(store: Store, actor: Actor, uid: string, money: boolean) {
  const [profile, auth, activity, suspension] = await Promise.all([store.get<ProfileDoc>("users", uid), authUser({ uid }), store.get<UserActivity>("userActivity", uid), store.get<{ reason: string; by: string }>("suspensions", uid)]);
  if (!profile && !auth && !activity) throw new UserError("Nobody has that ID.", 404);
  await audit(store, actor, "people.viewed", uid);
  return {
    uid, name: profile?.displayName ?? auth?.displayName ?? "Unnamed", email: auth?.email ?? null, emailVerified: auth?.emailVerified ?? null, joined: toIso(profile?.createdAt) ?? auth?.metadata.creationTime ?? null, activity,
    suspension: suspension ? { reason: String(suspension.reason) } : null, contribution: await signalsFor(store, uid, auth?.emailVerified ?? false),
    plan: money ? await entitlement(store, uid) : null, orders: money ? await ordersOf(store, uid) : null, payments: money ? await paymentsOf(store, uid) : null,
  };
}

export async function setSuspension(store: Store, actor: Actor, uid: string, reason: string | null): Promise<void> {
  if (uid === actor.uid) throw new UserError("You cannot suspend yourself.", 409);
  if (await store.get("admins", uid)) throw new UserError("Remove this person from the team first.", 409);
  if (reason === null) await store.delete("suspensions", [uid]);
  else {
    if (reason.trim().length < 5) throw new UserError("Give a reason. The person will see it.", 422);
    await store.set("suspensions", uid, { reason: reason.trim().slice(0, 500), by: actor.uid, createdAt: new Date() });
  }
  await audit(store, actor, reason === null ? "people.restored" : "people.suspended", uid, reason ?? "");
}

// ---------- listings ----------

const line = (min: number, max: number) => z.string().trim().min(min).max(max).transform(cleanText);
const list = (n: number, max = 160) => z.array(line(1, max)).max(n).default([]);
export const listingSchema = z.object({
  slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Use lowercase words and hyphens.").max(80), name: line(2, 60), url: z.string().trim().max(300).url().refine((u) => u.startsWith("https://"), "The website must use https://"),
  maker: line(0, 80), tagline: line(10, 120), description: line(60, 1200), category: z.enum(TOOL_CATEGORIES.map((c) => c.slug) as [string, ...string[]]), pricing: z.enum(["free", "freemium", "paid", "free-trial"]),
  tasks: z.array(z.string().regex(/^[a-z0-9-]+$/)).max(12).default([]), api: z.boolean(), openSource: z.boolean(), platforms: list(8, 30), pros: list(8), cons: list(8), bestFor: line(0, 200),
});

export async function saveListing(store: Store, actor: Actor, l: z.output<typeof listingSchema>, create: boolean): Promise<void> {
  const exists = EDITORIAL_TOOLS.some((t) => t.slug === l.slug) || (await store.get("tools", l.slug)) !== null;
  if (create && exists) throw new UserError("A listing already uses that web address.", 409);
  if (!create && !exists) throw new UserError("That listing does not exist.", 404);
  const old = await store.get<Record<string, unknown>>("tools", l.slug);
  await store.set("tools", l.slug, { ...old, ...l, hidden: false, reviewedAt: day(0), staffEdited: true });
  await audit(store, actor, create ? "listing.created" : "listing.edited", l.slug);
}

export async function setListingHidden(store: Store, actor: Actor, slug: string, hidden: boolean, reason: string): Promise<void> {
  if (hidden && reason.trim().length < 5) throw new UserError("Give a reason (at least 5 characters).", 422);
  const base = EDITORIAL_TOOLS.find((t) => t.slug === slug);
  const old = await store.get<Record<string, unknown>>("tools", slug);
  if (!base && !old) throw new UserError("That listing does not exist.", 404);
  const { slug: _s, source: _o, ...rest } = base ?? ({} as Record<string, unknown>);
  await store.set("tools", slug, { ...rest, ...old, hidden, hiddenReason: hidden ? reason.trim() : "" });
  await audit(store, actor, hidden ? "listing.hidden" : "listing.restored", slug, reason);
}

export async function listingAdmin(store: Store) {
  const [live, docs] = await Promise.all([getAllTools(), store.list<{ hidden?: boolean; hiddenReason?: string; name?: string; _id: string }>("tools", { withId: true })]);
  const shown = new Set(live.map((t) => t.slug));
  return { listings: live, hidden: docs.filter((d) => d.hidden && !shown.has(d._id)).map((d) => ({ slug: d._id, name: d.name ?? d._id, reason: d.hiddenReason ?? "" })) };
}

// ---------- moderation ----------

export interface LinkComplaint { id: string; url: string; host: string; kind: "unsafe" | "false_alarm"; note: string; status: "open" | "closed"; at: string }
export async function moderationQueue(store: Store) {
  const [reports, links] = await Promise.all([store.list<Record<string, unknown>>("reports", { where: ["status", "open"], limit: 200, withId: true }), store.list<LinkComplaint>("linkReports", { where: ["status", "open"], orderBy: "at", limit: 200 })]);
  return { reports: reports.map((r) => ({ id: String(r._id), targetPath: String(r.targetPath ?? ""), targetLabel: String(r.targetLabel ?? ""), reason: String(r.reason ?? ""), type: String(r.targetType ?? "") })), links };
}

// ---------- team ----------

export async function listTeam(store: Store) {
  return (await store.list<{ _id: string; role?: string; username?: string; email?: string }>("admins", { withId: true })).filter((m) => STAFF_ROLES.includes(m.role as StaffRole)).map((m) => ({ uid: m._id, role: m.role as StaffRole, name: m.username ?? "", email: m.email ?? "" }));
}
export async function setRole(store: Store, actor: Actor, uid: string, role: StaffRole | null, who: { name: string; email: string }): Promise<void> {
  if (uid === actor.uid) throw new UserError("You cannot change your own role. Ask another super admin.", 409);
  if (role) {
    const doc = { role, username: who.name, email: who.email, updatedAt: new Date() };
    await store.set("admins", uid, doc);
  } else await store.delete("admins", [uid]);
  await audit(store, actor, role ? "team.role_set" : "team.removed", uid, role ? ROLE_INFO[role].label : "");
}

// ---------- report handling ----------

export async function closeReport(store: Store, actor: Actor, id: string, takeDown: boolean): Promise<void> {
  const r = await store.get<{ targetPath?: string; status?: string }>("reports", id);
  if (!r || r.status !== "open") throw new UserError("That report was already handled.", 409);
  if (takeDown) {
    const m = /^(demandPosts|stacks)\/([\w-]+)$/.exec(r.targetPath ?? "");
    if (!m) throw new UserError("Only posts and stacks can be taken down here. Use the Admin page for this one.", 409);
    await store.tx<{ status?: string }>(m[1]!, m[2]!, (p) => (p ? { ...p, status: m[1] === "stacks" ? "rejected" : "removed" } : null));
  }
  await store.tx<{ status?: string }>("reports", id, (x) => (x ? { ...x, status: "resolved" } : null));
  await audit(store, actor, takeDown ? "report.taken_down" : "report.dismissed", r.targetPath ?? id);
}
