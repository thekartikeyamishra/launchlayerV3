"use client";
// File: src/components/ops/Listings.tsx
// Purpose: Find, add, edit, hide and restore listings.
import { useMemo, useState } from "react";
import { slugify } from "@/lib/content/text";
import { PRICING_LABELS, TOOL_CATEGORIES, type PricingModel, type Tool } from "@/lib/directory-types";
import { Button, Field, TextArea, TextInput } from "../ui";
import { NoticeBar, panel, useAction } from "../studio/client";
import { useArea } from "./Ops";

interface Data { listings: Tool[]; hidden: Array<{ slug: string; name: string; reason: string }> }
const BLANK = { slug: "", name: "", url: "https://", maker: "", tagline: "", description: "", category: "writing", tasks: [], pricing: "freemium", api: false, openSource: false, platforms: ["Web"], pros: [], cons: [], bestFor: "" } as unknown as Tool;

export default function Listings() {
  const { data, load, wait, call } = useArea<Data>("listings");
  const { busy, notice, run } = useAction();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [edit, setEdit] = useState<Tool | "new" | null>(null);
  const [show, setShow] = useState(25);
  const found = useMemo(() => (data?.listings ?? []).filter((t) => (!cat || t.category === cat) && `${t.name} ${t.maker} ${t.slug}`.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => a.reviewedAt.localeCompare(b.reviewedAt)), [data, q, cat]);
  if (!data) return wait;
  if (edit) return <Form t={edit === "new" ? BLANK : edit} create={edit === "new"} close={() => setEdit(null)} save={async (listing) => { const ok = await run("save", async () => { await call("/api/ops/listing", { action: "save", create: edit === "new", listing }); await load(); return `Saved ${String(listing.name)}.`; }); if (ok) setEdit(null); }} busy={busy} notice={notice} />;
  const hide = (slug: string, name: string, hidden: boolean) => { const reason = hidden ? window.prompt(`Hide ${name}? It will leave the site and the sitemap. Give a reason:`) : ""; if (reason === null) return; void run(slug, async () => { await call("/api/ops/listing", { action: "hide", slug, hidden, reason }); await load(); return hidden ? `${name} is hidden.` : `${name} is back.`; }); };
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-2"><div className="min-w-52 flex-1"><TextInput type="search" aria-label="Find a listing" placeholder="Find a listing" value={q} onChange={(e) => { setQ(e.target.value); setShow(25); }} /></div><select aria-label="Category" value={cat} onChange={(e) => setCat(e.target.value)} className="rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm"><option value="">All categories</option>{TOOL_CATEGORIES.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select><Button onClick={() => setEdit("new")}>Add a listing</Button></div>
      <NoticeBar notice={notice} />
      <p className="text-sm text-[var(--muted)]">{found.length} listings, the ones checked longest ago first. New submissions are in <a href="/admin" className="underline">Admin</a>, and makers&apos; corrections are in <a href="/studio?section=listings" className="underline">Studio</a>.</p>
      <ul className={`${panel} divide-y divide-[var(--line)] text-sm`}>{found.slice(0, show).map((t) => <li key={t.slug} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"><span className="min-w-0"><a href={`/tools/${t.slug}`} target="_blank" rel="noopener" className="font-medium hover:underline">{t.name}</a><span className="block text-[var(--muted)]">{TOOL_CATEGORIES.find((c) => c.slug === t.category)?.name}, checked {t.reviewedAt}{t.makerVerified ? ", maker verified" : ""}</span></span><span className="flex gap-2"><Button variant="secondary" onClick={() => setEdit(t)}>Edit</Button><Button variant="danger" disabled={Boolean(busy)} onClick={() => hide(t.slug, t.name, true)}>Hide</Button></span></li>)}</ul>
      {found.length > show && <Button variant="secondary" onClick={() => setShow(show + 50)}>Show more</Button>}
      {data.hidden.length > 0 && <section><h2 className="font-display text-lg font-bold">Hidden</h2><ul className={`${panel} mt-3 divide-y divide-[var(--line)] text-sm`}>{data.hidden.map((t) => <li key={t.slug} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"><span><span className="font-medium">{t.name}</span><span className="block text-[var(--muted)]">{t.reason}</span></span><Button variant="secondary" disabled={Boolean(busy)} onClick={() => hide(t.slug, t.name, false)}>Restore</Button></li>)}</ul></section>}
    </div>
  );
}

function Form({ t, create, close, save, busy, notice }: { t: Tool; create: boolean; close: () => void; save: (l: Record<string, unknown>) => Promise<void>; busy: string; notice: React.ComponentProps<typeof NoticeBar>["notice"] }) {
  const [f, setF] = useState({ ...t, platforms: t.platforms.join(", "), pros: t.pros.join("\n"), cons: t.cons.join("\n"), tasks: t.tasks.join(", ") });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const lines = (s: string, by: RegExp) => s.split(by).map((x) => x.trim()).filter(Boolean);
  const box = "w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm";
  return (
    <form className="max-w-2xl space-y-4" onSubmit={(e) => { e.preventDefault(); void save({ slug: f.slug, name: f.name, url: f.url, maker: f.maker, tagline: f.tagline, description: f.description, category: f.category, pricing: f.pricing, api: f.api, openSource: f.openSource, bestFor: f.bestFor, platforms: lines(f.platforms, /,/), tasks: lines(f.tasks, /,/), pros: lines(f.pros, /\n/), cons: lines(f.cons, /\n/) }); }}>
      <h2 className="font-display text-lg font-bold">{create ? "Add a listing" : `Edit ${t.name}`}</h2><NoticeBar notice={notice} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" htmlFor="l-name"><TextInput id="l-name" required minLength={2} maxLength={60} value={f.name} onChange={(e) => { set("name", e.target.value); if (create) set("slug", slugify(e.target.value)); }} /></Field>
        <Field label="Web address" htmlFor="l-slug" hint={`/tools/${f.slug}`}><TextInput id="l-slug" required disabled={!create} value={f.slug} onChange={(e) => set("slug", e.target.value)} /></Field>
        <Field label="Official site" htmlFor="l-url"><TextInput id="l-url" type="url" required value={f.url} onChange={(e) => set("url", e.target.value)} /></Field>
        <Field label="Maker" htmlFor="l-maker"><TextInput id="l-maker" maxLength={80} value={f.maker} onChange={(e) => set("maker", e.target.value)} /></Field>
        <Field label="Category" htmlFor="l-cat"><select id="l-cat" className={box} value={f.category} onChange={(e) => set("category", e.target.value as Tool["category"])}>{TOOL_CATEGORIES.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}</select></Field>
        <Field label="Pricing" htmlFor="l-price"><select id="l-price" className={box} value={f.pricing} onChange={(e) => set("pricing", e.target.value as PricingModel)}>{(Object.keys(PRICING_LABELS) as PricingModel[]).map((p) => <option key={p} value={p}>{PRICING_LABELS[p]}</option>)}</select></Field>
      </div>
      <Field label="One-line summary" htmlFor="l-tag"><TextInput id="l-tag" required minLength={10} maxLength={120} value={f.tagline} onChange={(e) => set("tagline", e.target.value)} /></Field>
      <Field label="Description" htmlFor="l-desc" hint={`${f.description.length} characters, at least 60. Write it yourself: copied text hurts search and ad approval.`}><TextArea id="l-desc" required minLength={60} maxLength={1200} rows={5} value={f.description} onChange={(e) => set("description", e.target.value)} /></Field>
      <Field label="Best for" htmlFor="l-best"><TextInput id="l-best" maxLength={200} value={f.bestFor} onChange={(e) => set("bestFor", e.target.value)} /></Field>
      <div className="grid gap-4 sm:grid-cols-2"><Field label="Strengths" htmlFor="l-pros" hint="One per line"><TextArea id="l-pros" value={f.pros} onChange={(e) => set("pros", e.target.value)} /></Field><Field label="Limits" htmlFor="l-cons" hint="One per line"><TextArea id="l-cons" value={f.cons} onChange={(e) => set("cons", e.target.value)} /></Field><Field label="Platforms" htmlFor="l-plat" hint="Separated by commas"><TextInput id="l-plat" value={f.platforms} onChange={(e) => set("platforms", e.target.value)} /></Field><Field label="Task guides" htmlFor="l-tasks" hint="For example create-videos, write-code"><TextInput id="l-tasks" value={f.tasks} onChange={(e) => set("tasks", e.target.value)} /></Field></div>
      <div className="flex gap-6 text-sm"><label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-[var(--trust)]" checked={f.api} onChange={(e) => set("api", e.target.checked)} />Has an API</label><label className="flex items-center gap-2"><input type="checkbox" className="h-4 w-4 accent-[var(--trust)]" checked={f.openSource} onChange={(e) => set("openSource", e.target.checked)} />Open source or weights</label></div>
      <div className="flex gap-2"><Button type="submit" disabled={Boolean(busy)}>{busy ? "Saving…" : "Save and mark as checked today"}</Button><Button type="button" variant="ghost" onClick={close}>Cancel</Button></div>
    </form>
  );
}
