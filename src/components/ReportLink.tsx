"use client";
// File: src/components/ReportLink.tsx
// Purpose: Say that a link is unsafe, or that our warning is wrong.

import { useState } from "react";

export default function ReportLink({ url, warned }: { url: string; warned: boolean }) {
  const [state, setState] = useState("");
  const send = async (kind: "unsafe" | "false_alarm") => {
    setState("Sending…");
    try {
      const res = await fetch("/api/links", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url, kind }) });
      setState(res.ok ? "Thank you. A person will check it." : ((await res.json()) as { error?: string }).error ?? "That did not send.");
    } catch { setState("That did not send. Check your connection."); }
  };
  const b = "font-medium underline underline-offset-2 hover:text-[var(--ink)]";
  return <p className="mt-8 text-sm text-[var(--muted)]" role="status">{state || <><button type="button" className={b} onClick={() => void send("unsafe")}>Report this link as unsafe</button>{warned && <> or <button type="button" className={b} onClick={() => void send("false_alarm")}>tell us the warning is wrong</button></>}</>}</p>;
}
