// File: src/app/pricing/page.tsx
// Purpose: What is free, what is paid, and an honest answer to each reason not to pay.

import type { Metadata } from "next";
import Link from "next/link";
import PlusOffer from "@/components/PlusOffer";
import PriceTable from "@/components/PriceTable";

export const metadata: Metadata = { title: "Pricing: free to use, Plus for a year", description: "Searching, saving and asking are free. Plus tracks your AI subscriptions and reminds you before each renewal. One payment for a year, no auto-renewal.", alternates: { canonical: "/pricing" } };

const DOUBTS: Array<[string, string]> = [
  ["Is it worth the money?", "Run the free check-up first. If it does not find at least the price of Plus in overlaps or renewals you would drop, do not buy it."],
  ["Will it do what I need?", "Plus does five things, all listed above. It does not cancel subscriptions for you or connect to your bank."],
  ["Do I need to install anything?", "No. It works in any browser, on any phone or computer. The reminders go into the calendar you already use."],
  ["How long does it take?", "About two minutes to add your tools, and one tap to add the reminders."],
  ["Will anyone see what I pay for?", "No. Prices stay private to you. If you share your stack, only the tool names are shown."],
  ["What if I regret it, or forget about it?", "Ask within 7 days and you get all of it back, no reason needed. After a year it simply ends. There is nothing to cancel."],
];

export default function PricingPage() {
  const link = "font-medium text-[var(--trust-strong)] underline underline-offset-2";
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-5xl">Find the right AI for free. Pay less for the rest.</h1>
      <p className="mt-4 max-w-2xl text-lg text-[var(--muted)]">Search, guides, reviews, saving, Lumi and the check-up cost nothing. Plus is for people with several AI subscriptions to keep an eye on.</p>
      <PlusOffer />
      <section className="mt-14" aria-labelledby="doubts"><h2 id="doubts" className="font-display text-2xl font-bold">Fair questions before you pay</h2><dl className="mt-5 grid gap-x-10 gap-y-7 sm:grid-cols-2">{DOUBTS.map(([q, a]) => <div key={q}><dt className="font-semibold">{q}</dt><dd className="mt-1 text-[var(--muted)]">{a}</dd></div>)}</dl></section>
      <section id="makers" className="mt-20 scroll-mt-24 border-t-2 border-[var(--ink)] pt-10"><h2 className="font-display text-3xl font-bold tracking-tight">For people who make AI tools</h2><p className="mt-3 max-w-2xl text-[var(--muted)]">Being listed and correcting your listing are free. Pay only if you want to see more about who is looking. Maker Pro includes everything in Plus.</p><PriceTable /></section>
      <section className="mt-14 max-w-2xl"><h2 className="font-display text-2xl font-bold">What money does not buy</h2><p className="mt-3">A higher rank, better reviews, or the removal of an honest one. Paid placements are labelled “Sponsored” and kept out of search results. See the <Link href="/editorial-policy" className={link}>editorial policy</Link>.</p><p className="mt-4 text-sm text-[var(--muted)]">Maker Pro renews monthly or yearly until you cancel it in Billing. Read the <Link href="/legal/refund" className="underline underline-offset-2">refund policy</Link> and <Link href="/legal/terms" className="underline underline-offset-2">terms</Link>.</p></section>
    </div>
  );
}
