// File: src/app/community/page.tsx
// Purpose: The community — Stacks (first-hand workflows), the demand board, and Circles:
// in-person AI clinics by city. Real people, real places, real outcomes — the part of
// LaunchLayer an AI can't generate.

import type { Metadata } from "next";
import Link from "next/link";
import { jsonLd } from "@/lib/json-ld";
import CircleJoin from "@/components/CircleJoin";
import { fetchApprovedStacks, fetchCircleCounts } from "@/lib/stacks-server";

export const revalidate = 600;

export const metadata: Metadata = {
  title: "Community — Stacks and city Circles",
  description: "Share how you really use AI, learn from people in your field, and join a free in-person AI Circle in your city.",
  alternates: { canonical: "/community" },
};

const FAQ = [
  ["What happens at a Circle?", "A free, small meetup (about 90 minutes). Local people and small businesses bring one real task; volunteers who already use AI help them set it up on the spot. With permission, what worked is written up as a Stack so others can copy it."],
  ["When is my city's first meetup?", "We schedule a city once enough people join and a host volunteers. We'll email members before anything is scheduled — we don't promise a date."],
  ["Does it cost anything?", "No. Circles are free. Hosts may not charge attendees or sell to them at the event; makers can demo only when clearly labelled and invited by the host."],
  ["Is my information shared?", "No. We show only how many people joined each city, never who. Your city and role are visible to you and our moderators only."],
  ["Can I host?", "Yes — choose “I'd like to host” when you join. Hosts follow a short code of conduct: free entry, no hard selling, respect for privacy, and a safe, public venue."],
];

export default async function CommunityPage() {
  const [counts, stacks] = await Promise.all([fetchCircleCounts(), fetchApprovedStacks()]);
  const members = counts.reduce((n, c) => n + c.count, 0);
  const ld = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
  };

  return (
    <div className="space-y-12">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <header className="max-w-3xl">
        <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">The people behind the tools</h1>
        <p className="mt-3 text-[15px] leading-relaxed text-[var(--muted)]">
          Any AI can list tools. What it can&apos;t do is tell you what worked for a café owner in Prayagraj, a CA in Pune or a freelancer in London — or sit next to you and set it up. That&apos;s what this community is for.
        </p>
      </header>

      <section className="grid gap-4 md:grid-cols-3">
        {[
          { t: "Stacks", d: "First-hand workflows: the exact tools someone uses for a real job, the steps, and what changed. Moderated before publishing.", href: "/stacks", cta: stacks.length ? `Read ${stacks.length} stacks` : "Share the first stack" },
          { t: "Demand board", d: "Post the AI tool you wish existed. Others vote; builders see real demand and respond.", href: "/demand", cta: "See what people want" },
          { t: "Circles", d: "Free, in-person AI clinics in your city. Bring a real task, leave with it working.", href: "#join", cta: members ? `${members} people waiting` : "Be the first in your city" },
        ].map((c) => (
          <Link key={c.t} href={c.href} className="card-lift group rounded-2xl border border-[var(--line)] bg-white p-5 hover:border-[var(--trust)]/50">
            <h2 className="font-display text-lg font-semibold group-hover:text-[var(--trust-strong)]">{c.t}</h2>
            <p className="mt-1.5 text-sm text-[var(--muted)]">{c.d}</p>
            <p className="mt-3 text-sm font-semibold text-[var(--trust-strong)]">{c.cta} →</p>
          </Link>
        ))}
      </section>

      <section id="join" className="grid gap-8 lg:grid-cols-[1fr_1.1fr]">
        <div>
          <h2 className="font-display text-2xl font-bold">Circles: AI help, in person</h2>
          <ol className="mt-4 space-y-3 text-sm">
            <li><strong>1. Join your city.</strong> It takes ten seconds and tells us where people want this.</li>
            <li><strong>2. A host steps up.</strong> When a city has enough members and a volunteer host, we schedule a free meetup and email members.</li>
            <li><strong>3. Bring one real task.</strong> Shop listings, client emails, notes, invoices — volunteers help you set up a tool that does it.</li>
            <li><strong>4. Share what worked.</strong> With your permission, it becomes a Stack others can copy.</li>
          </ol>
          <h3 className="font-display mt-8 font-semibold">People waiting, by city</h3>
          {counts.length === 0 ? (
            <p className="mt-2 text-sm text-[var(--muted)]">No one yet — your city could be first.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {counts.slice(0, 12).map((c) => (
                <li key={c.city} className="flex items-center gap-3 text-sm">
                  <span className="w-32 shrink-0 truncate">{c.city}</span>
                  <span className="h-2 rounded-full bg-[var(--trust)]" style={{ width: `${Math.max(6, (c.count / counts[0]!.count) * 100)}%` }} aria-hidden="true" />
                  <span className="tabular-nums text-[var(--muted)]">{c.count}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <CircleJoin />
      </section>

      <section aria-labelledby="faq" className="mx-auto max-w-3xl">
        <h2 id="faq" className="font-display mb-4 text-2xl font-bold">Questions</h2>
        <div className="divide-y divide-[var(--line)] rounded-2xl border border-[var(--line)] bg-white">
          {FAQ.map(([q, a]) => (
            <details key={q} className="group p-5">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                {q}<span aria-hidden="true" className="text-[var(--muted)] transition-transform group-open:rotate-45">+</span>
              </summary>
              <p className="mt-2 text-sm text-[var(--muted)]">{a}</p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
