// File: src/components/studio/Articles.tsx
// Purpose: The editorial pipeline: every article, grouped by what it needs next.

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { ARTICLE_KINDS, KIND_LABELS, type Article, type ArticleKind, type ArticleStatus } from "@/lib/content/types";
import { STATUS_LABELS } from "@/lib/content/workflow";
import { formatDay, formatStamp } from "@/lib/dates";
import { can } from "@/lib/roles";
import { Button, EmptyState, Skeleton, TextInput } from "../ui";
import { NoticeBar, panel, useAction, useApi } from "./client";

type Row = Omit<Article, "body" | "sources" | "brief"> & { sourceCount: number };
const ORDER: ArticleStatus[] = ["IN_REVIEW", "APPROVED", "SCHEDULED", "UPDATE_REQUIRED", "DRAFT", "PUBLISHED", "ARCHIVED"];

export default function Articles() {
  const { call, role } = useApi();
  const router = useRouter();
  const { busy, notice, setNotice, run } = useAction();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<ArticleKind>("guide");

  const load = useCallback(async () => {
    try { setRows((await call<{ articles: Row[] }>("/api/studio/articles")).articles); }
    catch (e) { setNotice({ tone: "error", text: (e as Error).message }); setRows([]); }
  }, [call, setNotice]);
  useEffect(() => { void load(); }, [load]);

  return (
    <div className="space-y-6">
      {can(role, "content") && (
        <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); void run("create", async () => { const { article } = await call<{ article: { id: string } }>("/api/studio/articles", { title, kind }); router.push(`/studio/articles/${article.id}`); }); }}>
          <label className="min-w-60 flex-1 text-sm font-medium">New article<TextInput value={title} placeholder="Working title" maxLength={120} onChange={(e) => setTitle(e.target.value)} /></label>
          <label className="text-sm font-medium">Type<select value={kind} onChange={(e) => setKind(e.target.value as ArticleKind)} className="block rounded-lg border border-[var(--line)] bg-white px-3 py-2 text-sm font-normal">{ARTICLE_KINDS.map((k) => <option key={k} value={k}>{KIND_LABELS[k]}</option>)}</select></label>
          <Button type="submit" disabled={Boolean(busy) || title.trim().length < 5}>{busy ? "Creating…" : "Create draft"}</Button>
        </form>
      )}
      <NoticeBar notice={notice} />
      {rows === null ? <Skeleton className="h-64" /> : rows.length === 0 ? <EmptyState title="No articles yet" body="Start one from an approved topic, so it answers something people asked. You can also create a blank draft above." /> : ORDER.map((s) => {
        const list = rows.filter((r) => r.status === s);
        if (!list.length) return null;
        return (
          <section key={s} aria-labelledby={`st-${s}`}>
            <h2 id={`st-${s}`} className="font-display font-semibold">{STATUS_LABELS[s]} <span className="font-normal text-[var(--muted)]">{list.length}</span></h2>
            <ul className={`${panel} mt-2 divide-y divide-[var(--line)]`}>
              {list.map((a) => (
                <li key={a.id}><Link href={`/studio/articles/${a.id}`} className="block px-4 py-3 hover:bg-[var(--bg)]"><span className="font-medium">{a.title}</span><span className="block text-sm text-[var(--muted)]">{KIND_LABELS[a.kind]}, {a.sourceCount} {a.sourceCount === 1 ? "source" : "sources"}, {a.status === "SCHEDULED" && a.publishAt ? `goes live after ${formatStamp(a.publishAt)}` : `changed ${formatDay(a.updatedAt)}`}</span></Link></li>
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
