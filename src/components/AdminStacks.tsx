// File: src/components/AdminStacks.tsx
// Purpose: Moderate community Stacks. Approve only specific, first-hand workflows — generic or
// promotional stacks would make the community (and the site) low-value.

"use client";

import { useCallback, useEffect, useState } from "react";
import { fetchPendingStacks, setStackStatus, type PendingStack } from "@/lib/community-client";
import { Button, EmptyState, ErrorNote, Skeleton } from "./ui";

export default function AdminStacks() {
  const [items, setItems] = useState<PendingStack[] | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await fetchPendingStacks());
    } catch {
      setError("Stacks couldn't load. Deploy the latest Firestore rules and indexes.");
      setItems([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const act = async (id: string, status: "approved" | "rejected") => {
    setBusy(id);
    try {
      await setStackStatus(id, status);
      setItems((l) => (l ?? []).filter((s) => s.id !== id));
    } catch {
      setError("Action failed — check your role.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <section aria-labelledby="stacks-heading">
      <h2 id="stacks-heading" className="font-display text-lg font-bold">Community stacks {items && <span className="tabular-nums text-[var(--muted)]">({items.length})</span>}</h2>
      <p className="mt-1 text-sm text-[var(--muted)]">Approve if it is first-hand, specific (real steps, real result) and not an ad. Reject generic “top 10 tools” lists and undisclosed self-promotion. Approved stacks go live within ~10 minutes.</p>
      {error && <div className="mt-3"><ErrorNote message={error} /></div>}
      <div className="mt-4 space-y-3">
        {items === null ? <Skeleton className="h-32" /> : items.length === 0 ? (
          <EmptyState title="Nothing to review" body="New stacks will appear here." />
        ) : items.map((s) => (
          <article key={s.id} className="rounded-xl border border-[var(--line)] bg-white p-4">
            <p className="font-display font-semibold">{s.title}</p>
            <p className="text-xs text-[var(--muted)]">{s.authorName} · {s.role}{s.city ? ` · ${s.city}` : ""} · tools: {s.tools.join(", ")} · {s.hoursSaved} h/wk</p>
            <p className="mt-2 whitespace-pre-line text-sm">{s.steps}</p>
            <p className="mt-2 text-sm"><strong>Result:</strong> {s.outcome}</p>
            <div className="mt-3 flex gap-2">
              <Button disabled={busy === s.id} onClick={() => void act(s.id, "approved")}>Approve</Button>
              <Button variant="danger" disabled={busy === s.id} onClick={() => void act(s.id, "rejected")}>Reject</Button>
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
