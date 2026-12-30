"use client";
// File: src/components/CheckUp.tsx
// Purpose: Build your AI stack and see the result change as you type.
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "@/context/AuthContext";
import { checkUp, emptyStack, FREE_ITEMS, monthly, PLUS_ITEMS, STACK_CURRENCIES, stackFile, type StackCurrency, type StackFile, type StackItem, type StackTool } from "@/lib/ai-stack";
import { logEvent } from "@/lib/analytics";
import { sfx } from "@/lib/sfx";
import LumiFace, { type Mood } from "./LumiFace";
import { Button, TextInput } from "./ui";

const KEY = "ll.stack.v1";
const QUICK = ["chatgpt", "claude", "gemini", "canva", "midjourney", "cursor", "elevenlabs", "grammarly"];
function read(): StackFile | null { try { const p = stackFile.safeParse(JSON.parse(localStorage.getItem(KEY) ?? "null")); return p.success ? p.data : null; } catch { return null; } }
const guessCurrency = (): StackCurrency => { const l = navigator.language; return /-IN$|^hi/.test(l) ? "INR" : /-GB$/.test(l) ? "GBP" : /^(de|fr|es|it|nl|pt-PT|fi|el)/.test(l) ? "EUR" : "USD"; };

export default function CheckUpTool({ tools, taskNames }: { tools: StackTool[]; taskNames: Record<string, string> }) {
  const { user } = useAuth();
  const [stack, setStack] = useState<StackFile>(emptyStack("USD"));
  const [ready, setReady] = useState(false);
  const [plus, setPlus] = useState(false);
  const [q, setQ] = useState("");
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const reported = useRef(false);
  const cheered = useRef(false);
  const by = useMemo(() => new Map(tools.map((t) => [t.slug, t])), [tools]);

  useEffect(() => { setStack(read() ?? emptyStack(guessCurrency())); setReady(true); }, []);
  useEffect(() => { if (ready) try { localStorage.setItem(KEY, JSON.stringify(stack)); } catch { /* the list still works until the page closes */ } }, [stack, ready]);
  useEffect(() => {
    if (!user || !ready) return;
    void import("@/lib/community-client").then(({ api }) => api<{ plus: boolean; stack: StackFile | null }>("/api/ai-stack")).then((d) => { setPlus(d.plus); setStack((s) => (s.items.length === 0 && d.stack ? d.stack : s)); }).catch(() => undefined);
  }, [user, ready]);

  const r = useMemo(() => checkUp(stack.items, tools), [stack, tools]);
  const cur = new Intl.NumberFormat(stack.currency === "INR" ? "en-IN" : "en", { style: "currency", currency: stack.currency, maximumFractionDigits: 0 });
  const m = (n: number) => cur.format(n / 100);
  const max = plus ? PLUS_ITEMS : FREE_ITEMS;
  const full = stack.items.length >= max;
  const has = (slug: string) => stack.items.some((i) => i.slug === slug);
  const patch = (slug: string, p: Partial<StackItem>) => setStack((s) => ({ ...s, items: s.items.map((i) => (i.slug === slug ? { ...i, ...p } : i)) }));
  const add = (slug: string) => { if (has(slug) || full) return; setStack((s) => ({ ...s, items: [...s.items, { slug, price: 0, every: "month", renews: null }] })); setQ(""); sfx("tap"); setTimeout(() => document.getElementById(`price-${slug}`)?.focus(), 30); };
  const found = q.trim().length > 0 ? tools.filter((t) => !has(t.slug) && t.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 6) : [];
  const saving = r.overlapYear > 0;
  const mood: Mood = stack.items.length === 0 ? "hello" : saving ? "love" : r.perMonth === 0 ? "searching" : r.swaps.length ? "pointing" : "happy";
  useEffect(() => {
    if (saving && !cheered.current) { cheered.current = true; sfx("love"); }
    if (stack.items.length >= 2 && r.perMonth > 0 && !reported.current) { reported.current = true; logEvent("checkup.finished.v1", { tools: stack.items.length, overlaps: r.overlaps.length }); }
  }, [saving, stack.items.length, r.perMonth, r.overlaps.length]);

  const act = async (fn: () => Promise<string>) => { setBusy(true); setNote(null); try { setNote({ ok: true, text: await fn() }); sfx("save"); } catch (e) { setNote({ ok: false, text: e instanceof Error ? e.message : "That did not work." }); } finally { setBusy(false); } };
  const save = (as: "ics" | "csv" | null) => act(async () => {
    if (!user) throw new Error("Sign in first, then save.");
    const { api } = await import("@/lib/community-client");
    await api("/api/ai-stack", stack);
    if (!as) return "Saved to your account.";
    const res = await fetch(`/api/ai-stack?as=${as}`, { headers: { Authorization: `Bearer ${await user.getIdToken()}` } });
    if (!res.ok) throw new Error(((await res.json()) as { error?: string }).error);
    download(await res.blob(), as === "ics" ? "ai-renewals.ics" : "ai-stack.csv");
    return as === "ics" ? "Open the file to add the reminders to your calendar." : "Downloaded.";
  });
  const share = () => act(async () => {
    const url = `${window.location.origin}/my-stack?t=${stack.items.map((i) => i.slug).join(",")}`;
    logEvent("stack.shared.v1", { tools: stack.items.length });
    if (typeof navigator.share === "function") { try { await navigator.share({ title: "My AI stack", url }); return "Shared. Your prices were not included."; } catch (e) { if (e instanceof Error && e.name === "AbortError") return "Not shared."; } }
    await navigator.clipboard.writeText(url);
    return "Link copied. It shows your tools, not your prices.";
  });
  const load = async (f: File | undefined) => act(async () => { if (!f) return ""; if (f.size > 50_000) throw new Error("That file is too large to be a stack."); let raw: unknown; try { raw = JSON.parse(await f.text()); } catch { throw new Error("That is not a stack file."); } const p = stackFile.safeParse(raw); if (!p.success) throw new Error("That is not a stack file from LaunchLayer."); setStack({ ...p.data, items: p.data.items.filter((i) => by.has(i.slug)).slice(0, max) }); return "Loaded."; });

  return (
    <div className="mt-10 grid gap-10 lg:grid-cols-[1fr_20rem] lg:items-start">
      <section aria-labelledby="mine"><div className="flex flex-wrap items-center justify-between gap-3"><h2 id="mine" className="font-display text-xl font-bold">Your AI tools</h2><label className="flex items-center gap-2 text-sm">Currency<select disabled={!ready} value={stack.currency} onChange={(e) => setStack({ ...stack, currency: e.target.value as StackCurrency })} className="rounded-lg border border-[var(--line)] bg-white px-2 py-1.5">{STACK_CURRENCIES.map((c) => <option key={c}>{c}</option>)}</select></label></div>
        {full ? <p className="mt-4 rounded-xl bg-white p-4">{plus ? `That is the limit of ${PLUS_ITEMS}.` : <>You have added {FREE_ITEMS}, the most on the free plan. <Link href="/pricing" className="font-semibold text-[var(--trust-strong)] underline underline-offset-2">Plus covers {PLUS_ITEMS}</Link>.</>}</p> : (
          <div className="relative mt-4"><TextInput type="search" aria-label="Add a tool" placeholder="Add a tool, for example Canva" value={q} disabled={!ready} autoComplete="off" onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && found[0]) { e.preventDefault(); add(found[0].slug); } }} />
            {q.trim() && <ul className="absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-xl bg-white shadow-xl">{found.map((t) => <li key={t.slug}><button type="button" onClick={() => add(t.slug)} className="flex w-full items-baseline justify-between gap-4 px-4 py-2.5 text-left hover:bg-[var(--bg)]"><span className="font-medium">{t.name}</span><span className="truncate text-sm text-[var(--muted)]">{t.tagline}</span></button></li>)}{found.length === 0 && <li className="px-4 py-3 text-sm text-[var(--muted)]">Not in our list yet. <Link href="/submit" className="underline">Suggest it</Link></li>}</ul>}
          </div>)}
        {stack.items.length === 0 ? <div className="mt-4 flex flex-wrap gap-2">{QUICK.filter((s) => by.has(s)).map((s) => <button key={s} type="button" disabled={!ready} onClick={() => add(s)} className="press min-h-10 rounded-full border border-[var(--line)] bg-white px-4 py-2 text-sm font-medium hover:border-[var(--trust)]">{by.get(s)!.name}</button>)}</div> : (
          <ul className="mt-5 divide-y divide-[var(--line)] border-y border-[var(--line)]">{stack.items.map((i) => { const t = by.get(i.slug); if (!t) return null; return (
            <li key={i.slug} className="grid grid-cols-2 items-end gap-x-3 gap-y-2 py-4 sm:grid-cols-[1fr_7rem_7.5rem_9.5rem_auto]">
              <p className="col-span-2 font-semibold sm:col-span-1 sm:self-center"><Link href={`/tools/${t.slug}`} className="hover:underline">{t.name}</Link></p>
              <label className="text-sm">You pay<TextInput id={`price-${i.slug}`} inputMode="decimal" placeholder="0" defaultValue={i.price ? String(i.price / 100) : ""} onChange={(e) => { const v = Number(e.target.value.replace(/,/g, "")); patch(i.slug, { price: Number.isFinite(v) && v >= 0 ? Math.min(100_000_000, Math.round(v * 100)) : 0 }); }} /></label>
              <label className="text-sm">Each<select value={i.every} onChange={(e) => patch(i.slug, { every: e.target.value as StackItem["every"] })} className="w-full rounded-lg border border-[var(--line)] bg-white px-2 py-2 text-sm"><option value="month">month</option><option value="year">year</option></select></label>
              <label className="text-sm">Renews on<TextInput type="date" value={i.renews ?? ""} onChange={(e) => patch(i.slug, { renews: e.target.value || null })} /></label>
              <button type="button" aria-label={`Remove ${t.name}`} onClick={() => setStack((s) => ({ ...s, items: s.items.filter((x) => x.slug !== i.slug) }))} className="press min-h-10 justify-self-end px-2 text-sm font-medium text-[var(--muted)] hover:text-red-700">Remove</button>
            </li>); })}</ul>)}
        {r.overlaps.length > 0 && <section className="mt-10" aria-labelledby="ov"><h2 id="ov" className="font-display text-xl font-bold">Doing the same job</h2><ul className="mt-3 space-y-5">{r.overlaps.map((o) => <li key={o.tools[0]!.slug} className="border-l-4 border-[#ffb93a] pl-4"><p className="font-semibold">{o.tools.map((t) => t.name).join(" and ")}</p><p className="mt-1">{o.shared.length > 0 ? `All listed for: ${o.shared.slice(0, 3).map((s) => (taskNames[s] ?? s).toLowerCase()).join(", ")}. ` : ""}Together {m(o.perMonth)} a month. Keeping only the dearest would save <strong>{m(o.extra * 12)} a year</strong>.</p></li>)}</ul></section>}
        {r.swaps.length > 0 && <section className="mt-10" aria-labelledby="sw"><h2 id="sw" className="font-display text-xl font-bold">Free options worth a try</h2><ul className="mt-3 divide-y divide-[var(--line)] border-y border-[var(--line)]">{r.swaps.map((s) => <li key={s.from.slug} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 py-3"><p>{taskNames[s.shared[0]!] ?? "Same job"}: try <Link href={`/tools/${s.to.slug}`} className="font-semibold text-[var(--trust-strong)] hover:underline">{s.to.name}</Link> <span className="text-[var(--muted)]">({s.to.pricing === "free" ? "free" : "has a free plan"})</span> instead of {s.from.name}</p><span className="tabular-nums text-[var(--muted)]">{m(s.perMonth)} a month today</span></li>)}</ul></section>}
      </section>

      <aside className="rounded-3xl bg-white p-6 lg:sticky lg:top-24" aria-label="Your result">
        <div className="flex justify-center"><LumiFace mood={mood} size={104} body /></div>
        <div aria-live="polite">{stack.items.length === 0 ? <p className="mt-4 text-center">Add two or more tools and your result appears here.</p> : <><p className="mt-4 text-[var(--muted)]">Your AI costs</p><p className="font-display text-4xl font-bold tabular-nums">{m(r.perYear)}</p><p className="text-[var(--muted)]">a year, {m(r.perMonth)} a month</p>{saving ? <p className="mt-4 rounded-xl bg-[#fff1c9] p-3"><strong className="font-display text-xl">Up to {m(r.overlapYear)} a year</strong> goes on tools that overlap.</p> : r.perMonth === 0 ? <p className="mt-4">Type what you pay to see the total.</p> : <p className="mt-4 font-medium text-[var(--trust-strong)]">No overlaps found among what you pay for.</p>}</>}</div>
        {stack.items.length > 0 && <div className="mt-5 grid gap-2"><Button disabled={busy} onClick={() => void share()}>Share my stack</Button>
          {plus ? <><Button variant="secondary" disabled={busy} onClick={() => void save("ics")}>Get renewal reminders</Button><Button variant="secondary" disabled={busy} onClick={() => void save(null)}>Save to my account</Button><Button variant="ghost" disabled={busy} onClick={() => void save("csv")}>Download a spreadsheet</Button></> : <p className="mt-2 text-sm">Never pay for a forgotten renewal: Plus reminds you 3 days before. <Link href="/pricing" className="font-semibold text-[var(--trust-strong)] underline underline-offset-2">See Plus</Link></p>}
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-[var(--muted)]"><button type="button" className="min-h-6 underline underline-offset-2" onClick={() => download(new Blob([JSON.stringify(stack, null, 2)], { type: "application/json" }), "my-ai-stack.json")}>Export file</button><label className="min-h-6 cursor-pointer underline underline-offset-2 focus-within:outline-2">Import file<input type="file" accept="application/json,.json" className="sr-only" onChange={(e) => { void load(e.target.files?.[0]); e.target.value = ""; }} /></label></p></div>}
        {note?.text && <p role="status" className={`mt-3 text-sm font-medium ${note.ok ? "text-[var(--trust-strong)]" : "text-red-700"}`}>{note.text}</p>}
        {stack.items.some((i) => monthly(i) > 0) && !user && <p className="mt-4 text-sm text-[var(--muted)]">Kept on this device only.</p>}
      </aside>
    </div>
  );
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
