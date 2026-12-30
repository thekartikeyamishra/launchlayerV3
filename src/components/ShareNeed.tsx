"use client";
// File: src/components/ShareNeed.tsx
// Purpose: Pass a request on to people who may need it too. The words are the sharer's own, the numbers
// are real, and the link lets them see how many people came through it. There is no prize for sharing.
import { useState } from "react";
import { logEvent } from "@/lib/analytics";
import { TELL_AT } from "@/lib/gaps";
import { sfx } from "@/lib/sfx";

export default function ShareNeed({ id, title, count, code, brought }: { id: string; title: string; count: number; code: string; brought: number }) {
  const [copied, setCopied] = useState<"" | "yes" | "no">("");
  const link = () => `${window.location.origin}/demand/${id}${code ? `?from=${code}` : ""}`;
  const text = `${count > 1 ? `${count} of us need this` : "I need this"}: “${title}”. Do you need it too?`;
  const done = (method: string) => { logEvent("demand_post.shared.v1", { method }); sfx("save"); };
  const native = async () => {
    try { await navigator.share({ text, url: link() }); done("native"); } catch (e) { if (!(e instanceof Error && e.name === "AbortError")) await copy(); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(`${text} ${link()}`); setCopied("yes"); done("copy"); } catch { setCopied("no"); }
    setTimeout(() => setCopied(""), 3000);
  };
  const open = (method: string, url: string) => { done(method); window.open(url, "_blank", "noopener,noreferrer"); };
  const b = "press inline-flex min-h-11 items-center rounded-xl px-4 text-sm font-semibold";
  const left = TELL_AT - count;
  return (
    <section aria-label="Share this request" className="anim-rise rounded-2xl bg-[#fff4d6] p-5">
      <p className="font-display text-lg font-bold">{left > 0 ? `${left} more, and every verified builder is told` : "Builders have been told. More people make it harder to ignore."}</p>
      <p className="mt-1 text-sm">Send it to someone who has the same problem. Not to everyone: a yes from a person who does not need it helps nobody.</p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button type="button" onClick={() => open("whatsapp", `https://wa.me/?text=${encodeURIComponent(`${text} ${link()}`)}`)} className={`${b} bg-[#0b6f4f] text-white`}>WhatsApp</button>
        <button type="button" onClick={() => void copy()} aria-live="polite" className={`${b} bg-[var(--ink)] text-white`}>{copied === "yes" ? "Copied" : copied === "no" ? "Copy the address bar instead" : "Copy link"}</button>
        <button type="button" onClick={() => (typeof navigator.share === "function" ? void native() : open("x", `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(link())}`))} className={`${b} border border-[var(--ink)]/25 bg-white`}>More ways</button>
      </div>
      {code && <p className="mt-3 text-sm font-medium" aria-live="polite">{brought > 0 ? `${brought} ${brought === 1 ? "person" : "people"} came through your link and need it too.` : "We will tell you when someone who opens your link needs it too."}</p>}
    </section>
  );
}
