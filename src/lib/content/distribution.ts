// File: src/lib/content/distribution.ts
// Purpose: Sharing drafts for a published article. Built from the article's own words, with no AI
// call and no auto-posting: a person copies, edits and posts each one.

import { analyseBody } from "./markdown";
import type { PublishedArticle } from "./types";

export interface ShareDraft {
  channel: string;
  text: string;
  tip: string;
}

export function shareUrl(site: string, slug: string, source: string): string {
  return `${site}/articles/${slug}?utm_source=${source}&utm_medium=social&utm_campaign=article`;
}

function fit(s: string, max: number): string {
  return s.length <= max ? s : `${s.slice(0, max - 1).replace(/\s+\S*$/, "")}…`;
}

export function shareDrafts(a: PublishedArticle, site: string): ShareDraft[] {
  const f = analyseBody(a.body);
  const points = f.headings.filter((h) => h.level === 2).map((h) => h.text).slice(0, 5);
  const bullets = points.map((p) => `• ${p}`).join("\n");
  const link = (s: string) => shareUrl(site, a.slug, s);
  return [
    // X counts any link as 23 characters.
    { channel: "X", text: `${fit(a.description || a.title, 280 - 23 - 2)}\n\n${link("x")}`, tip: "Add one specific thing you learned while writing it." },
    { channel: "LinkedIn", text: `${a.title}\n\n${a.description}\n\nWhat it covers:\n${bullets}\n\n${link("linkedin")}`, tip: "Open with a sentence about why you looked into this." },
    { channel: "Reddit", text: `**Title:** ${a.title}\n\n${a.description}\n\nMain points:\n${points.map((p) => `- ${p}`).join("\n")}\n\nDisclosure: I run LaunchLayer, where I wrote this up in full: ${link("reddit")}`, tip: "Read the subreddit's self-promotion rule first. Answer the question in the post itself; the link is optional." },
    { channel: "Newsletter", text: `Subject: ${fit(a.title, 60)}\n\n${a.description}\n\n${bullets}\n\nRead it: ${link("newsletter")}`, tip: "Send only to people who opted in." },
    { channel: "YouTube description", text: `${a.description}\n\nFull article with sources: ${link("youtube")}\n\nIn this video:\n${bullets}`, tip: "Replace the points with real timestamps." },
    { channel: "Instagram / Facebook", text: `${a.title}\n\n${a.description}\n\n${bullets}\n\nFull article: ${link("facebook")}`, tip: "Links in Instagram captions are not clickable. Put it in your bio." },
  ];
}
