// File: src/lib/beacon.ts
// Purpose: Tell our own server that a listing was viewed or its site opened. No ID is sent.
export function count(slug: string, type: "view" | "click"): void {
  try { const body = JSON.stringify({ slug, type }); if (!navigator.sendBeacon?.("/api/t", body)) void fetch("/api/t", { method: "POST", body, keepalive: true }).catch(() => undefined); } catch { /* counting must never affect the page */ }
}
