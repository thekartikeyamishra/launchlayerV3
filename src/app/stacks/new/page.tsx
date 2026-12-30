// File: src/app/stacks/new/page.tsx
import type { Metadata } from "next";
import StackForm from "@/components/StackForm";
import { getAllTools, TASKS } from "@/lib/directory";

export const metadata: Metadata = {
  title: "Share your AI stack",
  description: "Share the AI tools you actually use for a job, how you use them, and what changed.",
  alternates: { canonical: "/stacks/new" },
  robots: { index: false, follow: true },
};

export default async function NewStackPage() {
  const tools = (await getAllTools()).map((t) => ({ slug: t.slug, name: t.name })).sort((a, b) => a.name.localeCompare(b.name));
  const tasks = TASKS.map((t) => ({ slug: t.slug, title: t.title }));
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header>
        <h1 className="font-display text-3xl font-bold tracking-tight">Share your AI stack</h1>
        <p className="mt-2 text-[var(--muted)]">The tools you really use for one job, how, and what changed. A moderator reads it before it&apos;s published. Specific beats impressive.</p>
      </header>
      <StackForm tools={tools} tasks={tasks} />
    </div>
  );
}
