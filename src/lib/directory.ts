// File: src/lib/directory.ts
// Purpose: Directory data access + search. Pure functions over editorial seed data merged
// with admin-approved community listings (Firestore REST, public read, cached 10 min).
// Safe for server components and route handlers. No Firebase client SDK here.

import { EDITORIAL_TOOLS } from "./tools-data";
import { failed, resting } from "./rest-guard";
import { TASKS } from "./tasks-data";
import {
  TOOL_CATEGORIES,
  type PricingModel,
  type Task,
  type Tool,
  type ToolCategorySlug,
} from "./directory-types";

const PROJECT_ID = process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID;
const API_KEY = process.env.NEXT_PUBLIC_FIREBASE_API_KEY;

type RestValue = {
  stringValue?: string;
  booleanValue?: boolean;
  arrayValue?: { values?: RestValue[] };
};
interface RestDoc {
  name?: string;
  fields?: Record<string, RestValue>;
}

const CATEGORY_SLUGS = new Set<string>(TOOL_CATEGORIES.map((c) => c.slug));
const PRICING = new Set<string>(["free", "freemium", "paid", "free-trial"]);

function strArr(v?: RestValue): string[] {
  return (v?.arrayValue?.values ?? []).map((x) => x.stringValue ?? "").filter(Boolean);
}

function docToTool(doc: RestDoc): Tool | null {
  const f = doc.fields;
  const slug = doc.name?.split("/").pop();
  if (!f || !slug) return null;
  const category = f.category?.stringValue ?? "";
  const pricing = f.pricing?.stringValue ?? "";
  const url = f.url?.stringValue ?? "";
  if (!CATEGORY_SLUGS.has(category) || !PRICING.has(pricing) || !url.startsWith("https://")) return null;
  return {
    slug,
    name: f.name?.stringValue ?? slug,
    url,
    maker: f.maker?.stringValue ?? "",
    tagline: f.tagline?.stringValue ?? "",
    description: f.description?.stringValue ?? "",
    category: category as ToolCategorySlug,
    tasks: strArr(f.tasks),
    pricing: pricing as PricingModel,
    api: f.api?.booleanValue === true,
    openSource: f.openSource?.booleanValue === true,
    platforms: strArr(f.platforms).length ? strArr(f.platforms) : ["Web"],
    pros: strArr(f.pros),
    cons: strArr(f.cons),
    bestFor: f.bestFor?.stringValue ?? "",
    reviewedAt: f.reviewedAt?.stringValue ?? new Date().toISOString().slice(0, 10),
    source: "community",
    makerVerified: f.makerVerified?.booleanValue === true,
    staffEdited: f.staffEdited?.booleanValue === true,
    hidden: f.hidden?.booleanValue === true,
    noAi: f.noAi?.booleanValue === true,
  };
}

/** Cache tag: a change made in Operations or Studio clears it, so edits show within seconds. */
export const TOOLS_TAG = "tools";

let lastGood: { tools: Tool[]; ok: boolean } = { tools: [], ok: false };
/** False while the database has never answered on this server, so a missing listing may just be unreachable. */
export const communityListingsKnown = () => lastGood.ok || !PROJECT_ID || !API_KEY;

async function fetchCommunityTools(): Promise<Tool[]> {
  if (process.env.NODE_ENV === "development" && process.env.LOCAL_STUDIO === "1") {
    const { getStore } = await import("./server/store");
    const docs = await (await getStore()).list<Tool & { _id: string }>("tools", { withId: true });
    return docs.map((d) => ({ ...d, slug: d._id, source: "community" as const }));
  }
  if (!PROJECT_ID || !API_KEY) return [];
  if (resting()) return lastGood.tools;
  const out: Tool[] = [];
  try {
    let page = "";
    for (let i = 0; i < 10; i++) {
      const res = await fetch(
        `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/tools?pageSize=300&key=${API_KEY}${page ? `&pageToken=${encodeURIComponent(page)}` : ""}`,
        { next: { revalidate: 1800, tags: [TOOLS_TAG] }, signal: AbortSignal.timeout(6000) },
      );
      // Half a list would make real listings vanish. Keep the last complete one.
      if (!res.ok) { failed(); return lastGood.tools; }
      const json = (await res.json()) as { documents?: RestDoc[]; nextPageToken?: string };
      out.push(...(json.documents ?? []).map(docToTool).filter((t): t is Tool => t !== null));
      page = json.nextPageToken ?? "";
      if (!page) break;
    }
  } catch {
    // The built-in listings still work without the community ones.
    failed();
    return lastGood.tools;
  }
  lastGood = { tools: out, ok: true };
  return out;
}

/** Public save counts (toolStats), cached for an hour. Real signals only — never seeded or estimated. */
export async function fetchSaveCounts(): Promise<Map<string, number>> {
  const out = new Map<string, number>();
  if (!PROJECT_ID || !API_KEY || resting()) return out;
  try {
    const res = await fetch(
      `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/toolStats?pageSize=300&key=${API_KEY}`,
      { next: { revalidate: 3600 }, signal: AbortSignal.timeout(6000) },
    );
    if (!res.ok) return out;
    const json = (await res.json()) as { documents?: Array<{ name?: string; fields?: { saveCount?: { integerValue?: string } } }> };
    for (const d of json.documents ?? []) {
      const slug = d.name?.split("/").pop();
      const n = Number(d.fields?.saveCount?.integerValue ?? 0);
      if (slug && n > 0) out.set(slug, n);
    }
  } catch {
    // Counts are an enhancement; lists still render alphabetically.
  }
  return out;
}

/**
 * Editorial entries win on slug collisions, except where a verified maker's correction was approved
 * by an editor. A correction can never change the listing's website. Deduplicated by slug and host.
 */
export function mergeTools(editorial: Tool[], community: Tool[]): Tool[] {
  const hidden = new Set(community.filter((t) => t.hidden).map((t) => t.slug));
  const corrections = new Map(community.filter((t) => t.makerVerified || t.staffEdited).map((t) => [t.slug, t]));
  const base = editorial.map((t) => {
    const c = corrections.get(t.slug);
    if (c?.staffEdited) return { ...c, source: t.source };
    return c && hostOf(c.url) === hostOf(t.url) ? { ...c, url: t.url, source: t.source } : t;
  });
  const seen = new Set<string>();
  const hosts = new Set<string>();
  const out: Tool[] = [];
  for (const t of [...base, ...community]) {
    const host = siteKey(t.url);
    if (hidden.has(t.slug) || seen.has(t.slug) || (t.source === "community" && hosts.has(host))) continue;
    seen.add(t.slug);
    hosts.add(host);
    out.push(t);
  }
  return out;
}

export async function getAllTools(): Promise<Tool[]> {
  return mergeTools(EDITORIAL_TOOLS, await fetchCommunityTools());
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** Many products live on these hosts, so the page counts too, not only the host. */
export const SHARED_HOSTS = /(^|\.)(github\.com|huggingface\.co|chromewebstore\.google\.com|play\.google\.com|apps\.apple\.com|notion\.site|medium\.com|producthunt\.com|sites\.google\.com|facebook\.com|x\.com)$/;
/** What makes two links the same product: the website, or the exact page on a shared one. */
export function siteKey(url: string): string {
  const host = hostOf(url);
  if (!SHARED_HOSTS.test(host)) return host;
  try { const u = new URL(url); return `${host}${u.pathname.replace(/\/+$/, "").toLowerCase()}?${u.searchParams.get("id") ?? ""}`; } catch { return host; }
}

export async function getTool(slug: string): Promise<Tool | null> {
  return (await getAllTools()).find((t) => t.slug === slug) ?? null;
}

export function getTask(slug: string): Task | null {
  return TASKS.find((t) => t.slug === slug) ?? null;
}

export function getCategory(slug: string) {
  return TOOL_CATEGORIES.find((c) => c.slug === slug) ?? null;
}

/** Tools for a task — specialists (task listed first) before generalists, then by name. */
export function toolsForTask(tools: Tool[], taskSlug: string): Tool[] {
  return tools
    .filter((t) => t.tasks.includes(taskSlug))
    .sort((a, b) => a.tasks.indexOf(taskSlug) - b.tasks.indexOf(taskSlug) || a.name.localeCompare(b.name));
}

export function alternativesFor(tools: Tool[], tool: Tool, max = 6): Tool[] {
  return tools
    .filter((t) => t.slug !== tool.slug)
    .map((t) => ({
      t,
      score:
        t.tasks.filter((x) => tool.tasks.includes(x)).length * 2 + (t.category === tool.category ? 3 : 0),
    }))
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.t.name.localeCompare(b.t.name))
    .slice(0, max)
    .map((r) => r.t);
}

// ---------- search ----------

// Everyday words people type mapped to task slugs (intent understanding without an LLM call:
// zero cost per query, instant, deterministic).
const WORDS: Record<string, string[]> = {
  pdf: ["summarize-documents"], summary: ["summarize-documents"], summarise: ["summarize-documents"], summarize: ["summarize-documents"],
  slides: ["make-presentations"], ppt: ["make-presentations"], deck: ["make-presentations"], presentation: ["make-presentations"],
  logo: ["design-logos"], brand: ["design-logos"], thumbnail: ["design-graphics"], poster: ["design-graphics"], instagram: ["design-graphics"],
  image: ["generate-images"], images: ["generate-images"], picture: ["generate-images"], art: ["generate-images"], photo: ["edit-photos"], background: ["edit-photos"],
  video: ["create-videos", "edit-videos-and-podcasts"], reels: ["edit-videos-and-podcasts"], shorts: ["edit-videos-and-podcasts"], youtube: ["edit-videos-and-podcasts"], podcast: ["edit-videos-and-podcasts"], avatar: ["create-videos"],
  transcribe: ["transcribe-audio"], transcription: ["transcribe-audio"], captions: ["transcribe-audio"], subtitles: ["transcribe-audio"],
  voice: ["text-to-speech"], voiceover: ["text-to-speech"], tts: ["text-to-speech"], speech: ["text-to-speech", "transcribe-audio"],
  translate: ["translate-and-dub"], translation: ["translate-and-dub"], hindi: ["translate-and-dub"], dub: ["translate-and-dub"],
  music: ["make-music"], song: ["make-music"], jingle: ["make-music"],
  code: ["write-code"], coding: ["write-code"], programming: ["write-code"], debug: ["write-code"],
  app: ["build-apps-without-code"], website: ["build-apps-without-code"], nocode: ["build-apps-without-code"], "no-code": ["build-apps-without-code"],
  ui: ["design-ui"], ux: ["design-ui"], mockup: ["design-ui"],
  meeting: ["take-meeting-notes"], meetings: ["take-meeting-notes"], notes: ["take-meeting-notes"], zoom: ["take-meeting-notes"],
  research: ["research-with-sources"], papers: ["research-with-sources"], citations: ["research-with-sources"], sources: ["research-with-sources"],
  excel: ["analyze-data"], spreadsheet: ["analyze-data"], csv: ["analyze-data"], data: ["analyze-data"], chart: ["analyze-data"],
  email: ["write-content"], blog: ["write-content"], copy: ["write-content"], essay: ["write-content"], resume: ["write-content"],
  grammar: ["edit-and-proofread"], proofread: ["edit-and-proofread"], rewrite: ["edit-and-proofread"], paraphrase: ["edit-and-proofread"],
  seo: ["marketing-and-seo"], marketing: ["marketing-and-seo"], ads: ["marketing-and-seo"],
  automate: ["automate-workflows"], automation: ["automate-workflows"], workflow: ["automate-workflows"], agent: ["automate-workflows"], agents: ["automate-workflows"],
  support: ["customer-support"], chatbot: ["customer-support"], helpdesk: ["customer-support"], whatsapp: ["customer-support"],
  local: ["run-ai-locally"], offline: ["run-ai-locally"], private: ["run-ai-locally"], privacy: ["run-ai-locally"], "self-host": ["run-ai-locally"], selfhost: ["run-ai-locally"], llama: ["run-ai-locally"],
  upscale: ["edit-photos"], flashcards: ["learn-and-study"], maths: ["learn-and-study"], math: ["learn-and-study"], diagram: ["design-graphics"], flowchart: ["design-graphics"],
  // Hindi (Devanagari) and Hinglish — so search, the assistant and the Telegram bot work for Hindi speakers.
  "अनुवाद": ["translate-and-dub"], anuvad: ["translate-and-dub"],
  "वीडियो": ["create-videos", "edit-videos-and-podcasts"], "फोटो": ["edit-photos"], "तस्वीर": ["generate-images"], "चित्र": ["generate-images"], tasveer: ["generate-images"],
  "वॉइसओवर": ["text-to-speech"], "वॉयसओवर": ["text-to-speech"], "वॉइस": ["text-to-speech"], "वॉयस": ["text-to-speech"], "डबिंग": ["translate-and-dub"], "सबटाइटल": ["transcribe-audio"], "कैप्शन": ["transcribe-audio"],
  "आवाज": ["text-to-speech"], "आवाज़": ["text-to-speech"], awaaz: ["text-to-speech"], awaz: ["text-to-speech"], "बोलकर": ["transcribe-audio"], "लिखना": ["write-content"], likhna: ["write-content"],
  "लोगो": ["design-logos"], "कोड": ["write-code"], "कोडिंग": ["write-code"], "पढ़ाई": ["learn-and-study"], padhai: ["learn-and-study"], "परीक्षा": ["learn-and-study"],
  "मीटिंग": ["take-meeting-notes"], "सारांश": ["summarize-documents"], "प्रेजेंटेशन": ["make-presentations"], "गाना": ["make-music"], gaana: ["make-music"], "संगीत": ["make-music"],
  "ईमेल": ["write-content"], "ग्राहक": ["customer-support"], "व्हाट्सएप": ["customer-support"], "ऑटोमेशन": ["automate-workflows"], "डिज़ाइन": ["design-graphics"], "डिजाइन": ["design-graphics"],
  study: ["learn-and-study"], learn: ["learn-and-study"], tutor: ["learn-and-study"], exam: ["learn-and-study"],
};

/** More everyday words, grouped by the job they point at. */
const MORE: Record<string, string> = {
  "make-presentations": "powerpoint pptx keynote pitch slideshow slide presentations",
  "summarize-documents": "contract tldr book document documents report agreement policy file files",
  "write-content": "letter linkedin caption description descriptions article newsletter story script tweet bio proposal writer writing cv emails blogs patra nibandh",
  "edit-and-proofread": "spelling spellcheck paragraph sentence punctuation plagiarism humanize reword rephrase paraphrasing grammatical",
  "research-with-sources": "literature academic scientific paper journal citation cite thesis fact scholar evidence source",
  "analyze-data": "sheet sheets formula formulas dashboard statistics sales charts graph analytics forecast analysis pivot",
  "generate-images": "illustration illustrations drawing draw sketch cartoon wallpaper pictures anime sticker",
  "design-graphics": "flyer invitation card banner infographic brochure menu graphic graphics certificate posters post",
  "edit-photos": "unblur blur retouch enhance passport selfie crop",
  "design-ui": "wireframe wireframes prototype screen figma screens",
  "create-videos": "animation animated explainer videos",
  "edit-videos-and-podcasts": "reel short silence trim podcasts clip clips",
  "transcribe-audio": "interview recording dictation dictate caption-file subtitle transcript",
  "text-to-speech": "narration narrator aloud audiobook clone",
  "translate-and-dub": "translator dubbing language tamil telugu bengali marathi",
  "make-music": "beat beats singing lyrics remix soundtrack songs",
  "write-code": "bug bugs python javascript java sql api function script-code developer program regex",
  "build-apps-without-code": "landing webpage store ecommerce apps websites",
  "take-meeting-notes": "minutes calls call standup meet",
  "automate-workflows": "connect sync zapier n8n integrate repetitive schedule",
  "customer-support": "bot customer customers enquiry faq tickets",
  "marketing-and-seo": "keyword keywords rank ranking advertise campaign facebook google-ads backlinks",
  "learn-and-study": "homework neet jee upsc quiz tuition school class teach teacher kids english preparation",
  "run-ai-locally": "locally laptop pc gpu ollama llm offline-ai computer",
};
// A Map, not an object: "constructor" is a word people can type, and every object already has one.
const SYNONYMS = new Map<string, string[]>(Object.entries(WORDS));
for (const [task, words] of Object.entries(MORE)) for (const w of words.split(" ")) if (!SYNONYMS.has(w)) SYNONYMS.set(w, [task]);

/** Phrases say more than their words: "voice to text" and "text to voice" share all of them. First match counts most. */
const PHRASES: Array<[RegExp, string]> = [
  [/\b(speech|voice|audio|recordings?|interviews?|call|lecture)\b.*\b(to|into|in) (text|words|writing)\b|\btranscri|\bsubtitles?\b/, "transcribe-audio"],
  [/\btext (to|into|2) (voice|speech|audio)\b|\bread\b.*\b(aloud|to me|out loud)\b|\bvoice ?-?overs?\b|\bclone\b.*\bvoice\b/, "text-to-speech"],
  [/\b(dub|translat\w*)\b/, "translate-and-dub"],
  [/\b(edit|editor|editing|cut|trim|captions?|silence|join|crop)\b.*\b(videos?|reels?|podcasts?|shorts|clips?)\b|\b(videos?|reels?|podcasts?) (edit|editor|editing)\b|\bshorts? from\b/, "edit-videos-and-podcasts"],
  [/\b(music|songs?|soundtrack|beats?|jingle)\b/, "make-music"],
  [/\bthumbnails?\b|\b(instagram|social media|facebook) (posts?|graphics?|design)\b|\b(poster|flyer|invitation|banner|brochure)\b/, "design-graphics"],
  [/\b(text|photos?|images?|pictures?|script|blog) (in)?to (a )?videos?\b|\bvideos? (from|with)\b|\bavatar\b/, "create-videos"],
  [/\b(remove|erase|delete|change|blur|unblur|enhance|restore|repair|upscale|sharpen|retouch|resize|fix|cut out)\b.*\b(photos?|pictures?|images?|pics?|background|selfie)\b|\bpassport\b.*\bphoto|\bphoto (edit|editor|editing)\b/, "edit-photos"],
  [/\blogos?\b/, "design-logos"],
  [/\b(design|mock ?-?up|wireframe|prototype|redesign)\w*\b.*\b(app|apps|website|web|screens?|ui|dashboard)\b|\b(app|website|web|dashboard|landing page)\b.*\b(mock ?-?ups?|wireframes?|prototype|ui|design)\b/, "design-ui"],
  [/\b(build|make|create|develop|launch|banana?|banani|banao)\b.*\b(apps?|websites?|site|landing page|online store|webpage)\b|\b(apps?|website|site|landing page|webpage)\b.*\b(builder|maker|creator|banana?|banani|without cod\w*)\b|\bno ?-?code\b|\bwithout cod\w*/, "build-apps-without-code"],
  [/\b(meetings?|zoom|google meet|teams|stand ?-?ups?)\b.*\b(notes?|summar\w*|minutes|record\w*|transcri\w*)\b|\bminutes of\b|\brecord\b.*\b(zoom|calls?|meetings?)\b/, "take-meeting-notes"],
  [/\b(chat|talk|ask)\b.*\b(pdfs?|documents?|files?|notes)\b|\b(read|explain|understand|shorten)\b.*\b(contract|report|pdf|documents?|paper|agreement)\b|\bsummar\w*/, "summarize-documents"],
  [/\bchat ?-?bots?\b|\bbot (for|on)\b|\bcustomers?\b.*\b(questions?|support|service|repl\w*|chat)\b/, "customer-support"],
  [/\bkeyword research\b|\brank(ing)? (on|in|higher)\b|\b(facebook|google|instagram|meta) ads?\b|\bseo\b/, "marketing-and-seo"],
  [/\bliterature review\b|\bfact ?-?check|\b(academic|scientific|research) papers?\b|\bwith (sources|citations|references)\b/, "research-with-sources"],
  [/\b(connect|sync|link)\b.*\b(to|with|and)\b|\bautomat\w*|\bzapier\b/, "automate-workflows"],
  [/\b(offline|locally|on my (own )?(laptop|pc|computer|machine)|on (a )?pc|self ?-?host\w*|local (llm|ai|model))\b/, "run-ai-locally"],
  [/\b(excel|google sheets?|spreadsheets?|csv)\b/, "analyze-data"],
  [/\b(sounds?|reads?|look) better\b|\b(rewrite|rephrase|reword|paraphras\w*|proofread|grammar|spelling)\b/, "edit-and-proofread"],
  [/\b(debug|coding|code in|bugs?)\b/, "write-code"],
  [/\b(study|homework|exams?|learn)\b/, "learn-and-study"],
  [/\bpresentations?\b|\bslides?\b|\bppt\b|\bpitch deck\b/, "make-presentations"],
];

const STOP = new Set(["a", "an", "the", "for", "to", "of", "and", "or", "with", "my", "me", "i", "ai", "tool", "tools", "best", "free", "app", "that", "this", "is", "it", "in", "on", "make", "maker", "makers", "generator", "generators", "creator", "builder", "builders", "assistant", "assistants", "help", "please", "something", "how", "do", "can", "want", "need", "without", "from", "into", "using", "use", "like", "some", "good", "top", "online", "software", "vs", "versus", "alternative", "alternatives", "similar", "run", "own", "your", "hai", "hain", "ka", "ki", "ke", "ko", "se", "mein", "karna", "banana", "banao", "banani", "chahiye", "liye"]);

// Light normalisation: plurals ("pdfs" → "pdf") and UK/US spelling ("summarise" → "summarize").
function normalise(t: string): string {
  let x = t.replace(/is(e|ing|ed|es)$/, "iz$1");
  if (x.length > 3 && x.endsWith("s") && !x.endsWith("ss") && !SYNONYMS.has(x)) x = x.slice(0, -1);
  return x;
}

/** One slip of the finger: a letter missing, added, wrong or swapped. Two for long words. */
function slips(a: string, b: string, max: number): number {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let prev: number[] = [];
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      const same = a[i - 1] === b[j - 1] ? 0 : 1;
      next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + same);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j]!, prev[j - 2]! + 1);
    }
    prev = row;
    row = next;
  }
  return row[b.length]!;
}
let vocabulary: Set<string> | null = null;
const TOOL_WORDS = new Set(EDITORIAL_TOOLS.flatMap((t) => t.name.toLowerCase().split(/[^a-z0-9]+/)).filter((w) => w.length >= 4));
/** Ordinary words one letter away from something we know. Found by checking 500 common words. */
const REAL_WORDS = new Set(["close", "come", "deep", "grow", "look", "other", "police", "record", "sort", "stone", "storm", "white", "studies"]);
const fixed = new Map<string, string>();
/** Repairs a typo only when the word means nothing to us as typed. */
function repair(tok: string): string {
  if (tok.length < 4 || tok.length > 20 || REAL_WORDS.has(tok) || !/^[a-z]+$/.test(tok)) return tok;
  vocabulary ??= new Set([...[...SYNONYMS.keys()].filter((w) => /^[a-z]{5,}$/.test(w)), ...TOOL_WORDS, ...TASKS.flatMap((t) => rawTokens(`${t.title} ${t.query}`)).filter((w) => w.length >= 5)]);
  if (SYNONYMS.has(tok) || vocabulary.has(tok)) return tok;
  const hit = fixed.get(tok);
  if (hit !== undefined) return hit;
  const max = tok.length >= 8 ? 2 : 1;
  let best = tok;
  let least = max + 1;
  for (const w of vocabulary) {
    // Four letters is too short to guess from, except for a product's own name.
    if (tok.length === 4 && !TOOL_WORDS.has(w)) continue;
    if (w[0] !== tok[0]) continue;
    const n = slips(tok, w, max);
    if (n < least) { least = n; best = w; }
  }
  if (fixed.size > 2000) fixed.clear();
  fixed.set(tok, best);
  return best;
}
const rawTokens = (q: string) => q.toLowerCase().slice(0, 300).replace(/[^\p{L}\p{M}\p{N}\s-]/gu, " ").split(/\s+/).filter((t) => t.length >= 2 && !STOP.has(t)).map(normalise);

/** The words of a query that carry meaning, with small typos repaired. */
export const tokenize = (q: string): string[] => rawTokens(q).map(repair);

const TASK_WORDS = new Map(TASKS.map((t) => [t.slug, new Set(rawTokens(`${t.title} ${t.query}`))]));

function scoreTasks(q: string): Array<[string, number]> {
  const tokens = tokenize(q);
  const scores = new Map<string, number>();
  const add = (slug: string, n: number) => scores.set(slug, (scores.get(slug) ?? 0) + n);
  for (const tok of tokens) {
    for (const slug of SYNONYMS.get(tok) ?? []) add(slug, 2);
    for (const [slug, words] of TASK_WORDS) if (words.has(tok)) add(slug, 1);
  }
  // Phrases are matched on the repaired text too, so a typo does not hide one.
  const text = q.toLowerCase().slice(0, 300).replace(/[^\p{L}\p{M}\p{N}\s-]/gu, " ").replace(/\s+/g, " ").trim().split(" ").map((w) => (STOP.has(w) ? w : repair(w))).join(" ");
  let weight = 6;
  for (const [re, slug] of PHRASES) if (re.test(text)) { add(slug, weight); weight = 3; }
  return [...scores.entries()].sort((a, b) => b[1] - a[1]);
}

export function matchTasks(q: string): Task[] {
  return scoreTasks(q)
    .map(([slug]) => getTask(slug))
    .filter((t): t is Task => t !== null);
}

const ALT_WORDS = new Set(["alternative", "alternatives", "vs", "versus", "like", "similar", "competitor", "competitors"]);

/** Tools named in a query, in the order they appear ("otter vs fireflies" → [Otter.ai, Fireflies.ai]). */
export function findNamedTools(tools: Tool[], q: string): Tool[] {
  const raw = ` ${q.toLowerCase().replace(/[^a-z0-9.]+/g, " ").trim()} `;
  const hits: Array<{ t: Tool; at: number }> = [];
  for (const t of tools) {
    const full = t.name.toLowerCase().replace(/[^a-z0-9.]+/g, " ").trim();
    const first = full.split(/[^a-z0-9]+/)[0] ?? "";
    const candidates = [full, t.slug.replace(/-/g, " "), ...(first.length >= 4 ? [first] : [])];
    const at = Math.min(...candidates.map((c) => raw.indexOf(` ${c} `)).filter((i) => i >= 0), Infinity);
    if (at !== Infinity) hits.push({ t, at });
  }
  return hits.sort((x, y) => x.at - y.at).map((h) => h.t);
}

/** Words in product names that say little about what someone wants. */
const COMMON = new Set(["google", "microsoft", "chat", "studio", "meta", "open", "photo", "video", "notes", "labs"]);

export function searchTools(tools: Tool[], q: string): Tool[] {
  const tokens = tokenize(q);

  // "chat gpt", "eleven labs", "notebook lm": a product's name, typed the way it sounds.
  const joined = q.toLowerCase().slice(0, 60).replace(/[^a-z0-9]+/g, "");
  const exact = joined.length >= 4 ? tools.find((t) => { const n = t.name.toLowerCase().replace(/[^a-z0-9]+/g, ""); return n === joined || `${n}ai` === joined || n === `${joined}ai`; }) : undefined;
  if (exact) return [exact, ...alternativesFor(tools, exact, 8)];
  if (tokens.length === 0) return [];

  // "chatgpt alternatives", "tools like canva", "otter vs fireflies" → alternatives for that tool.
  const raw = ` ${q.toLowerCase().replace(/[^a-z0-9.]+/g, " ").trim()} `;
  if (raw.split(" ").some((w) => ALT_WORDS.has(w))) {
    const named = findNamedTools(tools, q);
    if (named.length >= 2) return [...named, ...alternativesFor(tools, named[0]!, 12).filter((t) => !named.includes(t))];
    if (named.length === 1) return [named[0]!, ...alternativesFor(tools, named[0]!, 12)];
  }

  // Weight task matches by how strongly the query points at them.
  const taskScores = scoreTasks(q);
  const top = taskScores[0]?.[1] ?? 0;
  const taskWeight = new Map(taskScores.filter(([, sc]) => sc > 0).map(([slug, sc]) => [slug, sc / Math.max(top, 1)]));

  const scored = tools.map((t) => {
    const name = t.name.toLowerCase();
    const norm = (x: string) => x.toLowerCase().replace(/is(e|ing|ed|es)/g, "iz$1");
    let score = 0;
    for (const tok of tokens) {
      if (name === tok || t.slug === tok) score += 12;
      else if (COMMON.has(tok)) { if (name.includes(tok)) score += 1; }
      else if (name.split(/[^a-z0-9]+/).includes(tok) || (name.includes(tok) && tok.length >= name.length * 0.6)) score += 6;
      if (norm(t.tagline).includes(tok)) score += 3;
      if (norm(t.bestFor).includes(tok)) score += 2;
      if (norm(t.description).includes(tok)) score += 1;
      if (t.maker.toLowerCase().includes(tok)) score += 2;
    }
    t.tasks.forEach((x, i) => {
      const w = taskWeight.get(x);
      if (w) score += (i === 0 ? 10 : 6) * w; // a tool's primary task counts most
    });
    return { t, score };
  });
  const best = Math.max(0, ...scored.map((r) => r.score));
  return scored
    .filter((r) => r.score > 0 && r.score >= best * 0.25)
    .sort((a, b) => b.score - a.score || a.t.name.localeCompare(b.t.name))
    .map((r) => r.t);
}

export interface ToolFilters {
  category?: string;
  pricing?: string;
  api?: boolean;
  openSource?: boolean;
}

export function filterTools(tools: Tool[], f: ToolFilters): Tool[] {
  return tools.filter(
    (t) =>
      (!f.category || t.category === f.category) &&
      (!f.pricing || (f.pricing === "has-free" ? t.pricing === "free" || t.pricing === "freemium" : t.pricing === f.pricing)) &&
      (!f.api || t.api) &&
      (!f.openSource || t.openSource),
  );
}

export { TASKS, TOOL_CATEGORIES };
