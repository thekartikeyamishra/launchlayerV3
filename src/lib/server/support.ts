// File: src/lib/server/support.ts
// Purpose: Support tickets between signed-in people and staff. Every reply is written by a person.

import "server-only";
import { z } from "zod";
import { UserError, type Actor } from "./api";
import { audit } from "./audit";
import type { Store } from "./store";

export const CATEGORIES = { payment: "Payment or invoice", refund: "Refund request", account: "Account or sign-in", listing: "My listing", bug: "Something is broken", safety: "Safety or a scam", appeal: "Appeal a decision", idea: "Idea or feedback", other: "Something else" } as const;
export type Category = keyof typeof CATEGORIES;
export type TicketStatus = "open" | "answered" | "resolved";
export interface Ticket {
  id: string; uid: string; name: string; email: string; category: Category; subject: string; status: TicketStatus; priority: "high" | "normal";
  messages: Array<{ from: "user" | "staff"; name: string; text: string; at: string }>;
  createdAt: string; updatedAt: string; firstReplyAt: string | null; resolvedAt: string | null; reopened: number; rating: number | null;
}
const T = "tickets";
const text = z.string().trim().min(10, "Write a little more (at least 10 characters).").max(4000);
export const newTicket = z.object({ category: z.enum(Object.keys(CATEGORIES) as [Category, ...Category[]]), subject: z.string().trim().min(5, "Add a short subject.").max(120), text });
export const reply = text;

export async function openTicket(store: Store, a: Actor, t: z.output<typeof newTicket>): Promise<Ticket> {
  const mine = await store.list<Ticket>(T, { where: ["uid", a.uid] });
  if (mine.filter((x) => x.status !== "resolved").length >= 5) throw new UserError("You have 5 open requests. Add to one of those instead.", 409);
  const at = new Date().toISOString();
  const doc: Ticket = { id: `T-${at.slice(2, 10).replace(/-/g, "")}-${crypto.randomUUID().slice(0, 5).toUpperCase()}`, uid: a.uid, name: a.name, email: a.email, category: t.category, subject: t.subject, status: "open", priority: ["payment", "refund", "account", "safety", "appeal"].includes(t.category) ? "high" : "normal", messages: [{ from: "user", name: a.name, text: t.text, at }], createdAt: at, updatedAt: at, firstReplyAt: null, resolvedAt: null, reopened: 0, rating: null };
  await store.set(T, doc.id, doc);
  return doc;
}
export const myTickets = (store: Store, uid: string) => store.list<Ticket>(T, { where: ["uid", uid], orderBy: "updatedAt" });
export const allTickets = (store: Store) => store.list<Ticket>(T, { orderBy: "updatedAt", limit: 500 });

async function change(store: Store, id: string, uid: string | null, fn: (t: Ticket) => Ticket | string): Promise<Ticket> {
  let problem = "That request does not exist.";
  const r = await store.tx<Ticket>(T, id, (t) => {
    if (!t || (uid && t.uid !== uid)) return null;
    const x = fn(t);
    if (typeof x === "string") { problem = x; return null; }
    return { ...x, updatedAt: new Date().toISOString() };
  });
  if (!r) throw new UserError(problem, 404);
  return r;
}

export const userReply = (store: Store, a: Actor, id: string, body: string) => change(store, id, a.uid, (t) => t.messages.length >= 100 ? "This conversation is full. Please open a new one." : { ...t, status: "open", resolvedAt: null, reopened: t.reopened + (t.status === "resolved" ? 1 : 0), messages: [...t.messages, { from: "user", name: a.name, text: body, at: new Date().toISOString() }] });
export const rateTicket = (store: Store, a: Actor, id: string, rating: number) => change(store, id, a.uid, (t) => t.status === "resolved" ? { ...t, rating } : "You can rate this once it is resolved.");
export async function staffReply(store: Store, a: Actor, id: string, body: string, resolve: boolean): Promise<Ticket> {
  const at = new Date().toISOString();
  const t = await change(store, id, null, (x) => ({ ...x, status: resolve ? "resolved" : "answered", firstReplyAt: x.firstReplyAt ?? at, resolvedAt: resolve ? at : null, messages: [...x.messages, { from: "staff", name: a.name, text: body, at }] }));
  await audit(store, a, resolve ? "ticket.resolved" : "ticket.replied", id);
  return t;
}

const median = (xs: number[]) => { if (!xs.length) return null; const s = [...xs].sort((a, b) => a - b); return s[Math.floor((s.length - 1) / 2)]!; };
export function supportStats(ts: Ticket[]) {
  const hours = (a: string, b: string) => (Date.parse(b) - Date.parse(a)) / 3_600_000;
  const rated = ts.filter((t) => t.rating !== null);
  const resolved = ts.filter((t) => t.resolvedAt);
  return {
    open: ts.filter((t) => t.status === "open").length,
    firstReplyHours: median(ts.filter((t) => t.firstReplyAt).map((t) => hours(t.createdAt, t.firstReplyAt!))),
    resolutionHours: median(resolved.map((t) => hours(t.createdAt, t.resolvedAt!))),
    firstContact: resolved.length ? resolved.filter((t) => t.messages.filter((m) => m.from === "staff").length === 1 && !t.reopened).length / resolved.length : null,
    satisfaction: rated.length ? rated.reduce((n, t) => n + t.rating!, 0) / rated.length : null, rated: rated.length,
    reopened: ts.filter((t) => t.reopened > 0).length,
  };
}
