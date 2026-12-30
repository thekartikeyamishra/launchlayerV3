"use client";
// File: src/app/error.tsx
import Link from "next/link";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <div className="mx-auto max-w-xl py-16"><h1 className="font-display text-2xl font-bold">This page did not load</h1><p className="mt-2 text-[var(--muted)]">Something went wrong on our side. Your account and payments are not affected.</p><div className="mt-6 flex items-center gap-5"><button type="button" onClick={reset} className="press rounded-lg bg-[var(--trust)] px-4 py-2 text-sm font-semibold text-white">Try again</button><Link href="/help" className="text-sm font-semibold text-[var(--trust-strong)] underline underline-offset-2">Get help</Link></div>{error.digest && <p className="mt-6 text-sm text-[var(--muted)]">Reference {error.digest}</p>}</div>;
}
