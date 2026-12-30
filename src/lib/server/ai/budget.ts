// File: src/lib/server/ai/budget.ts
// Purpose: Hard spending limits. Capacity is reserved in a transaction before the call and settled
// after it, so parallel requests cannot slip past the cap.

import "server-only";
import { UserError } from "../api";
import type { Store } from "../store";

export interface UsageDay { id: string; date: string; calls: number; failed: number; reservedTokens: number; inputTokens: number; outputTokens: number; cachedTokens: number; byUser: Record<string, number>; byTask: Record<string, number>; costUsd: number | null }

type Env = Record<string, string | undefined>;
const int = (v: string | undefined, fallback: number) => { const x = Number(v); return Number.isFinite(x) && x >= 0 && v?.trim() ? Math.floor(x) : fallback; };

export const limits = (env: Env = process.env) => ({
  callsPerDay: int(env.AI_DAILY_CALLS, 40),
  callsPerUser: int(env.AI_DAILY_CALLS_PER_USER, 20),
  tokensPerDay: int(env.AI_DAILY_TOKENS, 400_000),
  tokensPerMonth: int(env.AI_MONTHLY_TOKENS, 4_000_000),
  concurrent: 2,
});

/** Cost is reported only when you supply your provider's current prices. It is never guessed. */
export function costOf(input: number, output: number, env: Env = process.env, tier: "small" | "large" = "large"): number | null {
  // Briefs use a cheaper model than drafts, so each can have its own price.
  const pi = (tier === "small" && env.AI_PRICE_SMALL_INPUT_PER_MTOK) || env.AI_PRICE_INPUT_PER_MTOK;
  const po = (tier === "small" && env.AI_PRICE_SMALL_OUTPUT_PER_MTOK) || env.AI_PRICE_OUTPUT_PER_MTOK;
  const i = Number(pi);
  const o = Number(po);
  if (!pi || !po || !Number.isFinite(i) || !Number.isFinite(o)) return null;
  return Math.round(((input * i + output * o) / 1e6) * 1e6) / 1e6;
}

const empty = (date: string): UsageDay => ({ id: date, date, calls: 0, failed: 0, reservedTokens: 0, inputTokens: 0, outputTokens: 0, cachedTokens: 0, byUser: {}, byTask: {}, costUsd: null });
let running = 0;

export async function withBudget<T extends { inputTokens: number; outputTokens: number; cachedTokens: number }>(store: Store, who: { uid: string; task: string; estimate: number; tier?: "small" | "large" }, call: () => Promise<T>, env: Env = process.env, now = new Date()): Promise<T> {
  const lim = limits(env);
  if (running >= lim.concurrent) throw new UserError("Two AI drafts are already running. Try again in a minute.", 429);
  running++;
  const date = now.toISOString().slice(0, 10);
  try {
    let refusal = "";
    // The month is only read here: it is the last line of defence, not an exact count.
    const month = (await store.get<{ tokens: number }>("aiMonths", date.slice(0, 7)))?.tokens ?? 0;
    if (month + who.estimate > lim.tokensPerMonth) throw new UserError("This month's AI budget is used up. You can write by hand, or raise AI_MONTHLY_TOKENS.", 429);
    await store.tx<UsageDay>("aiUsage", date, (cur) => {
      const d = cur ?? empty(date);
      refusal = "";
      if (d.calls >= lim.callsPerDay) refusal = `The team's daily limit of ${lim.callsPerDay} AI calls is used up. It resets at midnight UTC.`;
      else if ((d.byUser[who.uid] ?? 0) >= lim.callsPerUser) refusal = `Your daily limit of ${lim.callsPerUser} AI calls is used up. It resets at midnight UTC.`;
      else if (d.inputTokens + d.outputTokens + d.reservedTokens + who.estimate > lim.tokensPerDay) refusal = "This would go over the daily AI token budget. It resets at midnight UTC.";
      if (refusal) return null;
      return { ...d, calls: d.calls + 1, reservedTokens: d.reservedTokens + who.estimate, byUser: { ...d.byUser, [who.uid]: (d.byUser[who.uid] ?? 0) + 1 }, byTask: { ...d.byTask, [who.task]: (d.byTask[who.task] ?? 0) + 1 } };
    });
    if (refusal) throw new UserError(refusal, 429);
    let out: T | null = null;
    let billed = 0;
    try {
      out = await call();
      return out;
    } catch (e) {
      // A call that timed out was probably still charged for, so it still uses up the budget.
      if ((e as { maybeBilled?: boolean }).maybeBilled) billed = who.estimate;
      throw e;
    } finally {
      const used = out ? out.inputTokens + out.outputTokens : billed;
      if (used) await store.tx<{ tokens: number }>("aiMonths", date.slice(0, 7), (c) => ({ tokens: (c?.tokens ?? 0) + used }));
      await store.tx<UsageDay>("aiUsage", date, (cur) => {
        const d = cur ?? empty(date);
        const inputTokens = d.inputTokens + (out?.inputTokens ?? billed);
        const add = costOf(out?.inputTokens ?? billed, out?.outputTokens ?? 0, env, who.tier);
        const outputTokens = d.outputTokens + (out?.outputTokens ?? 0);
        return { ...d, failed: d.failed + (out ? 0 : 1), reservedTokens: Math.max(0, d.reservedTokens - who.estimate), inputTokens, outputTokens, cachedTokens: d.cachedTokens + (out?.cachedTokens ?? 0), costUsd: add === null || (d.costUsd === null && d.inputTokens > 0) ? null : Math.round(((d.costUsd ?? 0) + add) * 1e6) / 1e6 };
      });
    }
  } finally {
    running--;
  }
}
