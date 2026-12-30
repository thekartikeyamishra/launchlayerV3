// File: src/app/billing/page.tsx
import type { Metadata } from "next";
import BillingPanel from "@/components/BillingPanel";
import { ApiGate } from "@/components/studio/client";
import { isLocalStudio } from "@/lib/server/store";

export const metadata: Metadata = { title: "Billing", alternates: { canonical: "/billing" }, robots: { index: false, follow: false } };
export default function BillingPage() {
  return <div className="mx-auto max-w-3xl"><h1 className="font-display text-3xl font-bold tracking-tight print:hidden">Billing</h1><div className="mt-6"><ApiGate need="member" local={isLocalStudio()}><BillingPanel /></ApiGate></div></div>;
}
