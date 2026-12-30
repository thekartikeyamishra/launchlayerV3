// File: src/components/studio/ArticleEditor.tsx
// Purpose: Write, source, check, approve and publish one article.

"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { analyseBody } from "@/lib/content/markdown";
import type { Check } from "@/lib/content/quality";
import type { ShareDraft } from "@/lib/content/distribution";
import { ARTICLE_KINDS, KIND_LABELS, type Article, type ArticleContent, type ArticleKind, type ArticleStatus, type Brief, type Opportunity, type Source } from "@/lib/content/types";
import { STATUS_LABELS, TRANSITION_LABELS, TRANSITIONS } from "@/lib/content/workflow";
import { formatStamp } from "@/lib/dates";
import { can } from "@/lib/roles";
import ArticleBody from "../ArticleBody";
import { Button, Skeleton, TextArea, TextInput } from "../ui";
import { NoticeBar, panel, Tabs, useAction, useApi } from "./client";

interface View { article: Article; checks: Check[]; opportunity: Opportunity | null; aiReady: boolean; versions: Array<{ version: number; at: string; title: string }>; share: ShareDraft[]; live: boolean; warning?: string; indexNow?: { ok: boolean; message: string } | null }
interface LinkState { url: string; state: "ok" | "unsure" | "broken"; detail: string }
type Tab = "write" | "preview" | "sources" | "brief" | "details" | "history" | "share";

const pick = (a: Article): ArticleContent => ({ title: a.title, slug: a.slug, description: a.description, kind: a.kind, body: a.body, authorName: a.authorName, sources: a.sources, brief: a.brief, originalContribution: a.originalContribution, testEvidence: a.testEvidence, relatedTools: a.relatedTools, lastVerified: a.lastVerified });
const today = () => new Date().toISOString().slice(0, 10);
const label = "block text-sm font-medium";
const hint = "mt-1 text-sm text-[var(--muted)]";

export default function ArticleEditor({ id }: { id: string }) {
  const { call, role } = useApi();
  const { busy, notice, setNotice, run } = useAction();
  const [view, setView] = useState<View | null>(null);
  const [draft, setDraft] = useState<ArticleContent | null>(null);
  const [tab, setTab] = useState<Tab>("write");
  const [links, setLinks] = useState<LinkState[] | null>(null);
  const [attested, setAttested] = useState(false);
  const [when, setWhen] = useState("");
  const [failed, setFailed] = useState("");
  const path = `/api/studio/articles/${encodeURIComponent(id)}`;

  const accept = useCallback((v: View) => { setView(v); setDraft(pick(v.article)); setAttested(false); }, []);
  useEffect(() => { call<View>(path).then(accept).catch((e: Error) => setFailed(e.message)); }, [call, path, accept]);

  const dirty = useMemo(() => Boolean(view && draft && JSON.stringify(pick(view.article)) !== JSON.stringify(draft)), [view, draft]);
  const editable = view?.article.status === "DRAFT" && can(role, "content");

  const save = useCallback(async () => {
    if (!draft || !view) return;
    await run("save", async () => {
      accept(await call<View>(path, { content: draft, baseVersion: view.article.version }, "PUT"));
      return "Saved.";
    });
  }, [accept, call, draft, path, run, view]);

  const latest = useRef({ dirty, editable, save, busy });
  useEffect(() => { latest.current = { dirty, editable, save, busy }; });
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        const l = latest.current;
        if (l.dirty && l.editable && !l.busy) void l.save();
      }
    };
    const leave = (e: BeforeUnloadEvent) => { if (latest.current.dirty) e.preventDefault(); };
    window.addEventListener("keydown", key);
    window.addEventListener("beforeunload", leave);
    return () => { window.removeEventListener("keydown", key); window.removeEventListener("beforeunload", leave); };
  }, []);

  if (failed) return <div className="space-y-4"><NoticeBar notice={{ tone: "error", text: failed }} /><Link href="/studio?section=articles" className="font-semibold text-[var(--trust-strong)] hover:underline">Back to articles</Link></div>;
  if (!view || !draft) return <Skeleton className="h-96" />;

  const a = view.article;
  const set = <K extends keyof ArticleContent>(k: K, v: ArticleContent[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));
  const blocking = view.checks.filter((c) => c.level === "block");
  const act = (name: string, body: object, done: string) => run(name, async () => {
    const v = await call<View>(path, body);
    accept(v);
    if (v.warning) { setTimeout(() => setNotice({ tone: "warn", text: `${done} ${v.warning}` }), 0); return; }
    return `${done}${v.indexNow ? ` IndexNow: ${v.indexNow.message.toLowerCase()}.` : ""}`;
  });
  const move = (to: ArticleStatus) => {
    if (to === "ARCHIVED" && view.live && !window.confirm("Archive this article? Its public page will stop working and leave the sitemap.")) return;
    void act(to, { action: "transition", to, attested, ...(to === "SCHEDULED" ? { publishAt: when ? new Date(when).toISOString() : "" } : {}) }, `Now: ${STATUS_LABELS[to].toLowerCase()}.`);
  };
  const moves = TRANSITIONS[a.status].filter((to) => can(role, to === "DRAFT" || to === "IN_REVIEW" ? "content" : "publish"));
  const words = analyseBody(draft.body).words;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Link href="/studio?section=articles" className="text-sm text-[var(--muted)] hover:underline">Articles</Link>
          <h1 className="font-display text-2xl font-bold leading-tight">{draft.title || "Untitled"}</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">{STATUS_LABELS[a.status]}, version {a.version}{a.aiAssistance.length ? `, AI helped with: ${a.aiAssistance.join(", ")}` : ""}{view.live && <>, <Link href={`/articles/${a.slug}`} className="font-medium text-[var(--trust-strong)] hover:underline">view live page</Link></>}</p>
        </div>
        {editable && <div className="flex items-center gap-3"><span className="text-sm text-[var(--muted)]" aria-live="polite">{dirty ? "Unsaved changes" : "All changes saved"}</span><Button onClick={() => void save()} disabled={!dirty || Boolean(busy)}>{busy === "save" ? "Saving…" : "Save"}</Button></div>}
      </div>
      <NoticeBar notice={notice} />
      {!editable && a.status !== "DRAFT" && <p className="text-sm text-[var(--muted)]">The text is locked so that what was approved is exactly what readers see. {a.status === "PUBLISHED" ? "To change it, mark it as needing an update, then move it to draft. The live page stays up meanwhile." : ""}</p>}

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <div className="min-w-0 space-y-5">
          <Tabs label="Editor sections" value={tab} onChange={setTab} tabs={[["write", "Write"], ["preview", "Preview"], ["sources", "Sources", draft.sources.length], ["brief", "Brief"], ["details", "Details"], ["history", "History"], ...(view.share.length ? [["share", "Share"] as [Tab, string]] : [])]} />

          {tab === "write" && (
            <div className="space-y-4">
              <label className={label}>Title<TextInput value={draft.title} maxLength={120} disabled={!editable} onChange={(e) => set("title", e.target.value)} /></label>
              <label className={label}>Description<TextArea rows={2} value={draft.description} maxLength={200} disabled={!editable} onChange={(e) => set("description", e.target.value)} style={{ minHeight: "4rem" }} /><span className="font-normal text-[var(--muted)]">{draft.description.length} of about 160 characters. Shown in search results and link previews.</span></label>
              {editable && (
                <div className="flex flex-wrap items-center gap-3">
                  <Button variant="secondary" disabled={!view.aiReady || Boolean(busy) || dirty} onClick={() => {
                    const replace = Boolean(draft.body.trim());
                    if (replace && !window.confirm("Replace the current text with an AI draft? The current text stays in History.")) return;
                    void act("aiDraft", { action: "aiDraft", baseVersion: a.version, replace }, "Draft added. Check every line against the sources.");
                  }}>{busy === "aiDraft" ? "Drafting, up to a minute…" : "Draft with AI"}</Button>
                  <span className="text-sm text-[var(--muted)]">{!view.aiReady ? "No AI provider is connected. You can still write everything yourself." : dirty ? "Save first to use AI." : "Uses only your source notes. It cannot publish."}</span>
                </div>
              )}
              <label className={label}>Article
                <TextArea value={draft.body} disabled={!editable} onChange={(e) => set("body", e.target.value)} rows={24} spellCheck style={{ fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", lineHeight: 1.65 }} />
              </label>
              <p className={hint}>{words} words. Markdown: ## heading, **bold**, - list, [text](https://link), | tables |. Cite a source with [^1].</p>
            </div>
          )}

          {tab === "preview" && (draft.body.trim() ? <div className={`${panel} p-5 sm:p-8`}><p className="font-display text-3xl font-bold leading-tight">{draft.title}</p><p className="mt-3 text-lg text-[var(--muted)]">{draft.description}</p><div className="mt-8 max-w-[42rem]"><ArticleBody body={draft.body} sources={draft.sources.length} /></div></div> : <p className="text-[var(--muted)]">Nothing to preview yet.</p>)}
          {tab === "sources" && <Sources sources={draft.sources} editable={Boolean(editable)} onChange={(s) => set("sources", s)} links={links} />}
          {tab === "sources" && <div><Button variant="secondary" disabled={Boolean(busy) || dirty} onClick={() => void run("links", async () => { const r = await call<{ links: LinkState[] }>(path, { action: "checkLinks" }); setLinks(r.links); const bad = r.links.filter((l) => l.state === "broken").length; return r.links.length ? `${r.links.length} links checked, ${bad} broken.` : "No links to check."; })}>{busy === "links" ? "Opening links…" : "Check links"}</Button>{dirty && <span className="ml-3 text-sm text-[var(--muted)]">Save first.</span>}</div>}

          {tab === "brief" && (
            <div className="space-y-4">
              {editable && <div className="flex flex-wrap items-center gap-3"><Button variant="secondary" disabled={!view.aiReady || Boolean(busy) || dirty} onClick={() => void act("aiBrief", { action: "aiBrief", baseVersion: a.version }, "Brief added. Edit it before you research.")}>{busy === "aiBrief" ? "Thinking…" : "Suggest a brief with AI"}</Button>{!view.aiReady && <span className="text-sm text-[var(--muted)]">No AI provider is connected.</span>}</div>}
              <BriefForm brief={draft.brief} editable={Boolean(editable)} onChange={(b) => set("brief", b)} />
            </div>
          )}

          {tab === "details" && (
            <div className="space-y-5">
              <label className={label}>What does this add that its sources do not?<TextArea rows={3} value={draft.originalContribution} maxLength={1500} disabled={!editable} onChange={(e) => set("originalContribution", e.target.value)} /><span className="font-normal text-[var(--muted)]">Published at the end of the article. For example: a test you ran, a comparison nobody has made, or questions from our own board.</span></label>
              <label className={label}>Test record<TextArea rows={3} value={draft.testEvidence} maxLength={3000} disabled={!editable} onChange={(e) => set("testEvidence", e.target.value)} /><span className="font-normal text-[var(--muted)]">Only if someone really tested something: who, when, on what, with what input. Published.</span></label>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className={label}>Facts last checked<TextInput type="date" max={today()} value={draft.lastVerified ?? ""} disabled={!editable} onChange={(e) => set("lastVerified", e.target.value || null)} /></label>
                <label className={label}>Author<TextInput value={draft.authorName} maxLength={80} disabled={!editable} onChange={(e) => set("authorName", e.target.value)} /></label>
                <label className={label}>Type<select value={draft.kind} disabled={!editable} onChange={(e) => set("kind", e.target.value as ArticleKind)} className="block w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm font-normal">{ARTICLE_KINDS.map((k) => <option key={k} value={k}>{KIND_LABELS[k]}</option>)}</select></label>
                <label className={label}>Web address<TextInput value={draft.slug} maxLength={90} disabled={!editable || Boolean(a.firstPublishedAt)} onChange={(e) => set("slug", e.target.value)} /><span className="font-normal text-[var(--muted)]">{a.firstPublishedAt ? "Fixed after publishing" : `/articles/${draft.slug}`}</span></label>
              </div>
              <ToolPicker value={draft.relatedTools} editable={Boolean(editable)} onChange={(v) => set("relatedTools", v)} />
            </div>
          )}

          {tab === "history" && (view.versions.length ? (
            <ul className={`${panel} divide-y divide-[var(--line)]`}>{view.versions.map((v) => (
              <li key={v.version} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-sm"><span><span className="font-medium">Version {v.version}</span> <span className="text-[var(--muted)]">{formatStamp(v.at)}, “{v.title}”</span></span>{editable && <Button variant="secondary" disabled={Boolean(busy) || dirty} onClick={() => void act("restore", { action: "restore", version: v.version, baseVersion: a.version }, `Version ${v.version} restored as a new version.`)}>Restore</Button>}</li>
            ))}</ul>
          ) : <p className="text-[var(--muted)]">Older versions appear here after your first save.</p>)}

          {tab === "share" && <Share drafts={view.share} />}
        </div>

        <aside className="space-y-8 lg:sticky lg:top-20 lg:self-start">
          <section aria-labelledby="next">
            <h2 id="next" className="font-display font-semibold">Next step</h2>
            <div className="mt-3 space-y-3">
              {a.approval && <p className="text-sm text-[var(--muted)]">Approved by {a.approval.byName}, {formatStamp(a.approval.at)}.</p>}
              {a.status === "SCHEDULED" && a.publishAt && <p className="text-sm text-[var(--muted)]">Set for {formatStamp(a.publishAt)}. It goes live at the next daily run after that, or when someone opens the studio.</p>}
              {a.status === "IN_REVIEW" && can(role, "publish") && <label className="flex items-start gap-2.5 text-sm"><input type="checkbox" checked={attested} onChange={(e) => setAttested(e.target.checked)} className="mt-1 h-4 w-4 accent-[var(--trust)]" />I read the whole article and checked its claims against the sources.</label>}
              {a.status === "APPROVED" && <label className={label}>Publish later (optional)<TextInput type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} /></label>}
              <div className="flex flex-col gap-2">
                {moves.map((to, i) => {
                  const forward = i === 0 && to !== "UPDATE_REQUIRED" && to !== "DRAFT";
                  const off = Boolean(busy) || dirty || (to === "IN_REVIEW" && blocking.length > 0) || (to === "APPROVED" && (!attested || blocking.length > 0)) || (to === "SCHEDULED" && !when);
                  return <Button key={to} variant={to === "ARCHIVED" ? "danger" : forward ? "primary" : "secondary"} disabled={off} onClick={() => move(to)}>{busy === to ? "Working…" : TRANSITION_LABELS[to]}</Button>;
                })}
              </div>
              {dirty && <p className="text-sm text-[var(--muted)]">Save your changes to continue.</p>}
              {a.status === "DRAFT" && blocking.length > 0 && !dirty && <p className="text-sm text-[var(--muted)]">Fix the {blocking.length === 1 ? "item" : `${blocking.length} items`} marked “Must fix” to send this to review.</p>}
            </div>
          </section>
          <section aria-labelledby="checks">
            <h2 id="checks" className="font-display font-semibold">Checks</h2>
            <p className={hint}>As of the last save. Passing does not prove the article is right.</p>
            <ul className="mt-3 space-y-3 text-sm">
              {[...view.checks].sort((x, y) => RANK[x.level] - RANK[y.level]).map((c) => (
                <li key={c.id}><p className="font-medium"><span className={`mr-1.5 ${TONE[c.level]}`}>{MARK[c.level]}</span>{c.label}</p>{c.level !== "pass" && <p className="text-[var(--muted)]">{c.detail}</p>}</li>
              ))}
            </ul>
          </section>
          {view.opportunity && <section><h2 className="font-display font-semibold">Topic</h2><p className="mt-2 text-sm">{view.opportunity.topic}</p>{view.opportunity.note && <p className={hint}>Note: {view.opportunity.note}</p>}</section>}
        </aside>
      </div>
    </div>
  );
}

const RANK = { block: 0, warn: 1, pass: 2 };
const TONE = { block: "text-red-700", warn: "text-[var(--demand)]", pass: "text-[var(--trust-strong)]" };
const MARK = { block: "Must fix:", warn: "Look at:", pass: "OK:" };

function Sources({ sources, editable, onChange, links }: { sources: Source[]; editable: boolean; onChange: (s: Source[]) => void; links: LinkState[] | null }) {
  const edit = (i: number, patch: Partial<Source>) => onChange(sources.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  return (
    <div className="space-y-4">
      <p className="text-sm text-[var(--muted)]">The number is what you cite in the text. Notes stay private, and they are the only facts an AI draft may use.</p>
      {sources.map((s, i) => {
        const l = links?.find((x) => x.url === s.url);
        return (
          <fieldset key={i} disabled={!editable} className={`${panel} grid gap-3 p-4 sm:grid-cols-2`}>
            <legend className="sr-only">Source {i + 1}</legend>
            <div className="flex items-center justify-between sm:col-span-2"><p className="font-display font-bold">[^{i + 1}]</p>{editable && <button type="button" className="text-sm font-medium text-[var(--muted)] hover:text-red-700" onClick={() => { if (window.confirm(`Remove source ${i + 1}? Later sources are renumbered, so check your [^n] citations.`)) onChange(sources.filter((_, k) => k !== i)); }}>Remove</button>}</div>
            <label className={`${label} sm:col-span-2`}>Link<TextInput type="url" value={s.url} placeholder="https://" onChange={(e) => edit(i, { url: e.target.value })} />{l && <span className={`font-normal ${l.state === "ok" ? "text-[var(--trust-strong)]" : l.state === "broken" ? "text-red-700" : "text-[var(--demand)]"}`}>{l.detail}</span>}</label>
            <label className={label}>Title<TextInput value={s.title} maxLength={200} onChange={(e) => edit(i, { title: e.target.value })} /></label>
            <label className={label}>Publisher<TextInput value={s.publisher} maxLength={120} onChange={(e) => edit(i, { publisher: e.target.value })} /></label>
            <label className={label}>Kind<select value={s.type} onChange={(e) => edit(i, { type: e.target.value as Source["type"] })} className="block w-full rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm font-normal"><option value="primary">Primary: official docs, original data</option><option value="secondary">Secondary: reporting on it</option></select></label>
            <div className="grid grid-cols-2 gap-3"><label className={label}>Published<TextInput type="date" value={s.publishedOn ?? ""} onChange={(e) => edit(i, { publishedOn: e.target.value || null })} /></label><label className={label}>Opened<TextInput type="date" max={today()} value={s.accessedOn} onChange={(e) => edit(i, { accessedOn: e.target.value || today() })} /></label></div>
            <label className={`${label} sm:col-span-2`}>What it says, in your words<TextArea rows={3} value={s.notes} maxLength={3000} onChange={(e) => edit(i, { notes: e.target.value })} /></label>
          </fieldset>
        );
      })}
      {editable && sources.length < 40 && <Button variant="secondary" onClick={() => onChange([...sources, { url: "", title: "", publisher: "", type: "primary", publishedOn: null, accessedOn: today(), notes: "" }])}>Add a source</Button>}
      {!sources.length && !editable && <p className="text-[var(--muted)]">No sources.</p>}
    </div>
  );
}

function Lines({ name, value, editable, onChange, help }: { name: string; value: string[]; editable: boolean; onChange: (v: string[]) => void; help?: string }) {
  const [text, setText] = useState(value.join("\n"));
  const sent = useRef(value);
  // Take outside changes (an AI brief, a restored version) without fighting the person typing.
  useEffect(() => { if (sent.current !== value) { setText(value.join("\n")); sent.current = value; } }, [value]);
  return <label className={label}>{name}<TextArea rows={4} value={text} disabled={!editable} onChange={(e) => { setText(e.target.value); const v = e.target.value.split("\n").map((s) => s.trim()).filter(Boolean).slice(0, 20); sent.current = v; onChange(v); }} /><span className="font-normal text-[var(--muted)]">{help ?? "One per line."}</span></label>;
}

function BriefForm({ brief, editable, onChange }: { brief: Brief; editable: boolean; onChange: (b: Brief) => void }) {
  const field = (k: "primaryQuestion" | "audience" | "readerProblem" | "objective" | "cta", name: string, max: number) => <label className={label}>{name}<TextInput value={brief[k]} maxLength={max} disabled={!editable} onChange={(e) => onChange({ ...brief, [k]: e.target.value })} /></label>;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="sm:col-span-2">{field("primaryQuestion", "The question this answers", 300)}</div>
      {field("audience", "Reader", 500)}
      {field("readerProblem", "Their problem", 1000)}
      {field("objective", "What they can do after reading", 1000)}
      {field("cta", "Helpful next step on LaunchLayer", 200)}
      <Lines name="Outline" value={brief.outline} editable={editable} onChange={(v) => onChange({ ...brief, outline: v })} help="One heading per line." />
      <Lines name="Must answer" value={brief.keyQuestions} editable={editable} onChange={(v) => onChange({ ...brief, keyQuestions: v })} />
      <Lines name="Evidence to find" value={brief.evidenceNeeded} editable={editable} onChange={(v) => onChange({ ...brief, evidenceNeeded: v })} />
      <Lines name="Risks" value={brief.risks} editable={editable} onChange={(v) => onChange({ ...brief, risks: v })} />
    </div>
  );
}

function ToolPicker({ value, editable, onChange }: { value: string[]; editable: boolean; onChange: (v: string[]) => void }) {
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Array<{ slug: string; name: string }>>([]);
  useEffect(() => {
    if (q.trim().length < 2) { setFound([]); return; }
    const c = new AbortController();
    const t = setTimeout(() => { fetch(`/api/v1/tools?limit=6&q=${encodeURIComponent(q)}`, { signal: c.signal }).then((r) => r.json()).then((j: { tools?: Array<{ slug: string; name: string }> }) => setFound(j.tools ?? [])).catch(() => undefined); }, 250);
    return () => { clearTimeout(t); c.abort(); };
  }, [q]);
  return (
    <div>
      <p className={label}>Tools shown beside the article</p>
      <ul className="mt-2 flex flex-wrap gap-2 text-sm">{value.map((s) => <li key={s} className="flex items-center gap-2 rounded-lg border border-[var(--line)] bg-white px-3 py-1.5">{s}{editable && <button type="button" aria-label={`Remove ${s}`} className="text-[var(--muted)] hover:text-red-700" onClick={() => onChange(value.filter((x) => x !== s))}>Remove</button>}</li>)}{!value.length && <li className="text-[var(--muted)]">None chosen.</li>}</ul>
      {editable && value.length < 12 && <div className="mt-3 max-w-sm"><TextInput aria-label="Find a tool to add" placeholder="Find a tool to add" value={q} onChange={(e) => setQ(e.target.value)} />{found.length > 0 && <ul className={`${panel} mt-1 divide-y divide-[var(--line)] text-sm`}>{found.filter((f) => !value.includes(f.slug)).map((f) => <li key={f.slug}><button type="button" className="w-full px-3 py-2 text-left hover:bg-[var(--bg)]" onClick={() => { onChange([...value, f.slug]); setQ(""); }}>{f.name}</button></li>)}</ul>}</div>}
    </div>
  );
}

function Share({ drafts }: { drafts: ShareDraft[] }) {
  const [copied, setCopied] = useState("");
  return (
    <div className="space-y-5">
      <p className="text-sm text-[var(--muted)]">Starting points built from the article. Nothing is posted for you. Links carry a source tag, so you can see which channel sends readers.</p>
      {drafts.map((d) => (
        <section key={d.channel} className={`${panel} p-4`}>
          <div className="flex items-center justify-between gap-3"><h3 className="font-semibold">{d.channel}</h3><Button variant="secondary" onClick={() => { navigator.clipboard.writeText(d.text).then(() => { setCopied(d.channel); setTimeout(() => setCopied(""), 2000); }).catch(() => setCopied("")); }}>{copied === d.channel ? "Copied" : "Copy"}</Button></div>
          <pre className="mt-3 whitespace-pre-wrap break-words font-[inherit] text-sm">{d.text}</pre>
          <p className={hint}>{d.tip}</p>
        </section>
      ))}
    </div>
  );
}
