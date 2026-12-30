// File: src/components/ops/Ops.tsx
// Purpose: Operations shell. People see only the sections their role allows.

"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { can, type Permission } from "@/lib/roles";
import { Skeleton } from "../ui";
import { NoticeBar, Tabs, useApi } from "../studio/client";
import AdminStacks from "../AdminStacks";
import Developer from "./Developer";
import Listings from "./Listings";
import Money from "./Money";
import Overview from "./Overview";
import People from "./People";
import { AuditLog, Costs, Safety, Sponsors, Team } from "./Small";
import Tickets from "./Tickets";

const SECTIONS = [
  ["overview", "Overview", "ops", Overview], ["people", "People", "people.view", People], ["listings", "Listings", "listings", Listings], ["money", "Payments", "billing.view", Money], ["costs", "Costs", "costs", Costs], ["sponsors", "Sponsors", "sponsors", Sponsors],
  ["support", "Support", "support", Tickets], ["stacks", "Stacks", "moderation", AdminStacks], ["safety", "Safety", "moderation", Safety], ["team", "Team", "team.manage", Team], ["developer", "Developer", "dev", Developer], ["log", "Activity log", "audit", AuditLog],
] as const satisfies ReadonlyArray<readonly [string, string, Permission, () => React.ReactNode]>;

/** Loads one area and gives back a reload function. */
export function useArea<T>(path: string) {
  const { call } = useApi();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => { try { setData(await call<T>(`/api/ops/${path}`)); setError(""); } catch (e) { setError((e as Error).message); } }, [call, path]);
  useEffect(() => { void load(); }, [load]);
  const wait = data ? null : error ? <NoticeBar notice={{ tone: "error", text: error }} /> : <Skeleton className="h-64" />;
  return { data, load, wait, call };
}

export default function Ops() {
  const { role } = useApi();
  const router = useRouter();
  const allowed = SECTIONS.filter(([, , p]) => can(role, p));
  const wanted = useSearchParams().get("section");
  const current = allowed.find(([id]) => id === wanted) ?? allowed[0]!;
  const View = current[3];
  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-bold">Operations</h1>
      <Tabs label="Operations sections" tabs={allowed.map(([id, t]) => [id, t] as [string, string])} value={current[0]} onChange={(s) => router.replace(`/ops?section=${s}`, { scroll: false })} />
      <View />
    </div>
  );
}
