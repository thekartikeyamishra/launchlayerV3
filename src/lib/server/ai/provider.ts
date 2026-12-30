// File: src/lib/server/ai/provider.ts
// Purpose: Provider-independent text generation. Business code calls generate(); which vendor
// answers is configuration. Stable instructions go first so providers can cache them.

import "server-only";

export interface AiRequest {
  /** Fixed for a task type and byte-identical between calls. Cached where supported. */
  system: string;
  /** Everything that changes per call. */
  user: string;
  maxTokens: number;
  tier: "small" | "large";
}
export interface AiResult { text: string; provider: string; model: string; inputTokens: number; outputTokens: number; cachedTokens: number; truncated: boolean }
export type ProviderId = "anthropic" | "openai" | "gemini" | "compatible";

export class AiError extends Error {
  constructor(message: string, readonly retryable: boolean, /** The provider may have charged for this one. */ readonly maybeBilled = false) { super(message); }
}

type Env = Record<string, string | undefined>;
type Fetch = typeof fetch;
interface Adapter { id: ProviderId; model(tier: AiRequest["tier"]): string; call(r: AiRequest, model: string, signal: AbortSignal): Promise<Omit<AiResult, "provider" | "model">> }

async function post(f: Fetch, url: string, headers: Record<string, string>, body: unknown, signal: AbortSignal): Promise<Record<string, unknown>> {
  let res: Response;
  try {
    res = await f(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal });
  } catch (e) {
    throw new AiError(signal.aborted ? "The AI provider took too long." : `Could not reach the AI provider (${e instanceof Error ? e.name : "network error"}).`, true, signal.aborted);
  }
  // Provider error bodies can echo the prompt, so only the status is surfaced or logged.
  if (!res.ok) throw new AiError(`The AI provider returned HTTP ${res.status}.`, res.status === 408 || res.status === 409 || res.status === 429 || res.status >= 500);
  return (await res.json()) as Record<string, unknown>;
}

const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

export function adapters(env: Env, f: Fetch = fetch): Adapter[] {
  const out: Adapter[] = [];
  if (env.ANTHROPIC_API_KEY) out.push({
    id: "anthropic",
    model: (t) => (t === "small" ? env.ANTHROPIC_MODEL_SMALL || "claude-haiku-5-5" : env.ANTHROPIC_MODEL_LARGE || "claude-sonnet-5-6"),
    async call(r, model, signal) {
      const j = await post(f, "https://api.anthropic.com/v1/messages", { "x-api-key": env.ANTHROPIC_API_KEY!, "anthropic-version": "2023-06-01" }, {
        model, max_tokens: r.maxTokens,
        system: [{ type: "text", text: r.system, cache_control: { type: "ephemeral" } }],
        messages: [{ role: "user", content: r.user }],
      }, signal);
      const u = (j.usage ?? {}) as Record<string, unknown>;
      const cached = n(u.cache_read_input_tokens);
      return {
        text: ((j.content as Array<{ type: string; text?: string }>) ?? []).filter((c) => c.type === "text").map((c) => c.text ?? "").join(""),
        inputTokens: n(u.input_tokens) + n(u.cache_creation_input_tokens) + cached, outputTokens: n(u.output_tokens), cachedTokens: cached, truncated: j.stop_reason === "max_tokens",
      };
    },
  });
  const chat = (id: "openai" | "compatible", base: string, key: string, small: string, large: string, limitField: string): Adapter => ({
    id,
    model: (t) => (t === "small" ? small : large),
    async call(r, model, signal) {
      const j = await post(f, `${base.replace(/\/$/, "")}/chat/completions`, key ? { Authorization: `Bearer ${key}` } : {}, { model, [limitField]: r.maxTokens, messages: [{ role: "system", content: r.system }, { role: "user", content: r.user }] }, signal);
      const c = (j.choices as Array<{ message?: { content?: string }; finish_reason?: string }>)?.[0];
      const u = (j.usage ?? {}) as Record<string, unknown>;
      return { text: c?.message?.content ?? "", inputTokens: n(u.prompt_tokens), outputTokens: n(u.completion_tokens), cachedTokens: n((u.prompt_tokens_details as Record<string, unknown> | undefined)?.cached_tokens), truncated: c?.finish_reason === "length" };
    },
  });
  if (env.OPENAI_API_KEY && env.OPENAI_MODEL_LARGE) out.push(chat("openai", "https://api.openai.com/v1", env.OPENAI_API_KEY, env.OPENAI_MODEL_SMALL || env.OPENAI_MODEL_LARGE, env.OPENAI_MODEL_LARGE, "max_completion_tokens"));
  if (env.GEMINI_API_KEY && env.GEMINI_MODEL_LARGE) out.push({
    id: "gemini",
    model: (t) => (t === "small" ? env.GEMINI_MODEL_SMALL || env.GEMINI_MODEL_LARGE! : env.GEMINI_MODEL_LARGE!),
    async call(r, model, signal) {
      const j = await post(f, `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, { "x-goog-api-key": env.GEMINI_API_KEY! }, {
        systemInstruction: { parts: [{ text: r.system }] }, contents: [{ role: "user", parts: [{ text: r.user }] }], generationConfig: { maxOutputTokens: r.maxTokens },
      }, signal);
      const c = (j.candidates as Array<{ content?: { parts?: Array<{ text?: string }> }; finishReason?: string }>)?.[0];
      const u = (j.usageMetadata ?? {}) as Record<string, unknown>;
      return { text: (c?.content?.parts ?? []).map((p) => p.text ?? "").join(""), inputTokens: n(u.promptTokenCount), outputTokens: n(u.candidatesTokenCount) + n(u.thoughtsTokenCount), cachedTokens: n(u.cachedContentTokenCount), truncated: c?.finishReason === "MAX_TOKENS" };
    },
  });
  if (env.AI_COMPATIBLE_BASE_URL && env.AI_COMPATIBLE_MODEL) out.push(chat("compatible", env.AI_COMPATIBLE_BASE_URL, env.AI_COMPATIBLE_API_KEY ?? "", env.AI_COMPATIBLE_MODEL, env.AI_COMPATIBLE_MODEL, "max_tokens"));

  const order = (env.AI_PROVIDER_ORDER ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  return order.length ? order.map((id) => out.find((a) => a.id === id)).filter((a): a is Adapter => Boolean(a)) : out;
}

/** Skips a provider for a minute after three failures in a row. */
const breaker = new Map<string, { fails: number; until: number }>();
export const resetBreakers = () => breaker.clear();

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function generate(r: AiRequest, env: Env = process.env, f: Fetch = fetch, opts: { timeoutMs?: number; retries?: number; baseDelayMs?: number } = {}): Promise<AiResult> {
  const { timeoutMs = 50_000, retries = 1, baseDelayMs = 800 } = opts;
  const list = adapters(env, f);
  if (list.length === 0) throw new AiError("No AI provider is configured.", false);
  const deadline = Date.now() + timeoutMs;
  let last: AiError = new AiError("Every AI provider is unavailable right now.", true);
  for (const a of list) {
    if ((breaker.get(a.id)?.until ?? 0) > Date.now()) continue;
    const model = a.model(r.tier);
    for (let attempt = 0; attempt <= retries; attempt++) {
      const left = deadline - Date.now();
      if (left <= 0) throw last;
      try {
        const out = await a.call(r, model, AbortSignal.timeout(left));
        if (!out.text.trim()) throw new AiError("The AI provider returned an empty answer.", true, true);
        breaker.delete(a.id);
        return { ...out, provider: a.id, model };
      } catch (e) {
        last = e instanceof AiError ? e : new AiError("The AI provider returned an unexpected answer.", false);
        const fails = (breaker.get(a.id)?.fails ?? 0) + 1;
        breaker.set(a.id, { fails, until: fails >= 3 ? Date.now() + 60_000 : 0 });
        if (!last.retryable || attempt === retries) break;
        await sleep(baseDelayMs * 2 ** attempt * (0.5 + Math.random() / 2));
      }
    }
  }
  throw last;
}
