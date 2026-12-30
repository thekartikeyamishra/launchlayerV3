// File: src/lib/community-client.ts
// Purpose: Browser side of the community features. Sends the sign-in token; the server decides.
import type { StackInput } from "./stack-schema";
import type { Stack } from "./stacks";

export type PendingStack = Stack;

/** An answer from our server, written for the person reading it. */
export class ApiError extends Error { constructor(message: string, readonly status: number) { super(message); this.name = "ApiError"; } }
/** What to show when something failed: the server's own words when it gave some. */
export const say = (e: unknown, fallback: string): string => (e instanceof ApiError ? e.message : fallback);

export async function api<T>(path: string, body?: object): Promise<T> {
  const { auth } = await import("./firebase");
  const user = auth().currentUser;
  if (!user) throw new ApiError("Sign in first.", 401);
  const send = async (fresh: boolean) => fetch(path, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${await user.getIdToken(fresh)}`, ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
  let res = await send(false);
  // Someone who confirmed their email a minute ago still holds a pass that says "not confirmed", and
  // a pass can expire while a page sits open. Ask for a new one once.
  if ((res.status === 403 && user.emailVerified && res.headers.get("X-Refresh") === "1") || res.status === 401) res = await send(true);
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new ApiError(data.error ?? "That did not work. Try again.", res.status);
  return data;
}
const post = <T>(body: object) => api<T>("/api/community", body);
const get = <T>(q: string) => api<T>(`/api/community?${q}`);

export const createStack = (_uid: string, _name: string, stack: StackInput) => post<{ id: string }>({ action: "stack", stack });
export const fetchPendingStacks = async () => (await get<{ stacks: Stack[] }>("what=pending")).stacks;
export const setStackStatus = (id: string, status: "approved" | "rejected") => post({ action: "review", id, status });
export const hasMarkedHelpful = async (id: string, _uid: string) => (await get<{ on: boolean }>(`what=helpful&id=${id}`)).on;
export const toggleStackHelpful = async (id: string, _uid: string) => (await post<{ on: boolean }>({ action: "helpful", id })).on;
export const fetchMyCircle = async (_uid: string) => (await get<{ circle: { city: string; role: string } | null }>("what=circle")).circle;
export const joinCircle = (_uid: string, city: string, role: string) => post({ action: "circle", city, role });
export const getDigestPrefs = async (_uid: string) => (await get<{ digest: { active: boolean; topics: string[] } | null }>("what=digest")).digest;
export const saveDigestPrefs = (_uid: string, _email: string, p: { active: boolean; topics: string[] }) => post({ action: "digest", ...p });
export const reportStack = (id: string, label: string, reason: string) => post({ action: "report", id, label: label.slice(0, 120), reason });
