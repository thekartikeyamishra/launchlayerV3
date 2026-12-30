"use client";
// File: src/components/PlusOffer.tsx
// Purpose: The plan for people who use AI tools. One price, one payment, no renewal.
import Link from "next/link";
import { useState } from "react";
import { FREE_ITEMS, PLUS_ITEMS } from "@/lib/ai-stack";
import { money, PRODUCTS, type Currency } from "@/lib/billing/plans";
import LumiFace from "./LumiFace";

export default function PlusOffer() {
  const [cur, setCur] = useState<Currency>("INR");
  const price = PRODUCTS.plus_year.price[cur];
  return (
    <section aria-labelledby="plus" className="mt-10 overflow-hidden rounded-3xl bg-gradient-to-br from-[#ffdc73] to-[#ffb93a]">
      <div className="grid gap-8 p-6 sm:p-10 md:grid-cols-[1fr_auto] md:items-center">
        <div><h2 id="plus" className="font-display text-2xl font-bold">Plus</h2>
          <p className="mt-2"><span className="font-display text-5xl font-bold tracking-tight">{money(price, cur)}</span> <span className="text-lg">for a whole year</span></p>
          <p className="mt-1">That is {money(Math.round(price / 12), cur)} a month. Paid once. It never renews by itself.</p>
          <ul className="mt-5 space-y-2 font-medium">{[`Track up to ${PLUS_ITEMS} AI tools (free: ${FREE_ITEMS})`, "Calendar reminders 3 days before each renewal", "Your stack saved to your account, on every device", "Spreadsheet download", "No ads while you are signed in"].map((x) => <li key={x} className="flex gap-2.5"><svg className="mt-1 shrink-0" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#0a5f4e" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m4 13 5 5L20 6" /></svg>{x}</li>)}</ul>
          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3"><Link href="/billing" className="press rounded-lg bg-[var(--ink)] px-6 py-3 font-semibold text-white hover:opacity-90">Get Plus</Link><Link href="/checkup" className="font-semibold underline underline-offset-4">Try the free check-up first</Link></div>
          <fieldset className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm"><legend className="sr-only">Where do you pay from?</legend>{([["INR", "Pay from India: UPI, card"], ["USD", "Pay from another country: PayPal"]] as const).map(([v, l]) => <label key={v} className="flex min-h-6 items-center gap-2"><input type="radio" name="plus-cur" checked={cur === v} onChange={() => setCur(v)} className="h-4 w-4 accent-[var(--ink)]" />{l}</label>)}</fieldset>
        </div>
        <div className="mx-auto"><LumiFace mood="cool" size={190} body /></div>
      </div>
    </section>
  );
}
