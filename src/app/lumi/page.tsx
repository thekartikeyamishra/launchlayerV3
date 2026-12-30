// File: src/app/lumi/page.tsx
import type { Metadata } from "next";
import Link from "next/link";
import LumiMoods from "@/components/LumiMoods";

export const metadata: Metadata = { title: "Meet Lumi, our guide", description: "Lumi is the small lantern robot who helps you find AI tools on LaunchLayer. Tap a mood to see and hear it.", alternates: { canonical: "/lumi" } };
export default function LumiPage() {
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="font-display text-3xl font-bold tracking-tight sm:text-5xl">Meet Lumi</h1>
      <p className="mt-4 max-w-xl text-lg text-[var(--muted)]">A small lantern robot who lights the way to the right tool. Lumi answers only from tools we have checked, so it never makes one up.</p>
      <LumiMoods />
      <section className="mt-14 max-w-2xl"><h2 className="font-display text-2xl font-bold">What Lumi can do</h2>
        <p className="mt-3">Tell Lumi a job in English or Hindi, typed or spoken, and get tools that do it. Lumi can also <Link href="/?tour=1" className="font-medium text-[var(--trust-strong)] underline underline-offset-2">show you around in 20 seconds</Link> or walk with you through <Link href="/world" className="font-medium text-[var(--trust-strong)] underline underline-offset-2">Lumi&apos;s town</Link>, where each building is a kind of work.</p>
        <p className="mt-3 text-[var(--muted)]">Sounds are made by your browser and play only when you do something. If your device asks for less motion, Lumi stands still.</p>
      </section>
    </div>
  );
}
