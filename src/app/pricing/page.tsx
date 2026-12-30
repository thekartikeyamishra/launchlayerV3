// File: src/app/pricing/page.tsx
// Purpose: What is free, what is paid, and what money does not buy.

import type { Metadata } from "next";
import Link from "next/link";
import PriceTable from "@/components/PriceTable";

export const metadata: Metadata = { title: "Pricing for makers", description: "Listing, corrections and ownership checks are free. Maker Pro adds deeper insights. Sponsored placements are labelled and never change ranking.", alternates: { canonical: "/pricing" } };

export default function PricingPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-5xl">Free to be listed. Paid to learn more.</h1>
      <p className="mt-4 max-w-2xl text-lg text-[var(--muted)]">Browsing, listing your product and correcting it cost nothing, and always will. Pay only if you want to see more about who is looking.</p>
      <PriceTable />
      <section className="mt-14 max-w-2xl"><h2 className="font-display text-2xl font-bold">What money does not buy</h2><p className="mt-3">A higher rank, better reviews, or the removal of an honest one. Paid placements are labelled “Sponsored” and kept out of search results. See the <Link href="/editorial-policy" className="font-medium text-[var(--trust-strong)] underline underline-offset-2">editorial policy</Link>.</p></section>
      <section className="mt-12 max-w-2xl"><h2 className="font-display text-2xl font-bold">Before you pay</h2>
        <dl className="mt-4 space-y-5">{[["Is it for me?", "Only if you have verified that you make a listed product. See your first 7 days of figures for free, then decide."], ["Does it renew?", "Yes, monthly or yearly, until you cancel. The date and amount are always shown in Billing."], ["How do I cancel?", "One button in Billing. You keep what you paid for until the end of the period."], ["Can I get my money back?", "Duplicate or mistaken charges, always. Other cases follow our refund policy, and a person decides."]].map(([q, a]) => <div key={q}><dt className="font-semibold">{q}</dt><dd className="mt-1 text-[var(--muted)]">{a}</dd></div>)}</dl>
        <p className="mt-6 text-sm text-[var(--muted)]"><Link href="/legal/refund" className="underline underline-offset-2">Refund policy</Link> and <Link href="/legal/terms" className="underline underline-offset-2">terms</Link>.</p>
      </section>
    </div>
  );
}
