// File: src/lib/sfx.ts
// Purpose: Short, soft sounds made by the browser itself, so there are no audio files to download.
// They only play in answer to something the person did, and one tap turns them all off.

import type { Mood } from "@/components/LumiFace";

export const SOUND_EVENT = "ll-sound-changed";
const KEY = "ll.sound.v1";
export type Sfx = Mood | "tap" | "save" | "splash" | "arrive";

/** [start frequency, end frequency, starts at (s), lasts (s), loudness 0-1, wave] */
type Note = [number, number, number, number, number, OscillatorType?];
const C = 523.25, D = 587.33, E = 659.25, G = 783.99, A = 880, C2 = 1046.5, E2 = 1318.5, G2 = 1568;
const SOUNDS: Record<Sfx, Note[]> = {
  tap: [[A, C2, 0, 0.05, 0.35]],
  save: [[G, G, 0, 0.07, 0.6], [C2, C2, 0.07, 0.14, 0.6]],
  splash: [[220, 660, 0, 0.16, 0.5], [E, E, 0.2, 0.1, 0.6], [G, G, 0.3, 0.1, 0.6], [C2, C2, 0.4, 0.32, 0.7]],
  arrive: [[E, E, 0, 0.09, 0.5], [A, A, 0.09, 0.18, 0.5]],
  idle: [[E, E, 0, 0.08, 0.3]],
  hello: [[E, G, 0, 0.1, 0.6], [C2, C2, 0.12, 0.18, 0.6]],
  happy: [[C, C, 0, 0.08, 0.6], [E, E, 0.08, 0.08, 0.6], [G, G, 0.16, 0.16, 0.6]],
  excited: [[G, C2, 0, 0.08, 0.6], [G, C2, 0.1, 0.08, 0.6], [G, E2, 0.2, 0.16, 0.6]],
  thinking: [[D, D, 0, 0.09, 0.35], [E, E, 0.18, 0.09, 0.35], [D, D, 0.36, 0.09, 0.35]],
  searching: [[A, A, 0, 0.05, 0.4], [A, A, 0.14, 0.05, 0.28], [A, A, 0.28, 0.05, 0.18]],
  surprised: [[330, C2, 0, 0.16, 0.6]],
  wink: [[C2, G2, 0, 0.09, 0.45]],
  sad: [[E, D, 0, 0.18, 0.45], [C, 392, 0.2, 0.32, 0.45]],
  love: [[G, G, 0, 0.12, 0.5], [E2, E2, 0.13, 0.26, 0.45]],
  sleepy: [[392, 262, 0, 0.5, 0.35]],
  listening: [[E, A, 0, 0.12, 0.5]],
  talking: [[440, 520, 0, 0.05, 0.4], [560, 480, 0.08, 0.05, 0.4], [500, 600, 0.16, 0.06, 0.4]],
  celebrate: [[C, C, 0, 0.09, 0.6], [E, E, 0.09, 0.09, 0.6], [G, G, 0.18, 0.09, 0.6], [C2, C2, 0.27, 0.12, 0.7], [E2, E2, 0.39, 0.34, 0.6]],
  dance: [[C, C, 0, 0.08, 0.5, "triangle"], [G, G, 0.14, 0.08, 0.5, "triangle"], [E, E, 0.28, 0.08, 0.5, "triangle"], [G, G, 0.42, 0.14, 0.5, "triangle"]],
  dizzy: [[A, 600, 0, 0.14, 0.4], [820, 560, 0.15, 0.14, 0.4], [760, 440, 0.3, 0.24, 0.4]],
  pointing: [[G, C2, 0, 0.08, 0.5]],
  reading: [[1200, 700, 0, 0.05, 0.22, "triangle"], [1100, 650, 0.12, 0.05, 0.18, "triangle"]],
  running: [[330, 330, 0, 0.04, 0.35, "triangle"], [392, 392, 0.1, 0.04, 0.35, "triangle"], [330, 330, 0.2, 0.04, 0.35, "triangle"], [392, 392, 0.3, 0.04, 0.35, "triangle"]],
  cool: [[392, 392, 0, 0.1, 0.5, "triangle"], [466, 466, 0.12, 0.1, 0.5, "triangle"], [523, 523, 0.24, 0.22, 0.5, "triangle"]],
};

let ctx: AudioContext | null = null;

export function soundOn(): boolean {
  try { const v = localStorage.getItem(KEY); return v ? v === "on" : !window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; }
}
export function setSound(on: boolean): void {
  try { localStorage.setItem(KEY, on ? "on" : "off"); } catch { /* lasts for this page only */ }
  window.dispatchEvent(new Event(SOUND_EVENT));
  if (on) sfx("wink");
}

/** How long a sound lasts, in seconds. */
export const sfxLength = (name: Sfx) => Math.max(...SOUNDS[name].map(([, , at, len]) => at + len));

export function sfx(name: Sfx): void {
  if (typeof window === "undefined" || !soundOn() || !("AudioContext" in window)) return;
  try {
    ctx ??= new AudioContext();
    const c = ctx;
    // Browsers hold sound until the person has tapped something. Never queue it for later.
    if (c.state === "suspended") { const asked = performance.now(); void c.resume().then(() => { if (performance.now() - asked < 300) play(c, name); }).catch(() => undefined); return; }
    play(c, name);
  } catch { /* a sound must never break the page */ }
}
function play(c: AudioContext, name: Sfx): void {
  const t0 = c.currentTime + 0.01;
  const master = c.createGain();
  master.gain.value = 0.11;
  master.connect(c.destination);
  for (const [f0, f1, at, len, vol, wave] of SOUNDS[name]) {
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = wave ?? "sine";
    o.frequency.setValueAtTime(f0, t0 + at);
    if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + at + len);
    g.gain.setValueAtTime(0.0001, t0 + at);
    g.gain.exponentialRampToValueAtTime(vol, t0 + at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + len + 0.06);
    o.connect(g).connect(master);
    o.start(t0 + at);
    o.stop(t0 + at + len + 0.08);
  }
  setTimeout(() => master.disconnect(), (sfxLength(name) + 0.3) * 1000);
}
