// File: src/lib/server/indexnow.ts
// Purpose: Tell participating search engines (Bing and others) that a public URL changed.
// A successful submission means "received". It does not mean "indexed".

import "server-only";
import { SITE_URL } from "@/lib/site";
import type { Store } from "./store";

export interface Submission { id: string; at: string; urls: string[]; status: number; ok: boolean; message: string }

export const indexNowKey = () => {
  const k = process.env.INDEXNOW_KEY ?? "";
  return /^[A-Za-z0-9-]{8,128}$/.test(k) ? k : null;
};

export async function submitUrls(store: Store, urls: string[], f: typeof fetch = fetch): Promise<Submission | null> {
  const key = indexNowKey();
  const own = [...new Set(urls)].filter((u) => u.startsWith(`${SITE_URL}/`) || u === SITE_URL).slice(0, 100);
  // Never announce a development address.
  if (!key || own.length === 0 || !SITE_URL.startsWith("https://")) return null;
  let status = 0;
  let message = "";
  try {
    const res = await f("https://api.indexnow.org/indexnow", {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: new URL(SITE_URL).host, key, keyLocation: `${SITE_URL}/indexnow-key.txt`, urlList: own }),
      signal: AbortSignal.timeout(10_000),
    });
    status = res.status;
    message = ({ 200: "Received", 202: "Received, key check pending", 400: "Rejected: invalid format", 403: "Rejected: key file not found or wrong", 422: "Rejected: URL does not match the site", 429: "Too many requests" } as Record<number, string>)[status] ?? `HTTP ${status}`;
  } catch (e) {
    message = e instanceof Error ? e.message : "Network error";
  }
  const at = new Date().toISOString();
  const s: Submission = { id: `${at.replace(/\D/g, "")}-${crypto.randomUUID().slice(0, 6)}`, at, urls: own, status, ok: status === 200 || status === 202, message };
  await store.set("indexSubmissions", s.id, s);
  return s;
}
