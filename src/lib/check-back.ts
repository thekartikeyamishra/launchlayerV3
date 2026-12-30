// File: src/lib/check-back.ts
// Purpose: Remembers, on this device only, which tool you opened and for what job, so we can ask one
// useful question later: did it work? Pure functions, so every rule can be tested.

export type Answer = "yes" | "partly" | "no";
export interface Opened { slug: string; name: string; task: string; at: number }
export interface Waiting { slug: string; task: string; answer: Answer }
export interface Memory { opened: Opened[]; waiting: Waiting[]; askedDay: string }

export const HOUR = 3_600_000;
/** Long enough to have tried it, short enough to remember. */
export const WAIT = 18 * HOUR;
const FORGET = 30 * 24 * HOUR;
export const empty = (): Memory => ({ opened: [], waiting: [], askedDay: "" });
const same = (a: { slug: string; task: string }, b: { slug: string; task: string }) => a.slug === b.slug && a.task === b.task;

export const noteOpened = (m: Memory, x: Opened): Memory => ({ ...m, opened: [x, ...m.opened.filter((o) => !same(o, x))].slice(0, 12) });
/** At most one question a day, about the oldest tool that has had time to be tried. */
export function nextQuestion(m: Memory, now: number, day: string): Opened | null {
  if (m.askedDay === day) return null;
  return m.opened.filter((o) => now - o.at >= WAIT && now - o.at < FORGET).sort((a, b) => a.at - b.at)[0] ?? null;
}
export const asked = (m: Memory, day: string): Memory => ({ ...m, askedDay: day });
export const answered = (m: Memory, o: Opened, answer: Answer, keep: boolean): Memory => ({ ...m, opened: m.opened.filter((x) => !same(x, o)), waiting: keep ? [{ slug: o.slug, task: o.task, answer }, ...m.waiting.filter((w) => !same(w, o))].slice(0, 12) : m.waiting });
export const later = (m: Memory, o: Opened, now: number): Memory => ({ ...m, opened: m.opened.map((x) => (same(x, o) ? { ...x, at: now } : x)) });
export const dropped = (m: Memory, o: Opened): Memory => ({ ...m, opened: m.opened.filter((x) => !same(x, o)) });

const KEY = "ll.checkback.v1";
const isStr = (v: unknown): v is string => typeof v === "string" && v.length < 120;
export function parseMemory(raw: string | null): Memory {
  try {
    const v = JSON.parse(raw ?? "") as Partial<Memory>;
    return {
      opened: (Array.isArray(v.opened) ? v.opened : []).filter((o): o is Opened => isStr(o?.slug) && isStr(o?.name) && isStr(o?.task) && Number.isFinite(o?.at)).slice(0, 12),
      waiting: (Array.isArray(v.waiting) ? v.waiting : []).filter((w): w is Waiting => isStr(w?.slug) && isStr(w?.task) && ["yes", "partly", "no"].includes(w?.answer as string)).slice(0, 12),
      askedDay: isStr(v.askedDay) ? v.askedDay : "",
    };
  } catch { return empty(); }
}
export const load = (): Memory => { try { return parseMemory(localStorage.getItem(KEY)); } catch { return empty(); } };
export const save = (m: Memory): void => { try { localStorage.setItem(KEY, JSON.stringify(m)); } catch { /* this browser cannot remember, so it is never asked */ } };
export const rememberOpened = (slug: string, name: string, task = ""): void => save(noteOpened(load(), { slug, name, task, at: Date.now() }));
