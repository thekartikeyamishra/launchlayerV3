"use client";
// File: src/components/DailyVisit.tsx
// Purpose: Once a day for signed-in people: count the visit and learn whether a paid plan is active.
import { useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import { moveToAccount } from "@/lib/device-saves";
import { readSeen, writeSeen } from "@/lib/pro-flag";

export default function DailyVisit() {
  const { user, loading } = useAuth();
  useEffect(() => {
    if (loading) return;
    const seen = readSeen();
    if (!user) { if (seen) writeSeen(null); return; }
    void import("@/lib/check-back-send").then((m) => m.sendWaiting()).catch(() => undefined);
    void moveToAccount().catch(() => undefined);
    const day = new Date().toISOString().slice(0, 10);
    if (seen?.uid === user.uid && seen.day === day) return;
    void (async () => {
      const res = await fetch("/api/me", { method: "POST", headers: { Authorization: `Bearer ${await user.getIdToken()}` } });
      if (res.ok) writeSeen({ uid: user.uid, day, pro: ((await res.json()) as { pro: boolean }).pro });
    })().catch(() => undefined);
  }, [user, loading]);
  return null;
}
