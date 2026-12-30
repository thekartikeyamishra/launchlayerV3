// File: src/lib/gaps.ts
// Purpose: What our own directory cannot offer yet, worked out from the listings themselves. This is what
// the demand board shows before people have asked for much: facts we can count, never invented requests.

import type { Category } from "./categories";
import type { Tool } from "./directory-types";
import { TASKS } from "./tasks-data";

interface Rule { title: (job: string) => string; none: string; has: (t: Tool) => boolean }
const RULES = {
  free: { title: (j) => `${j}, completely free`, none: "None is completely free. The free ones stop at a limit.", has: (t) => t.pricing === "free" },
  open: { title: (j) => `${j} with open source`, none: "None is open source, so nobody can check or change how it works.", has: (t) => t.openSource },
  phone: { title: (j) => `${j} in a phone app`, none: "None has an Android or iPhone app.", has: (t) => t.platforms.some((p) => /android|ios/i.test(p)) },
} satisfies Record<string, Rule>;
export type GapKind = keyof typeof RULES;

export interface Gap { id: string; task: string; kind: GapKind; title: string; fact: string; category: Category }

const CATEGORY: Record<string, Category> = {
  "analyze-data": "Data & Research", "research-with-sources": "Data & Research", "summarize-documents": "Document Processing", "edit-and-proofread": "Document Processing",
  "transcribe-audio": "Voice & Assistants", "text-to-speech": "Voice & Assistants", "translate-and-dub": "Voice & Assistants", "chat-and-brainstorm": "Voice & Assistants",
  "write-code": "Developer Tools", "build-apps-without-code": "Developer Tools", "design-ui": "Developer Tools", "run-ai-locally": "Developer Tools",
  "take-meeting-notes": "Workflow Automation", "automate-workflows": "Workflow Automation", "customer-support": "Customer Support", "learn-and-study": "Education",
};
const visible = (tools: Tool[], task: string) => tools.filter((t) => !t.hidden && t.tasks.includes(task));

export const isGapId = (id: string) => id.startsWith("gap-");
function parts(id: string) {
  const [, task = "", kind = ""] = /^gap-([a-z0-9-]+)--([a-z]+)$/.exec(id) ?? [];
  const job = TASKS.find((t) => t.slug === task);
  return job && Object.hasOwn(RULES, kind) ? { job, kind: kind as GapKind, rule: RULES[kind as GapKind] as Rule } : null;
}

/** What a gap says, whether or not it is still open. Null for an address we never made. */
export function gapOf(tools: Tool[], id: string): Gap | null {
  const p = parts(id);
  if (!p) return null;
  const n = visible(tools, p.job.slug).length;
  return { id, task: p.job.slug, kind: p.kind, title: p.rule.title(p.job.title), fact: `We list ${n} ${n === 1 ? "tool" : "tools"} for this job. ${p.rule.none}`, category: CATEGORY[p.job.slug] ?? "Marketing & Content" };
}
/** The listing that closed the gap, if there is one now. */
export function closedBy(tools: Tool[], id: string): Tool | null {
  const p = parts(id);
  return p ? visible(tools, p.job.slug).find(p.rule.has) ?? null : null;
}
/** Every gap that is open today. A job with fewer than two listings says more about us than about the world. */
export function openGaps(tools: Tool[]): Gap[] {
  return TASKS.flatMap((t) => (visible(tools, t.slug).length < 2 ? [] : (Object.keys(RULES) as GapKind[]).map((k) => `gap-${t.slug}--${k}`).filter((id) => !closedBy(tools, id)).map((id) => gapOf(tools, id)!)));
}

const WEEK = 7 * 86_400_000;
/** Weeks change on Monday, 00:00 in India. */
export const weekOf = (now: Date) => Math.floor((now.getTime() + 5.5 * 3_600_000 - 4 * 86_400_000) / WEEK);
const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
/** The same five for everyone, all week, so answers gather in one place instead of spreading thin. Each gap comes round before any repeats. */
export function weeklyGaps(tools: Tool[], now = new Date(), count = 5): Gap[] {
  const all = openGaps(tools).sort((a, b) => hash(a.id) - hash(b.id) || a.id.localeCompare(b.id));
  if (all.length <= count) return all;
  const start = (weekOf(now) * count) % all.length;
  const out: Gap[] = [];
  for (const oneEach of [true, false]) for (let i = 0; i < all.length && out.length < count; i++) { const g = all[(start + i) % all.length]!; if (!out.includes(g) && !(oneEach && out.some((x) => x.task === g.task))) out.push(g); }
  return out;
}
/** At this many people, every builder we have verified is told. */
export const TELL_AT = 10;
