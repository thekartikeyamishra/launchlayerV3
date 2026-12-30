// File: src/app/studio/articles/[id]/page.tsx
// Purpose: Article editor (staff).
import ArticleEditor from "@/components/studio/ArticleEditor";
import { ApiGate } from "@/components/studio/client";
import { isLocalStudio } from "@/lib/server/store";

export default async function EditorPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ApiGate need="seo" local={isLocalStudio()}><ArticleEditor id={id} /></ApiGate>;
}
