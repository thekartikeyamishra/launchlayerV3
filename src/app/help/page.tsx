// File: src/app/help/page.tsx
import type { Metadata } from "next";
import Link from "next/link";
import HelpSearch from "@/components/HelpSearch";

export const metadata: Metadata = { title: "Help centre", description: "Answers about finding tools, accounts, managing your listing, payments, refunds and staying safe on LaunchLayer.", alternates: { canonical: "/help" } };

export default function HelpPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">How can we help?</h1>
      <HelpSearch />
      <p className="mt-10">Still stuck? <Link href="/support" className="font-semibold text-[var(--trust-strong)] underline underline-offset-2">Contact a person</Link>.</p>
    </div>
  );
}
