// File: src/lib/server/watch.ts
// Purpose: Once a day, look at a few official sites and note anything that changed in our listings.
// No AI and no page content is kept: only whether the site answered, and where it led.

import "server-only";
import { hostOf } from "@/lib/directory";
import type { Tool } from "@/lib/directory-types";
import { factChanges, type Change, type Facts, type Watched } from "@/lib/watch";
import { safeFetch, type Fetched } from "./safe-fetch";
import type { Store } from "./store";

const COL = "toolWatch";
const KEEP = 40;
/** Failures in a row before we say a site is down. One bad day is not news. */
const DOWN_AFTER = 3;
export const factsOf = (t: Tool): Facts => ({ pricing: t.pricing, api: t.api, openSource: t.openSource, platforms: t.platforms.join(", ") });
/** "app.example.com" and "www.example.com" are the same owner. Good enough to spot a real move. */
const owner = (host: string) => { const p = host.split("."); const short = /^(co|com|org|net|gov|ac)$/.test(p[p.length - 2] ?? "") && (p[p.length - 1] ?? "").length === 2 ? 3 : 2; return p.slice(-short).join("."); };

type Get = (url: string) => Promise<Pick<Fetched, "status" | "url">>;
const look: Get = (u) => safeFetch(u, { timeoutMs: 6000, maxBytes: 2048, redirects: 5 });

export async function watchTools(store: Store, tools: Tool[], { get = look, count = 12, budgetMs = 15_000, now = () => new Date() }: { get?: Get; count?: number; budgetMs?: number; now?: () => Date } = {}): Promise<{ checked: number; changes: number; down: string[] }> {
  const started = Date.now();
  const at = now().toISOString();
  const known = new Map((await store.list<Watched>(COL)).map((w) => [w.slug, w]));
  const dirty = new Map<string, Watched>();
  let changes = 0;
  const log = (w: Watched, c: Change[]) => { if (!c.length) return; changes += c.length; w.log = [...c, ...w.log].slice(0, KEEP); dirty.set(w.slug, w); };

  // The first run only sets the starting point: 90 tools "added today" would be noise, not news.
  const first = known.size === 0;
  for (const t of tools) {
    const seen = factsOf(t);
    const w = known.get(t.slug);
    if (!w) { const fresh: Watched = { slug: t.slug, name: t.name, since: at, checkedAt: "", okAt: "", fails: 0, movedTo: "", seen, log: [] }; known.set(t.slug, fresh); dirty.set(t.slug, fresh); if (!first) log(fresh, [{ at, kind: "added", from: "", to: "" }]); continue; }
    const diff = factChanges(w.seen, seen, at);
    if (diff.length || w.name !== t.name) { log(w, diff); w.seen = seen; w.name = t.name; dirty.set(t.slug, w); }
  }
  const live = new Map(tools.map((t) => [t.slug, t]));
  // An empty list means we could not read it, not that every tool has gone.
  if (tools.length > 0) for (const w of known.values()) if (!live.has(w.slug) && w.log[0]?.kind !== "left") log(w, [{ at, kind: "left", from: "", to: "" }]);

  // Doubtful ones first, then whichever has waited longest.
  const doubtful = (w: Watched) => Number(w.fails > 0 && w.fails < DOWN_AFTER);
  const line = [...known.values()].filter((w) => live.has(w.slug)).sort((a, b) => doubtful(b) - doubtful(a) || a.checkedAt.localeCompare(b.checkedAt)).slice(0, count);
  let checked = 0;
  await Promise.all(Array.from({ length: 4 }, async () => {
    for (let w = line.shift(); w && Date.now() - started < budgetMs; w = line.shift()) {
      const t = live.get(w.slug)!;
      let ok = false;
      let host = "";
      // A site that refuses robots (401, 403, 429) is still there.
      try { const r = await get(t.url); ok = r.status < 400 || [401, 403, 405, 429].includes(r.status); host = hostOf(r.url); } catch { /* counted as a failure below */ }
      checked++;
      w.checkedAt = at;
      if (ok) {
        if (w.fails >= DOWN_AFTER) log(w, [{ at, kind: "site_back", from: "", to: "" }]);
        w.fails = 0; w.okAt = at;
        const moved = host && owner(host) !== owner(hostOf(t.url)) ? owner(host) : "";
        if (moved && moved !== w.movedTo) log(w, [{ at, kind: "moved", from: hostOf(t.url), to: moved }]);
        w.movedTo = moved;
      } else if (++w.fails === DOWN_AFTER) log(w, [{ at, kind: "site_down", from: "", to: "" }]);
      dirty.set(w.slug, w);
    }
  }));
  await store.setMany(COL, [...dirty.values()].map((w) => ({ id: w.slug, doc: w })));
  return { checked, changes, down: [...known.values()].filter((w) => live.has(w.slug) && w.fails >= DOWN_AFTER).map((w) => w.slug) };
}
export const readWatch = (store: Store) => store.list<Watched>(COL);
