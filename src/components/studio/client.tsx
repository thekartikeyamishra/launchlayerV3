// File: src/components/studio/client.tsx
// Purpose: Signed-in API calls plus the small shared pieces used across the studio and maker pages.

"use client";

import Link from "next/link";
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "@/context/AuthContext";
import { can, type Permission, type StaffRole } from "@/lib/roles";
import { EmptyState, Skeleton } from "../ui";

export class ApiError extends Error { constructor(message: string, readonly status: number) { super(message); } }
type Call = <T>(path: string, body?: unknown, method?: "GET" | "POST" | "PUT") => Promise<T>;
const Ctx = createContext<{ call: Call; role: StaffRole | null; name: string } | null>(null);
export const useApi = () => { const c = useContext(Ctx); if (!c) throw new Error("useApi must be used inside ApiGate"); return c; };

/** `local` is only ever true under `next dev` with LOCAL_STUDIO=1; the server enforces the same rule. */
export function ApiGate({ need, local, children }: { need: Permission | "member"; local: boolean; children: ReactNode }) {
  const { user, role: realRole, loading } = useAuth();
  const role: StaffRole | null = local ? "superadmin" : realRole;
  const call = useCallback<Call>(async (path, body, method) => {
    if (!local && !user) throw new ApiError("Sign in to continue.", 401);
    const send = async (fresh: boolean) => fetch(path, { method: method ?? (body === undefined ? "GET" : "POST"), headers: { Authorization: `Bearer ${local ? "local-studio" : await user!.getIdToken(fresh)}`, ...(body === undefined ? {} : { "Content-Type": "application/json" }) }, body: body === undefined ? undefined : JSON.stringify(body), cache: "no-store" });
    let res: Response;
    try {
      res = await send(false);
      // An expired pass, or one from before the email was confirmed: ask for a new one, once.
      if (!local && (res.status === 401 || (res.status === 403 && res.headers.get("X-Refresh") === "1"))) res = await send(true);
    } catch {
      throw new ApiError("No connection. Your work on this page is still here.", 0);
    }
    const j = (await res.json().catch(() => null)) as { error?: string } | null;
    if (!res.ok) throw new ApiError(j?.error ?? `The server answered with an error (${res.status}).`, res.status);
    return j as never;
  }, [local, user]);
  const value = useMemo(() => ({ call, role, name: user?.displayName ?? "" }), [call, role, user]);

  if (!local && loading) return <Skeleton className="h-96" />;
  if (!local && !user) return <EmptyState title="Sign in to continue" body="This page needs an account." action={<Link href="/sign-in" className="rounded-lg bg-[var(--trust)] px-4 py-2 text-sm font-semibold text-white">Sign in</Link>} />;
  if (need !== "member" && !can(role, need)) return <EmptyState title="Staff only" body="Your account does not have access to this area. A super admin can grant it in Operations, under Team." />;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export type Notice = { tone: "ok" | "error" | "warn"; text: string } | null;
/** Runs one action at a time and turns failures into a message the person can act on. */
export function useAction() {
  const [busy, setBusy] = useState("");
  const [notice, setNotice] = useState<Notice>(null);
  const run = useCallback(async (label: string, fn: () => Promise<string | void>) => {
    setBusy(label);
    setNotice(null);
    try {
      const text = await fn();
      if (text) setNotice({ tone: "ok", text });
      return true;
    } catch (e) {
      setNotice({ tone: "error", text: e instanceof Error ? e.message : "That did not work. Try again." });
      return false;
    } finally {
      setBusy("");
    }
  }, []);
  return { busy, notice, setNotice, run };
}

export function NoticeBar({ notice }: { notice: Notice }) {
  if (!notice) return null;
  const tone = { ok: "border-[var(--trust)] text-[var(--trust-strong)]", error: "border-red-600 text-red-800", warn: "border-[var(--demand)] text-[var(--demand)]" }[notice.tone];
  return <p role={notice.tone === "error" ? "alert" : "status"} className={`border-l-4 bg-white px-4 py-2.5 text-sm font-medium ${tone}`}>{notice.text}</p>;
}

export function Tabs<T extends string>({ label, tabs, value, onChange }: { label: string; tabs: Array<[T, string, number?]>; value: T; onChange: (t: T) => void }) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 overflow-x-auto border-b border-[var(--line)]">
      {tabs.map(([id, text, count]) => (
        <button key={id} type="button" aria-pressed={value === id} onClick={() => onChange(id)} className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-medium ${value === id ? "border-[var(--trust)] text-[var(--trust-strong)]" : "border-transparent text-[var(--muted)] hover:text-[var(--ink)]"}`}>
          {text}{count ? <span className="ml-1.5 tabular-nums text-[var(--muted)]">{count}</span> : null}
        </button>
      ))}
    </div>
  );
}

export const count = (n: number | null) => (n === null ? "Unknown" : n.toLocaleString("en-IN"));
export const panel = "rounded-xl border border-[var(--line)] bg-white";
