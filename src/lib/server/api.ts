// File: src/lib/server/api.ts
// Purpose: One wrapper for every private route: authenticate, authorise, validate, handle errors.
// Requests carry a Firebase ID token in the Authorization header (no cookies, so no CSRF surface).

import "server-only";
import { z } from "zod";
import { asRole, can, type Permission, type StaffRole } from "@/lib/roles";
import { clientIp, rateLimited } from "@/lib/public-api";
import { adminApp } from "./firebase-admin";
import { getStore, isLocalStudio, NotConfiguredError, type Store } from "./store";

export interface Actor { uid: string; name: string; email: string; emailVerified: boolean; role: StaffRole | null; /** When the person last typed a password or used Google, in ms. */ signedInAt: number }

/** An error whose message is written for the person using the product. */
export class UserError extends Error {
  constructor(message: string, readonly status = 400, readonly details?: unknown) { super(message); }
}

const NO_STORE = { "Cache-Control": "no-store" };
export const json = (data: unknown, status = 200, headers: Record<string, string> = {}) => Response.json(data, { status, headers: { ...NO_STORE, ...headers } });

const LOCAL_HOST = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

async function authenticate(req: Request, store: Store): Promise<Actor> {
  const token = /^Bearer (.+)$/.exec(req.headers.get("authorization") ?? "")?.[1];
  if (!token) throw new UserError("Sign in to continue.", 401);
  if (isLocalStudio() && token === "local-studio" && LOCAL_HOST.test(req.headers.get("host") ?? "")) {
    return { uid: "local", name: "Local editor", email: "local@localhost", emailVerified: true, role: "superadmin", signedInAt: Date.now() };
  }
  try {
    const { getAuth } = await import("firebase-admin/auth");
    // checkRevoked: a disabled or signed-out-everywhere account loses access immediately.
    const t = await getAuth(await adminApp()).verifyIdToken(token, true);
    const staff = await store.get<{ role?: string; username?: string }>("admins", t.uid);
    return { uid: t.uid, name: staff?.username || (t.name as string | undefined) || "Member", email: t.email ?? "", emailVerified: t.email_verified === true, role: asRole(staff?.role), signedInAt: Number(t.auth_time ?? 0) * 1000 };
  } catch {
    throw new UserError("Your session has expired. Sign in again.", 401);
  }
}

/** Money and team changes need a recent sign-in, so a stolen or forgotten session cannot make them. */
export function requireRecentSignIn(a: Actor, hours = 12): void {
  if (Date.now() - a.signedInAt > hours * 3_600_000) throw new UserError("For security, sign out and sign in again before doing this.", 401);
}

export async function readJson<S extends z.ZodType>(req: Request, schema: S, maxBytes = 200_000): Promise<z.output<S>> {
  if (Number(req.headers.get("content-length") ?? 0) > maxBytes) throw new UserError("That is too large to send.", 413);
  const text = await req.text();
  if (Buffer.byteLength(text) > maxBytes) throw new UserError("That is too large to send.", 413);
  let raw: unknown;
  try { raw = JSON.parse(text); } catch { throw new UserError("The request was not valid JSON."); }
  const r = schema.safeParse(raw);
  if (!r.success) {
    const first = r.error.issues[0];
    throw new UserError(first ? `${first.path.length ? `${first.path.join(" → ")}: ` : ""}${first.message}` : "Check the form and try again.", 422);
  }
  return r.data;
}

export interface Ctx<P> { req: Request; store: Store; actor: Actor; params: P }

/** `need`: a staff permission, or "member" for any signed-in person. */
export function route<P = Record<string, never>>(need: Permission | "member", fn: (c: Ctx<P>) => Promise<unknown>) {
  return async (req: Request, ctx: { params: Promise<P> }): Promise<Response> => {
    try {
      if (rateLimited(`private:${clientIp(req)}`, 120)) throw new UserError("Too many requests. Wait a minute and try again.", 429);
      const store = await getStore();
      const actor = await authenticate(req, store);
      if (need !== "member" && !can(actor.role, need)) throw new UserError("Your role does not allow this.", 403);
      const out = await fn({ req, store, actor, params: await ctx.params });
      return out instanceof Response ? out : json(out ?? { ok: true });
    } catch (e) {
      return errorResponse(e);
    }
  };
}

export function errorResponse(e: unknown): Response {
  if (e instanceof UserError) return json({ error: e.message, details: e.details }, e.status);
  if (e instanceof NotConfiguredError) return json({ error: "Studio is not connected yet. Set FIREBASE_SERVICE_ACCOUNT on the server (see docs/DEPLOYMENT.md).", code: "not_configured" }, 503);
  const id = crypto.randomUUID().slice(0, 8);
  // Message only: request bodies and tokens never go to the logs.
  const message = (e instanceof Error ? e.message : String(e)).slice(0, 300);
  console.error(JSON.stringify({ level: "error", id, message }));
  void logError(id, message);
  return json({ error: `Something went wrong on our side. Reference: ${id}` }, 500);
}

let logged = { day: "", n: 0 };
/** Keeps the latest server errors for the developer panel. Capped so a failure loop cannot run up a bill. */
async function logError(id: string, message: string): Promise<void> {
  const at = new Date().toISOString();
  if (logged.day !== at.slice(0, 10)) logged = { day: at.slice(0, 10), n: 0 };
  if (++logged.n > 50) return;
  try { await (await getStore()).set("errorLogs", `${at.replace(/\D/g, "")}-${id}`, { id, at, message }); } catch { /* the console line above still has it */ }
}
