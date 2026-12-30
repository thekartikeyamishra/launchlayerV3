// File: src/lib/server/board.ts
// Purpose: Every public contribution: requests, comments, votes, follows, solutions, saves, reviews,
// tool submissions and reports. They used to be written straight from the browser, which let one
// account move a vote count as often as it liked. Here a vote and its count change together or not
// at all, each account has a daily limit, and suspended accounts are refused.

import "server-only";
import { looksSpam } from "@/lib/content/text";
import type { DemandPostInput, ToolReviewInput, ToolSubmissionInput } from "@/lib/schemas";
import { UnverifiedError, UserError, type Actor } from "./api";
import { quotaRef, spend, type Kind } from "./quota";
import type { Doc, Store } from "./store";

const POSTS = "demandPosts";
const n = (v: unknown) => Math.max(0, Number(v) || 0);
const newId = () => crypto.randomUUID().replace(/-/g, "").slice(0, 20);

/** Public writing needs a confirmed address: it is what stops one person making a hundred voices. */
export function mayWrite(a: Actor): void {
  if (!a.emailVerified) throw new UnverifiedError();
}
const allowed = (suspension: Doc | null) => { if (suspension) throw new UserError("Your account is suspended from contributing. You can appeal from the Support page.", 403); };
const live = (post: Doc | null): Doc => { if (!post || post.status !== "active") throw new UserError("That request no longer exists.", 404); return post; };
const spam = (text: string) => { if (looksSpam(text)) throw new UserError("That looks like advertising. Please write it in your own words, with one link at most."); };

/** The quota, the suspension check, then the documents this action needs. */
const change = (store: Store, a: Actor, kind: Kind, refs: Array<[string, string]>, fn: (d: Array<Doc | null>) => Array<Doc | null | undefined>) =>
  store.txMany([quotaRef(a.uid), ["suspensions", a.uid], ...refs], ([q, s, ...rest]) => {
    allowed(s!);
    return [spend(q!, a.uid, kind), undefined, ...fn(rest)];
  });

export async function addPost(store: Store, a: Actor, input: DemandPostInput): Promise<string> {
  mayWrite(a);
  spam(`${input.title} ${input.description}`);
  const id = newId();
  const at = new Date();
  await change(store, a, "post", [[POSTS, id]], () => [{ ...input, authorId: a.uid, authorName: a.name.slice(0, 60), status: "active", voteCount: 0, followCount: 0, commentCount: 0, claimCount: 0, createdAt: at, updatedAt: at }]);
  return id;
}

/** The author takes a request down. Votes and comments stay with it, hidden, so a mistake can be undone by staff. */
export async function withdrawPost(store: Store, a: Actor, id: string): Promise<void> {
  const done = await store.tx<Doc>(POSTS, id, (p) => (p && p.authorId === a.uid && p.status === "active" ? { ...p, status: "removed", removedBy: "author", updatedAt: new Date() } : null));
  if (!done) throw new UserError("That request does not exist, or it is not yours.", 404);
}
/** When an account is deleted, its requests stay useful to others but lose the name. */
export async function forgetBoard(store: Store, uid: string): Promise<void> {
  for (const p of await store.list<Doc & { _id: string }>(POSTS, { where: ["authorId", uid], withId: true })) await store.tx<Doc>(POSTS, p._id, (c) => (c ? { ...c, authorId: "", authorName: "Former member" } : null));
  for (const t of await store.list<Doc & { _id: string }>(`users/${uid}/savedTools`, { withId: true })) {
    await store.txMany([[`users/${uid}/savedTools`, t._id], ["toolStats", t._id]], ([mine, stats]) => (mine ? [null, stats ? { ...stats, saveCount: Math.max(0, n(stats.saveCount) - 1) } : undefined] : [undefined, undefined]));
  }
  const ids = async (col: string, where?: [string, string]) => (await store.list<{ _id: string }>(col, { where, withId: true })).map((x) => x._id);
  await store.delete("toolReviews", await ids("toolReviews", ["authorId", uid]));
  await store.delete(`users/${uid}/notifications`, await ids(`users/${uid}/notifications`));
  await store.delete("userQuota", [uid]);
}

/** Sets a vote or follow on or off. Asking twice for the same thing changes nothing, so a retry is safe. */
export async function setMember(store: Store, a: Actor, post: string, sub: "votes" | "follows", on: boolean): Promise<{ on: boolean; count: number }> {
  if (sub === "votes") mayWrite(a);
  const field = sub === "votes" ? "voteCount" : "followCount";
  let count = 0;
  await change(store, a, sub === "votes" ? "vote" : "follow", [[POSTS, post], [`${POSTS}/${post}/${sub}`, a.uid]], ([p, m]) => {
    live(p!);
    count = n(p![field]);
    if (Boolean(m) === on) return [undefined, undefined];
    count = Math.max(0, count + (on ? 1 : -1));
    return [{ ...p, [field]: count }, on ? { createdAt: new Date() } : null];
  });
  return { on, count };
}

const note = (post: Doc, a: Actor, type: "claim" | "comment", postId: string): Doc | undefined =>
  post.authorId === a.uid ? undefined : { type, postId, postTitle: String(post.title ?? "").slice(0, 120), actorName: a.name.slice(0, 60), read: false, createdAt: new Date() };

async function reply(store: Store, a: Actor, postId: string, kind: "comment" | "claim", doc: Doc): Promise<string> {
  mayWrite(a);
  // The author decides which notification list to write to, so it is read first. It never changes.
  const author = String(live(await store.get<Doc>(POSTS, postId)).authorId ?? "");
  const id = newId();
  const at = new Date();
  const count = kind === "comment" ? "commentCount" : "claimCount";
  const refs: Array<[string, string]> = [[POSTS, postId], [`${POSTS}/${postId}/${kind}s`, id]];
  if (author) refs.push([`users/${author}/notifications`, id]);
  if (kind === "claim") refs.push(["users", a.uid]);
  await change(store, a, kind, refs, (d) => {
    const post = live(d[0]!);
    if (kind === "claim" && d[d.length - 1]?.verifiedCreator !== true) throw new UserError("Only verified builders can offer a solution. Ask for verification on your Account page.", 403);
    return [{ ...post, [count]: n(post[count]) + 1, updatedAt: at }, { ...doc, createdAt: at }, ...(author ? [note(post, a, kind, postId)] : []), ...(kind === "claim" ? [undefined] : [])];
  });
  return id;
}
export async function addComment(store: Store, a: Actor, postId: string, body: string): Promise<string> {
  spam(body);
  return reply(store, a, postId, "comment", { authorId: a.uid, authorName: a.name.slice(0, 60), body });
}
export const addClaim = (store: Store, a: Actor, postId: string, c: { title: string; description: string; listingUrl: string }) =>
  reply(store, a, postId, "claim", { creatorId: a.uid, creatorName: a.name.slice(0, 60), ...c });

export async function setSaved(store: Store, a: Actor, tool: { slug: string; name: string }, on: boolean): Promise<{ on: boolean; count: number }> {
  let count = 0;
  await store.txMany([quotaRef(a.uid), [`users/${a.uid}/savedTools`, tool.slug], ["toolStats", tool.slug]], ([q, saved, stats]) => {
    count = n(stats?.saveCount);
    if (Boolean(saved) === on) return [undefined, undefined, undefined];
    count = Math.max(0, count + (on ? 1 : -1));
    return [spend(q!, a.uid, "save"), on ? { slug: tool.slug, name: tool.name, note: "", createdAt: new Date() } : null, { saveCount: count }];
  });
  return { on, count };
}

export async function saveReview(store: Store, a: Actor, slug: string, input: ToolReviewInput): Promise<void> {
  mayWrite(a);
  spam(`${input.usedFor} ${input.pros} ${input.cons}`);
  const at = new Date();
  await change(store, a, "review", [["toolReviews", `${slug}__${a.uid}`]], ([c]) => [{ toolSlug: slug, authorId: a.uid, authorName: a.name.slice(0, 60), ...input, createdAt: c?.createdAt ?? at, updatedAt: at }]);
}

export async function submitTool(store: Store, a: Actor, input: ToolSubmissionInput): Promise<void> {
  mayWrite(a);
  await change(store, a, "submission", [["toolSubmissions", newId()]], () => [{ ...input, submitterId: a.uid, submitterName: a.name.slice(0, 60), status: "pending", createdAt: new Date() }]);
}

export async function report(store: Store, a: Actor, r: { targetType: string; targetPath: string; targetLabel: string; reason: string }): Promise<void> {
  // One open report per person per thing: a second one updates the first. Suspended people may still report.
  const id = `${r.targetType}__${r.targetPath.replace(/[^\w-]+/g, "_").slice(0, 90)}__${a.uid}`;
  await store.txMany([quotaRef(a.uid), ["reports", id]], ([q]) => [spend(q!, a.uid, "report"), { reporterId: a.uid, ...r, status: "open", createdAt: new Date() }]);
}
