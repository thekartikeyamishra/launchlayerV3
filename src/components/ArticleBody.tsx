// File: src/components/ArticleBody.tsx
// Purpose: Renders article Markdown as React elements. No raw HTML is ever inserted.

import Link from "next/link";
import type { ReactNode } from "react";
import { parseMarkdown, type Inline } from "@/lib/content/markdown";

function inline(c: Inline[], sources: number): ReactNode[] {
  return c.map((x, i) => {
    switch (x.t) {
      case "text": return x.v;
      case "code": return <code key={i} className="rounded bg-[var(--line)]/60 px-1 py-0.5 font-mono text-[0.88em]">{x.v}</code>;
      case "strong": return <strong key={i} className="font-semibold">{inline(x.c, sources)}</strong>;
      case "em": return <em key={i}>{inline(x.c, sources)}</em>;
      case "cite":
        return x.n >= 1 && x.n <= sources
          ? <sup key={i} className="whitespace-nowrap">{"\u2060"}<a href={`#source-${x.n}`} aria-label={`Source ${x.n}`} className="font-semibold text-[var(--trust-strong)] no-underline hover:underline">[{x.n}]</a></sup>
          : <sup key={i} className="ml-0.5 font-semibold text-red-700">[{x.n}?]</sup>;
      case "link":
        return x.external
          ? <a key={i} href={x.href} target="_blank" rel="noopener">{inline(x.c, sources)}</a>
          : <Link key={i} href={x.href}>{inline(x.c, sources)}</Link>;
    }
  });
}

export default function ArticleBody({ body, sources }: { body: string; sources: number }) {
  return (
    <div className="article-body">
      {parseMarkdown(body).map((b, i) => {
        switch (b.t) {
          case "heading": return b.level === 2 ? <h2 key={i} id={b.id}>{inline(b.c, sources)}</h2> : <h3 key={i} id={b.id}>{inline(b.c, sources)}</h3>;
          case "p": return <p key={i}>{inline(b.c, sources)}</p>;
          case "quote": return <blockquote key={i}>{inline(b.c, sources)}</blockquote>;
          case "code": return <pre key={i} tabIndex={0}><code>{b.v}</code></pre>;
          case "list": {
            const items = b.items.map((it, k) => <li key={k}>{inline(it, sources)}</li>);
            return b.ordered ? <ol key={i}>{items}</ol> : <ul key={i}>{items}</ul>;
          }
          case "table":
            return (
              <div key={i} className="table-wrap" tabIndex={0} role="region" aria-label="Table">
                <table>
                  <thead><tr>{b.head.map((h, k) => <th key={k} scope="col">{inline(h, sources)}</th>)}</tr></thead>
                  <tbody>{b.rows.map((r, k) => <tr key={k}>{r.map((d, j) => <td key={j}>{inline(d, sources)}</td>)}</tr>)}</tbody>
                </table>
              </div>
            );
        }
      })}
    </div>
  );
}
