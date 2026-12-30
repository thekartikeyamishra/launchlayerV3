// File: src/app/studio/page.tsx
// Purpose: Content Intelligence and Editorial Studio (staff). Data access is enforced by the API.
import { Suspense } from "react";
import { ApiGate } from "@/components/studio/client";
import Studio from "@/components/studio/Studio";
import { Skeleton } from "@/components/ui";
import { isLocalStudio } from "@/lib/server/store";

export default function StudioPage() {
  return <Suspense fallback={<Skeleton className="h-96" />}><ApiGate need="seo" local={isLocalStudio()}><Studio /></ApiGate></Suspense>;
}
