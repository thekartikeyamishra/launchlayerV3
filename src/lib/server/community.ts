// File: src/lib/server/community.ts
// Purpose: Community Stacks, city Circles, digest settings and "did it work?" answers.
// Everything goes through the server, so it needs no database rules of its own.

import "server-only";
import { CIRCLE_ROLES, citySlug, type Stack } from "@/lib/stacks";
import type { StackInput } from "@/lib/stack-schema";
import { UnverifiedError, UserError, type Actor } from "./api";
import { audit } from "./audit";
import { quotaRef, spend } from "./quota";
import type { Store } from "./store";

type Raw = Record<string, unknown> & { _id?: string };
/** Older records hold Firestore timestamps; newer ones hold ISO text. */
const iso = (v: unknown): string | null => (typeof v === "string" ? v : v && typeof (v as { toDate?: unknown }).toDate === "function" ? (v as { toDate(): Date }).toDate().toISOString() : null);
const s = (v: unknown) => (typeof v === "string" ? v : "");
const now = () => new Date().toISOString();

export function toStack(d: Raw): Stack {
  return {
    id: s(d._id) || s(d.id), authorId: s(d.authorId), authorName: s(d.authorName) || "Member", title: s(d.title), role: s(d.role), city: s(d.city), task: s(d.task),
    tools: Array.isArray(d.tools) ? d.tools.map(String) : [], steps: s(d.steps), outcome: s(d.outcome), hoursSaved: Number(d.hoursSaved) || 0, helpfulCount: Number(d.helpfulCount) || 0,
    status: d.status === "approved" || d.status === "rejected" ? d.status : "pending", createdAt: iso(d.createdAt), approvedAt: iso(d.reviewedAt) ?? iso(d.createdAt),
  };
}

export const listStacks = async (store: Store, status: Stack["status"]): Promise<Stack[]> =>
  (await store.list<Raw>("stacks", { where: ["status", status], withId: true })).map(toStack).sort((a, b) => (status === "approved" ? b.helpfulCount - a.helpfulCount : 0) || (b.createdAt ?? "").localeCompare(a.createdAt ?? ""));

export async function createStack(store: Store, actor: Actor, input: StackInput): Promise<string> {
  const mine = await store.list<Raw>("stacks", { where: ["authorId", actor.uid] });
  if (mine.filter((d) => d.status === "pending").length >= 3) throw new UserError("You already have 3 stacks waiting for review. Please wait for those first.", 429);
  const id = crypto.randomUUID().replace(/-/g, "").slice(0, 20);
  await store.set("stacks", id, { id, ...input, authorId: actor.uid, authorName: actor.name, status: "pending", helpfulCount: 0, createdAt: now() });
  return id;
}
export async function reviewStack(store: Store, actor: Actor, id: string, status: "approved" | "rejected"): Promise<void> {
  const d = await store.tx<Raw>("stacks", id, (c) => (c?.status === "pending" ? { ...c, status, reviewedAt: now(), reviewedBy: actor.uid } : null));
  if (!d) throw new UserError("That stack was already reviewed.", 409);
  await audit(store, actor, `stack.${status}`, id, s(d.title));
}

const markId = (stack: string, uid: string) => `${stack}__${uid}`;
export const markedHelpful = async (store: Store, stack: string, uid: string) => (await store.get<{ on: boolean }>("stackHelpful", markId(stack, uid)))?.on === true;
export async function toggleHelpful(store: Store, actor: Actor, stack: string): Promise<boolean> {
  let on = false;
  await store.txMany([["stacks", stack], ["stackHelpful", markId(stack, actor.uid)]], ([d, m]) => {
    if (d?.status !== "approved") throw new UserError("That stack does not exist.", 404);
    if (d.authorId === actor.uid) throw new UserError("You cannot mark your own stack.", 409);
    on = m?.on !== true;
    return [{ ...d, helpfulCount: Math.max(0, (Number(d.helpfulCount) || 0) + (on ? 1 : -1)) }, { on, stack, uid: actor.uid }];
  });
  return on;
}

export interface CircleMember { uid: string; city: string; role: string; at: string }
export const myCircle = (store: Store, uid: string) => store.get<CircleMember>("circleMembers", uid);
export async function joinCircle(store: Store, uid: string, city: string, role: string): Promise<void> {
  const name = city.trim().replace(/\s+/g, " ").slice(0, 60);
  if (name.length < 2 || !citySlug(name)) throw new UserError("Choose your city.");
  if (!CIRCLE_ROLES.some((r) => r.id === role)) throw new UserError("Choose what brings you.");
  let before = "";
  await store.tx<CircleMember>("circleMembers", uid, (c) => { before = c?.city ?? ""; return { uid, city: name, role, at: c?.at ?? now() }; });
  if (citySlug(before) === citySlug(name)) return;
  const move = (c: string, by: 1 | -1) => store.tx<{ city: string; count: number }>("circleCounts", citySlug(c), (d) => ({ city: d?.city ?? c, count: Math.max(0, (Number(d?.count) || 0) + by) }));
  if (before) await move(before, -1);
  await move(name, 1);
}
export async function leaveCircle(store: Store, uid: string): Promise<void> {
  const m = await myCircle(store, uid);
  if (!m) return;
  await store.delete("circleMembers", [uid]);
  await store.tx<{ city: string; count: number }>("circleCounts", citySlug(m.city), (d) => (d ? { ...d, count: Math.max(0, (Number(d.count) || 0) - 1) } : null));
}

export interface DigestPrefs { active: boolean; topics: string[] }
export async function digestPrefs(store: Store, uid: string): Promise<DigestPrefs | null> {
  const d = await store.get<Raw>("digestSubscribers", uid);
  return d ? { active: d.active === true, topics: Array.isArray(d.topics) ? d.topics.map(String) : [] } : null;
}
export async function saveDigest(store: Store, actor: Actor, p: DigestPrefs): Promise<void> {
  if (!actor.emailVerified) throw new UnverifiedError();
  // The address always comes from the signed-in account, never from the browser.
  await store.tx<Raw>("digestSubscribers", actor.uid, (c) => ({ ...c, email: actor.email, active: p.active, topics: p.topics.slice(0, 5), updatedAt: now() }));
}

// ---------- "Did it work?" ----------
export type Answer = "yes" | "partly" | "no";
export interface Tally { yes: number; partly: number; no: number }
export interface ToolOutcomes extends Tally { slug: string; lastAt: string; /** The same answers, split by the job the tool was used for. */ byTask?: Record<string, Tally> }
interface Mine { uid: string; slug: string; answer: Answer; task?: string; at: string }

function shift(t: ToolOutcomes, answer: Answer, task: string | undefined, by: 1 | -1): void {
  t[answer] = Math.max(0, t[answer] + by);
  if (!task) return;
  const j = { ...(t.byTask?.[task] ?? { yes: 0, partly: 0, no: 0 }) };
  j[answer] = Math.max(0, j[answer] + by);
  t.byTask = { ...t.byTask, [task]: j };
}
/** One answer per person per tool. Changing your mind moves the count instead of adding one. */
export async function answerOutcome(store: Store, uid: string, slug: string, answer: Answer, task?: string): Promise<ToolOutcomes> {
  let out!: ToolOutcomes;
  await store.txMany([quotaRef(uid), ["suspensions", uid], ["outcomes", `${slug}__${uid}`], ["toolOutcomes", slug]], ([q, banned, mine, total]) => {
    if (banned) throw new UserError("Your account is suspended from contributing. You can appeal from the Support page.", 403);
    const before = mine as Mine | null;
    out = { slug, yes: 0, partly: 0, no: 0, ...(total as Partial<ToolOutcomes> | null), lastAt: now() };
    if (before) shift(out, before.answer, before.task, -1);
    shift(out, answer, task ?? before?.task, 1);
    const job = task ?? before?.task;
    return [spend(q!, uid, "outcome"), undefined, { uid, slug, answer, ...(job ? { task: job } : {}), at: now() }, { ...out }];
  });
  return out;
}
export const myOutcome = async (store: Store, uid: string, slug: string) => (await store.get<Mine>("outcomes", `${slug}__${uid}`))?.answer ?? null;
export const outcomesOf = (store: Store, slug: string) => store.get<ToolOutcomes>("toolOutcomes", slug);
export const allOutcomes = (store: Store) => store.list<ToolOutcomes>("toolOutcomes");

/** Everything personal here, removed when an account is deleted. Published stacks lose the name. */
export async function forgetCommunity(store: Store, uid: string): Promise<void> {
  await leaveCircle(store, uid);
  await store.delete("digestSubscribers", [uid]);
  await store.delete("aiStacks", [uid]);
  for (const o of await store.list<Mine>("outcomes", { where: ["uid", uid] })) {
    await store.txMany([["outcomes", `${o.slug}__${uid}`], ["toolOutcomes", o.slug]], ([mine, total]) => {
      if (!mine) return [undefined, undefined];
      const t = total ? ({ ...total } as unknown as ToolOutcomes) : null;
      if (t) shift(t, (mine as unknown as Mine).answer, (mine as unknown as Mine).task, -1);
      return [null, t ? { ...t } : undefined];
    });
  }
  for (const m of await store.list<{ stack: string }>("stackHelpful", { where: ["uid", uid] })) await store.delete("stackHelpful", [markId(m.stack, uid)]);
  for (const d of await store.list<Raw>("stacks", { where: ["authorId", uid], withId: true })) {
    if (d.status === "approved") await store.tx<Raw>("stacks", d._id!, (c) => (c ? { ...c, authorId: "", authorName: "Former member" } : null));
    else await store.delete("stacks", [d._id!]);
  }
}
