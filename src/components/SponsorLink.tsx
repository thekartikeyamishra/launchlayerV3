"use client";
// File: src/components/SponsorLink.tsx
import { count } from "@/lib/beacon";

export default function SponsorLink({ slug, url, name }: { slug: string; url: string; name: string }) {
  return <a href={url} target="_blank" rel="sponsored noopener" onClick={() => count(slug, "click")} className="font-display font-bold hover:underline">{name}</a>;
}
