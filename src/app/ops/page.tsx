// File: src/app/ops/page.tsx
// Purpose: Operations dashboard (staff). The server checks a permission for every action.
import type { Metadata } from "next";
import { Suspense } from "react";
import Ops from "@/components/ops/Ops";
import { ApiGate } from "@/components/studio/client";
import { Skeleton } from "@/components/ui";
import { isLocalStudio } from "@/lib/server/store";

export const metadata: Metadata = { title: "Operations", robots: { index: false, follow: false }, alternates: { canonical: "/ops" } };
export default function OpsPage() { return <Suspense fallback={<Skeleton className="h-96" />}><ApiGate need="ops" local={isLocalStudio()}><Ops /></ApiGate></Suspense>; }
