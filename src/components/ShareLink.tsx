// File: src/components/ShareLink.tsx
// Purpose: Share a page through the device's share sheet, or copy the link.

"use client";

import { useState } from "react";
import { logEvent } from "@/lib/analytics";
import { Button } from "./ui";

export default function ShareLink({ title, path }: { title: string; path: string }) {
  const [state, setState] = useState<"idle" | "copied" | "failed">("idle");
  const share = async () => {
    const url = `${window.location.origin}${path}`;
    logEvent("article.shared.v1", { path });
    if (typeof navigator.share === "function") {
      try { await navigator.share({ title, url }); return; } catch (e) { if (e instanceof Error && e.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); setState("copied"); } catch { setState("failed"); }
    setTimeout(() => setState("idle"), 2500);
  };
  return <Button variant="secondary" onClick={() => void share()} aria-live="polite">{state === "copied" ? "Link copied" : state === "failed" ? "Copy the address bar instead" : "Share"}</Button>;
}
