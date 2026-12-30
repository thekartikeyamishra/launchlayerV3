// File: src/lib/server/flags.ts
// Purpose: Switches for turning a feature off quickly without a deploy. Everything defaults to on;
// payments also need a configured provider.

import "server-only";
import { UserError } from "./api";
import { forget, memo } from "./memo";
import type { Store } from "./store";

export const FLAGS = { contributions: "Emergency stop: off pauses every new post, comment, vote, save and review", payments: "Take new payments. Existing plans and refunds keep working", sponsors: "Show sponsored placements", support: "Accept new support requests", ask: "Accept questions on the Ask page", claims: "Accept new maker claims", community: "Accept new community stacks", outcomes: "Accept “did it work?” answers" } as const;
export type Flag = keyof typeof FLAGS;

export async function readFlags(store: Store): Promise<Record<Flag, boolean>> {
  const s = await memo(store, "flags", 20_000, () => store.get<Partial<Record<Flag, boolean>>>("appSettings", "flags"));
  return Object.fromEntries((Object.keys(FLAGS) as Flag[]).map((k) => [k, s?.[k] !== false])) as Record<Flag, boolean>;
}
/** After a change. Other servers notice within 20 seconds. */
export const flagsChanged = (store: Store) => forget(store, "flags");
export async function requireFlag(store: Store, f: Flag): Promise<void> {
  if (!(await readFlags(store))[f]) throw new UserError("This is paused for maintenance. Please try again later.", 503);
}
