// File: src/components/LumiFace.tsx
// Purpose: Lumi, our mascot: a small lantern robot with a light bulb. One SVG, 20 animated moods,
// no image files and no animation library. The app icon is drawn from the same shapes
// (scripts/make-icons.mjs), so keep the two in step.

"use client";

import { useId } from "react";

export const MOODS = ["idle", "hello", "happy", "excited", "thinking", "searching", "surprised", "wink", "sad", "love", "sleepy", "listening", "talking", "celebrate", "dance", "dizzy", "pointing", "reading", "running", "cool"] as const;
export type Mood = (typeof MOODS)[number];

type EyeKind = "open" | "wide" | "smile" | "shut" | "heart" | "spiral" | "up" | "down";
const EYES: Partial<Record<Mood, EyeKind>> = { happy: "smile", excited: "smile", celebrate: "smile", dance: "smile", surprised: "wide", listening: "wide", love: "heart", sleepy: "shut", dizzy: "spiral", thinking: "up", reading: "down", hello: "open", sad: "down" };
type MouthKind = "soft" | "grin" | "o" | "flat" | "frown" | "wave" | "talk" | "side";
const MOUTH: Partial<Record<Mood, MouthKind>> = { hello: "grin", happy: "grin", excited: "grin", celebrate: "grin", dance: "grin", love: "grin", running: "grin", surprised: "o", listening: "o", thinking: "flat", searching: "flat", reading: "flat", sad: "frown", dizzy: "wave", talking: "talk", wink: "side", cool: "side", sleepy: "flat" };
const BLUSH = new Set<Mood>(["hello", "happy", "excited", "celebrate", "dance", "love", "wink"]);
const NAVY = "#14213d";

function Eye({ x, kind, look }: { x: number; kind: EyeKind; look: { x: number; y: number } }) {
  const line = { stroke: NAVY, strokeWidth: 4, fill: "none", strokeLinecap: "round" as const };
  if (kind === "smile") return <path d={`M${x - 7} 60 Q${x} 50 ${x + 7} 60`} {...line} />;
  if (kind === "shut") return <path d={`M${x - 7} 57 Q${x} 63 ${x + 7} 57`} {...line} />;
  if (kind === "heart") return <path d={`M${x} 66 l-7.5 -7.5 a4.6 4.6 0 0 1 7.5 -5.4 a4.6 4.6 0 0 1 7.5 5.4 z`} fill="#f0476c" className="lumi-beat" />;
  if (kind === "spiral") return <path d={`M${x} 58 m-1 0 a2.5 2.5 0 1 1 3 2.6 a5 5 0 1 1 -5.4 -6 a7 7 0 0 1 9 2`} {...line} strokeWidth={2.6} className="lumi-spin" />;
  const wide = kind === "wide";
  const dy = kind === "up" ? -3 : kind === "down" ? 3 : 0;
  const dx = kind === "up" ? 2.5 : 0;
  return (
    <g className="lumi-blink">
      <ellipse cx={x + look.x + dx} cy={58 + look.y + dy} rx={wide ? 7 : 6} ry={wide ? 9 : 8} fill={NAVY} />
      <circle cx={x + look.x + dx + 2} cy={54.5 + look.y + dy} r={2.2} fill="#fff" />
    </g>
  );
}

function Mouth({ kind }: { kind: MouthKind }) {
  const line = { stroke: NAVY, strokeWidth: 3.2, fill: "none", strokeLinecap: "round" as const };
  switch (kind) {
    case "grin": return <g><path d="M51 68 Q60 82 69 68 Z" fill={NAVY} stroke={NAVY} strokeWidth="2.5" strokeLinejoin="round" /><path d="M56 74.5 Q60 71.5 64 74.5 Q60 78 56 74.5" fill="#f58ba0" /></g>;
    case "o": return <ellipse cx="60" cy="72" rx="4" ry="5" fill={NAVY} />;
    case "talk": return <ellipse cx="60" cy="71.5" rx="6" ry="4.5" fill={NAVY} className="lumi-talk" />;
    case "flat": return <path d="M56 71 H64" {...line} />;
    case "frown": return <path d="M53 74 Q60 67 67 74" {...line} />;
    case "wave": return <path d="M50 72 q3.3 -4 6.6 0 t6.6 0 t6.6 0" {...line} />;
    case "side": return <path d="M54 70 Q62 76 67 68" {...line} />;
    default: return <path d="M54 69.5 Q60 75 66 69.5" {...line} />;
  }
}

function Prop({ mood }: { mood: Mood }) {
  switch (mood) {
    case "searching": return <g className="lumi-scan"><circle cx="86" cy="72" r="12" fill="#dff5ff" fillOpacity=".75" stroke={NAVY} strokeWidth="4" /><path d="M95 81 l9 9" stroke={NAVY} strokeWidth="6" strokeLinecap="round" /></g>;
    case "reading": return <g><path d="M34 92 q13 -8 26 0 q13 -8 26 0 v18 q-13 -8 -26 0 q-13 -8 -26 0 z" fill="#fff" stroke={NAVY} strokeWidth="3" strokeLinejoin="round" /><path d="M60 92 v18" stroke={NAVY} strokeWidth="2.5" /><path d="M41 95 h12 M41 101 h9 M67 95 h12 M67 101 h9" stroke="#0e7c66" strokeWidth="2.4" strokeLinecap="round" /></g>;
    case "cool": return <g className="lumi-shades"><path d="M34 51 h52 v5 a10 10 0 0 1 -21 2 l-1 -3 h-8 l-1 3 a10 10 0 0 1 -21 -2 z" fill={NAVY} /><path d="M40 54 l6 0 M68 54 l6 0" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" opacity=".7" /></g>;
    case "sleepy": return <g fill="#0a5f4e" fontWeight="800" fontFamily="system-ui"><text x="92" y="34" fontSize="13" className="lumi-zz">z</text><text x="101" y="22" fontSize="17" className="lumi-zz lumi-d2">z</text></g>;
    case "listening": return <g stroke="#0b8bb0" strokeWidth="3.4" fill="none" strokeLinecap="round"><path d="M110 50 q6 9 0 18" className="lumi-ring" /><path d="M116 44 q9 15 0 30" className="lumi-ring lumi-d2" /></g>;
    case "sad": return <path d="M80 63 q4 6 0 9 q-4 -3 0 -9" fill="#58b7f0" className="lumi-drip" />;
    case "dizzy": return <g className="lumi-orbit" fill="#f5a400"><path d="M36 14 l2 4 4.4 .6 -3.2 3 .8 4.4 -4 -2 -4 2 .8 -4.4 -3.2 -3 4.4 -.6z" /><path d="M88 12 l2 4 4.4 .6 -3.2 3 .8 4.4 -4 -2 -4 2 .8 -4.4 -3.2 -3 4.4 -.6z" /></g>;
    case "love": return <g fill="#f0476c"><path d="M14 34 l-5 -5 a3 3 0 0 1 5 -3.6 a3 3 0 0 1 5 3.6 z" className="lumi-rise" /><path d="M106 28 l-6 -6 a3.6 3.6 0 0 1 6 -4.3 a3.6 3.6 0 0 1 6 4.3 z" className="lumi-rise lumi-d2" /></g>;
    case "thinking": return <g fill="#fff" stroke={NAVY} strokeWidth="2.6"><circle cx="93" cy="26" r="3" className="lumi-pop" /><circle cx="101" cy="17" r="4.4" className="lumi-pop lumi-d2" /><circle cx="110" cy="6" r="5" className="lumi-pop lumi-d3" /></g>;
    case "celebrate": return <g>{[["#f0476c", 18, 20], ["#0b8bb0", 34, 8], ["#f5a400", 88, 8], ["#7a5cff", 102, 22], ["#0e7c66", 10, 44], ["#f0476c", 110, 46], ["#f5a400", 24, 34], ["#0b8bb0", 96, 36]].map(([c, x, y], i) => <rect key={i} x={x} y={y} width="6" height="4" rx="1" fill={c as string} className="lumi-confetti" style={{ animationDelay: `${i * 90}ms` }} />)}</g>;
    case "excited": return <g stroke="#f5a400" strokeWidth="4" strokeLinecap="round" className="lumi-pulse"><path d="M12 24 l7 6 M108 24 l-7 6 M4 46 h8 M116 46 h-8" /></g>;
    case "surprised": return <g className="lumi-pop"><rect x="99" y="8" width="6" height="16" rx="3" fill="#f0476c" /><circle cx="102" cy="30" r="3.4" fill="#f0476c" /></g>;
    case "dance": return <g fill={NAVY}><path d="M12 36 v-14 l9 -2 v13" stroke={NAVY} strokeWidth="2.6" fill="none" className="lumi-rise" /><path d="M103 34 v-13" stroke={NAVY} strokeWidth="2.6" className="lumi-rise lumi-d2" /><ellipse cx="100" cy="35" rx="4" ry="3" className="lumi-rise lumi-d2" /></g>;
    case "running": return <g stroke="#9db4c0" strokeWidth="3.4" strokeLinecap="round" className="lumi-wind"><path d="M2 58 h11 M-2 74 h12 M4 90 h9" /></g>;
    default: return null;
  }
}

const BULB_ON = new Set<Mood>(["happy", "excited", "celebrate", "love", "hello", "dance", "surprised", "pointing"]);

export default function LumiFace({ mood, look = { x: 0, y: 0 }, size = 56, body = false }: { mood: Mood; look?: { x: number; y: number }; size?: number; /** Show arms and feet. Best at 72 px and larger. */ body?: boolean }) {
  const id = `lumi${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const eye = EYES[mood] ?? "open";
  const still = eye === "smile" || eye === "shut";
  return (
    <svg width={size} height={body ? size * 1.1 : size} viewBox={body ? "-4 -8 128 141" : "8 -4 104 104"} aria-hidden="true" className={`lumi lumi-m-${mood}`} style={{ overflow: "visible" }}>
      <defs>
        <linearGradient id={`${id}b`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#1fb796" /><stop offset="1" stopColor="#0b6f5b" /></linearGradient>
        <radialGradient id={`${id}l`} cx=".38" cy=".32" r=".8"><stop offset="0" stopColor="#fff6c9" /><stop offset=".5" stopColor="#ffcb3d" /><stop offset="1" stopColor="#f29a00" /></radialGradient>
      </defs>
      {body && <ellipse cx="60" cy="124" rx="28" ry="4.5" fill={NAVY} opacity=".14" className="lumi-shadow" />}
      <g className="lumi-body">
        {body && <><g className="lumi-foot-l"><rect x="38" y="104" width="17" height="17" rx="8" fill="#0a5f4e" /></g><g className="lumi-foot-r"><rect x="65" y="104" width="17" height="17" rx="8" fill="#0a5f4e" /></g></>}
        <path d="M60 24 Q59 17 63 13" stroke="#0a5f4e" strokeWidth="4.5" strokeLinecap="round" fill="none" />
        <g className="lumi-bulb">
          {BULB_ON.has(mood) && <circle cx="64" cy="8" r="13" fill="#ffcb3d" opacity=".32" className="lumi-pulse" />}
          <circle cx="64" cy="8" r="8" fill={`url(#${id}l)`} />
        </g>
        <circle cx="17" cy="62" r="7" fill="#0a5f4e" /><circle cx="103" cy="62" r="7" fill="#0a5f4e" />
        <path d="M60 22 C92 22 103 34 103 63 C103 97 92 110 60 110 C28 110 17 97 17 63 C17 34 28 22 60 22 Z" fill={`url(#${id}b)`} />
        <path d="M31 40 Q36 29 50 28" stroke="#fff" strokeWidth="5" strokeLinecap="round" fill="none" opacity=".45" />
        <rect x="28" y="40" width="64" height="46" rx="22" fill="#fff7e6" />
        {BLUSH.has(mood) && <><ellipse cx="37" cy="70" rx="5" ry="3.2" fill="#ff9d8a" opacity=".75" /><ellipse cx="83" cy="70" rx="5" ry="3.2" fill="#ff9d8a" opacity=".75" /></>}
        {mood === "sad" && <path d="M39 48 L48 45 M81 48 L72 45" stroke={NAVY} strokeWidth="3" strokeLinecap="round" />}
        {mood !== "cool" && <><Eye x={46} kind={mood === "wink" ? "open" : eye} look={still ? { x: 0, y: 0 } : look} /><Eye x={74} kind={mood === "wink" ? "smile" : eye} look={still ? { x: 0, y: 0 } : look} /></>}
        <Mouth kind={MOUTH[mood] ?? "soft"} />
        {body && <><g className="lumi-arm-l"><path d="M20 82 Q8 88 8 98" stroke="#0a5f4e" strokeWidth="8.5" strokeLinecap="round" fill="none" /></g><g className="lumi-arm-r"><path d="M100 82 Q112 88 112 98" stroke="#0a5f4e" strokeWidth="8.5" strokeLinecap="round" fill="none" /></g></>}
        <Prop mood={mood} />
      </g>
    </svg>
  );
}
