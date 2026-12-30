// File: src/components/studio/SeoHealth.tsx
// Purpose: What search engines measured, and what our own pages get wrong. The two stay separate.

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { findDuplicates, type PageAudit } from "@/lib/content/seo";
import { formatStamp } from "@/lib/dates";
import { can } from "@/lib/roles";
import type { PageRow } from "@/lib/server/connectors";
import type { Submission } from "@/lib/server/indexnow";
import { Button, Skeleton, TextInput } from "../ui";
import { NoticeBar, panel, useAction, useApi } from "./client";

interface Data { siteUrl: string; sitemapUrls: number; indexNow: boolean; metrics: { at: string; pages: PageRow[] } | null; submissions: Submission[]; lastAudit: { at: string; pages: PageAudit[]; total?: number } | null }
const num = (n: number) => n.toLocaleString("en-IN");
const path = (u: string) => { try { return new URL(u).pathname; } catch { return u; } };

export default function SeoHealth() {
  const { call, role } = useApi();
  const { busy, notice, setNotice, run } = useAction();
  const [d, setD] = useState<Data | null>(null);
  const [pages, setPages] = useState<PageAudit[] | null>(null);
  const [progress, setProgress] = useState("");
  const [url, setUrl] = useState("/");
  const load = useCallback(async () => {
    try { const x = await call<Data>("/api/studio/seo"); setD(x); setPages(x.lastAudit?.pages ?? null); }
    catch (e) { setNotice({ tone: "error", text: (e as Error).message }); }
  }, [call, setNotice]);
  useEffect(() => { void load(); }, [load]);

  const scan = () => run("audit", async () => {
    const all: PageAudit[] = [];
    let offset: number | null = 0;
    while (offset !== null) {
      const r: { pages: PageAudit[]; total: number; next: number | null } = await call("/api/studio/seo", { action: "audit", offset });
      all.push(...r.pages);
      setPages([...all]);
      setProgress(`${all.length} of ${r.total}`);
      offset = all.length >= 600 ? null : r.next;
    }
    await call("/api/studio/seo", { action: "finish", pages: all });
    setProgress("");
    const bad = all.filter((p) => p.issues.some((i) => i.level === "error")).length;
    return `${all.length} pages checked. ${bad ? `${bad} have errors.` : "No errors."}`;
  });

  const dup = useMemo(() => (pages ? { title: findDuplicates(pages, "title"), description: findDuplicates(pages, "description") } : null), [pages]);
  if (!d) return <div className="space-y-4"><NoticeBar notice={notice} />{!notice && <Skeleton className="h-64" />}</div>;
  const withIssues = (pages ?? []).filter((p) => p.issues.length).sort((a, b) => Number(b.issues.some((i) => i.level === "error")) - Number(a.issues.some((i) => i.level === "error")));
  const m = d.metrics?.pages ?? [];
  const sum = (k: "clicks" | "impressions" | "prevClicks" | "prevImpressions") => m.reduce((n, p) => n + p[k], 0);
  const losing = m.filter((p) => p.prevClicks >= 5 && p.clicks < p.prevClicks * 0.7).sort((a, b) => b.prevClicks - b.clicks - (a.prevClicks - a.clicks)).slice(0, 10);
  const row = "px-4 py-2.5";

  return (
    <div className="space-y-10">
      <NoticeBar notice={notice} />
      <section aria-labelledby="measured">
        <h2 id="measured" className="font-display text-lg font-bold">Google search, last 28 days</h2>
        {!d.metrics ? <p className="mt-2 max-w-xl text-sm text-[var(--muted)]">No data yet. Connect Search Console in Settings, then use “Collect from sources” in Questions. Nothing is estimated here.</p> : (
          <>
            <p className="mt-1 text-sm text-[var(--muted)]">Measured by Google. Collected {formatStamp(d.metrics.at)}. Compared with the 28 days before.</p>
            <dl className="mt-4 flex flex-wrap gap-x-12 gap-y-4">
              {([["Clicks", sum("clicks"), sum("prevClicks")], ["Impressions", sum("impressions"), sum("prevImpressions")]] as const).map(([k, v, p]) => <div key={k}><dt className="text-sm text-[var(--muted)]">{k}</dt><dd className="font-display text-3xl font-bold tabular-nums">{num(v)}</dd><dd className="text-sm text-[var(--muted)]">{num(p)} before</dd></div>)}
              <div><dt className="text-sm text-[var(--muted)]">Click rate</dt><dd className="font-display text-3xl font-bold tabular-nums">{sum("impressions") ? `${((sum("clicks") / sum("impressions")) * 100).toFixed(1)}%` : "—"}</dd></div>
            </dl>
            {losing.length > 0 && <><h3 className="mt-6 font-semibold">Losing clicks: update these first</h3><ul className={`${panel} mt-2 divide-y divide-[var(--line)] text-sm`}>{losing.map((p) => <li key={p.url} className={`${row} flex justify-between gap-4`}><span className="truncate">{path(p.url)}</span><span className="shrink-0 tabular-nums text-[var(--muted)]">{num(p.prevClicks)} → {num(p.clicks)}</span></li>)}</ul></>}
            <h3 className="mt-6 font-semibold">Top pages</h3>
            <div className={`${panel} relative mt-2 overflow-x-auto`} tabIndex={0} role="region" aria-label="Top pages"><table className="w-full min-w-[34rem] text-left text-sm"><thead className="border-b border-[var(--line)] text-[var(--muted)]"><tr>{["Page", "Clicks", "Impressions", "Position"].map((h, i) => <th key={h} scope="col" className={`${row} font-medium ${i ? "text-right" : ""}`}>{h}</th>)}</tr></thead><tbody className="divide-y divide-[var(--line)]">{m.slice(0, 15).map((p) => <tr key={p.url}><td className={`${row} max-w-xs truncate`}>{path(p.url)}</td><td className={`${row} text-right tabular-nums`}>{num(p.clicks)}</td><td className={`${row} text-right tabular-nums`}>{num(p.impressions)}</td><td className={`${row} text-right tabular-nums`}>{p.position ?? "—"}</td></tr>)}</tbody></table></div>
          </>
        )}
      </section>

      <section aria-labelledby="audit">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div><h2 id="audit" className="font-display text-lg font-bold">Page audit</h2><p className="mt-1 text-sm text-[var(--muted)]">Opens every page in the sitemap ({num(d.sitemapUrls)}) at {d.siteUrl} and checks what crawlers see.{d.lastAudit ? ` Last run ${formatStamp(d.lastAudit.at)}.` : ""}</p></div>
          <Button disabled={Boolean(busy)} onClick={() => void scan()}>{busy === "audit" ? `Checking ${progress || "…"}` : "Check all pages"}</Button>
        </div>
        {pages && (
          <div className="mt-4 space-y-4">
            {withIssues.length === 0 ? <p className="text-sm font-medium text-[var(--trust-strong)]">No issues on the {pages.length} pages checked.</p> : <ul className={`${panel} divide-y divide-[var(--line)] text-sm`}>{withIssues.slice(0, 50).map((p) => <li key={p.url} className={row}><a href={p.url} target="_blank" rel="noopener" className="font-medium hover:underline">{path(p.url)}</a><ul>{p.issues.map((i) => <li key={i.text} className={i.level === "error" ? "text-red-700" : "text-[var(--demand)]"}>{i.level === "error" ? "Error" : "Warning"}: {i.text}</li>)}</ul></li>)}</ul>}
            {withIssues.length > 50 && <p className="text-sm text-[var(--muted)]">And {withIssues.length - 50} more.</p>}
            {dup && (["title", "description"] as const).map((k) => dup[k].length > 0 && <details key={k} className={`${panel} p-4 text-sm`}><summary className="cursor-pointer font-medium">{dup[k].length} repeated {k}{dup[k].length === 1 ? "" : "s"}</summary><ul className="mt-3 space-y-3">{dup[k].slice(0, 20).map((x) => <li key={x.value}><p className="font-medium">{x.value}</p><p className="text-[var(--muted)]">{x.urls.map(path).join(", ")}</p></li>)}</ul></details>)}
          </div>
        )}
      </section>

      <section aria-labelledby="inow">
        <h2 id="inow" className="font-display text-lg font-bold">IndexNow</h2>
        <p className="mt-1 max-w-2xl text-sm text-[var(--muted)]">{d.indexNow ? "Tells Bing and other participating engines about changed pages. Published articles are sent automatically. “Received” does not mean indexed. Google does not use it." : "Not set up. Add INDEXNOW_KEY on the server to notify Bing and other engines when pages change."}</p>
        {d.indexNow && can(role, "content") && <form className="mt-3 flex max-w-md gap-2" onSubmit={(e) => { e.preventDefault(); void run("submit", async () => { const r = await call<{ submission: Submission | null }>("/api/studio/seo", { action: "submit", path: url }); await load(); return r.submission?.message ?? "Nothing sent."; }); }}><TextInput aria-label="Page path" value={url} onChange={(e) => setUrl(e.target.value)} /><Button type="submit" variant="secondary" disabled={Boolean(busy)}>Send</Button></form>}
        {d.submissions.length > 0 && <ul className={`${panel} mt-3 divide-y divide-[var(--line)] text-sm`}>{d.submissions.map((s) => <li key={s.id} className={`${row} flex flex-wrap justify-between gap-x-4`}><span>{s.urls.map(path).join(", ")}</span><span className={s.ok ? "text-[var(--muted)]" : "text-red-700"}>{s.message}, {formatStamp(s.at)}</span></li>)}</ul>}
      </section>
      <p className="max-w-2xl text-sm text-[var(--muted)]">Citations inside ChatGPT, Claude, Gemini or Perplexity are not shown, because no provider reports them reliably. Visits they send do appear in Google Analytics as referrals.</p>
    </div>
  );
}
