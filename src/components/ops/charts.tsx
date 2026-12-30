// File: src/components/ops/charts.tsx
// Purpose: One-series line chart with hover, keyboard reading and a table view.

"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

const H = 180;
const PAD = { l: 40, r: 12, t: 12, b: 24 };
const short = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });

/** Rounds the top of the scale to a friendly whole number. */
function ceiling(max: number): number {
  if (max <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(max));
  return ([1, 2, 4, 5, 10].map((m) => m * p).find((m) => m >= max && m % 4 === 0) ?? Math.ceil(max / 4) * 4);
}

export function LineChart({ title, note, points, unit }: { title: string; note?: ReactNode; points: Array<{ day: string; value: number }>; unit: string }) {
  const id = useId();
  const [at, setAt] = useState<number | null>(null);
  // Drawn at its real width, so labels stay the same readable size on a phone.
  const [W, setW] = useState(640);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = box.current; if (!el) return; const o = new ResizeObserver(([e]) => { if (e && e.contentRect.width > 0) setW(Math.round(e.contentRect.width)); }); o.observe(el); return () => o.disconnect(); }, []);
  const top = ceiling(Math.max(0, ...points.map((p) => p.value)));
  const x = (i: number) => PAD.l + (points.length < 2 ? 0 : (i / (points.length - 1)) * (W - PAD.l - PAD.r));
  const y = (v: number) => PAD.t + (1 - v / top) * (H - PAD.t - PAD.b);
  const line = points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join("");
  const last = points.length - 1;
  const now = at ?? last;
  const p = points[now];
  const empty = points.every((q) => q.value === 0);
  const move = (clientX: number, el: Element) => { const r = el.getBoundingClientRect(); const vx = ((clientX - r.left) / r.width) * W; setAt(Math.max(0, Math.min(last, Math.round(((vx - PAD.l) / (W - PAD.l - PAD.r)) * last)))); };
  return (
    <figure className="min-w-0" aria-labelledby={`${id}t`}>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4"><span id={`${id}t`} className="font-semibold">{title}</span><span className="text-sm tabular-nums text-[var(--muted)]" aria-live="polite">{p ? `${short(p.day)}: ${p.value.toLocaleString("en-IN")} ${unit}` : ""}</span></figcaption>
      {note && <p className="text-sm text-[var(--muted)]">{note}</p>}
      <div ref={box} className="relative mt-2">
        <svg viewBox={`0 0 ${W} ${H}`} className="block w-full touch-pan-y rounded focus-visible:outline-2 focus-visible:outline-[var(--trust)]" role="slider" tabIndex={0} aria-label={`${title}. Use the arrow keys to read each day`} aria-valuemin={0} aria-valuemax={last} aria-valuenow={now} aria-valuetext={p ? `${short(p.day)}: ${p.value} ${unit}` : "No data"}
          onPointerMove={(e) => move(e.clientX, e.currentTarget)} onPointerLeave={() => setAt(null)} onBlur={() => setAt(null)}
          onKeyDown={(e) => { const k = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (k) { e.preventDefault(); setAt(Math.max(0, Math.min(last, now + k))); } }}>
          {[0, 0.5, 1].map((f) => <g key={f}><line x1={PAD.l} x2={W - PAD.r} y1={y(top * f)} y2={y(top * f)} stroke="var(--line)" /><text x={PAD.l - 8} y={y(top * f) + 4} textAnchor="end" fontSize="12" fill="var(--muted)">{(top * f).toLocaleString("en-IN")}</text></g>)}
          {points.length > 1 && [0, Math.floor(last / 2), last].map((i, k) => <text key={k} x={x(i)} y={H - 6} fontSize="12" fill="var(--muted)" textAnchor={k === 0 ? "start" : k === 2 ? "end" : "middle"}>{short(points[i]!.day)}</text>)}
          {!empty && <><path d={`${line}L${x(last)},${y(0)}L${x(0)},${y(0)}Z`} fill="var(--trust)" opacity="0.1" /><path d={line} fill="none" stroke="var(--trust)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" /></>}
          {!empty && p && <>{at !== null && <line x1={x(now)} x2={x(now)} y1={PAD.t} y2={H - PAD.b} stroke="var(--muted)" />}<circle cx={x(now)} cy={y(p.value)} r="5" fill="var(--trust)" stroke="var(--surface)" strokeWidth="2" /></>}
        </svg>
        {empty && <p className="absolute inset-0 grid place-items-center pl-8 text-sm text-[var(--muted)]">Nothing recorded in this period</p>}
      </div>
      {!empty && <details className="mt-1 text-sm"><summary className="cursor-pointer text-[var(--muted)]">Show as a table</summary><div className="mt-2 max-h-56 overflow-y-auto" tabIndex={0} role="region" aria-label={`${title}, table`}><table className="w-full text-left"><thead><tr><th scope="col" className="py-1 font-medium">Day</th><th scope="col" className="py-1 text-right font-medium">{unit}</th></tr></thead><tbody>{[...points].reverse().map((q) => <tr key={q.day} className="border-t border-[var(--line)]"><td className="py-1">{short(q.day)}</td><td className="py-1 text-right tabular-nums">{q.value.toLocaleString("en-IN")}</td></tr>)}</tbody></table></div></details>}
    </figure>
  );
}
