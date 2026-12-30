"use client";
// File: src/components/world/World.tsx
// Purpose: Controls and signs around the 3D town. Without WebGL the list of places under it still works.
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { logEvent } from "@/lib/analytics";
import { DEFAULT_LOOK, parseLook, type AvatarLook } from "@/lib/avatar";
import { sfx } from "@/lib/sfx";
import LumiFace from "../LumiFace";
import SoundToggle from "../SoundToggle";
import LookPicker from "./LookPicker";
import type { WorldApi } from "./scene";

export interface TownPlace { slug: string; name: string; blurb: string; tools: Array<{ slug: string; name: string; tagline: string }>; total: number }
const LOOK = "ll.avatar.v1", SEEN = "ll.town.v1";
const KEYS: Record<string, string> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right", KeyW: "up", KeyS: "down", KeyA: "left", KeyD: "right" };
const store = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* lasts until the page closes */ } };

export default function World({ places }: { places: TownPlace[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const api = useRef<WorldApi | null>(null);
  const labels = useRef<Array<HTMLElement | null>>([]);
  const [state, setState] = useState<"loading" | "ready" | "none">("loading");
  const [near, setNear] = useState<number | null>(null);
  const [look, setLook] = useState<AvatarLook>(DEFAULT_LOOK);
  const [seen, setSeen] = useState<string[]>([]);
  const [dressing, setDressing] = useState(false);
  const [moved, setMoved] = useState(false);

  useEffect(() => {
    let gone = false;
    let first = DEFAULT_LOOK;
    try { first = parseLook(localStorage.getItem(LOOK)); setLook(first); const s = JSON.parse(localStorage.getItem(SEEN) ?? "[]") as unknown; if (Array.isArray(s)) setSeen(s.filter((x) => places.some((p) => p.slug === x))); } catch { /* fresh start */ }
    void import("./scene").then(({ createWorld }) => {
      if (gone || !canvas.current) return;
      api.current = createWorld(canvas.current, places, first, {
        near: (i) => { setNear(i); if (i !== null) { sfx("arrive"); setMoved(true); } },
        step: () => sfx("tap"),
        labels: (ps) => ps.forEach((p, i) => { const el = labels.current[i]; if (el) { el.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-50%, -100%)`; el.style.visibility = p.show ? "visible" : "hidden"; } }),
      }, window.matchMedia("(prefers-reduced-motion: reduce)").matches);
      setState("ready");
      logEvent("world.entered.v1");
    }).catch(() => { if (!gone) setState("none"); });
    return () => { gone = true; api.current?.dispose(); api.current = null; };
  }, [places]);

  const place = near === null ? null : places[near]!;
  const slug = place?.slug;
  useEffect(() => { if (slug) setSeen((s) => { if (s.includes(slug)) return s; const n = [...s, slug]; store(SEEN, JSON.stringify(n)); if (n.length === places.length) setTimeout(() => sfx("celebrate"), 400); return n; }); }, [slug, places.length]);
  useEffect(() => { api.current?.visited(new Set(seen)); }, [seen, state]);
  const change = (p: Partial<AvatarLook>) => { const n = { ...look, ...p }; setLook(n); store(LOOK, JSON.stringify(n)); api.current?.dress(n); sfx("tap"); };
  const key = useCallback((e: React.KeyboardEvent, down: boolean) => { const k = KEYS[e.code]; if (!k) return; e.preventDefault(); api.current?.key(k, down); if (down) setMoved(true); }, []);

  if (state === "none") return <p className="rounded-2xl bg-white p-5">This browser cannot show the 3D town. Every place is in the list below.</p>;
  return (
    <div className="relative h-[64dvh] min-h-[26rem] overflow-hidden rounded-3xl bg-[#bdeafa] max-sm:-mx-4 max-sm:rounded-none">
      <canvas ref={canvas} tabIndex={0} role="application" aria-label="Lumi's town. Walk with the arrow keys, or use the list of places below." onKeyDown={(e) => key(e, true)} onKeyUp={(e) => key(e, false)} onBlur={() => ["up", "down", "left", "right"].forEach((k) => api.current?.key(k, false))} onPointerDown={() => setMoved(true)} className="block h-full w-full cursor-pointer touch-pan-y outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-[var(--trust)]" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">{places.map((p, i) => <span key={p.slug} ref={(el) => { labels.current[i] = el; }} style={{ visibility: "hidden" }} className={`absolute left-0 top-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[13px] font-semibold shadow-sm ${near === i ? "bg-[var(--ink)] text-white" : "bg-white/90"}`}>{p.name}</span>)}</div>
      {state === "loading" && <div className="absolute inset-0 grid place-items-center"><div className="text-center"><LumiFace mood="running" size={110} body /><p className="mt-3 font-medium">Opening the town…</p></div></div>}
      {state === "ready" && <>
        <div className="absolute left-3 top-3 flex items-center gap-1 rounded-full bg-white/95 py-1 pl-4 pr-2 text-sm font-semibold"><span className="tabular-nums">{seen.length} of {places.length} visited</span><SoundToggle /></div>
        <button type="button" aria-expanded={dressing} onClick={() => setDressing(!dressing)} className="press absolute right-3 top-3 min-h-10 rounded-full bg-white/95 px-4 text-sm font-semibold">{dressing ? "Done" : "Change my look"}</button>
        {dressing && <LookPicker look={look} onChange={change} />}
        {!moved && !dressing && <p className="pointer-events-none absolute inset-x-0 bottom-5 mx-auto w-fit max-w-[90%] rounded-full bg-[var(--ink)] px-5 py-2.5 text-center text-sm font-medium text-white">Tap where you want to walk, or use the arrow keys</p>}
      </>}
      <div aria-live="polite">{place && !dressing && <article key={place.slug} className="anim-rise absolute inset-x-3 bottom-3 mx-auto max-w-lg rounded-2xl bg-white p-4 shadow-xl sm:p-5"><h2 className="font-display text-lg font-bold">{place.name}</h2><ul className="mt-2 space-y-1">{place.tools.map((t) => <li key={t.slug} className="truncate"><Link href={`/tools/${t.slug}`} className="font-semibold text-[var(--trust-strong)] hover:underline">{t.name}</Link> <span className="text-sm text-[var(--muted)]">{t.tagline}</span></li>)}</ul><Link href={`/categories/${place.slug}`} className="mt-3 inline-block text-sm font-semibold underline underline-offset-4">See all {place.total}</Link></article>}</div>
    </div>
  );
}
