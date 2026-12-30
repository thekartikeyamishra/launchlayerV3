// File: src/components/studio/Questions.tsx
// Purpose: Question inbox: what people ask, where it came from, and what is known about demand.

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { formatDay } from "@/lib/dates";
import { can } from "@/lib/roles";
import { SOURCE_LABELS, type Question, type QuestionSource } from "@/lib/content/types";
import { Button, EmptyState, Skeleton, TextArea, TextInput } from "../ui";
import { count, NoticeBar, panel, useAction, useApi } from "./client";

const LANG = { en: "English", hi: "Hindi", "hi-Latn": "Hinglish" };

export default function Questions({ goToTopics }: { goToTopics: () => void }) {
  const { call, role } = useApi();
  const { busy, notice, setNotice, run } = useAction();
  const [items, setItems] = useState<Question[] | null>(null);
  const [text, setText] = useState("");
  const [paste, setPaste] = useState("");
  const [showImport, setShowImport] = useState(false);
  const [source, setSource] = useState<"" | QuestionSource>("");
  const [show, setShow] = useState(50);
  const edit = can(role, "content");

  const load = useCallback(async () => {
    try { setItems((await call<{ questions: Question[] }>("/api/studio/questions")).questions); }
    catch (e) { setNotice({ tone: "error", text: (e as Error).message }); setItems([]); }
  }, [call, setNotice]);
  useEffect(() => { void load(); }, [load]);

  const visible = useMemo(() => (items ?? []).filter((q) => q.status !== "rejected" && (!source || q.source === source)), [items, source]);
  const waiting = (items ?? []).filter((q) => q.status === "new").length;

  const doImport = (data: string) => run("import", async () => {
    const r = await call<{ added: number; updated: number; skipped: number; truncated: boolean }>("/api/studio/questions", { action: "import", data });
    setPaste("");
    setShowImport(false);
    await load();
    return `${r.added} new, ${r.updated} updated${r.skipped ? `, ${r.skipped} skipped (personal data or links)` : ""}.${r.truncated ? " Only the first 1,000 rows were read." : ""}`;
  });

  return (
    <div className="space-y-5">
      {edit && (
        <div className="flex flex-wrap gap-2">
          <Button disabled={Boolean(busy)} onClick={() => void run("sync", async () => {
            const { results } = await call<{ results: Array<{ name: string; added: number; updated: number; error?: string }> }>("/api/studio/questions", { action: "sync" });
            await load();
            const failed = results.filter((r) => r.error);
            const line = results.filter((r) => !r.error).map((r) => `${r.name}: ${r.added} new`).join(", ");
            if (failed.length) throw new Error(`${line ? `${line}. ` : ""}${failed.map((f) => `${f.name} failed: ${f.error}`).join(". ")}`);
            return `${line || "Nothing is connected yet"}.`;
          })}>{busy === "sync" ? "Collecting…" : "Collect from sources"}</Button>
          <Button variant="secondary" aria-expanded={showImport} onClick={() => setShowImport((v) => !v)}>Import a file or list</Button>
        </div>
      )}
      <NoticeBar notice={notice} />
      {showImport && (
        <form className={`${panel} space-y-3 p-4`} onSubmit={(e) => { e.preventDefault(); void doImport(paste); }}>
          <label htmlFor="imp" className="block text-sm font-medium">Paste one question per line, or a CSV with a “query” column</label>
          <TextArea id="imp" rows={6} value={paste} onChange={(e) => setPaste(e.target.value)} placeholder={"how to dub a video into hindi\nbest free ai for gst invoices"} />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" disabled={Boolean(busy) || paste.trim().length < 3}>{busy === "import" ? "Importing…" : "Import"}</Button>
            <label className="text-sm text-[var(--muted)]">or choose a file <input type="file" accept=".csv,.tsv,.txt" className="ml-1 text-sm" onChange={async (e) => {
              const input = e.currentTarget;
              const f = input.files?.[0];
              if (!f) return;
              if (f.size > 2_000_000) setNotice({ tone: "error", text: "That file is over 2 MB. Split it and import each part." });
              else await doImport(await f.text());
              input.value = "";
            }} /></label>
          </div>
        </form>
      )}
      {edit && (
        <form className="flex max-w-xl gap-2" onSubmit={(e) => { e.preventDefault(); void run("add", async () => { await call("/api/studio/questions", { action: "add", text }); setText(""); await load(); return "Added."; }); }}>
          <TextInput aria-label="Add a question" placeholder="Add a question you heard" value={text} maxLength={300} onChange={(e) => setText(e.target.value)} />
          <Button type="submit" variant="secondary" disabled={Boolean(busy) || text.trim().length < 3}>Add</Button>
        </form>
      )}
      {waiting > 0 && <p className="text-sm"><strong>{waiting}</strong> not grouped yet. <button type="button" onClick={goToTopics} className="font-semibold text-[var(--trust-strong)] hover:underline">Group them in Topics</button></p>}

      {items === null ? <Skeleton className="h-64" /> : items.length === 0 ? (
        <EmptyState title="No questions yet" body="Collect from connected sources, import a Search Console export, or add questions you have heard from users. The public Ask page also lands here." />
      ) : (
        <>
          <label className="flex items-center gap-2 text-sm">Source
            <select value={source} onChange={(e) => { setSource(e.target.value as typeof source); setShow(50); }} className="rounded-lg border border-[var(--line)] bg-white px-2 py-1.5 text-sm">
              <option value="">All</option>
              {[...new Set(items.map((q) => q.source))].map((s) => <option key={s} value={s}>{SOURCE_LABELS[s]}</option>)}
            </select>
          </label>
          <div className={`${panel} relative overflow-x-auto`} tabIndex={0} role="region" aria-label="Questions">
            <table className="w-full min-w-[46rem] text-left text-sm">
              <thead className="border-b border-[var(--line)] text-[var(--muted)]"><tr><th scope="col" className="px-4 py-2.5 font-medium">Question</th><th scope="col" className="px-3 py-2.5 font-medium">Source</th><th scope="col" className="px-3 py-2.5 text-right font-medium">Seen</th><th scope="col" className="px-3 py-2.5 text-right font-medium">Impressions</th><th scope="col" className="px-3 py-2.5 font-medium">Last seen</th>{edit && <th scope="col" className="px-3 py-2.5"><span className="sr-only">Action</span></th>}</tr></thead>
              <tbody className="divide-y divide-[var(--line)]">
                {visible.slice(0, show).map((q) => (
                  <tr key={q.id}>
                    <td className="px-4 py-2.5"><span className="font-medium">{q.text}</span><span className="block text-[var(--muted)]">{q.intent}{q.lang !== "en" ? `, ${LANG[q.lang]}` : ""}{q.geo ? `, ${q.geo}` : ""}</span></td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-[var(--muted)]">{SOURCE_LABELS[q.source]}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{q.observations || "—"}</td>
                    <td className={`px-3 py-2.5 text-right tabular-nums ${q.impressions === null ? "text-[var(--muted)]" : ""}`}>{count(q.impressions)}</td>
                    <td className="whitespace-nowrap px-3 py-2.5 text-[var(--muted)]">{formatDay(q.lastSeen)}</td>
                    {edit && <td className="px-3 py-2.5 text-right"><button type="button" disabled={Boolean(busy)} aria-label={`Dismiss: ${q.text}`} className="font-medium text-[var(--muted)] hover:text-red-700" onClick={() => void run("reject", async () => { await call("/api/studio/questions", { action: "reject", ids: [q.id] }); setItems((l) => (l ?? []).filter((x) => x.id !== q.id)); })}>Dismiss</button></td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {visible.length > show && <Button variant="secondary" onClick={() => setShow((n) => n + 100)}>Show more ({visible.length - show} left)</Button>}
        </>
      )}
    </div>
  );
}
