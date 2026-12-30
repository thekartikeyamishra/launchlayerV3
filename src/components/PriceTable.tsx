// File: src/components/PriceTable.tsx
// Purpose: Plan comparison with a billing-country choice. The person chooses; we do not guess.

"use client";

import Link from "next/link";
import { useState } from "react";
import { money, PRODUCTS, type Currency } from "@/lib/billing/plans";

const ROWS: Array<[string, string, string]> = [["Listing in the directory", "Yes", "Yes"], ["Corrections, checked by an editor", "Yes", "Yes"], ["Daily views and visits", "Last 7 days", "Last 90 days"], ["Spreadsheet export", "No", "Yes"], ["Questions that match your product", "No", "Yes"], ["Ads while signed in", "Yes", "None"]];

export default function PriceTable() {
  const [cur, setCur] = useState<Currency>("INR");
  const m = PRODUCTS.maker_pro_monthly.price[cur];
  const y = PRODUCTS.maker_pro_yearly.price[cur];
  const free = Math.round((1 - y / (m * 12)) * 12);
  const cta = "press inline-block rounded-lg bg-[var(--trust)] px-4 py-2 text-sm font-semibold text-white hover:bg-[var(--trust-strong)]";
  return (
    <div className="mt-10">
      <fieldset className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm"><legend className="sr-only">Where do you pay from?</legend>{([["INR", "I pay from India"], ["USD", "I pay from another country"]] as const).map(([v, l]) => <label key={v} className="flex items-center gap-2"><input type="radio" name="cur" checked={cur === v} onChange={() => setCur(v)} className="h-4 w-4 accent-[var(--trust)]" />{l}</label>)}</fieldset>
      <div className="mt-5">
        <table className="w-full text-left max-sm:text-sm">
          <thead><tr className="align-bottom"><td /><th scope="col" className="px-2 pb-4 font-normal sm:px-4"><span className="font-display block text-lg font-bold">Free</span><span className="font-display text-2xl font-bold sm:text-3xl">{money(0, cur)}</span></th><th scope="col" className="rounded-t-xl bg-white px-3 pb-4 pt-4 sm:px-4 font-normal"><span className="font-display block text-lg font-bold">Maker Pro</span><span className="font-display text-2xl font-bold sm:text-3xl">{money(m, cur)}</span> <span className="text-[var(--muted)]">a month</span><span className="block text-sm text-[var(--muted)]">or {money(y, cur)} a year{free > 0 ? `, ${free} months free` : ""}</span></th></tr></thead>
          <tbody>{ROWS.map(([k, a, b]) => <tr key={k} className="border-t border-[var(--line)]"><th scope="row" className="py-3 pr-2 font-normal sm:pr-4">{k}</th><td className="px-2 py-3 sm:px-4 text-[var(--muted)]">{a}</td><td className="bg-white px-3 py-3 sm:px-4 font-medium">{b}</td></tr>)}
            <tr className="border-t border-[var(--line)]"><td /><td className="px-2 py-5 sm:px-4"><Link href="/maker" className="font-semibold text-[var(--trust-strong)] hover:underline">Claim your listing</Link></td><td className="rounded-b-xl bg-white px-3 py-5 sm:px-4"><Link href="/billing" className={cta}>Choose Maker Pro</Link></td></tr></tbody>
        </table>
      </div>
      <p className="mt-3 text-sm text-[var(--muted)]">{cur === "INR" ? "Prices include any GST that applies. Paid through Razorpay." : "Paid in US dollars through PayPal. Your bank may add a conversion fee."}</p>
      <div className="mt-10 border-t-2 border-[var(--ink)] pt-6 sm:flex sm:items-start sm:justify-between sm:gap-10"><div className="max-w-xl"><h2 className="font-display text-2xl font-bold">Sponsored placement</h2><p className="mt-2 text-[var(--muted)]">One of three labelled spaces on the home page for 30 days. An editor checks the wording before you pay. One payment, no renewal.</p></div><p className="mt-4 shrink-0 sm:mt-0 sm:text-right"><span className="font-display block text-3xl font-bold">{money(PRODUCTS.sponsor_30d.price[cur], cur)}</span><Link href="/maker" className="mt-2 inline-block font-semibold text-[var(--trust-strong)] hover:underline">Request a placement</Link></p></div>
    </div>
  );
}
