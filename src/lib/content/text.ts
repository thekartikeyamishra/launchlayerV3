// File: src/lib/content/text.ts
// Purpose: Deterministic text analysis — normalising, intent, language, geography, similarity.
// No AI calls: free, instant, repeatable and explainable.

import type { Intent } from "./types";

const STOP = new Set(
  "a an the for to of and or with my me i is are was be do does did can could should would will how what why which who when where that this these those in on at by it its from into using use used best top good great most any some your you we our they there about get have has need want ai tool tools app apps software online vs versus than then as if not without near".split(" "),
);

export function cleanText(s: string): string {
  return s.normalize("NFKC").replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, " ").replace(/\s+/g, " ").trim();
}

export function stem(word: string): string {
  let w = word;
  if (w.length > 4 && /ies$/.test(w)) w = w.slice(0, -3) + "y";
  for (const suffix of ["ations", "ation", "ators", "ator", "ating", "ings", "ing", "ers", "er", "ed", "es", "s"]) {
    if (w.length - suffix.length >= 3 && w.endsWith(suffix) && !w.endsWith("ss")) {
      w = w.slice(0, -suffix.length);
      if (suffix.startsWith("at")) w += "at";
      break;
    }
  }
  w = w.replace(/e$/, "");
  return w.length > 4 ? w.replace(/([bdglmnprt])\1$/, "$1") : w;
}

/** Words shared by many unrelated topics count for less when comparing questions. */
const ACTIONS = new Set("generator create make build edit write computer website service platform program work".split(" ").map(stem));
/** Qualifiers narrow a question but say almost nothing about its topic. */
const QUALIFIERS = new Set("free cheap paid easy fast android iphone ios pc windows mobile 2024 2025 2026 2027".split(" ").map(stem));

export function terms(s: string): string[] {
  return cleanText(s)
    .toLowerCase()
    .replace(/[^\p{L}\p{M}\p{N}+#.\s-]/gu, " ")
    .split(/[\s-]+/)
    .map((w) => w.replace(/^\.+|\.+$/g, ""))
    .filter((w) => w.length >= 2 && !STOP.has(w))
    .map(stem)
    .filter((w) => w.length >= 2);
}

const weight = (t: string) => (QUALIFIERS.has(t) ? 0.25 : ACTIONS.has(t) ? 0.5 : 1);
const total = (s: Set<string>) => [...s].reduce((n, t) => n + weight(t), 0);

/** 0–1: how much of the shorter question's meaning is contained in the other. */
export function topicOverlap(a: string, b: string): number {
  const x = new Set(terms(a));
  const y = new Set(terms(b));
  if (x.size === 0 || y.size === 0) return 0;
  let shared = 0;
  for (const t of x) if (y.has(t)) shared += weight(t);
  if (x.size === y.size && [...x].every((t) => y.has(t))) return 1;
  // One shared word is not a topic: "chatgpt vs claude" and "chatgpt vs gemini" differ.
  if (shared < 1.5) return 0;
  return shared / Math.min(total(x), total(y));
}

/** Word-shingle Jaccard similarity for near-duplicate detection on long text. */
export function shingleSimilarity(a: string, b: string, size = 5): number {
  const grams = (s: string) => {
    const w = cleanText(s).toLowerCase().replace(/[^\p{L}\p{M}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);
    const out = new Set<string>();
    for (let i = 0; i + size <= w.length; i++) out.add(w.slice(i, i + size).join(" "));
    return out;
  };
  const x = grams(a);
  const y = grams(b);
  if (x.size === 0 || y.size === 0) return 0;
  let inter = 0;
  for (const g of x) if (y.has(g)) inter++;
  return inter / (x.size + y.size - inter);
}

const INTENT_RULES: Array<[Intent, RegExp]> = [
  ["troubleshooting", /\b(not working|isn'?t working|doesn'?t work|won'?t|error|fix|failed|failing|crash(es|ing)?|stuck|issue|problem with|slow|unable to|can'?t (log|open|connect|load|export))\b|काम नहीं|नहीं चल/i],
  ["comparison", /\b(vs\.?|versus|compared? (to|with)|comparison|difference between|better than|or better)\b/i],
  ["navigational", /\b(log ?in|sign ?in|official (site|website)|dashboard|customer care|contact number)\b/i],
  ["transactional", /\b(buy|price|pricing|cost|coupon|discount|promo code|download|subscribe|subscription|free trial)\b|कीमत/i],
  ["local", /\b(near me|nearby|in my (city|area))\b/i],
  ["commercial", /\b(best|top \d+|top|review|reviews|alternatives?|cheapest|recommend(ed|ation)?|worth it|which)\b|सबसे अच्छा/i],
  ["educational", /\b(how (to|do|can)|tutorial|course|learn|guide|step by step|beginner|kaise)\b|कैसे/i],
];

export function classifyIntent(q: string): Intent {
  for (const [intent, re] of INTENT_RULES) if (re.test(q)) return intent;
  return "informational";
}

export function detectLang(q: string): "en" | "hi" | "hi-Latn" {
  if (/\p{Script=Devanagari}/u.test(q)) return "hi";
  const hits = q.toLowerCase().match(/\b(kaise|kya|kyu|kyun|hai|hain|karna|karne|mein|liye|banaye|banane|konsa|kaun|sabse|accha|chahiye)\b/g);
  return hits && hits.length >= 2 ? "hi-Latn" : "en";
}

const PLACES: Array<[string, RegExp]> = [
  ["India", /\b(india|indian|inr|rupees?|upi|gst|aadhaar|mumbai|delhi|bengaluru|bangalore|hyderabad|chennai|kolkata|pune|hindi|tamil|telugu|marathi|bengali|kannada)\b|₹|भारत/i],
  ["United States", /\b(usa|united states|american|irs)\b/i],
  ["United Kingdom", /\b(uk|united kingdom|british|hmrc)\b/i],
  ["European Union", /\b(eu|europe|european|gdpr)\b/i],
];
export function detectGeo(q: string): string | null {
  return PLACES.find(([, re]) => re.test(q))?.[0] ?? null;
}

/** Contact details and long numbers have no place in demand data. Drop the whole entry. */
export function looksPersonal(q: string): boolean {
  return /[^\s@]+@[^\s@]+\.[^\s@]+/.test(q) || /(?:\d[\s().+-]*){8,}/.test(q) || /\b(my (name|password|address|phone|aadhaar|pan) is)\b/i.test(q);
}

export function looksSpam(q: string): boolean {
  return /https?:\/\/|www\.|<[a-z!/]|\b(casino|viagra|porn|betting tips|escort|loan offer|backlinks? for sale)\b/i.test(q) || /(.)\1{7,}/.test(q);
}

export function slugify(s: string): string {
  return cleanText(s).toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80).replace(/-+$/, "");
}
