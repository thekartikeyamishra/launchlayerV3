"use client";
// File: src/components/world/LookPicker.tsx
import { HAIRS, HATS, SKINS, STYLES, TOPS, type AvatarLook } from "@/lib/avatar";

function Dots({ label, list, value, on }: { label: string; list: readonly string[]; value: string; on: (v: string) => void }) {
  return <fieldset><legend className="text-sm font-medium">{label}</legend><div className="mt-1.5 flex gap-2">{list.map((c, i) => <button key={c} type="button" aria-label={`${label} ${i + 1}`} aria-pressed={value === c} onClick={() => on(c)} className={`h-8 w-8 rounded-full border-4 ${value === c ? "border-[var(--ink)]" : "border-[var(--bg)]"}`} style={{ background: c }} />)}</div></fieldset>;
}
function Words<V extends string>({ label, list, value, on }: { label: string; list: readonly V[]; value: V; on: (v: V) => void }) {
  return <fieldset><legend className="text-sm font-medium">{label}</legend><div className="mt-1.5 flex flex-wrap gap-1.5">{list.map((v) => <button key={v} type="button" aria-pressed={value === v} onClick={() => on(v)} className={`min-h-8 rounded-full px-3 text-sm capitalize ${value === v ? "bg-[var(--ink)] text-white" : "bg-[var(--bg)]"}`}>{v}</button>)}</div></fieldset>;
}
export default function LookPicker({ look, onChange }: { look: AvatarLook; onChange: (p: Partial<AvatarLook>) => void }) {
  return (
    <div className="absolute right-3 top-16 max-h-[calc(100%-5rem)] w-64 space-y-4 overflow-y-auto rounded-2xl bg-white p-4 shadow-xl">
      <Dots label="Skin" list={SKINS} value={look.skin} on={(skin) => onChange({ skin })} />
      <Words label="Hair" list={STYLES} value={look.hair} on={(hair) => onChange({ hair })} />
      <Dots label="Hair colour" list={HAIRS} value={look.hairColor} on={(hairColor) => onChange({ hairColor })} />
      <Dots label="Top" list={TOPS} value={look.top} on={(top) => onChange({ top })} />
      <Words label="Hat" list={HATS} value={look.hat} on={(hat) => onChange({ hat })} />
    </div>
  );
}
