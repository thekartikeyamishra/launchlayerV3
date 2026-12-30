// File: src/lib/server/link-check.ts
// Purpose: Pattern checks plus Google Web Risk, when a key is set. (Safe Browsing is licensed for
// non-commercial use only, so it is not used here.)

import "server-only";
import { inspectLink, type LinkReport } from "@/lib/safety/links";

const seen = new Map<string, { until: number; threat: string | null }>();
const NAMES: Record<string, string> = { MALWARE: "spreading malware", SOCIAL_ENGINEERING: "phishing or deception", UNWANTED_SOFTWARE: "unwanted software" };

export async function checkLink(raw: string, key = process.env.WEB_RISK_API_KEY, f: typeof fetch = fetch): Promise<(LinkReport & { database: "checked" | "off" | "unavailable" }) | null> {
  const r = inspectLink(raw);
  if (!r) return null;
  if (!key) return { ...r, database: "off" };
  const url = new URL(raw.trim());
  url.hash = "";
  const id = url.toString();
  let hit = seen.get(id);
  if (!hit || hit.until < Date.now()) {
    try {
      const q = new URLSearchParams([["key", key], ["uri", id], ...Object.keys(NAMES).map((t) => ["threatTypes", t])]);
      const res = await f(`https://webrisk.googleapis.com/v1/uris:search?${q}`, { signal: AbortSignal.timeout(3000), cache: "no-store" });
      if (!res.ok) return { ...r, database: "unavailable" };
      const j = (await res.json()) as { threat?: { threatTypes?: string[]; expireTime?: string } };
      hit = { threat: j.threat?.threatTypes?.[0] ?? null, until: j.threat?.expireTime ? Date.parse(j.threat.expireTime) : Date.now() + 600_000 };
      if (seen.size > 2000) seen.clear();
      seen.set(id, hit);
    } catch { return { ...r, database: "unavailable" }; }
  }
  return hit.threat ? { ...r, level: "danger", reasons: [`Google Web Risk lists this address for ${NAMES[hit.threat] ?? "unsafe content"}.`, ...r.reasons], database: "checked" } : { ...r, database: "checked" };
}
