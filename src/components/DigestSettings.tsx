// File: src/components/DigestSettings.tsx
// Purpose: Opt in to the weekly digest and pick up to 5 topics. Off by default; needs a
// verified email. Only sends when there's something new for you.

"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { getDigestPrefs, saveDigestPrefs } from "@/lib/community-client";
import { Button } from "./ui";

export default function DigestSettings({ tasks }: { tasks: Array<{ slug: string; title: string }> }) {
  const { user } = useAuth();
  const [active, setActive] = useState(false);
  const [topics, setTopics] = useState<string[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [state, setState] = useState<"idle" | "saving" | "saved" | "error" | "verify-sent">("idle");

  useEffect(() => {
    if (!user) return;
    void getDigestPrefs(user.uid)
      .then((p) => {
        if (p) {
          setActive(p.active);
          setTopics(p.topics);
        }
      })
      .catch(() => undefined)
      .finally(() => setLoaded(true));
  }, [user]);

  if (!user || !loaded) return null;

  if (!user.emailVerified) {
    return (
      <section id="digest" className="rounded-2xl border border-[var(--line)] bg-white p-5">
        <h2 className="font-display text-lg font-bold">Weekly digest</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">Verify your email to get a short weekly email with new stacks and tools for the jobs you care about.</p>
        <Button
          variant="secondary"
          className="mt-3"
          onClick={async () => {
            try {
              const { sendEmailVerification } = await import("firebase/auth");
              await sendEmailVerification(user);
              setState("verify-sent");
            } catch {
              setState("error");
            }
          }}
        >
          {state === "verify-sent" ? "Verification email sent" : "Send verification email"}
        </Button>
      </section>
    );
  }

  const toggleTopic = (slug: string) =>
    setTopics((t) => (t.includes(slug) ? t.filter((x) => x !== slug) : t.length >= 5 ? t : [...t, slug]));

  const save = async (nextActive = active) => {
    setState("saving");
    try {
      await saveDigestPrefs(user.uid, user.email ?? "", { active: nextActive, topics });
      setActive(nextActive);
      setState("saved");
    } catch {
      setState("error");
    }
  };

  return (
    <section id="digest" className="rounded-2xl border border-[var(--line)] bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-bold">Weekly digest</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            One short email a week to {user.email}: new real-use stacks and new tools for your topics. Skipped entirely in weeks with nothing new. Unsubscribe in one click.
          </p>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
          <input type="checkbox" checked={active} onChange={(e) => void save(e.target.checked)} className="h-4 w-4 accent-[var(--trust)]" />
          {active ? "On" : "Off"}
        </label>
      </div>
      <fieldset className="mt-4">
        <legend className="text-sm font-medium">Topics <span className="text-[var(--muted)]">({topics.length}/5 — none means everything)</span></legend>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {tasks.map((t) => {
            const on = topics.includes(t.slug);
            return (
              <button
                key={t.slug}
                type="button"
                aria-pressed={on}
                onClick={() => toggleTopic(t.slug)}
                className={`press rounded-full border px-3 py-1 text-xs font-medium ${on ? "border-[var(--trust)] bg-[var(--trust)]/10 text-[var(--trust-strong)]" : "border-[var(--line)] text-[var(--muted)] hover:text-[var(--ink)]"}`}
              >
                {t.title}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="mt-4 flex items-center gap-3">
        <Button onClick={() => void save(active || topics.length > 0 ? true : active)} disabled={state === "saving"}>
          {state === "saving" ? "Saving…" : active ? "Save topics" : "Turn on with these topics"}
        </Button>
        <span className="text-xs text-[var(--muted)]" aria-live="polite">
          {state === "saved" ? "Saved." : state === "error" ? "Couldn't save — try again." : ""}
        </span>
      </div>
    </section>
  );
}
