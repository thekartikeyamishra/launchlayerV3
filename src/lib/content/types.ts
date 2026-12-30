// File: src/lib/content/types.ts
// Purpose: Domain model for the Content Intelligence Engine and Editorial Studio.
// Pure types + Zod schemas. No Firebase, no Next.js: usable in tests, server and client code.

import { z } from "zod";

export const INTENTS = ["informational", "educational", "troubleshooting", "comparison", "commercial", "transactional", "navigational", "local"] as const;
export type Intent = (typeof INTENTS)[number];

export const QUESTION_SOURCES = ["user", "manual", "import", "demand_board", "site_search", "gsc", "bing"] as const;
export type QuestionSource = (typeof QUESTION_SOURCES)[number];

export const SOURCE_LABELS: Record<QuestionSource, string> = {
  user: "Asked by a visitor",
  manual: "Added by staff",
  import: "Imported file",
  demand_board: "Demand board",
  site_search: "Site search",
  gsc: "Google Search Console",
  bing: "Bing Webmaster Tools",
};

export interface Question {
  id: string;
  text: string;
  source: QuestionSource;
  intent: Intent;
  lang: "en" | "hi" | "hi-Latn";
  geo: string | null;
  /** Times we observed it (votes, searches, repeat submissions). Never an estimate of search volume. */
  observations: number;
  /** Measured by a search engine for our own site. null = unknown, and shown as unknown. */
  impressions: number | null;
  clicks: number | null;
  position: number | null;
  firstSeen: string;
  lastSeen: string;
  opportunityId: string | null;
  status: "new" | "clustered" | "rejected";
}

export const SCORE_DIMENSIONS = ["audienceRelevance", "demandEvidence", "contentGap", "originalPotential", "productRelevance", "userUsefulness", "competitiveFeasibility"] as const;
export type ScoreDimension = (typeof SCORE_DIMENSIONS)[number];
export type ScoreWeights = Record<ScoreDimension, number>;

export const DIMENSION_LABELS: Record<ScoreDimension, string> = {
  audienceRelevance: "Audience relevance",
  demandEvidence: "Demand evidence",
  contentGap: "Gap in our coverage",
  originalPotential: "Original research potential",
  productRelevance: "Product relevance",
  userUsefulness: "Usefulness to the reader",
  competitiveFeasibility: "Competitive feasibility",
};

/** Starting weights. Configurable in Studio → Settings. These are priorities, not ranking factors. */
export const DEFAULT_WEIGHTS: ScoreWeights = {
  audienceRelevance: 20,
  demandEvidence: 20,
  contentGap: 15,
  originalPotential: 15,
  productRelevance: 10,
  userUsefulness: 10,
  competitiveFeasibility: 10,
};

export interface ScorePart {
  dimension: ScoreDimension;
  weight: number;
  /** 0–100, or null when we have no evidence. Unknown is never silently treated as a guess. */
  value: number | null;
  basis: "measured" | "computed" | "editor" | "unknown";
  evidence: string;
}

export interface Score {
  /** Points earned from known dimensions only. */
  total: number;
  /** What the score could reach if every unknown dimension turned out to be perfect. */
  max: number;
  parts: ScorePart[];
}

export const RISK_KINDS = ["factualUncertainty", "copyright", "ymyl", "legal", "outdated", "duplication", "searchPolicy"] as const;
export type RiskKind = (typeof RISK_KINDS)[number];
export const RISK_LABELS: Record<RiskKind, string> = {
  factualUncertainty: "Factual uncertainty",
  copyright: "Copyright exposure",
  ymyl: "Health, money or safety topic",
  legal: "Legal sensitivity",
  outdated: "Goes out of date quickly",
  duplication: "Duplicates our own content",
  searchPolicy: "Search spam policy",
};
export interface Risk {
  overall: number;
  level: "low" | "medium" | "high";
  parts: Array<{ kind: RiskKind; value: number; reason: string }>;
}

export const EDITOR_RATED = ["originalPotential", "userUsefulness", "competitiveFeasibility"] as const;
export type EditorRated = (typeof EDITOR_RATED)[number];

export const OPPORTUNITY_STATUSES = ["new", "approved", "deferred", "rejected", "merged"] as const;
export type OpportunityStatus = (typeof OPPORTUNITY_STATUSES)[number];

export interface Opportunity {
  id: string;
  topic: string;
  questionIds: string[];
  questions: string[];
  sources: QuestionSource[];
  intent: Intent;
  observations: number;
  impressions: number | null;
  clicks: number | null;
  position: number | null;
  /** 0–5 stars given by an editor. */
  ratings: Partial<Record<EditorRated, number>>;
  score: Score;
  risk: Risk;
  status: OpportunityStatus;
  mergedInto: string | null;
  articleId: string | null;
  note: string;
  createdAt: string;
  updatedAt: string;
}

export const ARTICLE_KINDS = ["guide", "tutorial", "comparison", "review", "research", "explainer", "troubleshooting", "case_study", "launch_story"] as const;
export type ArticleKind = (typeof ARTICLE_KINDS)[number];
export const KIND_LABELS: Record<ArticleKind, string> = {
  guide: "Guide",
  tutorial: "Tutorial",
  comparison: "Comparison",
  review: "Review",
  research: "Research",
  explainer: "Explainer",
  troubleshooting: "Troubleshooting",
  case_study: "Case study",
  launch_story: "Launch story",
};

export const ARTICLE_STATUSES = ["DRAFT", "IN_REVIEW", "APPROVED", "SCHEDULED", "PUBLISHED", "UPDATE_REQUIRED", "ARCHIVED"] as const;
export type ArticleStatus = (typeof ARTICLE_STATUSES)[number];

export const AI_ROLES = ["brief", "draft"] as const;
export type AiRole = (typeof AI_ROLES)[number];

const isoDay = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use the format YYYY-MM-DD.");
const httpsUrl = z.string().trim().max(500).url("Enter a full URL.").refine((u) => /^https:\/\//i.test(u), "Links must use https://");

export const sourceSchema = z.object({
  url: httpsUrl,
  title: z.string().trim().min(3, "Give the source a title.").max(200),
  publisher: z.string().trim().max(120).default(""),
  type: z.enum(["primary", "secondary"]),
  publishedOn: isoDay.nullable().default(null),
  accessedOn: isoDay,
  /** What this source actually says, in the editor's words. Also the only facts an AI draft may use. */
  notes: z.string().trim().max(3000).default(""),
});
export type Source = z.infer<typeof sourceSchema>;

export const briefSchema = z.object({
  primaryQuestion: z.string().trim().max(300).default(""),
  audience: z.string().trim().max(500).default(""),
  readerProblem: z.string().trim().max(1000).default(""),
  objective: z.string().trim().max(1000).default(""),
  outline: z.array(z.string().trim().min(1).max(200)).max(20).default([]),
  keyQuestions: z.array(z.string().trim().min(1).max(300)).max(20).default([]),
  evidenceNeeded: z.array(z.string().trim().min(1).max(300)).max(20).default([]),
  risks: z.array(z.string().trim().min(1).max(300)).max(20).default([]),
  cta: z.string().trim().max(200).default(""),
});
export type Brief = z.infer<typeof briefSchema>;

export const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Everything an editor can change. Status, approval and version fields are server-controlled. */
export const articleContentSchema = z.object({
  title: z.string().trim().min(5, "Add a title (at least 5 characters).").max(120),
  slug: z.string().trim().min(3).max(90).regex(SLUG_RE, "Use lowercase words separated by hyphens."),
  description: z.string().trim().max(200).default(""),
  kind: z.enum(ARTICLE_KINDS),
  body: z.string().max(60_000, "The article is too long (60,000 characters max).").default(""),
  authorName: z.string().trim().min(2, "Name the author.").max(80),
  sources: z.array(sourceSchema).max(40).default([]),
  brief: briefSchema.default(() => briefSchema.parse({})),
  /** What this article adds that its sources do not. Required before review. */
  originalContribution: z.string().trim().max(1500).default(""),
  /** How and when hands-on testing was done. Required if the text claims testing. */
  testEvidence: z.string().trim().max(3000).default(""),
  relatedTools: z.array(z.string().regex(SLUG_RE)).max(12).default([]),
  lastVerified: isoDay.nullable().default(null),
});
export type ArticleContent = z.infer<typeof articleContentSchema>;

export interface Article extends ArticleContent {
  id: string;
  status: ArticleStatus;
  opportunityId: string | null;
  aiAssistance: AiRole[];
  version: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  /** Approval is bound to the exact content that was read. Any edit invalidates it. */
  approval: { by: string; byName: string; at: string; contentHash: string } | null;
  publishAt: string | null;
  firstPublishedAt: string | null;
  lastPublishedAt: string | null;
}

/** Immutable public snapshot. The public site only ever reads this, never a working draft. */
export interface PublishedArticle {
  slug: string;
  articleId: string;
  title: string;
  description: string;
  kind: ArticleKind;
  body: string;
  authorName: string;
  editorName: string;
  sources: Source[];
  originalContribution: string;
  testEvidence: string;
  relatedTools: string[];
  aiAssistance: AiRole[];
  lastVerified: string | null;
  publishedAt: string;
  modifiedAt: string;
  withdrawn: boolean;
}

export const askSchema = z.object({
  question: z.string().trim().min(12, "Ask a full question (at least 12 characters).").max(300, "Keep it under 300 characters."),
  /** Honeypot: humans never see or fill this. */
  website: z.string().max(200).optional(),
});
