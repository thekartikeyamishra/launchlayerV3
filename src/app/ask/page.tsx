// File: src/app/ask/page.tsx
// Purpose: Public "Ask a question" page. Feeds the editorial inbox.

import type { Metadata } from "next";
import AskForm from "@/components/AskForm";

export const metadata: Metadata = {
  title: "Ask a question about software or AI tools",
  description: "Tell us what you are trying to work out. Our editors read every question and use them to decide what to research next. No account needed.",
  alternates: { canonical: "/ask" },
};

export default function AskPage() {
  return (
    <div className="mx-auto max-w-xl py-4 sm:py-10">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">What are you trying to work out?</h1>
      <p className="mt-3 text-[var(--muted)]">Editors read every question and research the ones many people share. You will not get a personal reply, so for something you want built, use the demand board.</p>
      <AskForm />
    </div>
  );
}
