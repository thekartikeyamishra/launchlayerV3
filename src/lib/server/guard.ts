// File: src/lib/server/guard.ts
// Purpose: Stops a slow or broken database from hanging every page (and billing us for the wait).
// Each call has a time limit. After three failures in a row, calls fail at once for 20 seconds,
// then one is let through to see whether the database is back.

import "server-only";

export class DbDownError extends Error { constructor(m = "The database did not answer in time.") { super(m); this.name = "DbDownError"; } }

/** By name, because the bundler can put this class in two places and then "instanceof" says no. */
export const isDbDown = (e: unknown): boolean => e instanceof Error && e.name === "DbDownError";

const LIMIT_FAILS = 3;
const REST_MS = 20_000;
let fails = 0;
let restUntil = 0;
export const resetGuard = () => { fails = 0; restUntil = 0; };

/** gRPC codes for "not reachable", "too slow" and "quota used up". Anything else is about the request, not the database. */
const SICK = new Set([4, 8, 14]);
/** Failures below the database client: no network, no DNS, or Google's sign-in not answering. */
const NETWORK = /ECONN|ENOTFOUND|ETIMEDOUT|EAI_AGAIN|EHOSTUNREACH|fetch failed|socket hang up|network|metadata from plugin failed|request to https?:\/\/\S+ failed/i;
const isSick = (e: unknown): boolean => { const x = e as { code?: unknown; message?: unknown } | null; return (typeof x?.code === "number" && SICK.has(x.code)) || NETWORK.test(`${String(x?.code ?? "")} ${String(x?.message ?? "")}`); };

export async function guarded<T>(ms: number, call: () => Promise<T>, now: () => number = Date.now): Promise<T> {
  if (restUntil > now()) throw new DbDownError("The database is resting after repeated failures.");
  // Half open: only this call goes through until it answers.
  if (restUntil) restUntil = now() + ms;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const out = await Promise.race([call(), new Promise<never>((_, no) => { timer = setTimeout(() => no(new DbDownError()), ms); })]);
    resetGuard();
    return out;
  } catch (e) {
    if (isDbDown(e) || isSick(e)) {
      if (++fails >= LIMIT_FAILS) restUntil = now() + REST_MS;
      if (!isDbDown(e)) throw new DbDownError((e as { code?: unknown }).code === 8 ? "The database quota is used up." : "The database is not reachable.");
    } else resetGuard();
    throw e;
  } finally { clearTimeout(timer); }
}
