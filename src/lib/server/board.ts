// File: src/lib/server/board.ts
// Purpose: Every public contribution: requests, comments, votes, follows, solutions, saves, reviews,
// tool submissions and reports. They used to be written straight from the browser, which let one
// account move a vote count as often as it liked. Here a vote and its count change together or not
// at all, each account has a daily limit, and suspended accounts are refused.

import "server-only";
import { looksSpam } from "@/lib/content/text";
import type { Tool } from "@/lib/directory-types";
import { closedBy, gapOf, isGapId, TELL_AT } from "@/lib/gaps";
import type { DemandPostInput, ToolReviewInput, ToolSubmissionInput } from "@/lib/schemas";
import { UnverifiedError, UserError, type Actor } from "./api";
import { quotaRef, spend, type Kind } from "./quota";
import type { Doc, Store } from "./store";

const POSTS = "demandPosts";
const n = (v: unknown) => Math.max(0, Number(v) || 0);
const newCode = () => crypto.randomUUID().replace(/-/g, "").slice(0, 12);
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
  // The person asking needs it too, so they are the first vote, with a link of their own to share.
  await change(store, a, "post", [[POSTS, id], [`${POSTS}/${id}/votes`, a.uid]], () => [{ ...input, authorId: a.uid, authorName: a.name.slice(0, 60), status: "active", voteCount: 1, followCount: 0, commentCount: 0, claimCount: 0, createdAt: at, updatedAt: at }, { createdAt: at, code: newCode(), brought: 0 }]);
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
  // Votes and follows sit under each request, so every request is looked at. Accounts are deleted rarely.
  const posts = (await store.list<{ _id: string }>(POSTS, { withId: true })).map((p) => p._id);
  for (let i = 0; i < posts.length; i += 25) await Promise.all(posts.slice(i, i + 25).flatMap((p) => (["votes", "follows"] as const).map(async (sub) => {
    if (!(await store.get(`${POSTS}/${p}/${sub}`, uid))) return;
    const field = sub === "votes" ? "voteCount" : "followCount";
    await store.txMany([[POSTS, p], [`${POSTS}/${p}/${sub}`, uid]], ([post, mine]) => (mine ? [post ? { ...post, [field]: Math.max(0, n(post[field]) - 1) } : undefined, null] : [undefined, undefined]));
  })));
  const ids = async (col: string, where?: [string, string]) => (await store.list<{ _id: string }>(col, { where, withId: true })).map((x) => x._id);
  await store.delete("toolReviews", await ids("toolReviews", ["authorId", uid]));
  await store.delete(`users/${uid}/notifications`, await ids(`users/${uid}/notifications`));
  await store.delete("userQuota", [uid]);
}

export interface Mark { on: boolean; count: number; /** Goes in this person's link, so they can see who came through it. It says nothing about who they are. */ code: string; brought: number }
/**
 * Sets a vote or follow on or off. Asking twice for the same thing changes nothing, so a retry is safe.
 * `from` is the code in the link that brought this person. Bringing people earns a count, and nothing else.
 */
export async function setMember(store: Store, a: Actor, post: string, sub: "votes" | "follows", on: boolean, from = ""): Promise<Mark> {
  if (sub === "votes") mayWrite(a);
  const field = sub === "votes" ? "voteCount" : "followCount";
  const col = `${POSTS}/${post}/${sub}`;
  const code = sub === "votes" ? (on ? from : String((await store.get<Doc>(col, a.uid))?.via ?? "")) : "";
  const friend = code ? (await store.list<Doc & { _id: string }>(col, { where: ["code", code], withId: true, limit: 1 }))[0]?._id ?? "" : "";
  const via = friend && friend !== a.uid ? friend : "";
  const refs: Array<[string, string]> = [[POSTS, post], [col, a.uid]];
  if (via) refs.push([col, via], [`users/${via}/notifications`, `joined-${post}`]);
  let out: Mark = { on, count: 0, code: "", brought: 0 };
  let ten: Doc | null = null;
  await change(store, a, sub === "votes" ? "vote" : "follow", refs, ([p, m, theirs]) => {
    const now = new Date();
    ten = null;
    live(p!);
    out = { on, count: n(p![field]), code: String(m?.code ?? ""), brought: n(m?.brought) };
    if (Boolean(m) === on) return refs.slice(1).map(() => undefined).concat(undefined);
    const count = Math.max(0, out.count + (on ? 1 : -1));
    const mine = on ? { createdAt: now, ...(sub === "votes" ? { code: newCode(), brought: 0, ...(via && theirs ? { via: code } : {}) } : {}) } : null;
    out = { on, count, code: String((mine as Doc | null)?.code ?? ""), brought: 0 };
    const tell = sub === "votes" && on && count >= TELL_AT && !p!.toldAt;
    const next = { ...p, [field]: count, ...(tell ? { toldAt: now } : {}) };
    if (tell) ten = next;
    if (!via) return [next, mine];
    if (!theirs) return [next, mine, undefined, undefined];
    const brought = Math.max(0, n(theirs.brought) + (on ? 1 : -1));
    return [next, mine, { ...theirs, brought }, on ? { type: "joined", postId: post, postTitle: String(p!.title ?? "").slice(0, 120), actorName: String(brought), read: false, createdAt: now } : undefined];
  });
  if (ten) await tellBuilders(store, post, ten);
  return out;
}

/** This person's own vote on a request: whether it is there, their link code and how many came through it. */
export async function myMark(store: Store, a: Actor, post: string): Promise<{ voted: boolean; followed: boolean; code: string; brought: number }> {
  const [v, f] = await Promise.all([store.get<Doc>(`${POSTS}/${post}/votes`, a.uid), store.get<Doc>(`${POSTS}/${post}/follows`, a.uid)]);
  return { voted: Boolean(v), followed: Boolean(f), code: String(v?.code ?? ""), brought: n(v?.brought) };
}

/** "I need this too" on a gap in our directory. The first person who says it puts it on the board. */
export async function needGap(store: Store, a: Actor, tools: Tool[], id: string, from = ""): Promise<Mark> {
  mayWrite(a);
  const gap = gapOf(tools, id);
  if (!gap) throw new UserError("We do not know that request.", 404);
  if (!(await store.get(POSTS, id))) {
    const done = closedBy(tools, id);
    if (done) throw new UserError(`${done.name} does this now, so it is no longer missing.`, 409);
    await change(store, a, "vote", [[POSTS, id]], ([c]) => {
      const at = new Date();
      return [c ? undefined : { title: gap.title, description: `${gap.fact} We counted this from our own listings. If you know a tool that does it, add it for free.`, category: gap.category, budgetBand: "unspecified", urgency: "exploring", tags: [], gap: true, authorId: "", authorName: "Found in our directory", status: "active", voteCount: 0, followCount: 0, commentCount: 0, claimCount: 0, createdAt: at, updatedAt: at }];
    });
  }
  return setMember(store, a, id, "votes", true, from);
}

/** Everyone who said they need this. They asked to hear, so they are the ones who are told. */
async function tellVoters(store: Store, post: string, key: string, doc: Doc, except: string[] = []): Promise<number> {
  const people = (await store.list<{ _id: string }>(`${POSTS}/${post}/votes`, { withId: true })).map((v) => v._id).filter((u) => !except.includes(u));
  await Promise.all(people.map((u) => store.set(`users/${u}/notifications`, `${key}-${post}`, { postId: post, read: false, createdAt: new Date(), ...doc })));
  return people.length;
}
async function tellBuilders(store: Store, post: string, p: Doc): Promise<void> {
  // The vote is already saved. A message that fails must not look like a vote that failed.
  try {
    const people = (await store.list<{ _id: string }>("users", { where: ["verifiedCreator", true], withId: true, limit: 500 })).map((u) => u._id).filter((u) => u !== p.authorId);
    await Promise.all(people.map((u) => store.set(`users/${u}/notifications`, `ten-${post}`, { type: "ten", postId: post, postTitle: String(p.title ?? "").slice(0, 120), actorName: String(TELL_AT), read: false, createdAt: new Date() })));
  } catch (e) { console.error("could not tell builders", e instanceof Error ? e.message : e); }
}

/** Daily: when a listing closes a gap people asked about, tell them. That is the promise we made. */
export async function closeGaps(store: Store, tools: Tool[]): Promise<{ closed: string[]; told: number }> {
  const closed: string[] = [];
  let told = 0;
  for (const p of await store.list<Doc & { _id: string }>(POSTS, { where: ["gap", true], withId: true })) {
    if (p.status !== "active" || p.closedBy || !isGapId(p._id)) continue;
    const t = closedBy(tools, p._id);
    if (!t) continue;
    // Told first, marked second: a run that stops halfway tells someone again rather than never.
    told += await tellVoters(store, p._id, "closed", { type: "closed", postTitle: String(p.title ?? "").slice(0, 120), actorName: t.name.slice(0, 60) });
    await store.tx<Doc>(POSTS, p._id, (c) => (c ? { ...c, closedBy: { slug: t.slug, name: t.name } } : null));
    closed.push(p._id);
  }
  return { closed, told };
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
export async function addClaim(store: Store, a: Actor, postId: string, c: { title: string; description: string; listingUrl: string }): Promise<string> {
  const id = await reply(store, a, postId, "claim", { creatorId: a.uid, creatorName: a.name.slice(0, 60), ...c });
  try {
    const p = await store.get<Doc>(POSTS, postId);
    // The author was told above.
    await tellVoters(store, postId, `solution-${id}`, { type: "solution", postTitle: String(p?.title ?? "").slice(0, 120), actorName: a.name.slice(0, 60) }, [a.uid, String(p?.authorId ?? "")]);
  } catch (e) { console.error("could not tell voters", e instanceof Error ? e.message : e); }
  return id;
}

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
