// File: src/app/my-stack/page.tsx
// Purpose: The page a shared stack link opens. Shows the tools, never prices or a name.
import type { Metadata } from "next";
import Link from "next/link";
import LumiFace from "@/components/LumiFace";
import ToolCard from "@/components/ToolCard";
import { sharedTools } from "@/lib/shared-stack";
import { SITE_URL } from "@/lib/site";

interface Props { searchParams: Promise<Record<string, string | string[] | undefined>> }
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const tools = await sharedTools((await searchParams).t);
  const names = tools.map((t) => t.name);
  const title = tools.length ? `An AI stack of ${tools.length}: ${names.slice(0, 3).join(", ")}` : "Shared AI stack";
  const description = "See the AI tools someone uses, then check your own for overlaps. Free, no account.";
  const image = { url: `${SITE_URL}/api/og/stack?t=${tools.map((t) => t.slug).join(",")}`, width: 1200, height: 630, alt: title };
  // Every combination is a different address, so these stay out of search.
  return { title: { absolute: title }, description, robots: { index: false, follow: true }, alternates: { canonical: "/my-stack" }, openGraph: { title, description, images: [image], type: "website", url: `${SITE_URL}/my-stack` }, twitter: { card: "summary_large_image", title, description, images: [image.url] } };
}
export default async function MyStackPage({ searchParams }: Props) {
  const tools = await sharedTools((await searchParams).t);
  const cta = "press inline-block rounded-lg bg-[var(--trust)] px-5 py-3 font-semibold text-white hover:bg-[var(--trust-strong)]";
  if (!tools.length) return <div className="mx-auto max-w-xl py-10 text-center"><div className="flex justify-center"><LumiFace mood="sad" size={110} body /></div><h1 className="font-display mt-4 text-2xl font-bold">This link has no tools in it</h1><p className="mt-2 text-[var(--muted)]">It may have been cut short. You can still make your own.</p><Link href="/checkup" className={`${cta} mt-6`}>Check my AI tools</Link></div>;
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">Someone&apos;s AI stack</h1>
      <p className="mt-2 text-[var(--muted)]">{tools.length} tools, shared with you. Prices are never shared.</p>
      <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{tools.map((t) => <ToolCard key={t.slug} tool={t} />)}</div>
      <div className="mt-10 flex flex-wrap items-center gap-6 rounded-3xl bg-gradient-to-r from-[#ffdc73] to-[#ffc247] p-6"><LumiFace mood="pointing" size={96} body /><div className="min-w-52 flex-1"><h2 className="font-display text-xl font-bold">Do yours overlap?</h2><p className="mt-1">Add your tools and see what you could stop paying for. No account needed.</p></div><Link href="/checkup" className={cta}>Check my AI tools</Link></div>
    </div>
  );
}
