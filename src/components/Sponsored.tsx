// File: src/components/Sponsored.tsx
// Purpose: Paid placements. Always labelled, always apart from results, always rel="sponsored".
import Link from "next/link";
import { getAllTools } from "@/lib/directory";
import { activeSponsors } from "@/lib/server/billing/service";
import { readFlags } from "@/lib/server/flags";
import { getStore, storeReady } from "@/lib/server/store";
import SponsorLink from "./SponsorLink";

export default async function Sponsored() {
  if (!storeReady()) return null;
  let items: Array<{ slug: string; name: string; url: string; blurb: string }> = [];
  try {
    const store = await getStore();
    if (!(await readFlags(store)).sponsors) return null;
    const [active, tools] = await Promise.all([activeSponsors(store), getAllTools()]);
    items = active.flatMap((s) => { const t = tools.find((x) => x.slug === s.slug); return t ? [{ slug: t.slug, name: t.name, url: t.url, blurb: s.blurb }] : []; });
  } catch (e) {
    console.error("sponsored placements unavailable", e instanceof Error ? e.message : e);
  }
  if (!items.length) return null;
  return (
    <section aria-labelledby="sponsored" className="border-y border-[var(--line)] bg-white px-5 py-5 max-sm:-mx-4">
      <div className="flex justify-between gap-4 text-sm"><h2 id="sponsored" className="font-semibold">Sponsored</h2><Link href="/editorial-policy#ads" className="text-[var(--muted)] underline underline-offset-2">Paid placement. How this works</Link></div>
      <ul className="mt-3 grid gap-x-8 gap-y-4 sm:grid-cols-3">{items.map((i) => <li key={i.slug}><SponsorLink slug={i.slug} url={i.url} name={i.name} /><p className="text-sm text-[var(--muted)]">{i.blurb}</p></li>)}</ul>
    </section>
  );
}
