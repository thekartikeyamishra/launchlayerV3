// File: src/app/leaving/page.tsx
// Purpose: A pause before links that other people posted. Never forwards on its own.

import type { Metadata } from "next";
import Link from "next/link";
import ReportLink from "@/components/ReportLink";
import { checkLink } from "@/lib/server/link-check";

export const metadata: Metadata = { title: "Leaving LaunchLayer", robots: { index: false, follow: false } };

export default async function LeavingPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const u = (await searchParams).u;
  const url = typeof u === "string" ? u.slice(0, 2000) : "";
  const r = await checkLink(url);
  if (!r) return <div className="mx-auto max-w-xl py-10"><h1 className="font-display text-2xl font-bold">That link does not work</h1><p className="mt-3 text-[var(--muted)]">It is not a web address. You have not left LaunchLayer.</p><p className="mt-6"><Link href="/" className="font-semibold text-[var(--trust-strong)] underline underline-offset-2">Go to the home page</Link></p></div>;
  const danger = r.level === "danger";
  return (
    <div className="mx-auto max-w-xl py-6 sm:py-10">
      <h1 className={`font-display text-2xl font-bold sm:text-3xl ${danger ? "text-red-700" : ""}`}>{danger ? "This site is reported as dangerous" : r.level === "caution" ? "Check this link before you open it" : "You are leaving LaunchLayer"}</h1>
      <p className="mt-4">A member posted this link. It opens <strong className="break-all">{r.host}</strong>.</p>
      {r.reasons.length > 0 && <ul className="mt-4 list-disc space-y-2 border-l-4 border-[var(--demand)] bg-white py-3 pl-8 pr-4">{r.reasons.map((x) => <li key={x}>{x}</li>)}</ul>}
      <p className="mt-4 text-sm text-[var(--muted)]">{danger ? "Do not enter passwords or payment details there." : r.reasons.length ? "This does not prove it is unsafe. Never enter a password or payment details unless you are sure whose site it is." : "We found nothing unusual, but we do not control other sites."}{r.database === "unavailable" ? " Our threat database could not be reached just now." : ""}</p>
      <p className="mt-5 break-all rounded-lg bg-white px-4 py-3 font-mono text-sm">{url}</p>
      <div className="mt-6 flex flex-wrap items-center gap-4">
        <Link href="/demand" className={`press rounded-lg px-4 py-2 text-sm font-semibold ${r.level === "ok" ? "border border-[var(--line)] bg-white" : "bg-[var(--trust)] text-white"}`}>Stay here</Link>
        <a href={url} rel="noopener noreferrer nofollow ugc" className={`text-sm font-semibold ${r.level === "ok" ? "press rounded-lg bg-[var(--trust)] px-4 py-2 text-white" : "text-[var(--muted)] underline underline-offset-2"}`}>{danger ? "Open it anyway (not advised)" : `Continue to ${r.host}`}</a>
      </div>
      <ReportLink url={url} warned={r.reasons.length > 0} />
    </div>
  );
}
