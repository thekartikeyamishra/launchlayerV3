// File: src/components/ToolActions.tsx
// Purpose: Tool page actions — save to your personal library (with live public save count),
// visit the official site, and report outdated info (free, self-serve corrections).

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { say } from "@/lib/community-client";
import { isToolSaved, setToolSaved } from "@/lib/db";
import { logEvent } from "@/lib/analytics";
import { count as countVisit } from "@/lib/beacon";
import { rememberOpened } from "@/lib/check-back";
import { readDeviceSaves, toggleDeviceSave } from "@/lib/device-saves";
import { markMission } from "@/lib/missions";
import { sfx } from "@/lib/sfx";

/** The job someone came for, when they arrived from a task guide. */
const fromTask = (): string => { try { return /^\/tasks\/([a-z0-9-]{1,60})$/.exec(new URL(document.referrer).pathname)?.[1] ?? ""; } catch { return ""; } };

export default function ToolActions({ slug, name, url, saves }: { slug: string; name: string; url: string; saves: number }) {
  const { user } = useAuth();
  const [saved, setSaved] = useState(false);
  const [count, setCount] = useState<number | null>(saves);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) {
      setSaved(readDeviceSaves().some((x) => x.slug === slug));
      return;
    }
    void isToolSaved(user.uid, slug).then(setSaved).catch(() => undefined);
  }, [user, slug]);

  const toggle = async () => {
    if (!user) {
      const on = toggleDeviceSave({ slug, name });
      if (on === null) { setError("This browser cannot save on the device. Sign in to save."); return; }
      setSaved(on);
      if (on) { sfx("save"); logEvent("tool.saved_on_device.v1", { slug }); }
      return;
    }
    setBusy(true);
    setError("");
    const next = !saved;
    setSaved(next); // optimistic
    setCount((c) => (c === null ? c : Math.max(0, c + (next ? 1 : -1))));
    try {
      const { on: result, count: total } = await setToolSaved(slug, next);
      setSaved(result);
      setCount(total);
      logEvent(result ? "tool.saved.v1" : "tool.unsaved.v1", { slug });
      if (result) { sfx("save"); markMission("browsed"); }
    } catch (e) {
      setSaved(!next);
      setCount((c) => (c === null ? c : Math.max(0, c + (next ? -1 : 1))));
      setError(say(e, "Couldn't update your library. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <a
        href={url}
        target="_blank"
        rel="noopener"
        onClick={() => { countVisit(slug, "click"); rememberOpened(slug, name, fromTask()); logEvent("tool.visited.v1", { slug }); }}
        className="press inline-flex items-center gap-2 rounded-xl bg-[var(--trust)] px-5 py-3 text-sm font-semibold text-white hover:bg-[var(--trust-strong)]"
      >
        Visit {name}
        <svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M7 17 17 7M9 7h8v8" /></svg>
      </a>
      <button
          onClick={() => void toggle()}
          disabled={busy}
          aria-pressed={saved}
          className={`press inline-flex items-center gap-2 rounded-xl border px-4 py-3 text-sm font-semibold transition-colors ${
            saved ? "border-[var(--trust)] bg-[var(--trust)]/10 text-[var(--trust-strong)]" : "border-[var(--line)] bg-white text-[var(--ink)] hover:border-[var(--trust)]"
          }`}
        >
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill={saved ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2"><path d="M6 3h12v18l-6-4-6 4V3Z" /></svg>
          {saved ? "Saved" : "Save"}
          {count !== null && count > 0 && <span className="tabular-nums text-[var(--muted)]">· {count}</span>}
        </button>
      {!user && saved && <p className="w-full text-sm text-[var(--muted)]">Saved on this device. <Link href="/sign-in?mode=signup&next=/saved" prefetch={false} className="font-semibold text-[var(--trust-strong)] underline underline-offset-2">Join free</Link> to keep it everywhere and add notes.</p>}
      {error && <p role="alert" className="w-full text-xs text-red-700">{error}</p>}
    </div>
  );
}
