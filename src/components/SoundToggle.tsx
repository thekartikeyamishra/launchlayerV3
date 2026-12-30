"use client";
// File: src/components/SoundToggle.tsx
import { useEffect, useState } from "react";
import { setSound, soundOn, SOUND_EVENT } from "@/lib/sfx";

export default function SoundToggle({ label = false }: { label?: boolean }) {
  const [on, setOn] = useState(false);
  useEffect(() => { const u = () => setOn(soundOn()); u(); window.addEventListener(SOUND_EVENT, u); return () => window.removeEventListener(SOUND_EVENT, u); }, []);
  return (
    <button type="button" aria-pressed={on} aria-label={label ? undefined : "Sounds"} onClick={() => setSound(!on)} className={`press inline-flex min-h-8 min-w-8 items-center justify-center gap-2 rounded-full p-1.5 text-sm hover:text-[var(--ink)] ${on ? "text-[var(--trust-strong)]" : "text-[var(--muted)]"}`}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 10v4h4l5 4V6L8 10H4Z" />{on ? <path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11" /> : <path d="m17 10 4 4M21 10l-4 4" />}</svg>
      {label && <span>Sounds {on ? "on" : "off"}</span>}
    </button>
  );
}
