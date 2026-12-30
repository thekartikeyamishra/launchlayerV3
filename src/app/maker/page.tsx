// File: src/app/maker/page.tsx
// Purpose: Makers claim, verify and correct their listings.
import type { Metadata } from "next";
import { ApiGate } from "@/components/studio/client";
import MakerPanel from "@/components/MakerPanel";
import { EDITORIAL_TOOLS } from "@/lib/tools-data";
import { getAllTools } from "@/lib/directory";
import { isLocalStudio } from "@/lib/server/store";

export const metadata: Metadata = { title: "Manage your listing", description: "Prove you make a listed product and correct its details for free.", alternates: { canonical: "/maker" }, robots: { index: false, follow: true } };
export const revalidate = 600;

export default async function MakerPage() {
  const tools = (await getAllTools().catch(() => EDITORIAL_TOOLS)).map((t) => ({ slug: t.slug, name: t.name })).sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="font-display text-3xl font-bold tracking-tight">Manage your listing</h1>
      <p className="mt-3 max-w-xl text-[var(--muted)]">Make one of these products? Prove it once, then correct your details whenever they change. It is free, an editor checks every change, and it does not affect ranking.</p>
      <div className="mt-8"><ApiGate need="member" local={isLocalStudio()}><MakerPanel tools={tools} /></ApiGate></div>
    </div>
  );
}
