// File: src/lib/digest.ts
// Purpose: Build the personalised weekly digest email (pure — no I/O, fully testable).
// Rules: only send when there is something genuinely new for this person; never pad.

import type { Stack } from "./stacks";
import type { Tool } from "./directory-types";

export interface DigestSubscriber {
  uid: string;
  email: string;
  topics: string[]; // task slugs
}

export interface DigestContent {
  stacks: Stack[]; // approved in the window
  tools: Tool[]; // listed/reviewed in the window
  demand: Array<{ id: string; title: string; voteCount: number; category: string }>;
  toolNames: Map<string, string>;
  taskTitles: Map<string, string>;
  tasksByTool: Map<string, string[]>;
}

export interface DigestLinks {
  site: string;
  unsubscribe: string;
  manage: string;
  postalAddress: string;
  legalEntity: string;
}

export interface BuiltDigest {
  subject: string;
  html: string;
  text: string;
  counts: { stacks: number; tools: number; demand: number };
}

/** ISO week key, e.g. "2026-W44" — one digest per person per week. */
export function isoWeek(d = new Date()): string {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const day = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((t.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] ?? c);

function relevantStacks(sub: DigestSubscriber, c: DigestContent): Stack[] {
  if (sub.topics.length === 0) return c.stacks;
  return c.stacks.filter(
    (s) => sub.topics.includes(s.task) || s.tools.some((t) => (c.tasksByTool.get(t) ?? []).some((x) => sub.topics.includes(x))),
  );
}

function relevantTools(sub: DigestSubscriber, c: DigestContent): Tool[] {
  if (sub.topics.length === 0) return c.tools;
  return c.tools.filter((t) => t.tasks.some((x) => sub.topics.includes(x)));
}

export function buildDigest(sub: DigestSubscriber, c: DigestContent, links: DigestLinks): BuiltDigest | null {
  const stacks = relevantStacks(sub, c).slice(0, 3);
  const tools = relevantTools(sub, c).slice(0, 4);
  const demand = c.demand.slice(0, 3);
  // Demand alone isn't worth an email; require at least one stack or tool for this person.
  if (stacks.length === 0 && tools.length === 0) return null;

  const topicLabel = sub.topics.length ? sub.topics.map((t) => c.taskTitles.get(t) ?? t).slice(0, 3).join(", ") : "AI tools";
  const subject = stacks[0]
    ? `This week: ${stacks[0].title.slice(0, 70)}`
    : `New on LaunchLayer: ${tools.map((t) => t.name).slice(0, 2).join(" and ")}`;

  const a = (href: string, label: string) => `<a href="${esc(href)}" style="color:#0a5f4e;font-weight:600;text-decoration:none">${esc(label)}</a>`;
  const section = (title: string, rows: string[]) =>
    rows.length
      ? `<tr><td style="padding:20px 0 6px;font:700 15px/1.3 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#14213d">${esc(title)}</td></tr>${rows.map((r) => `<tr><td style="padding:8px 0;border-bottom:1px solid #e2e7ef;font:14px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#14213d">${r}</td></tr>`).join("")}`
      : "";

  const stackRows = stacks.map(
    (s) =>
      `${a(`${links.site}/stacks/${s.id}`, s.title)}<br><span style="color:#5b6b85">${esc(s.role)}${s.city ? ` · ${esc(s.city)}` : ""} — ${esc(s.outcome)}</span><br><span style="color:#5b6b85;font-size:12px">Tools: ${esc(s.tools.map((t) => c.toolNames.get(t) ?? t).join(", "))}</span>`,
  );
  const toolRows = tools.map((t) => `${a(`${links.site}/tools/${t.slug}`, t.name)} — <span style="color:#5b6b85">${esc(t.tagline)}</span>`);
  const demandRows = demand.map((d) => `${a(`${links.site}/demand/${d.id}`, d.title)} <span style="color:#5b6b85">(${d.voteCount} votes · ${esc(d.category)})</span>`);

  const html = `<!doctype html><html><body style="margin:0;background:#f6f7f9">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f7f9"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border:1px solid #e2e7ef;border-radius:14px;padding:24px">
<tr><td style="font:700 18px/1.2 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#0a5f4e">LaunchLayer weekly</td></tr>
<tr><td style="padding-top:6px;font:14px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#5b6b85">New this week for: ${esc(topicLabel)}</td></tr>
${section("How people are using AI", stackRows)}
${section("Newly listed tools", toolRows)}
${section("Most-wanted requests", demandRows)}
<tr><td style="padding-top:20px;font:14px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif">${a(`${links.site}/stacks/new`, "Share how you use AI →")}</td></tr>
<tr><td style="padding-top:24px;font:12px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#5b6b85">
You get this because you subscribed to the LaunchLayer weekly digest. ${a(links.manage, "Change topics")} · ${a(links.unsubscribe, "Unsubscribe")}<br>
${esc(links.legalEntity)} · ${esc(links.postalAddress)}</td></tr>
</table></td></tr></table></body></html>`;

  const text = [
    `LaunchLayer weekly — new for: ${topicLabel}`,
    "",
    ...(stacks.length ? ["HOW PEOPLE ARE USING AI", ...stacks.map((s) => `- ${s.title} (${s.role}) — ${s.outcome}\n  ${links.site}/stacks/${s.id}`), ""] : []),
    ...(tools.length ? ["NEWLY LISTED TOOLS", ...tools.map((t) => `- ${t.name}: ${t.tagline}\n  ${links.site}/tools/${t.slug}`), ""] : []),
    ...(demand.length ? ["MOST-WANTED REQUESTS", ...demand.map((d) => `- ${d.title} (${d.voteCount} votes)\n  ${links.site}/demand/${d.id}`), ""] : []),
    `Change topics: ${links.manage}`,
    `Unsubscribe: ${links.unsubscribe}`,
    `${links.legalEntity} · ${links.postalAddress}`,
  ].join("\n");

  return { subject, html, text, counts: { stacks: stacks.length, tools: tools.length, demand: demand.length } };
}
