// File: scripts/seo-audit.mjs
// Purpose: Check every public page the way a crawler sees it, and write docs/SEO_AUDIT.md.
// Usage:  npm run build && npm start      then, in a second window:  npm run seo:audit
//         npm run seo:audit -- https://www.launchlayer.me    checks the live site (reads only)

import { writeFileSync } from "node:fs";

const base = (process.argv[2] ?? "http://localhost:3000").replace(/\/$/, "");
const UA = { "User-Agent": "LaunchLayerSeoAudit/1.0 (own-site check)" };
const get = (p) => fetch(base + p, { headers: UA, redirect: "manual" });
const pathOf = (u) => { const x = new URL(u, base); return (x.pathname.replace(/\/$/, "") || "/") + x.search; };
const text = (h) => h.replace(/&#x27;|&apos;|&#39;/g, "'").replace(/&amp;/g, "&").replace(/&quot;/g, '"');
const attr = (tag, n) => text(tag?.match(new RegExp(`${n}="([^"]*)"`))?.[1] ?? "");

const sitemap = await (await get("/sitemap.xml")).text();
const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
const origin = new URL(listed[0]).origin;
const PRIVATE = ["/billing", "/support", "/ops", "/admin", "/studio", "/account", "/saved", "/sign-in", "/maker", "/leaving", "/tools?q=video", "/ask"];
const queue = [...new Set([...listed.map((u) => pathOf(u)), ...PRIVATE])];
const pages = new Map();
const inbound = new Map();

async function visit(p) {
  const t0 = performance.now();
  const res = await get(p);
  const html = res.status === 200 ? await res.text() : "";
  const ms = Math.round(performance.now() - t0);
  const head = html.slice(0, html.indexOf("</head>") + 7 || undefined);
  const main = html.match(/<main[\s\S]*<\/main>/)?.[0] ?? "";
  const meta = (n) => attr(html.match(new RegExp(`<meta (?:name|property)="${n}"[^>]*>`))?.[0], "content");
  const ld = [...html.matchAll(/<script type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].flatMap((m) => { try { const j = JSON.parse(m[1]); return (Array.isArray(j) ? j : j["@graph"] ?? [j]).map((x) => x["@type"]); } catch { return ["INVALID"]; } });
  const links = [...new Set([...html.matchAll(/<a [^>]*href="(\/[^"#]*|#[^"]*)/g)].map((m) => m[1]).filter((h) => h.startsWith("/")).map((h) => pathOf(text(h))))];
  for (const l of links) if (l !== p) inbound.set(l, (inbound.get(l) ?? 0) + 1);
  pages.set(p, {
    status: res.status, ms, title: text(html.match(/<title>([^<]*)<\/title>/)?.[1] ?? ""), desc: meta("description"), canonical: attr(html.match(/<link rel="canonical"[^>]*>/)?.[0], "href"),
    noindex: /noindex/.test(meta("robots")), h1: (html.match(/<h1[\s>]/g) ?? []).length, words: main.replace(/<script[\s\S]*?<\/script>/g, " ").replace(/<[^>]+>/g, " ").split(/\s+/).filter((w) => /\w/.test(w)).length,
    ld: ld.filter((t) => !["Organization", "WebSite"].includes(t)), og: Boolean(meta("og:title") && meta("og:image")), noAlt: (html.match(/<img (?![^>]*alt=)[^>]*>/g) ?? []).length, links, head: head.length,
  });
}
while (queue.length) await Promise.all(queue.splice(0, 8).map(visit));

// Every internal link must lead somewhere.
const targets = [...inbound.keys()].filter((l) => !pages.has(l) && !l.startsWith("/_next") && !l.startsWith("/api/"));
const broken = [];
for (let i = 0; i < targets.length; i += 8) await Promise.all(targets.slice(i, i + 8).map(async (l) => { const r = await get(l); await r.body?.cancel(); if (r.status >= 400) broken.push([l, r.status]); }));

const count = (k) => { const m = new Map(); for (const [p, x] of pages) if (!x.noindex && x[k]) m.set(x[k], [...(m.get(x[k]) ?? []), p]); return m; };
const titles = count("title");
const descs = count("desc");
const inMap = new Set(listed.map(pathOf));
const rows = [...pages].map(([p, x]) => {
  const e = [], w = [];
  if (x.status !== 200) e.push(`answers ${x.status}`);
  else {
    if (inMap.has(p) && x.noindex) e.push("in the sitemap but noindex");
    if (!x.noindex && x.canonical !== origin + (p === "/" ? "" : p) && x.canonical !== origin + p) e.push(`canonical is ${x.canonical || "missing"}`);
    if (x.h1 !== 1) (x.noindex ? w : e).push(`${x.h1} main headings`);
    if (x.ld.includes("INVALID")) e.push("broken structured data");
    if (x.noAlt) e.push(`${x.noAlt} images without alt`);
    if (!x.noindex) {
      if (!x.title) e.push("no title"); else if (x.title.length > 65) w.push(`title ${x.title.length} characters`);
      if (!x.desc) e.push("no description"); else if (x.desc.length < 70 || x.desc.length > 165) w.push(`description ${x.desc.length} characters`);
      if (titles.get(x.title)?.length > 1) e.push("duplicate title");
      if (descs.get(x.desc)?.length > 1) e.push("duplicate description");
      if (x.words < 150) w.push(`only ${x.words} words`);
      if (!x.og) w.push("no share card");
      if (!inbound.get(p)) w.push("no internal links to it");
    }
  }
  return { p, x, e, w };
});
const errors = rows.filter((r) => r.e.length), warns = rows.filter((r) => r.w.length);
const cell = (s) => String(s).replace(/\|/g, "\\|");
const md = `# SEO audit

Made by \`npm run seo:audit\` on ${new Date().toISOString().slice(0, 10)} against ${base}. Run it again after changes.

- Pages checked: **${rows.length}** (${listed.length} in the sitemap, plus private and filtered pages)
- Pages with errors: **${errors.length}**. Pages with warnings: **${warns.length}**
- Internal links checked: **${inbound.size}** addresses, **${broken.length}** broken
- Canonical address: ${origin}

"Words" counts everything in the main area, including labels. A warning is something to look at, not proof of a problem. No tool can promise a ranking.

${errors.length || broken.length ? `## Errors\n\n${[...errors.map((r) => `- \`${r.p}\`: ${r.e.join("; ")}`), ...broken.map(([l, s]) => `- Broken link to \`${l}\` (${s})`)].join("\n")}\n` : "## Errors\n\nNone.\n"}
## Every page

| Page | Status | Indexed | Title | Description | Words | Links in | Structured data | Notes |
|---|---|---|---|---|---|---|---|---|
${rows.map(({ p, x, e, w }) => `| \`${cell(p)}\` | ${x.status} | ${x.status !== 200 ? "–" : x.noindex ? "No" : "Yes"} | ${x.title.length} | ${x.desc.length} | ${x.words} | ${inbound.get(p) ?? 0} | ${[...new Set(x.ld)].join(", ") || "–"} | ${cell([...e.map((s) => `**${s}**`), ...w].join("; ")) || "Fine"} |`).join("\n")}
`;
writeFileSync(new URL("../docs/SEO_AUDIT.md", import.meta.url), md);
console.log(`${rows.length} pages, ${errors.length} with errors, ${warns.length} with warnings, ${broken.length} broken links. Written to docs/SEO_AUDIT.md`);
for (const r of errors) console.log("ERROR", r.p, r.e.join("; "));
for (const [l, s] of broken) console.log("BROKEN", l, s);
process.exitCode = errors.length || broken.length ? 1 : 0;
