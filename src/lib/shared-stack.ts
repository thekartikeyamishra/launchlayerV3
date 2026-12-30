// File: src/lib/shared-stack.ts
import { getAllTools } from "./directory";
import type { Tool } from "./directory-types";
/** Reads ?t=a,b,c. Unknown names are dropped, so a link can only ever show our own listings. */
export async function sharedTools(t: string | string[] | null | undefined): Promise<Tool[]> {
  const slugs = [...new Set((typeof t === "string" ? t : "").slice(0, 2000).split(","))].slice(0, 12);
  const all = await getAllTools();
  return slugs.map((s) => all.find((x) => x.slug === s)).filter((x) => x !== undefined);
}
