"use client";
// File: src/components/LumiMoods.tsx
import { useState } from "react";
import { sfx } from "@/lib/sfx";
import LumiFace, { MOODS, type Mood } from "./LumiFace";
import SoundToggle from "./SoundToggle";

const WHEN: Record<Mood, string> = { idle: "Waiting for you", hello: "Saying hello", happy: "Found something", excited: "Found a lot", thinking: "Working it out", searching: "Looking through the list", surprised: "Did not expect that", wink: "Small win", sad: "Nothing fits yet", love: "You saved money", sleepy: "Been quiet a while", listening: "Hearing you speak", talking: "Explaining", celebrate: "You did it", dance: "Just for fun", dizzy: "Lost the connection", pointing: "Look here", reading: "Checking the details", running: "On the way", cool: "Plus member" };

export default function LumiMoods() {
  const [mood, setMood] = useState<Mood>("hello");
  return (
    <div className="mt-8 grid gap-8 md:grid-cols-[18rem_1fr] md:items-start">
      <div className="rounded-3xl bg-gradient-to-b from-[#ffdc73] to-[#ffb93a] p-6 text-center md:sticky md:top-24">
        <div className="mx-auto grid h-56 place-items-center"><LumiFace key={mood} mood={mood} size={176} body /></div>
        <p className="font-display text-xl font-bold capitalize" aria-live="polite">{mood}</p><p>{WHEN[mood]}</p>
        <div className="mt-2 text-[var(--ink)]"><SoundToggle label /></div>
      </div>
      <ul className="grid grid-cols-4 gap-2 sm:grid-cols-5">{MOODS.map((m) => <li key={m}><button type="button" aria-pressed={mood === m} onClick={() => { setMood(m); sfx(m); }} className={`press flex w-full flex-col items-center gap-1 rounded-xl border px-1 py-3 text-[13px] capitalize ${mood === m ? "border-[var(--trust)] bg-white font-semibold" : "border-transparent hover:bg-white"}`}><LumiFace mood={m} size={44} />{m}</button></li>)}</ul>
    </div>
  );
}
