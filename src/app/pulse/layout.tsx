import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "AI demand pulse: what people ask for this week",
  description: "A live snapshot of which kinds of AI tools people are requesting and voting for on the LaunchLayer demand board.",
  alternates: { canonical: "/pulse" },
};

export default function PulseLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      {children}
      <section aria-labelledby="read" className="mt-12 max-w-2xl border-t border-[var(--line)] pt-8">
        <h2 id="read" className="font-display text-xl font-bold">How to read this page</h2>
        <p className="mt-3">Each figure is counted from requests people posted on the <Link href="/demand" className="font-medium text-[var(--trust-strong)] underline underline-offset-2">demand board</Link> in the last seven days. We do not add sample posts, so a quiet week looks quiet.</p>
        <p className="mt-3">A category with many requests shows interest, not proof that people will pay. Before building, read the requests themselves, look at how many different people voted, and check whether a tool in our <Link href="/tools" className="font-medium text-[var(--trust-strong)] underline underline-offset-2">directory</Link> already does the job. The <Link href="/opportunities" className="font-medium text-[var(--trust-strong)] underline underline-offset-2">opportunities page</Link> compares requests with the solutions offered so far.</p>
      </section>
    </>
  );
}
