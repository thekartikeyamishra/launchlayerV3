// File: src/lib/content/intelligence.ts
// Purpose: Turn raw questions into ranked, explained content opportunities.
// Every number shown to an editor carries the evidence behind it; missing evidence stays "unknown".

import { topicOverlap } from "./text";
import { DEFAULT_WEIGHTS, EDITOR_RATED, SCORE_DIMENSIONS, type EditorRated, type Question, type Risk, type RiskKind, type Score, type ScorePart, type ScoreWeights } from "./types";

export const CLUSTER_THRESHOLD = 0.6;

const strength = (q: Question) => (q.impressions ?? 0) / 10 + q.observations;

/**
 * Groups similar questions so one good resource answers all of them.
 * Compares each question to a cluster's lead question only, which avoids chains of loosely
 * related questions drifting into one bucket. Existing opportunities act as fixed seeds.
 */
export function clusterQuestions(questions: Question[], seeds: Array<{ id: string; topic: string }> = []): Array<{ seedId: string | null; lead: string; questions: Question[] }> {
  const clusters: Array<{ seedId: string | null; lead: string; questions: Question[] }> = seeds.map((s) => ({ seedId: s.id, lead: s.topic, questions: [] }));
  const ordered = [...questions].sort((a, b) => strength(b) - strength(a) || a.text.localeCompare(b.text));
  for (const q of ordered) {
    let best: (typeof clusters)[number] | null = null;
    let bestScore = CLUSTER_THRESHOLD;
    for (const c of clusters) {
      const s = topicOverlap(q.text, c.lead);
      if (s > bestScore || (s === bestScore && !best)) {
        best = c;
        bestScore = s;
      }
    }
    if (best) best.questions.push(q);
    else clusters.push({ seedId: null, lead: q.text, questions: [q] });
  }
  return clusters.filter((c) => c.questions.length > 0);
}

export interface DemandTotals {
  observations: number;
  impressions: number | null;
  clicks: number | null;
  position: number | null;
}

export function totalDemand(qs: Array<Pick<Question, "observations" | "impressions" | "clicks" | "position">>): DemandTotals {
  const measured = qs.filter((q) => q.impressions !== null);
  const imp = measured.reduce((n, q) => n + (q.impressions ?? 0), 0);
  const withPos = measured.filter((q) => q.position !== null && (q.impressions ?? 0) > 0);
  const posWeight = withPos.reduce((n, q) => n + (q.impressions ?? 0), 0);
  return {
    observations: qs.reduce((n, q) => n + q.observations, 0),
    impressions: measured.length ? imp : null,
    clicks: measured.length ? measured.reduce((n, q) => n + (q.clicks ?? 0), 0) : null,
    position: posWeight ? Math.round((withPos.reduce((n, q) => n + (q.position ?? 0) * (q.impressions ?? 0), 0) / posWeight) * 10) / 10 : null,
  };
}

export interface ScoreContext {
  /** Directory entries relevant to the topic. */
  matchedTasks: string[];
  matchedTools: string[];
  /** Titles of our own public pages, for overlap checks. */
  existingTitles: string[];
}

const clamp = (n: number) => Math.max(0, Math.min(100, Math.round(n)));
const plural = (n: number, one: string) => `${n.toLocaleString("en-IN")} ${one}${n === 1 ? "" : "s"}`;

export function closestTitle(topic: string, titles: string[]): { title: string; overlap: number } | null {
  let best: { title: string; overlap: number } | null = null;
  for (const title of titles) {
    const overlap = topicOverlap(topic, title);
    if (overlap > (best?.overlap ?? 0)) best = { title, overlap };
  }
  return best;
}

export function scoreOpportunity(
  topic: string,
  demand: DemandTotals & { sources: number },
  ctx: ScoreContext,
  ratings: Partial<Record<EditorRated, number>> = {},
  weights: ScoreWeights = DEFAULT_WEIGHTS,
): Score {
  const near = closestTitle(topic, ctx.existingTitles);
  const known: Partial<Record<(typeof SCORE_DIMENSIONS)[number], Omit<ScorePart, "dimension" | "weight">>> = {
    audienceRelevance: {
      value: ctx.matchedTasks.length ? 100 : ctx.matchedTools.length ? 60 : 15,
      basis: "computed",
      evidence: ctx.matchedTasks.length ? `Matches our task guides: ${ctx.matchedTasks.slice(0, 3).join(", ")}` : ctx.matchedTools.length ? "Matches listed tools, but no task guide" : "No match in our directory",
    },
    demandEvidence: {
      // Log scale: the 1st ten searches matter more than the 10,001st.
      value: clamp((demand.impressions ? Math.log10(1 + demand.impressions) * 20 : 0) + Math.log2(1 + demand.observations) * 12 + (demand.sources - 1) * 10),
      basis: demand.impressions === null ? "computed" : "measured",
      evidence: `${plural(demand.observations, "observation")} from ${plural(demand.sources, "source")}; ${demand.impressions === null ? "search volume unknown" : `${plural(demand.impressions, "impression")} on our site`}`,
    },
    contentGap: {
      value: clamp(100 * (1 - (near?.overlap ?? 0))),
      basis: "computed",
      evidence: near && near.overlap > 0.3 ? `We already have “${near.title}”` : "We have no page close to this. Other sites are not checked automatically",
    },
    productRelevance: {
      value: clamp(ctx.matchedTools.length * 20),
      basis: "computed",
      evidence: ctx.matchedTools.length ? `${plural(ctx.matchedTools.length, "listed tool")} could be recommended` : "No listed tool fits",
    },
  };
  if (demand.position !== null) {
    known.competitiveFeasibility = {
      value: demand.position <= 10 ? 90 : demand.position <= 20 ? 75 : demand.position <= 50 ? 50 : 25,
      basis: "measured",
      evidence: `We already appear at average position ${demand.position}`,
    };
  }
  for (const d of EDITOR_RATED) {
    const r = ratings[d];
    if (typeof r === "number") known[d] = { value: clamp(r * 20), basis: "editor", evidence: `Rated ${r}/5 by an editor` };
  }

  const sum = SCORE_DIMENSIONS.reduce((n, d) => n + Math.max(0, weights[d]), 0) || 1;
  const parts: ScorePart[] = SCORE_DIMENSIONS.map((dimension) => {
    const k = known[dimension];
    return { dimension, weight: weights[dimension], value: k?.value ?? null, basis: k?.basis ?? "unknown", evidence: k?.evidence ?? "Not rated yet" };
  });
  const points = (fallback: number) => Math.round(parts.reduce((n, p) => n + (Math.max(0, p.weight) / sum) * (p.value ?? fallback), 0));
  return { total: points(0), max: points(100), parts };
}

const RISK_RULES: Array<{ kind: RiskKind; value: number; re: RegExp; reason: string }> = [
  { kind: "ymyl", value: 85, re: /\b(symptoms?|diagnos\w*|medical|medicine|doctor|dosage|disease|cancer|therapy|depress\w*|suicid\w*|pregnan\w*|weight loss|invest(ing|ment|ments)?|stocks?|trading|crypto|loans?|insurance|tax(es)?|retirement)\b/i, reason: "Wrong advice here can harm health, safety or finances. Needs expert review" },
  { kind: "legal", value: 75, re: /\b(legal|lawsuit|sue|contract law|copyright law|visa|immigration|gdpr|dpdp|compliance|divorce|patent|trademark)\b/i, reason: "Reads as legal guidance. Needs a qualified reviewer" },
  { kind: "copyright", value: 80, re: /\b(crack(ed)?|pirat\w*|torrent|nulled|remove watermark|watermark remover|full (movie|book|pdf) (free|download)|lyrics|bypass (paywall|drm)|serial key)\b/i, reason: "Risks helping people infringe copyright" },
  { kind: "searchPolicy", value: 85, re: /\b(buy backlinks|rank (number|#) ?1|guaranteed rank\w*|bypass ai detect\w*|undetectable ai|mass (publish|generate)|fake reviews?|hidden text)\b/i, reason: "Topic centres on tactics that search spam policies prohibit" },
  { kind: "outdated", value: 60, re: /\b(price|pricing|cost|cheapest|latest|newest|20\d\d|release date|free (plan|tier|trial)|limits?)\b/i, reason: "Facts such as prices and plans change often. Plan re-verification" },
  { kind: "factualUncertainty", value: 55, re: /\b(best|most (accurate|powerful|popular)|will .+ (replace|end|kill)|future of|rumou?r|leak(ed)?|predict\w*|accurate)\b/i, reason: "Needs a stated method. Superlatives and predictions cannot be sourced directly" },
];

export function assessRisk(topic: string, questions: string[], existingTitles: string[]): Risk {
  const text = [topic, ...questions].join(" \n ");
  const parts: Risk["parts"] = RISK_RULES.filter((r) => r.re.test(text)).map(({ kind, value, reason }) => ({ kind, value, reason }));
  const near = closestTitle(topic, existingTitles);
  if (near && near.overlap >= 0.6) parts.push({ kind: "duplication", value: clamp(near.overlap * 70), reason: `Overlaps “${near.title}”. Improve that page instead of adding another` });
  parts.sort((a, b) => b.value - a.value);
  const overall = parts[0]?.value ?? 10;
  return { overall, level: overall >= 75 ? "high" : overall >= 50 ? "medium" : "low", parts };
}
