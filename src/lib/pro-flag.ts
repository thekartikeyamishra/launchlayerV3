// File: src/lib/pro-flag.ts
// Purpose: Remembers on this device that a paid plan is active, so ads can be left out without
// waiting for the server. It unlocks nothing: every paid feature is checked on the server.
const KEY = "ll.seen.v1";
export interface Seen { uid: string; day: string; pro: boolean }
export const PRO_EVENT = "ll-pro-changed";
export function readSeen(): Seen | null { try { return JSON.parse(localStorage.getItem(KEY) ?? "null") as Seen | null; } catch { return null; } }
export function writeSeen(s: Seen | null): void { try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); window.dispatchEvent(new Event(PRO_EVENT)); } catch { /* private mode */ } }
