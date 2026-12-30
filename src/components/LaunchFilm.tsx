"use client";
// File: src/components/LaunchFilm.tsx
// Purpose: The films on the home page and /submit. When one ends, it offers the one next step. Until someone presses play the page holds one small,
// lazy picture: no video element, no player, no video bytes. Without JavaScript it is a link to /watch.
import { useEffect, useRef, useState } from "react";
import { logEvent } from "@/lib/analytics";
import { FILMS, MADE_FILM, type Film } from "@/lib/film";

const TABS: Record<Film["id"], string> = { made: "I made something", find: "I need a tool" };

/** `only`: show one film with no choice. `next`: where the button goes, when the page itself is the next step. */
export default function LaunchFilm({ only, next }: { only?: Film["id"]; next?: string }) {
  const [film, setFilm] = useState<Film>(FILMS.find((f) => f.id === only) ?? MADE_FILM);
  const [on, setOn] = useState(false);
  const [ended, setEnded] = useState(false);
  const [failed, setFailed] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (!on) return;
    video.current?.focus();
    // Some browsers refuse sound even after a tap. The controls are there, so nothing else is needed.
    void video.current?.play().catch(() => undefined);
  }, [on]);

  const pick = (f: Film) => { setFilm(f); setOn(false); setEnded(false); setFailed(false); };
  const again = () => { setEnded(false); void video.current?.play().catch(() => undefined); video.current?.focus(); };

  return (
    <section aria-labelledby="film-heading">
      {!only && (
        <div role="group" aria-label="Choose a film" className="mb-4 flex gap-2">
          {FILMS.map((f) => <button key={f.id} type="button" aria-pressed={f.id === film.id} onClick={() => pick(f)} className={`press min-h-11 rounded-full border px-4 text-sm font-semibold ${f.id === film.id ? "border-[var(--ink)] bg-[var(--ink)] text-white" : "border-[var(--line)] bg-white hover:border-[var(--trust)]"}`}>{TABS[f.id]}</button>)}
        </div>
      )}
      <div className="mb-5 flex flex-wrap items-end justify-between gap-x-4 gap-y-1">
        <h2 id="film-heading" className="font-display text-2xl font-bold">{film.heading}</h2>
        <p className="flex flex-wrap gap-x-5 text-sm font-medium text-[var(--trust-strong)]"><a href={next ?? film.cta.href} className="inline-flex min-h-6 items-center font-semibold underline underline-offset-4">{film.cta.label}</a><a href={film.page} className="inline-flex min-h-6 items-center hover:underline">Read the words instead</a></p>
      </div>
      <div className="relative aspect-video overflow-hidden rounded-3xl bg-[#ffc247]">
        {on ? (
          <video key={film.id} ref={video} controls playsInline preload="auto" poster={film.still} width={film.width} height={film.height} aria-label={film.title} className="absolute inset-0 h-full w-full bg-black"
            onPlay={() => setEnded(false)} onEnded={() => { setEnded(true); if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined); logEvent("film.finished.v1"); }} onError={(e) => { if (e.currentTarget.error || e.currentTarget.networkState === 3) setFailed(true); }}>
            <source src={film.small} type={film.smallType} />
            <source src={film.mp4} type="video/mp4" onError={() => setFailed(true)} />
            <track kind="captions" src={film.captions} srcLang="en" label="English" />
          </video>
        ) : (
          <a href={film.page} onClick={(e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return; e.preventDefault(); setOn(true); logEvent("film.played.v1"); }} className="group absolute inset-0 block outline-none focus-visible:ring-4 focus-visible:ring-inset focus-visible:ring-[var(--ink)]">
            {/* Ready-made sizes: next/image would add its own script to the page for one picture. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={film.still} srcSet={film.stillSet} sizes="(max-width: 1152px) 100vw, 1104px" width={film.width} height={film.height} loading="lazy" decoding="async" alt="" className="absolute inset-0 h-full w-full object-cover" />
            <span className="absolute inset-x-0 bottom-3 mx-auto flex min-h-12 w-fit items-center gap-3 rounded-full bg-[var(--ink)] py-2 pl-2 pr-5 font-semibold text-white transition-transform group-hover:scale-105 motion-reduce:transition-none sm:bottom-10 sm:min-h-14">
              <span className="grid size-9 place-items-center rounded-full bg-[#ffc247] text-[var(--ink)]"><svg width="16" height="18" viewBox="0 0 16 18" fill="currentColor" aria-hidden="true"><path d="M1 1.8v14.4a1 1 0 0 0 1.5.9l12.4-7.2a1 1 0 0 0 0-1.8L2.5.9A1 1 0 0 0 1 1.8z" /></svg></span>
              Play the film <span className="font-normal tabular-nums text-white/75">{film.seconds} s</span>
            </span>
          </a>
        )}
        {ended && !failed && (
          <div className="anim-rise absolute inset-0 grid place-content-center justify-items-center gap-3 bg-[#ffc247] p-4 text-center text-[var(--ink)]">
            <a href={next ?? film.cta.href} onClick={() => logEvent("film.cta_clicked.v1")} className="press inline-flex min-h-14 items-center rounded-2xl bg-[var(--ink)] px-8 font-display text-xl font-bold text-white sm:text-3xl">{film.cta.label}</a>
            <p className="font-medium">{film.cta.line}</p>
            <button type="button" onClick={again} className="min-h-11 text-sm font-semibold underline underline-offset-4">Watch again</button>
          </div>
        )}
        {failed && <p role="alert" className="absolute inset-x-4 top-4 rounded-xl bg-white p-3 text-sm">The film did not load. Check your connection, or <a href={film.page} className="font-semibold underline">read the words</a>.</p>}
      </div>
    </section>
  );
}
