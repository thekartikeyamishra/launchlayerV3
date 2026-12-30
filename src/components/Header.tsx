// File: src/components/Header.tsx
// Purpose: Global navigation with auth state.

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import dynamic from "next/dynamic";
import { can } from "@/lib/roles";
import { useAuth } from "@/context/AuthContext";
import SearchBox from "./SearchBox";

const NotificationsBell = dynamic(() => import("./NotificationsBell"), { ssr: false });
const leave = async () => { const [{ signOut }, { auth }] = await Promise.all([import("firebase/auth"), import("@/lib/firebase")]); await signOut(auth()); };

const NAV: Array<{ href: string; label: string; id?: string }> = [
  { href: "/tools", label: "AI Tools" },
  { href: "/tasks", label: "By task" },
  { href: "/checkup", label: "Check-up", id: "checkup-link" },
  { href: "/stacks", label: "Real uses" },
  { href: "/demand", label: "Demand board" },
];

export default function Header() {
  const { user, admin, role, loading } = useAuth();
  const pathname = usePathname();

  return (
    <header className="sticky top-0 z-40 border-b border-[var(--line)] bg-white/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
        <Link href="/" className="flex items-center gap-2 font-display text-lg font-bold tracking-tight text-[var(--ink)]">
          {/* eslint-disable-next-line @next/next/no-img-element -- a 1 KB vector gains nothing from the image service */}
          <img src="/icons/lumi.svg" alt="" width="30" height="30" />
          LaunchLayer
        </Link>
        <nav aria-label="Main" className="hidden items-center gap-1 md:flex">
          {NAV.map((item) => (
            <Link
              key={item.href}
              id={item.id}
              href={item.href}
              className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                pathname.startsWith(item.href)
                  ? "bg-[var(--trust)]/10 text-[var(--trust-strong)]"
                  : "text-[var(--muted)] hover:text-[var(--ink)]"
              }`}
            >
              {item.label}
            </Link>
          ))}
          {admin && (
            <Link href="/admin" className="rounded-lg px-3 py-1.5 text-sm font-medium text-[var(--demand)] hover:underline">
              Admin
            </Link>
          )}
          {can(role, "ops") && (
            <Link href="/ops" className="rounded-lg px-3 py-1.5 text-sm font-medium text-[var(--demand)] hover:underline">
              Operations
            </Link>
          )}
          {can(role, "seo") && (
            <Link href="/studio" className="rounded-lg px-3 py-1.5 text-sm font-medium text-[var(--demand)] hover:underline">
              Studio
            </Link>
          )}
        </nav>
        <div className="hidden w-56 lg:block xl:w-64">
          {!pathname.startsWith("/tools") && pathname !== "/" && <SearchBox size="sm" />}
        </div>
        <div className="flex items-center gap-2">
          {loading ? null : user ? (
            <>
              <Link href="/saved" className={`hidden rounded-lg px-3 py-1.5 text-sm font-medium sm:inline-block ${pathname.startsWith("/saved") ? "text-[var(--trust-strong)]" : "text-[var(--muted)] hover:text-[var(--ink)]"}`}>
                My library
              </Link>
              <NotificationsBell />
              <Link href="/account" className="rounded-lg px-3 py-1.5 text-sm font-medium text-[var(--muted)] hover:text-[var(--ink)]">
                Account
              </Link>
              <button
                onClick={() => void leave()}
                className="hidden rounded-lg border sm:inline-block border-[var(--line)] px-3 py-1.5 text-sm font-medium text-[var(--ink)] hover:border-[var(--trust)]"
              >
                Sign out
              </button>
            </>
          ) : (
            <Link
              href="/sign-in"
              prefetch={false} // that page carries the whole sign-in SDK
              className="rounded-lg bg-[var(--trust)] px-3 py-1.5 text-sm font-semibold text-white hover:bg-[var(--trust-strong)]"
            >
              Join free
            </Link>
          )}
        </div>
      </div>
      <nav aria-label="Main mobile" className="flex gap-1 overflow-x-auto border-t border-[var(--line)] px-4 py-1.5 md:hidden">
        {[...NAV, ...(user ? [{ href: "/saved", label: "My library" }] : []), ...(admin ? [{ href: "/admin", label: "Admin" }] : []), ...(can(role, "ops") ? [{ href: "/ops", label: "Operations" }] : []), ...(can(role, "seo") ? [{ href: "/studio", label: "Studio" }] : [])].map((item) => (
          <Link
            key={item.href}
            data-tour={"id" in item ? item.id : undefined}
            href={item.href}
            className={`whitespace-nowrap rounded-lg px-3 py-1 text-sm font-medium ${
              pathname.startsWith(item.href) ? "bg-[var(--trust)]/10 text-[var(--trust-strong)]" : "text-[var(--muted)]"
            }`}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
