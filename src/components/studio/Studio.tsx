// File: src/components/studio/Studio.tsx
// Purpose: Studio shell. The open section lives in the URL, so it survives reloads and can be shared.

"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { can, type Permission } from "@/lib/roles";
import Articles from "./Articles";
import Claims from "./Claims";
import Questions from "./Questions";
import SeoHealth from "./SeoHealth";
import Settings from "./Settings";
import Topics from "./Topics";
import { Tabs, useApi } from "./client";

const SECTIONS = [
  ["topics", "Topics", "seo"],
  ["questions", "Questions", "seo"],
  ["articles", "Articles", "seo"],
  ["search", "Search health", "seo"],
  ["listings", "Maker changes", "submissions"],
  ["settings", "Settings", "platform"],
] as const satisfies ReadonlyArray<readonly [string, string, Permission]>;
type Section = (typeof SECTIONS)[number][0];

export default function Studio() {
  const { role } = useApi();
  const router = useRouter();
  const allowed = SECTIONS.filter(([, , p]) => can(role, p));
  const wanted = useSearchParams().get("section");
  const section: Section = allowed.find(([id]) => id === wanted)?.[0] ?? "topics";
  const open = (s: Section) => router.replace(`/studio?section=${s}`, { scroll: false });
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">Studio</h1>
      <Tabs label="Studio sections" tabs={allowed.map(([id, t]) => [id, t] as [Section, string])} value={section} onChange={open} />
      {section === "topics" && <Topics goToQuestions={() => open("questions")} />}
      {section === "questions" && <Questions goToTopics={() => open("topics")} />}
      {section === "articles" && <Articles />}
      {section === "search" && <SeoHealth />}
      {section === "listings" && <Claims />}
      {section === "settings" && <Settings />}
    </div>
  );
}
