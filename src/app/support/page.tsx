// File: src/app/support/page.tsx
import type { Metadata } from "next";
import Link from "next/link";
import { ApiGate } from "@/components/studio/client";
import SupportPanel from "@/components/SupportPanel";
import { isLocalStudio } from "@/lib/server/store";
import { CONTACT_EMAIL } from "@/lib/site";

export const metadata: Metadata = { title: "Contact support", description: "Send us a request and read our replies.", alternates: { canonical: "/support" }, robots: { index: false, follow: true } };

export default function SupportPage() {
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-display text-3xl font-bold tracking-tight">Contact support</h1>
      <p className="mt-3 max-w-xl text-[var(--muted)]">A person reads every message. We usually reply within 2 to 3 working days, and payment problems come first. Quick answers are in the <Link href="/help" className="font-medium text-[var(--trust-strong)] underline underline-offset-2">help centre</Link>.</p>
      <p className="mt-2 text-[var(--muted)]">Can&apos;t sign in? Email <a href={`mailto:${CONTACT_EMAIL}`} className="font-medium text-[var(--trust-strong)] underline underline-offset-2">{CONTACT_EMAIL}</a>.</p>
      <div className="mt-8"><ApiGate need="member" local={isLocalStudio()}><SupportPanel /></ApiGate></div>
    </div>
  );
}
