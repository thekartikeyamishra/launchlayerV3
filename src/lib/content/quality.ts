// File: src/lib/content/quality.ts
// Purpose: Pre-publication checks. "block" stops review and publishing; "warn" needs a human look.
// These catch process failures. They do not prove an article is true or original: a person does that.

import { analyseBody } from "./markdown";
import { cleanText, shingleSimilarity, terms, topicOverlap } from "./text";
import type { ArticleContent } from "./types";

export interface Check {
  id: string;
  label: string;
  level: "pass" | "warn" | "block";
  detail: string;
}

export interface QualityContext {
  today: string;
  /** Other articles, excluding this one. */
  others: Array<{ title: string; slug: string; body: string }>;
}

export const STALE_DAYS = 90;
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

const FIGURE = /(\d+(?:[.,]\d+)*\s?(%|percent|million|billion|crore|lakh|users|customers|times|x\b)|[$€£₹]\s?\d|\baccording to\b|\bstud(y|ies)\b|\bresearch shows\b|\bsurvey)/i;
const SUPERLATIVE = /\b(the best|the fastest|the most|the only|number one|#1|unbeatable|perfect|guaranteed?|100% (accurate|safe|free)|always works|never fails|revolutionary|game-?changer)\b/i;
const TESTED = /\b(we|i|our team) (?:\w+ )?(tested|tried|measured|benchmarked|spent \d+)|\b(in|during) our (tests?|testing|benchmarks?)\b|\bhands-on (test|testing|review)\b/i;
const PLACEHOLDER = /\b(lorem ipsum|TODO|TBD|FIXME|XXX)\b|\[(insert|add|your|source needed|citation needed|unverified)[^\]]*\]|\bas an ai (language )?model\b|\bmy knowledge cutoff\b/i;
const PRICE = /([$€£₹]\s?\d|\b\d+\s?(usd|inr|eur|gbp|rupees|dollars)\b|\bper (month|year|user|seat)\b)/i;

const quote = (s: string) => `“${cleanText(s).slice(0, 110)}${s.length > 110 ? "…" : ""}”`;
const list = (xs: string[], max = 3) => xs.slice(0, max).map(quote).join("; ") + (xs.length > max ? ` and ${xs.length - max} more` : "");

export function checkArticle(a: ArticleContent, ctx: QualityContext): Check[] {
  const f = analyseBody(a.body);
  const out: Check[] = [];
  const add = (id: string, label: string, level: Check["level"], detail: string) => out.push({ id, label, level, detail });
  const cited = new Set(f.citations);

  add("title", "Title length", a.title.length <= 70 ? "pass" : "warn", `${a.title.length} characters${a.title.length > 70 ? ". Search results may cut it off" : ""}`);
  const d = a.description.length;
  add("description", "Meta description", d === 0 ? "block" : d < 70 || d > 160 ? "warn" : "pass", d === 0 ? "Write a description for search and social previews" : `${d} characters (70–160 works best)`);

  add("substance", "Substance", f.words < 200 ? "block" : f.words < 400 ? "warn" : "pass", f.words < 200 ? `${f.words} words is too thin to be useful` : `${f.words} words. Length is not a goal; completeness is`);
  add("original", "Original contribution", a.originalContribution.length >= 40 ? "pass" : "block", a.originalContribution.length >= 40 ? "Stated" : "Say what this adds that its sources do not (at least 40 characters). If nothing, do not publish it");

  const placeholders = f.units.filter((u) => PLACEHOLDER.test(u.text)).map((u) => u.text);
  add("placeholders", "Unfinished text", placeholders.length ? "block" : "pass", placeholders.length ? list(placeholders) : "None found");

  const bad = [...cited].filter((n) => n < 1 || n > a.sources.length);
  const unused = a.sources.map((_, i) => i + 1).filter((n) => !cited.has(n));
  const needs = ["comparison", "review", "research"].includes(a.kind) ? 2 : 1;
  add("sources", "Sources", a.sources.length < needs ? "block" : a.sources.some((s) => s.type === "primary") ? "pass" : "warn", a.sources.length < needs ? `Add at least ${needs} source${needs > 1 ? "s" : ""} for this kind of article` : a.sources.some((s) => s.type === "primary") ? `${a.sources.length} in the ledger` : "No primary source (official docs, original data)");
  add("citations", "Citations", bad.length ? "block" : cited.size === 0 ? "block" : unused.length ? "warn" : "pass", bad.length ? `[^${bad.join("], [^")}] point to sources that do not exist` : cited.size === 0 ? "No [^1] citations in the text" : unused.length ? `Source ${unused.join(", ")} is never cited` : "Every citation resolves");

  const uncited = f.units.filter((u) => u.cites.length === 0 && FIGURE.test(u.text)).map((u) => u.text);
  add("claims", "Figures and research claims", uncited.length ? "warn" : "pass", uncited.length ? `No citation on: ${list(uncited)}` : "Figures carry citations");
  const hype = f.units.filter((u) => SUPERLATIVE.test(u.text)).map((u) => u.text);
  add("superlatives", "Superlatives", hype.length ? "warn" : "pass", hype.length ? `Support or soften: ${list(hype)}` : "None found");

  const claimsTests = f.units.filter((u) => TESTED.test(u.text)).map((u) => u.text);
  add("testing", "Testing claims", claimsTests.length && a.testEvidence.length < 40 ? "block" : "pass", claimsTests.length && a.testEvidence.length < 40 ? `The text claims hands-on testing but no test record is filled in: ${list(claimsTests, 1)}` : claimsTests.length ? "Backed by a test record" : "No testing claimed");

  if (["comparison", "review", "research"].includes(a.kind)) {
    const has = f.headings.some((h) => /\b(method|methodology|how we (chose|compared|tested|picked|checked))\b/i.test(h.text));
    add("method", "Methodology", has ? "pass" : "block", has ? "Explained" : "Add a section such as “How we compared” explaining the method");
  }
  const limits = /\b(limit(s|ations?)?|drawbacks?|downsides?|caveats?|does not|doesn't|cannot|can't|not suitable|trade-?offs?)\b/i.test(f.text);
  add("limits", "Limitations", limits ? "pass" : "warn", limits ? "Mentioned" : "Nothing says when this advice does not apply");

  const sameTitle = ctx.others.find((o) => cleanText(o.title).toLowerCase() === cleanText(a.title).toLowerCase());
  const near = ctx.others.map((o) => ({ o, s: topicOverlap(a.title, o.title) })).sort((x, y) => y.s - x.s)[0];
  add("dupTitle", "Overlap with other titles", sameTitle ? "block" : near && near.s >= 0.75 ? "warn" : "pass", sameTitle ? "Another article has this exact title" : near && near.s >= 0.75 ? `Very close to “${near.o.title}”. Consider merging` : "Distinct");
  const dup = ctx.others.map((o) => ({ o, s: shingleSimilarity(a.body, o.body) })).sort((x, y) => y.s - x.s)[0];
  add("dupBody", "Repeated text", dup && dup.s >= 0.4 ? "block" : dup && dup.s >= 0.12 ? "warn" : "pass", dup && dup.s >= 0.12 ? `${Math.round(dup.s * 100)}% of phrases also appear in “${dup.o.title}”` : "Not found in our other articles. This does not check the wider web");

  const key = terms(a.title);
  const bodyTerms = terms(f.text);
  const counts = new Map<string, number>();
  for (const t of bodyTerms) counts.set(t, (counts.get(t) ?? 0) + 1);
  const heavy = key.map((t) => ({ t, share: (counts.get(t) ?? 0) / Math.max(1, bodyTerms.length) })).filter((x) => x.share > 0.06 && bodyTerms.length > 100);
  add("stuffing", "Keyword repetition", heavy.length ? "warn" : "pass", heavy.length ? `“${heavy[0]!.t}” is ${(heavy[0]!.share * 100).toFixed(1)}% of meaningful words. Vary the wording` : "Natural");

  add("links", "Internal links", f.internalLinks.length ? "pass" : "warn", f.internalLinks.length ? `${f.internalLinks.length} found` : "Link to at least one relevant tool or guide");

  const age = a.lastVerified ? daysBetween(a.lastVerified, ctx.today) : null;
  add("verified", "Last verified", age === null || age < 0 ? "block" : age > STALE_DAYS ? "warn" : "pass", age === null ? "Set the date you last checked the facts" : age < 0 ? "The date is in the future" : `${age} day${age === 1 ? "" : "s"} ago`);
  if (PRICE.test(f.text)) {
    const old = a.sources.filter((s) => daysBetween(s.accessedOn, ctx.today) > 30);
    add("prices", "Prices", old.length ? "warn" : "pass", old.length ? "Prices are mentioned, and some sources were last opened over 30 days ago" : "Sources opened within 30 days");
  }
  return out;
}

export const blockers = (checks: Check[]) => checks.filter((c) => c.level === "block");
