"use client";
// File: src/components/ViewCount.tsx
import { useEffect } from "react";
import { count } from "@/lib/beacon";

export default function ViewCount({ slug }: { slug: string }) {
  useEffect(() => { const t = setTimeout(() => count(slug, "view"), 1500); return () => clearTimeout(t); }, [slug]);
  return null;
}
