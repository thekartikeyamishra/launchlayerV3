"use client";
// File: src/components/SplashSound.tsx
// Purpose: The splash jingle. Phones block sound before the first tap in some browsers; then it stays silent.
import { useEffect } from "react";
import { sfx } from "@/lib/sfx";

export default function SplashSound() {
  useEffect(() => {
    const d = document.documentElement;
    if (!d.hasAttribute("data-splash")) return;
    sfx("splash");
    const t = setTimeout(() => d.removeAttribute("data-splash"), 1900);
    return () => clearTimeout(t);
  }, []);
  return null;
}
