// File: src/components/AdminSubmissions.tsx
// Purpose: Admin moderation for free tool submissions — approve (publishes to /tools) or reject.

"use client";

import { useCallback, useEffect, useState } from "react";
import { api, say } from "@/lib/community-client";
import { fetchPendingSubmissions } from "@/lib/db";
import { TASKS } from "@/lib/tasks-data";
import type { ToolSubmission } from "@/lib/types";
import { Button, EmptyState, ErrorNote, Skeleton } from "./ui";

export default function AdminSubmissions() {
  const [items, setItems] = useState<ToolSubmission[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await fetchPendingSubmissions());
    } catch {
      setError("Submissions couldn't load. Deploy the latest Firestore rules and indexes.");
      setItems([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (id: string, fn: () => Promise<unknown>) => {
    setBusy(id);
    setError("");
    try {
      await fn();
      setItems((list) => (list ?? []).filter((s) => s.id !== id));
    } catch (e) {
      setError(say(e, "That action failed. Check your connection and try again."));
    } finally {
      setBusy(null);
    }
  };

  return (
    <section aria-labelledby="subs-heading">
      <h2 id="subs-heading" className="font-display text-lg font-bold">Tool submissions {items && <span className="text-[var(--muted)] tabular-nums">({items.length})</span>}</h2>
      <p className="mt-1 text-sm text-[var(--muted)]">Open the site before approving: it must be live, do what it claims, and follow the Acceptable Use Policy. Approved tools are live at once, and the maker is told either way.</p>
      {error && <div className="mt-3"><ErrorNote message={error} /></div>}
      <div className="mt-4 space-y-3">
        {items === null ? (
          <Skeleton className="h-28" />
        ) : items.length === 0 ? (
          <EmptyState title="No pending submissions" body="New free submissions will appear here." />
        ) : (
          items.map((s) => (
            <article key={s.id} className="rounded-xl border border-[var(--line)] bg-white p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-display font-semibold">{s.name} <span className="text-xs font-normal text-[var(--muted)]">· {s.category} · {s.pricing}{s.isMaker ? " · submitted by maker" : ""}</span></p>
                <a href={s.url} target="_blank" rel="noopener noreferrer nofollow" className="text-sm text-[var(--trust-strong)] hover:underline">{s.url}</a>
              </div>
              <p className="mt-1 text-sm font-medium">{s.tagline}</p>
              <p className="mt-1 whitespace-pre-line text-sm text-[var(--muted)]">{s.description}</p>
              <p className="mt-2 text-sm">Jobs: {s.tasks.length ? s.tasks.map((t) => TASKS.find((x) => x.slug === t)?.title ?? t).join(", ") : "none chosen (older form). Add them in Operations, or it will not appear in guides."}{s.usesAi ? "" : " · does not use AI"}</p>
              <p className="mt-2 text-xs text-[var(--muted)]">By {s.submitterName} ({s.submitterId})</p>
              <div className="mt-3 flex gap-2">
                <Button disabled={busy === s.id} onClick={() => void act(s.id, () => api("/api/submissions", { id: s.id, approve: true }))}>Approve & publish</Button>
                <Button variant="danger" disabled={busy === s.id} onClick={() => { const note = window.prompt(`Why is ${s.name} not going live? The maker will read this.`); if (note) void act(s.id, () => api("/api/submissions", { id: s.id, approve: false, note })); }}>Send back</Button>
              </div>
            </article>
          ))
        )}
      </div>
    </section>
  );
}
