// File: src/components/HelpfulButton.tsx
// Purpose: "This helped me" on a Stack — one per person, real signal for ranking stacks.

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useAuth } from "@/context/AuthContext";
import { hasMarkedHelpful, toggleStackHelpful } from "@/lib/community-client";
import { logEvent } from "@/lib/analytics";

export default function HelpfulButton({ stackId, initial, authorId }: { stackId: string; initial: number; authorId: string }) {
  const { user } = useAuth();
  const [on, setOn] = useState(false);
  const [count, setCount] = useState(initial);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user) void hasMarkedHelpful(stackId, user.uid).then(setOn).catch(() => undefined);
  }, [user, stackId]);

  if (!user) {
    return (
      <Link href={`/sign-in?next=/stacks/${stackId}`} className="press inline-flex items-center gap-2 rounded-xl border border-[var(--line)] bg-white px-4 py-2.5 text-sm font-semibold hover:border-[var(--trust)]">
        👍 This helped me <span className="tabular-nums text-[var(--muted)]">{count}</span>
      </Link>
    );
  }
  if (user.uid === authorId) {
    return <p className="text-sm text-[var(--muted)] tabular-nums">{count} people found your stack helpful.</p>;
  }

  const toggle = async () => {
    setBusy(true);
    const next = !on;
    setOn(next);
    setCount((c) => Math.max(0, c + (next ? 1 : -1)));
    try {
      const result = await toggleStackHelpful(stackId, user.uid);
      setOn(result);
      if (result) logEvent("stack.helpful.v1");
    } catch {
      setOn(!next);
      setCount((c) => Math.max(0, c + (next ? -1 : 1)));
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      onClick={() => void toggle()}
      disabled={busy}
      aria-pressed={on}
      className={`press inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-semibold ${on ? "border-[var(--trust)] bg-[var(--trust)]/10 text-[var(--trust-strong)]" : "border-[var(--line)] bg-white hover:border-[var(--trust)]"}`}
    >
      👍 {on ? "Helped you" : "This helped me"} <span className="tabular-nums text-[var(--muted)]">{count}</span>
    </button>
  );
}
