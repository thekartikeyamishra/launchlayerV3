import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Builder opportunities from live demand",
  description: "Where people are asking for AI tools and few builders have answered. Every number comes from live activity on the demand board.",
  alternates: { canonical: "/opportunities" },
};

export default function OpportunitiesLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <section aria-labelledby="use" className="mt-12 max-w-2xl border-t border-[var(--line)] pt-8">
        <h2 id="use" className="font-display text-xl font-bold">How to use these numbers</h2>
        <p className="mt-3">“Wide open” means people have asked and nobody has offered a solution. “Underserved” means requests and votes are well ahead of the solutions offered. “Competitive” means several builders have already replied.</p>
        <p className="mt-3">Treat a high count as a reason to talk to people, not as proof of a market. Open the request, ask a question in the comments, and find out what they do today and what it costs them. A small tool that does one of these jobs well is a better first step than a large one that touches all of them.</p>
        <p className="mt-3">To reply with a solution, apply for a Verified Creator badge from your <Link href="/account" className="font-medium text-[var(--trust-strong)] underline underline-offset-2">account</Link>. A person checks each application, and there is no fee. If your tool already exists, <Link href="/submit" className="font-medium text-[var(--trust-strong)] underline underline-offset-2">submit it to the directory</Link> as well.</p>
      </section>
    </>
  );
}
