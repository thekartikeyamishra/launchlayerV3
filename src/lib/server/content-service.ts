// File: src/lib/server/content-service.ts
// Purpose: Studio use cases: questions → opportunities → articles → published snapshots.
// Framework-free (takes a Store and an Actor), so the whole flow is testable without Firebase.

import "server-only";
import { createHash } from "node:crypto";
import { COMPARISONS } from "@/lib/comparisons-data";
import { analyseBody } from "@/lib/content/markdown";
import { assessRisk, clusterQuestions, scoreOpportunity, totalDemand } from "@/lib/content/intelligence";
import type { ImportedRow } from "@/lib/content/import";
import { blockers, checkArticle, type Check } from "@/lib/content/quality";
import { classifyIntent, cleanText, detectGeo, detectLang, looksPersonal, looksSpam, slugify } from "@/lib/content/text";
import { articleContentSchema, type AiRole, type Article, type ArticleContent, type ArticleStatus, type EditorRated, type Opportunity, type PublishedArticle, type Question, type QuestionSource } from "@/lib/content/types";
import { canTransition, isEditable, NEEDS_PUBLISH_RIGHT, STATUS_LABELS } from "@/lib/content/workflow";
import { getAllTools, matchTasks, searchTools, TASKS } from "@/lib/directory";
import { can } from "@/lib/roles";
import { UserError, type Actor } from "./api";
import { audit } from "./audit";
import { pullDemand, type DemandRow, type Pull } from "./connectors";
import { readSettings } from "./settings";
import type { Store } from "./store";

const Q = "contentQuestions";
const O = "contentOpportunities";
const A = "contentArticles";
const V = "contentArticleVersions";
const P = "publishedArticles";

const hash = (s: string, n = 20) => createHash("sha256").update(s).digest("hex").slice(0, n);
const now = () => new Date().toISOString();
const today = () => now().slice(0, 10);

// ---------- questions ----------

type NewQuestion = Omit<ImportedRow, never> & { observations?: number };

/** `add` accumulates sightings (a repeat submission); `replace` stores the source's current totals. */
export async function addQuestions(store: Store, source: QuestionSource, rows: NewQuestion[], mode: "add" | "replace"): Promise<{ added: number; updated: number; skipped: number }> {
  const at = now();
  const fresh = new Map<string, Question>();
  let skipped = 0;
  for (const r of rows) {
    const text = cleanText(r.text).slice(0, 300);
    if (text.length < 3 || looksPersonal(text) || looksSpam(text)) { skipped++; continue; }
    const id = `${source}-${hash(text.toLowerCase())}`;
    fresh.set(id, {
      id, text, source, intent: classifyIntent(text), lang: detectLang(text), geo: detectGeo(text),
      observations: r.observations ?? 1, impressions: r.impressions, clicks: r.clicks, position: r.position,
      firstSeen: at, lastSeen: at, opportunityId: null, status: "new",
    });
  }
  const existing = new Map((await store.list<Question>(Q, { where: ["source", source] })).map((q) => [q.id, q]));
  let added = 0;
  let updated = 0;
  const docs = [...fresh.values()].map((q) => {
    const old = existing.get(q.id);
    if (!old) { added++; return { id: q.id, doc: q }; }
    updated++;
    return { id: q.id, doc: { ...old, observations: mode === "add" ? old.observations + q.observations : q.observations, impressions: q.impressions ?? old.impressions, clicks: q.clicks ?? old.clicks, position: q.position ?? old.position, lastSeen: at } };
  });
  if (docs.length) await store.setMany(Q, docs);
  return { added, updated, skipped };
}

/** Public form. One write, no read of other people's questions. */
export async function askQuestion(store: Store, text: string): Promise<void> {
  const clean = cleanText(text);
  if (looksPersonal(clean)) throw new UserError("Please remove contact details or personal numbers. Questions are read by our editors.");
  if (looksSpam(clean)) throw new UserError("Please ask in plain words, without links.");
  const id = `user-${hash(clean.toLowerCase())}`;
  const at = now();
  await store.tx<Question>(Q, id, (old) => old ? { ...old, observations: old.observations + 1, lastSeen: at } : {
    id, text: clean, source: "user", intent: classifyIntent(clean), lang: detectLang(clean), geo: detectGeo(clean), observations: 1, impressions: null, clicks: null, position: null, firstSeen: at, lastSeen: at, opportunityId: null, status: "new",
  });
}

export const listQuestions = (store: Store) => store.list<Question>(Q, { orderBy: "lastSeen", dir: "desc" });

export async function rejectQuestions(store: Store, actor: Actor, ids: string[]): Promise<void> {
  for (const id of ids) {
    const q = await store.tx<Question>(Q, id, (c) => (c ? { ...c, status: "rejected", opportunityId: null } : null));
    if (q) await audit(store, actor, "question.rejected", id, q.text);
  }
}

export async function syncSources(store: Store, actor: Actor, pull: typeof pullDemand = pullDemand): Promise<Array<{ name: string; added: number; updated: number; error?: string }>> {
  const pulls: Pull[] = await pull(store);
  const out = [];
  for (const p of pulls) {
    if (p.error) { out.push({ name: p.name, added: 0, updated: 0, error: p.error }); continue; }
    const r = await addQuestions(store, p.source, p.rows as Array<DemandRow>, "replace");
    if (p.pages) await store.set("searchMetrics", p.source, { source: p.source, at: now(), pages: p.pages.slice(0, 500) });
    out.push({ name: p.name, added: r.added, updated: r.updated });
  }
  await audit(store, actor, "sources.synced", "connectors", out.map((o) => `${o.name}: ${o.error ?? `${o.added} new`}`).join("; "));
  return out;
}

// ---------- opportunities ----------

async function publicTitles(store: Store): Promise<string[]> {
  const live = await store.list<PublishedArticle>(P, { where: ["withdrawn", false] });
  return [...live.map((a) => a.title), ...TASKS.map((t) => t.query), ...COMPARISONS.map((c) => `${c.a} vs ${c.b}`.replace(/-/g, " "))];
}

async function build(store: Store, base: Pick<Opportunity, "id" | "topic" | "status" | "ratings" | "mergedInto" | "articleId" | "note" | "createdAt">, qs: Question[], shared?: { titles: string[]; weights: Awaited<ReturnType<typeof readSettings>>["weights"] }): Promise<Opportunity> {
  const s = shared ?? { titles: await publicTitles(store), weights: (await readSettings(store)).weights };
  const sources = [...new Set(qs.map((q) => q.source))];
  const d = totalDemand(qs);
  const tools = searchTools(await getAllTools(), base.topic).slice(0, 8);
  const sorted = [...qs].sort((a, b) => (b.impressions ?? 0) - (a.impressions ?? 0) || b.observations - a.observations);
  return {
    ...base, ...d, sources, questionIds: sorted.map((q) => q.id), questions: sorted.map((q) => q.text).slice(0, 50), intent: classifyIntent(base.topic),
    score: scoreOpportunity(base.topic, { ...d, sources: Math.max(1, sources.length) }, { matchedTasks: matchTasks(base.topic).slice(0, 3).map((t) => t.title), matchedTools: tools.map((t) => t.slug), existingTitles: s.titles }, base.ratings, s.weights),
    risk: assessRisk(base.topic, sorted.map((q) => q.text), s.titles),
    updatedAt: now(),
  };
}

/** Groups every unassigned question, and refreshes the numbers on open opportunities. */
export async function refreshOpportunities(store: Store, actor: Actor): Promise<{ created: number; refreshed: number }> {
  const [questions, all] = await Promise.all([listQuestions(store), store.list<Opportunity>(O)]);
  // Merged topics pass new questions on to the topic they joined. Rejected ones keep absorbing
  // theirs, so a rejected idea does not come back every time someone asks it again.
  const byId = new Map(all.map((o) => [o.id, o]));
  const resolve = (id: string) => {
    let o = byId.get(id);
    for (let i = 0; o?.mergedInto && i < 20; i++) o = byId.get(o.mergedInto);
    return o?.id ?? id;
  };
  const open = all.filter((o) => o.status !== "merged");
  const pending = questions.filter((q) => q.status === "new");
  const byOp = new Map<string, Question[]>();
  for (const q of questions) if (q.opportunityId && q.status === "clustered") byOp.set(q.opportunityId, [...(byOp.get(q.opportunityId) ?? []), q]);

  const changed: Question[] = [];
  const bases = new Map<string, Parameters<typeof build>[1]>(open.map((o) => [o.id, o]));
  let created = 0;
  for (const c of clusterQuestions(pending, all.map((o) => ({ id: o.id, topic: o.topic })))) {
    const id = c.seedId ? resolve(c.seedId) : `op-${hash(c.lead.toLowerCase(), 16)}`;
    if (!bases.has(id)) {
      created++;
      bases.set(id, { id, topic: c.lead, status: "new", ratings: {}, mergedInto: null, articleId: null, note: "", createdAt: now() });
    }
    for (const q of c.questions) {
      const linked: Question = { ...q, opportunityId: id, status: "clustered" };
      changed.push(linked);
      byOp.set(id, [...(byOp.get(id) ?? []), linked]);
    }
  }
  const shared = { titles: await publicTitles(store), weights: (await readSettings(store)).weights };
  const docs = await Promise.all([...bases.values()].map(async (b) => ({ id: b.id, doc: await build(store, { id: b.id, topic: b.topic, status: b.status, ratings: b.ratings, mergedInto: b.mergedInto, articleId: b.articleId, note: b.note, createdAt: b.createdAt }, byOp.get(b.id) ?? [], shared) })));
  if (docs.length) await store.setMany(O, docs);
  if (changed.length) await store.setMany(Q, changed.map((q) => ({ id: q.id, doc: q })));
  await audit(store, actor, "opportunities.refreshed", "opportunities", `${created} new, ${open.length} refreshed`);
  return { created, refreshed: open.length };
}

export const listOpportunities = (store: Store) => store.list<Opportunity>(O, { orderBy: "updatedAt", dir: "desc" });

async function getOp(store: Store, id: string): Promise<Opportunity> {
  const o = await store.get<Opportunity>(O, id);
  if (!o) throw new UserError("That topic no longer exists.", 404);
  return o;
}
const opQuestions = (store: Store, id: string) => store.list<Question>(Q, { where: ["opportunityId", id] });

export async function rateOpportunity(store: Store, actor: Actor, id: string, ratings: Partial<Record<EditorRated, number>>): Promise<Opportunity> {
  const o = await getOp(store, id);
  const next = await build(store, { ...o, ratings: { ...o.ratings, ...ratings } }, await opQuestions(store, id));
  await store.set(O, id, next);
  await audit(store, actor, "opportunity.rated", id, JSON.stringify(ratings));
  return next;
}

export async function decideOpportunity(store: Store, actor: Actor, id: string, status: "new" | "approved" | "rejected" | "deferred", note: string): Promise<Opportunity> {
  const o = await getOp(store, id);
  if (o.status === "merged") throw new UserError("This topic was merged into another one.", 409);
  if (status === "approved" && o.risk.level === "high" && note.trim().length < 15) throw new UserError("This topic is high risk. Add a note saying who will review it and how.", 422);
  const next: Opportunity = { ...o, status, note: note.trim() || o.note, updatedAt: now() };
  await store.set(O, id, next);
  await audit(store, actor, `opportunity.${status}`, id, `${o.topic}${note ? `: ${note}` : ""}`);
  return next;
}

export async function mergeOpportunity(store: Store, actor: Actor, id: string, intoId: string): Promise<Opportunity> {
  if (id === intoId) throw new UserError("Choose a different topic to merge into.");
  const [from, into] = await Promise.all([getOp(store, id), getOp(store, intoId)]);
  if (into.status === "merged" || from.status === "merged") throw new UserError("One of these topics is already merged.", 409);
  if (from.articleId) throw new UserError("This topic already has an article. Merge the other way round.", 409);
  const moved = (await opQuestions(store, id)).map((q) => ({ ...q, opportunityId: intoId }));
  if (moved.length) await store.setMany(Q, moved.map((q) => ({ id: q.id, doc: q })));
  await store.set(O, id, { ...from, status: "merged", mergedInto: intoId, questionIds: [], updatedAt: now() });
  const next = await build(store, into, await opQuestions(store, intoId));
  await store.set(O, intoId, next);
  await audit(store, actor, "opportunity.merged", id, `${from.topic} → ${into.topic}`);
  return next;
}

// ---------- articles ----------

const CONTENT_KEYS = Object.keys(articleContentSchema.shape) as Array<keyof ArticleContent>;
export const contentOf = (a: ArticleContent): ArticleContent => articleContentSchema.parse(Object.fromEntries(CONTENT_KEYS.map((k) => [k, a[k]])));
/** Same content, same hash: keys are sorted so field order never matters. */
export function contentHash(a: ArticleContent): string {
  const stable = (v: unknown): unknown => Array.isArray(v) ? v.map(stable) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).sort(([x], [y]) => (x < y ? -1 : 1)).map(([k, x]) => [k, stable(x)])) : v;
  return hash(JSON.stringify(stable(contentOf(a))), 40);
}

export async function getArticle(store: Store, id: string): Promise<Article> {
  const a = await store.get<Article>(A, id);
  if (!a) throw new UserError("That article does not exist.", 404);
  return a;
}
export const listArticles = (store: Store) => store.list<Article>(A, { orderBy: "updatedAt", dir: "desc" });

async function freeSlug(store: Store, wanted: string, ownId: string): Promise<string> {
  const base = slugify(wanted) || "article";
  const taken = new Set([...(await listArticles(store)).filter((a) => a.id !== ownId).map((a) => a.slug), ...(await store.list<PublishedArticle>(P)).filter((p) => p.articleId !== ownId).map((p) => p.slug)]);
  let slug = base;
  for (let i = 2; taken.has(slug); i++) slug = `${base}-${i}`;
  return slug;
}

export async function createArticle(store: Store, actor: Actor, input: { title: string; kind: Article["kind"]; opportunityId?: string }): Promise<Article> {
  const op = input.opportunityId ? await getOp(store, input.opportunityId) : null;
  if (op?.articleId) throw new UserError("This topic already has an article.", 409);
  if (op && op.status !== "approved") throw new UserError("Approve the topic before starting an article.", 409);
  const id = `ar-${crypto.randomUUID().slice(0, 12)}`;
  const tools = op ? searchTools(await getAllTools(), op.topic).slice(0, 5).map((t) => t.slug) : [];
  const content = articleContentSchema.parse({
    title: input.title, slug: await freeSlug(store, input.title, id), kind: input.kind, authorName: actor.name.length >= 2 ? actor.name : "LaunchLayer", relatedTools: tools,
    brief: op ? { primaryQuestion: op.topic, keyQuestions: op.questions.slice(0, 8), risks: op.risk.parts.map((r) => r.reason).slice(0, 8) } : {},
  });
  const at = now();
  const a: Article = { ...content, id, status: "DRAFT", opportunityId: op?.id ?? null, aiAssistance: [], version: 1, createdBy: actor.uid, createdAt: at, updatedAt: at, approval: null, publishAt: null, firstPublishedAt: null, lastPublishedAt: null };
  await store.set(A, id, a);
  if (op) await store.set(O, op.id, { ...op, articleId: id, updatedAt: at });
  await audit(store, actor, "article.created", id, a.title);
  return a;
}

export interface Version { id: string; articleId: string; version: number; at: string; byName: string; content: ArticleContent }

/** `baseVersion` makes a second open tab fail loudly instead of overwriting newer work. */
export async function saveArticle(store: Store, actor: Actor, id: string, content: ArticleContent, baseVersion: number, ai?: AiRole): Promise<Article> {
  const before = await getArticle(store, id);
  if (before.firstPublishedAt && content.slug !== before.slug) throw new UserError("The web address cannot change after publishing: it would break links and rankings.", 409);
  const slug = content.slug === before.slug ? before.slug : await freeSlug(store, content.slug, id);
  if (slug !== content.slug) throw new UserError(`Another article already uses “${content.slug}”. Try “${slug}”.`, 409);
  let problem = "";
  const saved = await store.tx<Article>(A, id, (cur) => {
    problem = "";
    if (!cur) problem = "That article does not exist.";
    else if (!isEditable(cur)) problem = `This article is ${STATUS_LABELS[cur.status].toLowerCase()}. Move it back to draft to edit it.`;
    else if (cur.version !== baseVersion) problem = "Someone saved a newer version. Reload to see it, then apply your changes.";
    if (problem || !cur) return null;
    return { ...cur, ...content, slug, version: cur.version + 1, updatedAt: now(), approval: null, aiAssistance: ai && !cur.aiAssistance.includes(ai) ? [...cur.aiAssistance, ai] : cur.aiAssistance };
  });
  if (!saved) throw new UserError(problem, 409);
  await store.set<Version>(V, `${id}-${String(before.version).padStart(5, "0")}`, { id: `${id}-${before.version}`, articleId: id, version: before.version, at: before.updatedAt, byName: actor.name, content: contentOf(before) });
  return saved;
}

export const listVersions = async (store: Store, id: string) => (await store.list<Version>(V, { where: ["articleId", id], orderBy: "version", dir: "desc", limit: 50 }));

export async function restoreVersion(store: Store, actor: Actor, id: string, version: number, baseVersion: number): Promise<Article> {
  const v = await store.get<Version>(V, `${id}-${String(version).padStart(5, "0")}`);
  const cur = await getArticle(store, id);
  if (!v) throw new UserError("That version does not exist.", 404);
  const next = await saveArticle(store, actor, id, { ...v.content, slug: cur.slug }, baseVersion);
  await audit(store, actor, "article.restored", id, `Version ${version}`);
  return next;
}

export async function articleChecks(store: Store, a: Article): Promise<Check[]> {
  const others = (await listArticles(store)).filter((x) => x.id !== a.id && x.status !== "ARCHIVED").map((x) => ({ title: x.title, slug: x.slug, body: x.body }));
  const known = new Set((await getAllTools()).map((t) => t.slug));
  const checks = checkArticle(a, { today: today(), others });
  const missing = [...a.relatedTools.filter((s) => !known.has(s)), ...analyseBody(a.body).internalLinks.map((l) => /^\/tools\/([a-z0-9-]+)$/.exec(l)?.[1]).filter((s): s is string => Boolean(s) && !known.has(s!))];
  if (missing.length) checks.push({ id: "tools", label: "Linked tools", level: "block", detail: `Not in the directory: ${[...new Set(missing)].join(", ")}` });
  return checks;
}

export interface TransitionInput { to: ArticleStatus; attested?: boolean; publishAt?: string; note?: string }

export async function transitionArticle(store: Store, actor: Actor, id: string, input: TransitionInput): Promise<{ article: Article; publicChange: boolean }> {
  const { to } = input;
  if (NEEDS_PUBLISH_RIGHT.includes(to) && !can(actor.role, "publish")) throw new UserError("Your role cannot approve or publish.", 403);
  const a = await getArticle(store, id);
  if (!canTransition(a.status, to)) throw new UserError(`An article that is ${STATUS_LABELS[a.status].toLowerCase()} cannot move to “${STATUS_LABELS[to]}”.`, 409);
  const h = contentHash(a);

  if (to === "IN_REVIEW" || to === "APPROVED") {
    const b = blockers(await articleChecks(store, a));
    if (b.length) throw new UserError(`${b.length} ${b.length === 1 ? "check needs" : "checks need"} fixing first: ${b.map((c) => c.label.toLowerCase()).join(", ")}.`, 422, b);
  }
  if (to === "APPROVED" && !input.attested) throw new UserError("Confirm that you read the article and checked its claims against the sources.", 422);
  // The approval covers one exact text. If anything differs, it is void.
  if ((to === "PUBLISHED" || to === "SCHEDULED") && a.approval?.contentHash !== h) throw new UserError("The text changed after it was approved. Send it to review again.", 409);
  let publishAt: string | null = null;
  if (to === "SCHEDULED") {
    const t = Date.parse(input.publishAt ?? "");
    if (!Number.isFinite(t) || t <= Date.now()) throw new UserError("Choose a time in the future.", 422);
    publishAt = new Date(t).toISOString();
  }

  const at = now();
  let conflict = false;
  const next = await store.tx<Article>(A, id, (cur) => {
    conflict = !cur || cur.status !== a.status || cur.version !== a.version;
    if (conflict || !cur) return null;
    return {
      ...cur, status: to, updatedAt: at, publishAt,
      approval: to === "APPROVED" ? { by: actor.uid, byName: actor.name, at, contentHash: h } : to === "DRAFT" ? null : cur.approval,
      firstPublishedAt: to === "PUBLISHED" ? cur.firstPublishedAt ?? at : cur.firstPublishedAt,
      lastPublishedAt: to === "PUBLISHED" ? at : cur.lastPublishedAt,
    };
  });
  if (conflict || !next) throw new UserError("Someone else just changed this article. Reload and try again.", 409);

  let publicChange = false;
  if (to === "PUBLISHED") {
    const snapshot: PublishedArticle = {
      slug: next.slug, articleId: id, title: next.title, description: next.description, kind: next.kind, body: next.body, authorName: next.authorName, editorName: next.approval!.byName,
      // Research notes stay private; readers get the link, title and dates.
      sources: next.sources.map((s) => ({ ...s, notes: "" })), originalContribution: next.originalContribution, testEvidence: next.testEvidence, relatedTools: next.relatedTools,
      aiAssistance: next.aiAssistance, lastVerified: next.lastVerified, publishedAt: next.firstPublishedAt!, modifiedAt: at, withdrawn: false,
    };
    try {
      await store.set(P, next.slug, snapshot);
    } catch (e) {
      // Never leave an article marked as published with nothing live behind it.
      await store.tx<Article>(A, id, () => a);
      throw e;
    }
    publicChange = true;
  } else if (to === "ARCHIVED" && next.firstPublishedAt) {
    await store.tx<PublishedArticle>(P, next.slug, (p) => (p ? { ...p, withdrawn: true, modifiedAt: at } : null));
    publicChange = true;
  }
  await audit(store, actor, `article.${to.toLowerCase()}`, id, `${a.title}${input.note ? `: ${input.note}` : ""}`);
  return { article: next, publicChange };
}

/** Publishes approved articles whose time has come. Called by the cron route and when the studio opens. */
export async function publishDue(store: Store): Promise<string[]> {
  const system: Actor = { uid: "system", name: "Scheduler", email: "", emailVerified: true, role: "editor", signedInAt: Date.now() };
  const due = (await store.list<Article>(A, { where: ["status", "SCHEDULED"] })).filter((a) => a.publishAt && Date.parse(a.publishAt) <= Date.now());
  const done: string[] = [];
  for (const a of due) {
    try { await transitionArticle(store, system, a.id, { to: "PUBLISHED" }); done.push(a.slug); } catch { /* left as scheduled; visible in the studio */ }
  }
  return done;
}
