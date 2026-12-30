// File: src/app/billing/simulate/page.tsx
// Purpose: Pretend payment page for local testing. Does not exist in production.
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ApiGate } from "@/components/studio/client";
import SimulatePanel from "@/components/SimulatePanel";
import { isLocalStudio } from "@/lib/server/store";

export const metadata: Metadata = { title: "Test payment", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";
export default async function SimulatePage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (!isLocalStudio()) notFound();
  const p = await searchParams;
  return <ApiGate need="member" local><SimulatePanel payRef={p.ref ?? ""} order={p.order ?? ""} /></ApiGate>;
}
