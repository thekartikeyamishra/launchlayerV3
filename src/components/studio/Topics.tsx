// File: src/components/studio/Topics.tsx
// Purpose: Ranked content opportunities with the evidence behind every score.

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { can } from "@/lib/roles";
import { ARTICLE_KINDS, DIMENSION_LABELS, EDITOR_RATED, KIND_LABELS, RISK_LABELS, SOURCE_LABELS, type ArticleKind, type EditorRated, type Intent, type Opportunity } from "@/lib/content/types";
import { Button, EmptyState, Skeleton, TextArea, TextInput } from "../ui";
import { count, NoticeBar, panel, Tabs, useAction, useApi } from "./client";

const FILTERS = [["new", "To decide"], ["approved", "Approved"], ["deferred", "Later"], ["rejected", "Rejected"]] as const;
type Filter = (typeof FILTERS)[number][0];
const KIND_FOR: Record<Intent, ArticleKind> = { comparison: "comparison", troubleshooting: "troubleshooting", educational: "tutorial", commercial: "guide", transactional: "guide", informational: "explainer", navigational: "explainer", local: "guide" };
const RISK_TONE = { low: "text-[var(--muted)]", medium: "text-[var(--demand)]", high: "text-red-700" };

/** Solid = points with evidence. Hatched = points nobody has rated yet. */
function ScoreBar({ total, max }: { total: number; max: number }) {
  return (
    <div className="w-28 shrink-0" title={max > total ? `${total} points now. Up to ${max} once the unrated parts are rated` : `${total} points, fully rated`}>
      <p className="font-display text-xl font-bold tabular-nums">{total}{max > total && <span className="text-sm font-medium text-[var(--muted)]"> to {max}</span>}</p>
      <div className="relative mt-1 h-1.5 overflow-hidden rounded-full bg-[var(--line)]" aria-hidden="true">
        <div className="absolute inset-y-0 left-0 opacity-60" style={{ width: `${max}%`, background: "repeating-linear-gradient(135deg, var(--trust) 0 2px, transparent 2px 5px)" }} />
        <div className="absolute inset-y-0 left-0 bg-[var(--trust)]" style={{ width: `${total}%` }} />
      </div>
    </div>
  );
}

export default function Topics({ goToQuestions }: { goToQuestions: () => void }) {
  const { call, role } = useApi();
  const router = useRouter();
  const { busy, notice, setNotice, run } = useAction();
  const [items, setItems] = useState<Opportunity[] | null>(null);
  const [filter, setFilter] = useState<Filter>("new");
  const [open, setOpen] = useState<string | null>(null);
  const edit = can(role, "content");

  const load = useCallback(async () => {
    try { setItems((await call<{ opportunities: Opportunity[] }>("/api/studio/opportunities")).opportunities); }
    catch (e) { setNotice({ tone: "error", text: (e as Error).message }); setItems([]); }
  }, [call, setNotice]);
  useEffect(() => { void load(); }, [load]);

  const of = useCallback((f: Filter) => (items ?? []).filter((o) => o.status === f).sort((a, b) => b.score.total - a.score.total || b.score.max - a.score.max), [items]);
  const shown = useMemo(() => of(filter), [of, filter]);
  const put = (o: Opportunity) => setItems((l) => (l ?? []).map((x) => (x.id === o.id ? o : x)));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-sm text-[var(--muted)]">Similar questions are grouped so one good article can answer all of them. Scores set priorities. They do not predict rankings.</p>
        {edit && <Button disabled={Boolean(busy)} onClick={() => void run("refresh", async () => { const r = await call<{ created: number; refreshed: number }>("/api/studio/opportunities", { action: "refresh" }); await load(); return `${r.created} new ${r.created === 1 ? "topic" : "topics"}, ${r.refreshed} updated.`; })}>{busy === "refresh" ? "Grouping…" : "Group new questions"}</Button>}
      </div>
      <NoticeBar notice={notice} />
      <Tabs label="Filter topics" tabs={FILTERS.map(([id, t]) => [id, t, of(id).length] as [Filter, string, number])} value={filter} onChange={(f) => { setFilter(f); setOpen(null); }} />
      {items === null ? <Skeleton className="h-64" /> : shown.length === 0 ? (
        <EmptyState title={items.length ? "Nothing here" : "No topics yet"} body={items.length ? "Choose another filter, or group new questions." : "Topics come from real questions. Collect or import some first."} action={items.length ? undefined : <Button onClick={goToQuestions}>Go to questions</Button>} />
      ) : (
        <ul className="space-y-3">
          {shown.map((o) => (
            <li key={o.id} className={panel}>
              <button type="button" aria-expanded={open === o.id} onClick={() => setOpen(open === o.id ? null : o.id)} className="flex w-full flex-wrap items-center justify-between gap-x-6 gap-y-3 p-4 text-left sm:flex-nowrap">
                <ScoreBar total={o.score.total} max={o.score.max} />
                <span className="order-last min-w-0 basis-full sm:order-none sm:flex-1 sm:basis-0">
                  <span className="font-display block text-lg font-semibold leading-snug">{o.topic}</span>
                  <span className="mt-0.5 block text-sm text-[var(--muted)]">{o.questionIds.length} {o.questionIds.length === 1 ? "question" : "questions"}, {o.intent}, impressions {count(o.impressions).toLowerCase()}</span>
                </span>
                <span className={`text-sm font-medium ${RISK_TONE[o.risk.level]}`}>{o.risk.level[0]!.toUpperCase() + o.risk.level.slice(1)} risk</span>
              </button>
              {open === o.id && <Detail o={o} all={items} edit={edit} busy={busy} run={run} put={put} reload={load} openArticle={(id) => router.push(`/studio/articles/${id}`)} />}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Detail({ o, all, edit, busy, run, put, reload, openArticle }: { o: Opportunity; all: Opportunity[]; edit: boolean; busy: string; run: ReturnType<typeof useAction>["run"]; put: (o: Opportunity) => void; reload: () => Promise<void>; openArticle: (id: string) => void }) {
  const { call } = useApi();
  const [note, setNote] = useState(o.note);
  const [title, setTitle] = useState(o.topic[0]!.toUpperCase() + o.topic.slice(1));
  const [kind, setKind] = useState<ArticleKind>(KIND_FOR[o.intent]);
  const post = <T,>(b: object) => call<T>("/api/studio/opportunities", b);
  const decide = (status: "new" | "approved" | "rejected" | "deferred", label: string) => <Button variant={status === "approved" ? "primary" : "secondary"} disabled={Boolean(busy)} onClick={() => void run(status, async () => { put((await post<{ opportunity: Opportunity }>({ action: "decide", id: o.id, status, note })).opportunity); return `${label}: ${o.topic}`; })}>{label}</Button>;

  return (
    <div className="grid gap-x-10 gap-y-6 border-t border-[var(--line)] p-4 lg:grid-cols-2">
      <section aria-label="Score">
        <h3 className="font-semibold">Why this score</h3>
        <ul className="mt-2 divide-y divide-[var(--line)] text-sm">
          {o.score.parts.map((p) => {
            const rated = (EDITOR_RATED as readonly string[]).includes(p.dimension) && p.basis !== "measured";
            return (
              <li key={p.dimension} className="flex items-start justify-between gap-4 py-2.5">
                <div><p className="font-medium">{DIMENSION_LABELS[p.dimension]} <span className="font-normal text-[var(--muted)]">{p.weight}%</span></p><p className="text-[var(--muted)]">{p.evidence}</p></div>
                {rated && edit ? (
                  <label className="shrink-0"><span className="sr-only">Rate {DIMENSION_LABELS[p.dimension]} from 0 to 5</span>
                    <select value={o.ratings[p.dimension as EditorRated] ?? ""} disabled={Boolean(busy)} className="rounded-lg border border-[var(--line)] bg-white px-2 py-1" onChange={(e) => { const v = Number(e.target.value); void run("rate", async () => { put((await post<{ opportunity: Opportunity }>({ action: "rate", id: o.id, ratings: { [p.dimension]: v } })).opportunity); }); }}>
                      <option value="" disabled>Rate</option>
                      {[0, 1, 2, 3, 4, 5].map((n) => <option key={n} value={n}>{n} / 5</option>)}
                    </select>
                  </label>
                ) : <p className="shrink-0 font-medium tabular-nums">{p.value ?? "Unknown"}</p>}
              </li>
            );
          })}
        </ul>
      </section>
      <div className="space-y-6">
        <section aria-label="Questions">
          <h3 className="font-semibold">Questions in this topic</h3>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{o.questions.slice(0, 12).map((q) => <li key={q}>{q}</li>)}</ul>
          <p className="mt-2 text-sm text-[var(--muted)]">From {o.sources.map((s) => SOURCE_LABELS[s].toLowerCase()).join(", ") || "no current questions"}{o.position !== null ? `. Average position ${o.position}` : ""}</p>
        </section>
        <section aria-label="Risks">
          <h3 className="font-semibold">Risks</h3>
          {o.risk.parts.length ? <ul className="mt-2 space-y-1.5 text-sm">{o.risk.parts.map((r) => <li key={r.kind}><span className="font-medium">{RISK_LABELS[r.kind]}.</span> <span className="text-[var(--muted)]">{r.reason}.</span></li>)}</ul> : <p className="mt-2 text-sm text-[var(--muted)]">No warning words found. Use your own judgement too.</p>}
        </section>
      </div>
      {edit && (
        <div className="space-y-4 border-t border-[var(--line)] pt-4 lg:col-span-2">
          {o.articleId ? <Link href={`/studio/articles/${o.articleId}`} className="font-semibold text-[var(--trust-strong)] hover:underline">Open the article for this topic</Link> : o.status === "approved" ? (
            <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void run("create", async () => { const { article } = await call<{ article: { id: string } }>("/api/studio/articles", { title, kind, opportunityId: o.id }); openArticle(article.id); }); }}>
              <label className="min-w-60 flex-1 text-sm font-medium">Working title<TextInput value={title} maxLength={120} onChange={(e) => setTitle(e.target.value)} /></label>
              <label className="text-sm font-medium">Type<select value={kind} onChange={(e) => setKind(e.target.value as ArticleKind)} className="block rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm font-normal">{ARTICLE_KINDS.map((k) => <option key={k} value={k}>{KIND_LABELS[k]}</option>)}</select></label>
              <Button type="submit" disabled={Boolean(busy)}>{busy === "create" ? "Creating…" : "Start article"}</Button>
            </form>
          ) : (
            <label className="block text-sm font-medium">Note{o.risk.level === "high" ? " (required to approve: who will review this, and how?)" : " (optional)"}<TextArea rows={2} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} /></label>
          )}
          <div className="flex flex-wrap items-center gap-2">
            {o.status !== "approved" && decide("approved", "Approve")}
            {o.status !== "deferred" && !o.articleId && decide("deferred", "Later")}
            {o.status !== "rejected" && !o.articleId && decide("rejected", "Reject")}
            {o.status !== "new" && !o.articleId && decide("new", "Move back to undecided")}
            {!o.articleId && (
              <select aria-label="Merge into another topic" value="" disabled={Boolean(busy)} className="max-w-64 rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm" onChange={(e) => { const into = e.target.value; if (into) void run("merge", async () => { await post({ action: "merge", id: o.id, into }); await reload(); return "Merged."; }); }}>
                <option value="">Merge into…</option>
                {all.filter((x) => x.id !== o.id && x.status !== "merged" && x.status !== "rejected").map((x) => <option key={x.id} value={x.id}>{x.topic}</option>)}
              </select>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
