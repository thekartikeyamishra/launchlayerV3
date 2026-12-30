// File: src/app/submit/page.tsx
import type { Metadata } from "next";
import LaunchFilm from "@/components/LaunchFilm";
import SubmitToolForm from "@/components/SubmitToolForm";

export const metadata: Metadata = {
  title: "List your app, website or AI tool for free",
  description: "Made an app, a website, an AI tool or a system? List it free, under the jobs it does, so people who need that job can find it. A person reads every submission.",
  alternates: { canonical: "/submit" },
};

export default function SubmitPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header>
        <h1 className="font-display text-3xl font-bold tracking-tight">You made something. Put it where people look.</h1>
        <p className="mt-2 text-[var(--muted)]">
          An app, a website, an AI tool, a system. If it is live and does a real job, list it free. People here search by
          the job they need done, so yours shows up under the jobs it does. We can&apos;t promise customers. We can promise a fair place.
        </p>
      </header>
      <ul className="grid gap-3 text-sm sm:grid-cols-3">
        {[
          ["Free", "No fee to list, no fee to update, no paid fast lane."],
          ["Read by a person", "We check it opens and does what you say. You hear back either way."],
          ["See who came", "Claim your page to see how many people looked and clicked."],
        ].map(([t, d]) => (
          <li key={t} className="rounded-xl border border-[var(--line)] bg-white p-4"><p className="font-semibold">{t}</p><p className="mt-1 text-[var(--muted)]">{d}</p></li>
        ))}
      </ul>
      <div id="form" className="scroll-mt-24"><SubmitToolForm /></div>
      {/* After the form: someone who came to list something should not have to scroll past a film. */}
      <div className="pt-8"><LaunchFilm only="made" next="#form" /></div>
    </div>
  );
}
