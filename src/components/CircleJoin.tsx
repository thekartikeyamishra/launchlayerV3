// File: src/components/CircleJoin.tsx
// Purpose: Join a city Circle — in-person, monthly AI clinics. Validates real demand per city
// before anyone organises an event. Membership is private; only counts are public.

"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { fetchMyCircle, joinCircle } from "@/lib/community-client";
import { CIRCLE_CITIES, CIRCLE_ROLES } from "@/lib/stacks";
import { logEvent } from "@/lib/analytics";
import { Button, Field, LinkButton, Select, TextInput } from "./ui";

export default function CircleJoin() {
  const { user, loading } = useAuth();
  const [mine, setMine] = useState<{ city: string; role: string } | null | undefined>(undefined);
  const [city, setCity] = useState("");
  const [other, setOther] = useState("");
  const [role, setRole] = useState("learner");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!user) return setMine(null);
    void fetchMyCircle(user.uid).then((m) => {
      setMine(m);
      if (m) {
        setRole(m.role);
        if ((CIRCLE_CITIES as readonly string[]).includes(m.city)) setCity(m.city);
        else { setCity("other"); setOther(m.city); }
      }
    }).catch(() => setMine(null));
  }, [user]);

  if (loading || mine === undefined) return null;
  if (!user) {
    return (
      <div className="rounded-2xl border border-[var(--line)] bg-white p-5 text-sm">
        <p className="font-semibold">Join your city&apos;s Circle</p>
        <p className="mt-1 text-[var(--muted)]">Free account needed so we can tell you when your city&apos;s first meetup is scheduled.</p>
        <div className="mt-3"><LinkButton href="/sign-in?next=/community">Sign in to join</LinkButton></div>
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const chosen = (city === "other" ? other : city).trim();
    if (chosen.length < 2) return setError("Choose your city.");
    setBusy(true);
    setError("");
    try {
      await joinCircle(user.uid, chosen.slice(0, 60), role);
      logEvent("circle.joined.v1", { role });
      setMine({ city: chosen, role });
    } catch {
      setError("Couldn't save — check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-4 rounded-2xl border border-[var(--line)] bg-white p-5">
      {mine && (
        <p role="status" className="rounded-xl bg-[var(--trust)]/10 px-3 py-2 text-sm font-medium text-[var(--trust-strong)]">
          You&apos;re in the {mine.city} Circle. We&apos;ll email you when its first meetup is scheduled.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Your city" htmlFor="c-city">
          <Select id="c-city" value={city} onChange={(e) => setCity(e.target.value)}>
            <option value="">Choose…</option>
            {CIRCLE_CITIES.map((c) => <option key={c} value={c}>{c}</option>)}
            <option value="other">Other city…</option>
          </Select>
        </Field>
        {city === "other" && (
          <Field label="City name" htmlFor="c-other">
            <TextInput id="c-other" value={other} onChange={(e) => setOther(e.target.value)} maxLength={60} />
          </Field>
        )}
      </div>
      <fieldset>
        <legend className="text-sm font-medium">What brings you?</legend>
        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          {CIRCLE_ROLES.map((r) => (
            <label key={r.id} className={`flex cursor-pointer items-start gap-2 rounded-xl border p-3 text-sm ${role === r.id ? "border-[var(--trust)] bg-[var(--trust)]/5" : "border-[var(--line)]"}`}>
              <input type="radio" name="c-role" value={r.id} checked={role === r.id} onChange={() => setRole(r.id)} className="mt-0.5 accent-[var(--trust)]" />
              {r.label}
            </label>
          ))}
        </div>
      </fieldset>
      {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
      <Button type="submit" disabled={busy}>{busy ? "Saving…" : mine ? "Update my Circle" : "Join the Circle"}</Button>
      <p className="text-xs text-[var(--muted)]">Free. We only show how many people joined each city — never who.</p>
    </form>
  );
}
