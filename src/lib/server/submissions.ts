// File: src/lib/server/submissions.ts
// Purpose: What happens to a product after its maker sends it in: a person reads it, and the maker
// always hears the result. Approving can never replace a listing that is already there.

import "server-only";
import { slugify } from "@/lib/content/text";
import { getAllTools, siteKey } from "@/lib/directory";
import { TASKS } from "@/lib/tasks-data";
import { EDITORIAL_TOOLS } from "@/lib/tools-data";
import { UserError, type Actor } from "./api";
import { audit } from "./audit";
import type { Doc, Store } from "./store";

const COL = "toolSubmissions";
type Raw = Doc & { _id?: string };
export interface MySubmission { id: string; name: string; status: "pending" | "approved" | "rejected"; slug: string; note: string }
const str = (v: unknown) => (typeof v === "string" ? v : "");

export async function mySubmissions(store: Store, uid: string): Promise<MySubmission[]> {
  return (await store.list<Raw>(COL, { where: ["submitterId", uid], withId: true })).map((d) => ({ id: str(d._id), name: str(d.name), status: d.status === "approved" || d.status === "rejected" ? d.status : "pending", slug: str(d.slug), note: str(d.note) }));
}

export async function reviewSubmission(store: Store, actor: Actor, id: string, approve: boolean, note: string): Promise<{ slug: string }> {
  if (!approve && note.trim().length < 5) throw new UserError("Tell the maker why, in a sentence. They will see it.", 422);
  const s = await store.get<Doc>(COL, id);
  if (!s) throw new UserError("That submission does not exist.", 404);
  if (s.status !== "pending") throw new UserError("Someone already decided this one.", 409);
  const uid = str(s.submitterId);
  let slug = "";
  if (approve) {
    const all = await getAllTools();
    const same = all.find((t) => siteKey(t.url) === siteKey(str(s.url)));
    if (same) throw new UserError(`${same.name} already lists that website. Edit that listing instead, or reject this one and say so.`, 409);
    const base = slugify(str(s.name)) || `tool-${id.slice(0, 6).toLowerCase()}`;
    slug = base;
    for (let n = 2; all.some((t) => t.slug === slug) || EDITORIAL_TOOLS.some((t) => t.slug === slug) || (await store.get("tools", slug)); n++) slug = `${base}-${n}`;
  }
  const jobs = Array.isArray(s.tasks) ? s.tasks.map(String).filter((t) => TASKS.some((x) => x.slug === t)).slice(0, 4) : [];
  const listing: Doc = {
    name: str(s.name), url: str(s.url), maker: s.isMaker === true ? str(s.submitterName) : "", tagline: str(s.tagline), description: str(s.description), category: str(s.category), pricing: str(s.pricing),
    tasks: jobs, noAi: s.usesAi === false, api: false, openSource: false, platforms: ["Web"], pros: [], cons: [], bestFor: "", reviewedAt: new Date().toISOString().slice(0, 10), submissionId: id,
  };
  const refs: Array<[string, string]> = [[COL, id], ["tools", slug || "-"]];
  if (uid) refs.push([`users/${uid}/notifications`, `sub-${id}`]);
  await store.txMany(refs, ([cur, taken]) => {
    if (cur?.status !== "pending") throw new UserError("Someone already decided this one.", 409);
    if (approve && taken) throw new UserError("That web address was just taken. Try again.", 409);
    return [
      { ...cur, status: approve ? "approved" : "rejected", ...(approve ? { slug } : { note: note.trim().slice(0, 500) }), reviewedAt: new Date() },
      approve ? listing : undefined,
      ...(uid ? [{ type: "listing", postId: slug, postTitle: str(s.name), actorName: approve ? "live" : "sent back", read: false, createdAt: new Date() }] : []),
    ];
  });
  await audit(store, actor, approve ? "submission.approved" : "submission.rejected", slug || id, note.trim());
  return { slug };
}
