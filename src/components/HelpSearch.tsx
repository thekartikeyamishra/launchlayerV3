// File: src/components/HelpSearch.tsx
// Purpose: Searchable help. All answers are in the page, so it works with JavaScript off too.

"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { HELP, searchHelp, type HelpItem } from "@/lib/help-data";
import { TextInput } from "./ui";

export default function HelpSearch() {
  const [q, setQ] = useState("");
  const found = useMemo(() => searchHelp(q), [q]);
  const searching = q.trim().length > 2;
  const groups = searching ? [["Best matches", found.slice(0, 6)] as [string, HelpItem[]]] : [...new Set(HELP.map((h) => h.group))].map((g) => [g, HELP.filter((h) => h.group === g)] as [string, HelpItem[]]);
  return (
    <div className="mt-8">
      <TextInput type="search" aria-label="Search help" placeholder="Search, for example “refund”" value={q} maxLength={100} onChange={(e) => setQ(e.target.value)} />
      <div className="mt-8 space-y-10" aria-live="polite">
        {groups.map(([g, list]) => (
          <section key={g} aria-label={g}>
            <h2 className="font-display text-xl font-bold">{g}</h2>
            {list.length === 0 && <p className="mt-2 text-[var(--muted)]">Nothing matches “{q}”. Try another word, or contact us below.</p>}
            <div className="mt-3 divide-y divide-[var(--line)] border-y border-[var(--line)]">
              {list.map((h) => (
                <details key={h.id} id={h.id} className="group py-3" open={searching && list[0] === h}>
                  <summary className="cursor-pointer font-medium">{h.q}</summary>
                  <p className="mt-2 max-w-2xl text-[var(--muted)]">{h.a}{h.link && <> <Link href={h.link[0]} className="font-medium text-[var(--trust-strong)] underline underline-offset-2">{h.link[1]}</Link></>}</p>
                </details>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
