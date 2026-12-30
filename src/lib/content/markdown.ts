// File: src/lib/content/markdown.ts
// Purpose: Small Markdown subset → typed tree. Rendered as React elements (never raw HTML), so
// article text cannot inject markup even if an AI draft or a pasted source contains it.
// Supports: ## ### headings, paragraphs, - and 1. lists, > quotes, ``` code, | tables |,
// **bold**, *italic*, `code`, [links](https://…), and [^1] citations.

import { slugify } from "./text";

export type Inline =
  | { t: "text"; v: string }
  | { t: "code"; v: string }
  | { t: "strong" | "em"; c: Inline[] }
  | { t: "link"; href: string; external: boolean; c: Inline[] }
  | { t: "cite"; n: number };

export type Block =
  | { t: "heading"; level: 2 | 3; id: string; c: Inline[]; text: string }
  | { t: "p" | "quote"; c: Inline[] }
  | { t: "list"; ordered: boolean; items: Inline[][] }
  | { t: "code"; v: string }
  | { t: "table"; head: Inline[][]; rows: Inline[][][] };

/** https links and internal paths only. javascript:, data: and protocol-relative URLs stay plain text. */
export function safeHref(raw: string): { href: string; external: boolean } | null {
  const href = raw.trim();
  if (/^\/(?![/\\])/.test(href) || /^#[\w-]+$/.test(href)) return { href, external: false };
  try {
    const u = new URL(href);
    return u.protocol === "https:" && !u.username ? { href: u.toString(), external: true } : null;
  } catch {
    return null;
  }
}

const INLINE = /(`[^`\n]+`)|\[\^(\d{1,2})\]|\[([^\]\n]{1,300})\]\(([^)\s]{1,500})\)|\*\*([^*\n]+(?:\*(?!\*)[^*\n]*)*)\*\*|\*([^*\s][^*\n]*)\*/g;

export function parseInline(s: string, depth = 0): Inline[] {
  if (depth > 3) return [{ t: "text", v: s }];
  const out: Inline[] = [];
  let last = 0;
  for (const m of s.matchAll(INLINE)) {
    const at = m.index;
    if (at > last) out.push({ t: "text", v: s.slice(last, at) });
    if (m[1]) out.push({ t: "code", v: m[1].slice(1, -1) });
    else if (m[2]) out.push({ t: "cite", n: Number(m[2]) });
    else if (m[3] !== undefined && m[4] !== undefined) {
      const link = safeHref(m[4]);
      const c = parseInline(m[3], depth + 1);
      if (link) out.push({ t: "link", ...link, c });
      else out.push(...c);
    } else if (m[5]) out.push({ t: "strong", c: parseInline(m[5], depth + 1) });
    else if (m[6]) out.push({ t: "em", c: parseInline(m[6], depth + 1) });
    last = at + m[0].length;
  }
  if (last < s.length) out.push({ t: "text", v: s.slice(last) });
  return out;
}

export function inlineText(c: Inline[]): string {
  return c.map((x) => (x.t === "text" || x.t === "code" ? x.v : x.t === "cite" ? "" : inlineText(x.c))).join("");
}

const cells = (line: string) => line.trim().replace(/^\||\|$/g, "").split("|").map((x) => parseInline(x.trim()));
const isTableRule = (line: string) => /^\s*\|?[\s:|-]*-{3,}[\s:|-]*\|?\s*$/.test(line) && line.includes("|");

export function parseMarkdown(src: string): Block[] {
  const lines = src.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  const ids = new Map<string, number>();
  let i = 0;
  const special = (l: string) => /^(#{1,6}\s|>\s?|[-*]\s+|\d{1,3}[.)]\s+|```)/.test(l.trimStart());
  while (i < lines.length) {
    const line = lines[i]!;
    const t = line.trim();
    if (!t) { i++; continue; }
    if (t.startsWith("```")) {
      const body: string[] = [];
      for (i++; i < lines.length && !lines[i]!.trim().startsWith("```"); i++) body.push(lines[i]!);
      i++;
      blocks.push({ t: "code", v: body.join("\n") });
      continue;
    }
    const h = /^(#{1,6})\s+(.*?)\s*#*$/.exec(t);
    if (h) {
      const c = parseInline(h[2]!);
      const text = inlineText(c).trim();
      const base = slugify(text) || "section";
      const n = (ids.get(base) ?? 0) + 1;
      ids.set(base, n);
      // The page title is the only H1, so "#" in the body becomes an H2.
      blocks.push({ t: "heading", level: h[1]!.length <= 2 ? 2 : 3, id: n > 1 ? `${base}-${n}` : base, c, text });
      i++;
      continue;
    }
    if (t.startsWith(">")) {
      const body: string[] = [];
      for (; i < lines.length && lines[i]!.trim().startsWith(">"); i++) body.push(lines[i]!.trim().replace(/^>\s?/, ""));
      blocks.push({ t: "quote", c: parseInline(body.join(" ")) });
      continue;
    }
    if (t.includes("|") && i + 1 < lines.length && isTableRule(lines[i + 1]!)) {
      const head = cells(t);
      const rows: Inline[][][] = [];
      for (i += 2; i < lines.length && lines[i]!.includes("|") && lines[i]!.trim(); i++) {
        const row = cells(lines[i]!);
        rows.push(head.map((_, k) => row[k] ?? []));
      }
      blocks.push({ t: "table", head, rows });
      continue;
    }
    const li = /^([-*]|\d{1,3}[.)])\s+/.exec(t);
    if (li) {
      const ordered = /\d/.test(li[1]!);
      const re = ordered ? /^\d{1,3}[.)]\s+/ : /^[-*]\s+/;
      const items: string[] = [];
      for (; i < lines.length; i++) {
        const l = lines[i]!.trim();
        if (re.test(l)) items.push(l.replace(re, ""));
        else if (l && items.length && /^\s{2,}/.test(lines[i]!) && !special(l)) items[items.length - 1] += ` ${l}`;
        else break;
      }
      blocks.push({ t: "list", ordered, items: items.map((x) => parseInline(x)) });
      continue;
    }
    const para: string[] = [t];
    for (i++; i < lines.length && lines[i]!.trim() && !special(lines[i]!) && !(lines[i]!.includes("|") && isTableRule(lines[i + 1] ?? "")); i++) para.push(lines[i]!.trim());
    blocks.push({ t: "p", c: parseInline(para.join(" ")) });
  }
  return blocks;
}

function walk(c: Inline[], fn: (x: Inline) => void): void {
  for (const x of c) {
    fn(x);
    if (x.t === "strong" || x.t === "em" || x.t === "link") walk(x.c, fn);
  }
}

function runs(b: Block): Inline[][] {
  if (b.t === "code") return [];
  if (b.t === "list") return b.items;
  if (b.t === "table") return [...b.head, ...b.rows.flat()];
  return [b.c];
}

export interface BodyFacts {
  words: number;
  text: string;
  /** Prose units (paragraph, list item, table row) with the citations they carry. */
  units: Array<{ text: string; cites: number[] }>;
  citations: number[];
  internalLinks: string[];
  externalLinks: string[];
  headings: Array<{ level: number; id: string; text: string }>;
}

export function analyseBody(src: string): BodyFacts {
  const blocks = parseMarkdown(src);
  const units: BodyFacts["units"] = [];
  const citations: number[] = [];
  const internal = new Set<string>();
  const external = new Set<string>();
  const headings: BodyFacts["headings"] = [];
  const unit = (parts: Inline[][]) => {
    const cites: number[] = [];
    for (const p of parts) walk(p, (x) => {
      if (x.t === "cite") { cites.push(x.n); citations.push(x.n); }
      if (x.t === "link") (x.external ? external : internal).add(x.href);
    });
    units.push({ text: parts.map(inlineText).join(" ").trim(), cites });
  };
  for (const b of blocks) {
    if (b.t === "heading") headings.push({ level: b.level, id: b.id, text: b.text });
    else if (b.t === "list") b.items.forEach((x) => unit([x]));
    else if (b.t === "table") { unit(b.head); b.rows.forEach((r) => unit(r)); }
    else if (b.t !== "code") runs(b).forEach((x) => unit([x]));
  }
  const text = [...headings.map((h) => h.text), ...units.map((u) => u.text)].join("\n");
  return { words: text.split(/\s+/).filter(Boolean).length, text, units, citations, internalLinks: [...internal], externalLinks: [...external], headings };
}
