// File: src/app/world/page.tsx
// Purpose: Lumi's town: explore kinds of AI tools by walking around. The same places are listed as
// plain links below, for people and search engines that do not use the 3D view.
import type { Metadata } from "next";
import Link from "next/link";
import World, { type TownPlace } from "@/components/world/World";
import { getAllTools, TOOL_CATEGORIES } from "@/lib/directory";

export const revalidate = 3600;
export const metadata: Metadata = { title: "Lumi's town: explore AI tools in 3D", description: "Walk through a small 3D town with Lumi. Each building is a kind of work, with AI tools we have checked inside. Make your own character.", alternates: { canonical: "/world" } };

export default async function WorldPage() {
  const all = await getAllTools();
  const places: TownPlace[] = TOOL_CATEGORIES.map((c) => { const t = all.filter((x) => x.category === c.slug); return { slug: c.slug, name: c.name, blurb: c.blurb, total: t.length, tools: t.slice(0, 3).map(({ slug, name, tagline }) => ({ slug, name, tagline })) }; }).filter((p) => p.total > 0);
  return (
    <div>
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Lumi&apos;s town</h1>
      <p className="mb-6 mt-2 max-w-2xl text-[var(--muted)]">Every building is a kind of work. Walk up to one to see the tools inside. Your character and progress stay on this device.</p>
      <World places={places} />
      <section aria-labelledby="places" className="mt-12"><h2 id="places" className="font-display text-2xl font-bold">All the places</h2>
        <ul className="mt-5 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">{places.map((p) => <li key={p.slug} className="border-t-2 border-[#ffb93a] pt-3"><Link href={`/categories/${p.slug}`} className="font-display text-lg font-bold hover:underline">{p.name}</Link><p className="mt-1 text-[var(--muted)]">{p.blurb}</p><p className="mt-2 text-sm">{p.tools.map((t, i) => <span key={t.slug}>{i > 0 && ", "}<Link href={`/tools/${t.slug}`} className="font-medium text-[var(--trust-strong)] hover:underline">{t.name}</Link></span>)}</p></li>)}</ul></section>
    </div>
  );
}
