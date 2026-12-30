"use client";
// File: src/components/Tour.tsx
// Purpose: Lumi shows a new visitor around in four steps. Offered, never forced: it starts from a
// button or from /?tour=1, can be closed at any point, and works with a keyboard.
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { logEvent } from "@/lib/analytics";
import { sfx } from "@/lib/sfx";
import LumiFace, { type Mood } from "./LumiFace";

const STEPS: Array<{ target: string; mood: Mood; title: string; text: string }> = [
  { target: "form[role=search]", mood: "hello", title: "Say the job, not the tool", text: "Type it the way you would tell a friend: “make a logo” or “Hindi voiceover”." },
  { target: "#quick-pick", mood: "pointing", title: "In a hurry? Tap a job", text: "You get one good tool, what it is best at, and what to watch out for." },
  { target: "#checkup-link, [data-tour=checkup-link]", mood: "searching", title: "See what you could stop paying for", text: "Add the AI tools you use. We show overlaps and free options." },
  { target: "#lumi-button", mood: "celebrate", title: "Stuck? Ask me", text: "Type or speak, in English or Hindi. I only suggest tools we have checked." },
];
const visible = (el: Element | null) => { const r = el?.getBoundingClientRect(); return Boolean(r && r.width && r.height); };

export default function Tour() {
  const router = useRouter();
  const [at, setAt] = useState(-1);
  const [box, setBox] = useState<DOMRect | null>(null);
  const [top, setTop] = useState(120);
  const card = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLElement | null>(null);
  const step = STEPS[at];

  const start = useCallback(() => { back.current = document.activeElement as HTMLElement | null; setAt(0); sfx("hello"); logEvent("tour.started.v1"); }, []);
  const end = useCallback((done: boolean) => {
    setAt(-1);
    if (done) { sfx("celebrate"); logEvent("tour.finished.v1"); }
    if (new URLSearchParams(window.location.search).has("tour")) router.replace("/", { scroll: false });
    back.current?.focus();
  }, [router]);
  useEffect(() => { if (new URLSearchParams(window.location.search).get("tour") === "1") { const t = setTimeout(start, 600); return () => clearTimeout(t); } }, [start]);

  const target = step?.target;
  useLayoutEffect(() => {
    if (!target) return;
    const el = [...document.querySelectorAll(target)].find(visible) ?? null;
    if (el && getComputedStyle(el.closest(".fixed") ?? el).position !== "fixed") el.scrollIntoView({ block: "center", behavior: "instant" as ScrollBehavior });
    const measure = () => {
      const b = el?.getBoundingClientRect() ?? null;
      const tall = card.current?.offsetHeight ?? 240;
      const room = window.innerHeight;
      setBox(b);
      // Under the highlighted part if it fits, above it if not, and otherwise wherever it is fully visible.
      setTop(!b ? Math.max(12, (room - tall) / 2) : b.bottom + 20 + tall <= room - 8 ? b.bottom + 20 : b.top - 20 - tall >= 8 ? b.top - 20 - tall : Math.max(8, room - tall - 12));
    };
    measure();
    // Measure again once the page's entrance animation has settled.
    const settle = setTimeout(measure, 700);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, { passive: true });
    card.current?.focus();
    return () => { clearTimeout(settle); window.removeEventListener("resize", measure); window.removeEventListener("scroll", measure); };
  }, [target]);
  const next = useCallback(() => { if (at >= STEPS.length - 1) end(true); else { setAt(at + 1); sfx("tap"); } }, [at, end]);
  useEffect(() => {
    if (at < 0) return;
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") end(false);
      else if (e.key === "ArrowRight") next();
      else if (e.key === "ArrowLeft" && at > 0) setAt(at - 1);
      else if (e.key === "Tab") { const b = [...(card.current?.querySelectorAll("button") ?? [])]; const i = b.indexOf(document.activeElement as HTMLButtonElement); e.preventDefault(); b[(i + (e.shiftKey ? -1 : 1) + b.length) % b.length]?.focus(); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [at, end, next]);

  if (!step) return <button type="button" onClick={start} className="mt-5 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-[var(--trust-strong)] hover:underline"><LumiFace mood="hello" size={30} />New here? See how it works in 20 seconds</button>;
  const pad = 8;
  // Drawn directly under <body>, so the page's own layers cannot cover it.
  return createPortal(
    <div className="fixed inset-0 z-[70] text-left">
      <div aria-hidden="true" className="absolute inset-0" onClick={() => end(false)} />
      {box ? <div aria-hidden="true" className="pointer-events-none absolute rounded-2xl shadow-[0_0_0_9999px_rgba(20,33,61,0.62)] ring-4 ring-[#ffcb3d] transition-all duration-300" style={{ left: box.left - pad, top: box.top - pad, width: box.width + pad * 2, height: box.height + pad * 2 }} /> : <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-[rgba(20,33,61,0.62)]" />}
      <div ref={card} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="tour-t" aria-describedby="tour-d" className="absolute inset-x-4 mx-auto flex max-h-[calc(100dvh-16px)] max-w-md overflow-y-auto items-start gap-4 rounded-2xl bg-white p-5 text-[var(--ink)] shadow-2xl outline-none" style={{ top }}>
        <LumiFace key={at} mood={step.mood} size={72} body />
        <div className="min-w-0 flex-1"><p className="text-sm text-[var(--muted)]">{at + 1} of {STEPS.length}</p><h2 id="tour-t" className="font-display text-lg font-bold">{step.title}</h2><p id="tour-d" className="mt-1">{step.text}</p>
          <div className="mt-4 flex items-center gap-3"><button type="button" onClick={next} className="press rounded-lg bg-[var(--trust)] px-4 py-2 text-sm font-semibold text-white">{at === STEPS.length - 1 ? "Start" : "Next"}</button><button type="button" onClick={() => end(false)} className="px-2 py-2 text-sm font-medium text-[var(--muted)] hover:text-[var(--ink)]">Skip</button></div></div>
      </div>
    </div>,
    document.body,
  );
}
