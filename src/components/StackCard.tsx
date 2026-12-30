// File: src/components/StackCard.tsx
// Purpose: Summary card for a community Stack. Server-renderable.

import Link from "next/link";
import type { Stack } from "@/lib/stacks";
import ToolLogo from "./ToolLogo";

export default function StackCard({ stack, names }: { stack: Stack; names: Map<string, string> }) {
  return (
    <article className="card-lift group relative flex h-full flex-col rounded-2xl border border-[var(--line)] bg-white p-5 hover:border-[var(--trust)]/50">
      <p className="text-xs font-medium text-[var(--muted)]">
        {stack.role}{stack.city ? ` · ${stack.city}` : ""}
      </p>
      <h3 className="mt-1.5 font-display font-semibold leading-snug">
        <Link href={`/stacks/${stack.id}`} className="after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none group-hover:text-[var(--trust-strong)]">
          {stack.title}
        </Link>
      </h3>
      <p className="mt-2 line-clamp-2 flex-1 text-sm text-[var(--ink)]">
        <span className="font-medium text-[var(--trust-strong)]">Result:</span> {stack.outcome}
      </p>
      <div className="mt-3 flex items-center justify-between gap-2">
        <div className="flex -space-x-2" aria-label={`Uses ${stack.tools.map((t) => names.get(t) ?? t).join(", ")}`}>
          {stack.tools.slice(0, 5).map((t) => (
            <span key={t} className="rounded-xl ring-2 ring-white"><ToolLogo name={names.get(t) ?? t} size={28} /></span>
          ))}
        </div>
        <span className="text-xs text-[var(--muted)] tabular-nums">
          {stack.hoursSaved > 0 ? `~${stack.hoursSaved} h/week saved · ` : ""}{stack.helpfulCount} found helpful
        </span>
      </div>
    </article>
  );
}
