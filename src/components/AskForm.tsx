// File: src/components/AskForm.tsx
// Purpose: One-field question form, with matching tools offered straight away.

"use client";

import Link from "next/link";
import { useState } from "react";
import { logEvent } from "@/lib/analytics";
import { askSchema } from "@/lib/content/types";
import { Button, Field, TextArea } from "./ui";

export default function AskForm() {
  const [question, setQuestion] = useState("");
  const [website, setWebsite] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const r = askSchema.safeParse({ question, website });
    if (!r.success) return setError(r.error.issues[0]?.message ?? "Check your question.");
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/questions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(r.data) });
      if (!res.ok) {
        const j = (await res.json().catch(() => ({}))) as { error?: string; code?: string };
        setError(j.code === "not_configured" ? "Questions are not open yet. Please try again later." : j.error ?? "That did not send. Try again.");
        return;
      }
      logEvent("question.asked.v1");
      setSent(r.data.question);
    } catch {
      setError("You seem to be offline. Your question is still here, so try again when you are connected.");
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <div role="status" className="mt-8 border-t border-[var(--line)] pt-6">
        <h2 className="font-display text-xl font-bold">Got it. It is in our research queue.</h2>
        <p className="mt-2 text-[var(--muted)]">Meanwhile, a tool we already list might help.</p>
        <p className="mt-5 flex flex-wrap items-center gap-4">
          <Link href={`/tools?q=${encodeURIComponent(sent.slice(0, 100))}`} className="press rounded-lg bg-[var(--trust)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--trust-strong)]">See matching tools</Link>
          <button type="button" onClick={() => { setSent(""); setQuestion(""); }} className="text-sm font-semibold text-[var(--trust-strong)] hover:underline">Ask another</button>
        </p>
      </div>
    );
  }
  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="mt-8 space-y-4">
      <Field label="Your question" htmlFor="ask-q" error={error} hint="For example: “Which free tool makes Hindi subtitles without a watermark?” Leave out names and contact details.">
        <TextArea id="ask-q" value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={300} rows={4} aria-invalid={Boolean(error)} />
      </Field>
      <div aria-hidden="true" className="absolute -left-[9999px] h-0 overflow-hidden"><label>Leave this empty<input tabIndex={-1} autoComplete="off" name="website" value={website} onChange={(e) => setWebsite(e.target.value)} /></label></div>
      <Button type="submit" disabled={busy}>{busy ? "Sending…" : "Send question"}</Button>
    </form>
  );
}
