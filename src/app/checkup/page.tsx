// File: src/app/checkup/page.tsx
// Purpose: The stack check-up: what your AI tools cost, where they overlap, and free options.
import type { Metadata } from "next";
import Link from "next/link";
import CheckUpTool from "@/components/CheckUp";
import { FREE_ITEMS, type StackTool } from "@/lib/ai-stack";
import { money, PRODUCTS } from "@/lib/billing/plans";
import { getAllTools } from "@/lib/directory";
import { TASKS } from "@/lib/directory";
import { jsonLd } from "@/lib/json-ld";
import { SITE_URL } from "@/lib/site";

export const revalidate = 3600;
export const metadata: Metadata = { title: "AI subscription check-up: find overlaps", description: "Add the AI tools you pay for and see your real monthly total, tools that do the same job, and free options. Free, no account, stays on your device.", alternates: { canonical: "/checkup" } };

export default async function CheckUpPage() {
  const tools: StackTool[] = (await getAllTools()).map(({ slug, name, category, tasks, pricing, tagline }) => ({ slug, name, category, tasks, pricing, tagline })).sort((a, b) => a.name.localeCompare(b.name));
  const ld = { "@context": "https://schema.org", "@type": "WebApplication", name: "AI subscription check-up", url: `${SITE_URL}/checkup`, applicationCategory: "FinanceApplication", operatingSystem: "Any", offers: { "@type": "Offer", price: "0", priceCurrency: "USD" } };
  const link = "font-medium text-[var(--trust-strong)] underline underline-offset-2";
  return (
    <div className="mx-auto max-w-4xl">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd(ld) }} />
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-5xl">Are you paying twice for AI?</h1>
      <p className="mt-4 max-w-2xl text-lg text-[var(--muted)]">Add the AI tools you use. See what they really cost, which ones do the same job, and what you could use free instead.</p>
      <CheckUpTool tools={tools} taskNames={Object.fromEntries(TASKS.map((t) => [t.slug, t.title]))} />
      <section className="mt-16 max-w-2xl"><h2 className="font-display text-2xl font-bold">How it works</h2>
        <p className="mt-3">You type your own prices, because plans and offers differ. We never guess them. Two tools overlap when our editors have listed them for the same jobs. That is a reason to look closer, not proof that you need only one: check that the one you keep does everything you rely on.</p>
        <p className="mt-3">Free options come from our <Link href="/tools" className={link}>reviewed listings</Link>. “Free plan” usually has limits, so try it on one real job before you cancel anything. Nobody can pay to be suggested here.</p>
        <h2 className="font-display mt-10 text-2xl font-bold">Where your list is kept</h2>
        <p className="mt-3">On this device only, unless you choose to save it to your account. Up to {FREE_ITEMS} tools are free. <Link href="/pricing" className={link}>Plus</Link> covers 50, saves them to your account, and gives you a calendar that reminds you 3 days before each renewal. It costs {money(PRODUCTS.plus_year.price.INR, "INR")} or {money(PRODUCTS.plus_year.price.USD, "USD")} for a whole year, paid once.</p>
      </section>
    </div>
  );
}
