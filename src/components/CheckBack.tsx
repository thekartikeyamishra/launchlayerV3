"use client";
// File: src/components/CheckBack.tsx
// Purpose: The day after you open a tool, one question: did it do the job? This file only looks at the
// device's memory. The card itself is loaded when there is something to ask.
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { asked, load, nextQuestion, save, type Opened } from "@/lib/check-back";
import { getConsent } from "./ConsentBanner";

const Card = dynamic(() => import("./CheckBackCard"), { ssr: false });
/** Never interrupt someone who is paying, signing in, writing or reading the rules. */
const QUIET = /^\/(billing|sign-in|account|demand\/new|submit|stacks\/new|support|legal|studio|ops|admin|leaving|world|watch)/;

export default function CheckBack() {
  const path = usePathname();
  const [ask, setAsk] = useState<Opened | null>(null);
  useEffect(() => {
    if (ask || QUIET.test(path) || getConsent() === null) return;
    const t = setTimeout(() => {
      const m = load();
      const day = new Date().toISOString().slice(0, 10);
      const q = nextQuestion(m, Date.now(), day);
      if (!q) return;
      save(asked(m, day));
      setAsk(q);
    }, 2500);
    return () => clearTimeout(t);
  }, [path, ask]);
  return ask && !QUIET.test(path) ? <Card key={`${ask.slug}|${ask.task}`} about={ask} close={() => setAsk(null)} /> : null;
}
