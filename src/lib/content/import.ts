// File: src/lib/content/import.ts
// Purpose: Parse question lists and search-performance exports (Google Search Console, Bing, or a
// plain list). Works without any paid API or credentials.

import { cleanText } from "./text";

export interface ImportedRow {
  text: string;
  impressions: number | null;
  clicks: number | null;
  position: number | null;
}

/** RFC 4180-style CSV/TSV: quoted fields, escaped quotes, newlines inside quotes. */
export function parseDelimited(src: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]!;
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') { field += '"'; i++; }
      else if (ch === '"') quoted = false;
      else field += ch;
    } else if (ch === '"' && field === "") quoted = true;
    else if (ch === delimiter) { row.push(field); field = ""; }
    else if (ch === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else if (ch !== "\r") field += ch;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((c) => c.trim()));
}

function num(v: string | undefined): number | null {
  if (v === undefined) return null;
  const s = v.replace(/[,\s%]/g, "");
  if (!s) return null;
  const n = Number(s);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

export const MAX_IMPORT_ROWS = 1000;

export function parseImport(raw: string): ImportedRow[] {
  const src = raw.replace(/^\uFEFF/, "").slice(0, 2_000_000);
  const first = src.split("\n", 1)[0]?.toLowerCase() ?? "";
  const looksTabular = /(query|queries|question|keyword|search term)/.test(first) && /[,\t;]/.test(first);
  let rows: ImportedRow[];
  if (looksTabular) {
    const delimiter = first.includes("\t") ? "\t" : first.includes(";") && !first.includes(",") ? ";" : ",";
    const [head = [], ...body] = parseDelimited(src, delimiter);
    const col = (re: RegExp) => head.findIndex((h) => re.test(h.trim().toLowerCase()));
    const q = col(/quer|question|keyword|search term/);
    const imp = col(/impression/);
    const clk = col(/^clicks?$/);
    const pos = col(/position/);
    rows = body.map((r) => ({ text: cleanText(r[q] ?? ""), impressions: imp < 0 ? null : num(r[imp]), clicks: clk < 0 ? null : num(r[clk]), position: pos < 0 ? null : num(r[pos]) }));
  } else {
    rows = src.split("\n").map((l) => ({ text: cleanText(l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, "")), impressions: null, clicks: null, position: null }));
  }
  const seen = new Set<string>();
  return rows
    .filter((r) => r.text.length >= 3 && r.text.length <= 300 && !seen.has(r.text.toLowerCase()) && Boolean(seen.add(r.text.toLowerCase())))
    .slice(0, MAX_IMPORT_ROWS);
}
