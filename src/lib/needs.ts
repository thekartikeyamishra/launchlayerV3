// File: src/lib/needs.ts
// Purpose: "I need this" from someone who has not signed in yet. It waits on their device and is counted
// once they join: the public number only ever includes confirmed accounts.
import { api, ApiError } from "./community-client";

const KEY = "ll.needs.v1";
export interface Need { id: string; title: string; from: string; at: number }
const KEEP = 30 * 86_400_000;

export function loadNeeds(): Need[] {
  try {
    const v = JSON.parse(window.localStorage.getItem(KEY) ?? "[]") as Need[];
    return Array.isArray(v) ? v.filter((x) => typeof x?.id === "string" && Date.now() - x.at < KEEP).slice(-30) : [];
  } catch { return []; }
}
const save = (v: Need[]) => { try { if (v.length) window.localStorage.setItem(KEY, JSON.stringify(v)); else window.localStorage.removeItem(KEY); } catch { /* storage is optional */ } };
export const addNeed = (n: Omit<Need, "at">) => save([...loadNeeds().filter((x) => x.id !== n.id), { ...n, at: Date.now() }]);
export const dropNeed = (id: string) => save(loadNeeds().filter((x) => x.id !== id));

export interface Mark { on: boolean; count: number; code: string; brought: number }
/** Counts everything that was waiting. What is refused for good is dropped; anything else waits for next time. */
export async function sendNeeds(): Promise<Map<string, Mark>> {
  const out = new Map<string, Mark>();
  for (const n of loadNeeds()) {
    try { out.set(n.id, await api<Mark>("/api/board", n.id.startsWith("gap-") ? { action: "need", id: n.id, from: n.from } : { action: "vote", id: n.id, on: true, from: n.from })); dropNeed(n.id); }
    catch (e) { if (e instanceof ApiError && (e.status === 404 || e.status === 409)) dropNeed(n.id); else break; }
  }
  return out;
}

/** The code in the link that brought someone here, kept for this visit. */
export function rememberFrom(id: string): string {
  try {
    const u = new URL(window.location.href);
    const c = u.searchParams.get("from") ?? "";
    const key = `ll.from.${id}`;
    if (/^[a-f0-9]{12}$/.test(c)) {
      window.sessionStorage.setItem(key, c);
      // Off the address bar, so copying it does not pass on someone else's code.
      u.searchParams.delete("from");
      window.history.replaceState(window.history.state, "", u);
    }
    return window.sessionStorage.getItem(key) ?? "";
  } catch { return ""; }
}

export const NEEDS_EVENT = "ll-needs-counted";
/** After sign-in, wherever the person lands. Pages that show a need listen for the event. */
export async function flushNeeds(): Promise<void> {
  const got = await sendNeeds();
  if (got.size) window.dispatchEvent(new CustomEvent(NEEDS_EVENT, { detail: got }));
}
