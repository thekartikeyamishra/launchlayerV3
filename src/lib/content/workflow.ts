// File: src/lib/content/workflow.ts
// Purpose: The article state machine. The only path to PUBLISHED runs through a human approval.

import type { Article, ArticleStatus } from "./types";

export const TRANSITIONS: Record<ArticleStatus, ArticleStatus[]> = {
  DRAFT: ["IN_REVIEW", "ARCHIVED"],
  IN_REVIEW: ["APPROVED", "DRAFT"],
  APPROVED: ["PUBLISHED", "SCHEDULED", "DRAFT"],
  SCHEDULED: ["PUBLISHED", "DRAFT"],
  PUBLISHED: ["UPDATE_REQUIRED", "ARCHIVED"],
  UPDATE_REQUIRED: ["DRAFT", "ARCHIVED"],
  ARCHIVED: ["DRAFT"],
};

export const TRANSITION_LABELS: Record<ArticleStatus, string> = {
  DRAFT: "Back to draft",
  IN_REVIEW: "Send to review",
  APPROVED: "Approve",
  SCHEDULED: "Schedule",
  PUBLISHED: "Publish now",
  UPDATE_REQUIRED: "Mark as needing an update",
  ARCHIVED: "Archive",
};

export const STATUS_LABELS: Record<ArticleStatus, string> = {
  DRAFT: "Draft",
  IN_REVIEW: "In review",
  APPROVED: "Approved",
  SCHEDULED: "Scheduled",
  PUBLISHED: "Published",
  UPDATE_REQUIRED: "Needs update",
  ARCHIVED: "Archived",
};

export const canTransition = (from: ArticleStatus, to: ArticleStatus) => TRANSITIONS[from].includes(to);

/** Content is locked outside DRAFT so the approved text is exactly the published text. */
export const isEditable = (a: Pick<Article, "status">) => a.status === "DRAFT";

export const NEEDS_PUBLISH_RIGHT: ArticleStatus[] = ["APPROVED", "SCHEDULED", "PUBLISHED", "ARCHIVED", "UPDATE_REQUIRED"];
