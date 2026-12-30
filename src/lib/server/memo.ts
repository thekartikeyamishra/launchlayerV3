// File: src/lib/server/memo.ts
// Purpose: Short in-process cache for data that many requests read and few change.
// Fail-safes: identical requests share one read, and an outage serves the last good copy.

import "server-only";

interface Slot { at: number; value: unknown; pending: Promise<unknown> | null }
const byOwner = new WeakMap<object, Map<string, Slot>>();

/** `owner` is usually the store, so two databases (or two tests) never share a copy. */
export async function memo<T>(owner: object, key: string, ttlMs: number, load: () => Promise<T>, staleMs = 86_400_000): Promise<T> {
  let m = byOwner.get(owner);
  if (!m) byOwner.set(owner, (m = new Map()));
  const hit = m.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.value as T;
  if (hit?.pending) return hit.pending as Promise<T>;
  const slot: Slot = hit ?? { at: 0, value: undefined, pending: null };
  m.set(key, slot);
  if (m.size > 500) m.delete(m.keys().next().value!);
  const p = load().then(
    (v) => { slot.at = Date.now(); slot.value = v; return v; },
    (e: unknown) => {
      if (slot.at && Date.now() - slot.at < staleMs) return slot.value as T;
      m.delete(key);
      throw e;
    },
  ).finally(() => { slot.pending = null; });
  slot.pending = p;
  return p;
}
/** Forget a copy after changing the data behind it. Other servers follow when their copy runs out. */
export const forget = (owner: object, key: string): void => { byOwner.get(owner)?.delete(key); };
