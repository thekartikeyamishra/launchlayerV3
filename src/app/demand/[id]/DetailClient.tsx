// File: src/app/demand/[id]/DetailClient.tsx
// Purpose: Client half of the demand detail page — votes, follows, comments, claims, reporting.
// The server half (page.tsx) provides per-post SEO metadata and JSON-LD.

"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import {
  addClaim,
  addComment,
  fetchMyMark,
  setFollow,
  setVote,
} from "@/lib/db";
import { say } from "@/lib/community-client";
import type { DemandClaim, DemandComment, DemandPost } from "@/lib/types";
import { BUDGET_LABELS, URGENCY_LABELS } from "@/lib/categories";
import { claimSchema, commentSchema } from "@/lib/schemas";
import { logEvent } from "@/lib/analytics";
import { consumeJustPosted, markMission } from "@/lib/missions";
import { leavingUrl } from "@/lib/safety/links";
import ReportButton from "@/components/ReportButton";
import Lamps from "@/components/Lamps";
import ShareNeed from "@/components/ShareNeed";
import { TELL_AT } from "@/lib/gaps";
import { addNeed, loadNeeds, NEEDS_EVENT, rememberFrom, type Mark } from "@/lib/needs";
import type { Thread } from "@/lib/server/demand-read";
import { sfx } from "@/lib/sfx";
import { Button, ErrorNote, Field, Pill, TextArea, TextInput, VerifiedBadge } from "@/components/ui";

export default function DetailClient({ id, initial }: { id: string; initial: Thread }) {
  const { user, profile } = useAuth();
  const router = useRouter();

  const [post, setPost] = useState(initial.post as unknown as DemandPost);
  const [comments, setComments] = useState(initial.comments as unknown as DemandComment[]);
  const [claims, setClaims] = useState(initial.claims as unknown as DemandClaim[]);
  const [mark, setMark] = useState<{ code: string; brought: number } | null>(null);
  const [followed, setFollowed] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [from, setFrom] = useState("");
  const [commentBody, setCommentBody] = useState("");
  const [claimForm, setClaimForm] = useState({ title: "", description: "", listingUrl: "" });
  const [claimOpen, setClaimOpen] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [celebrate, setCelebrate] = useState(false);
  const voted = mark !== null;

  const load = useCallback(async (after = false) => {
    const res = await fetch(`/api/v1/demand/${id}${after ? `?after=${Date.now()}` : ""}`);
    if (!res.ok) return;
    const t = (await res.json()) as Thread;
    setPost(t.post as unknown as DemandPost);
    setComments(t.comments as unknown as DemandComment[]);
    setClaims(t.claims as unknown as DemandClaim[]);
  }, [id]);

  useEffect(() => {
    logEvent("page.viewed.v1", { page: "demand_detail" });
    const c = rememberFrom(id);
    if (c && !sessionStorage.getItem(`ll.seen.${id}`)) { sessionStorage.setItem(`ll.seen.${id}`, "1"); logEvent("need.arrived.v1"); }
     
    setFrom(c);
    setCelebrate(consumeJustPosted());
    setWaiting(loadNeeds().some((n) => n.id === id));
     
    // The page may be a minute old. What is on screen stays if this fails.
    void load().catch(() => undefined);
    const counted = (e: Event) => { const m = (e as CustomEvent<Map<string, Mark>>).detail.get(id); if (!m) return; setWaiting(false); setMark(m); setPost((p) => ({ ...p, voteCount: m.count })); sfx("celebrate"); if (c) logEvent("need.joined.v1"); };
    window.addEventListener(NEEDS_EVENT, counted);
    return () => window.removeEventListener(NEEDS_EVENT, counted);
  }, [id, load]);

  useEffect(() => {
    if (!user) return;
    void fetchMyMark(id).then((m) => { setMark(m.voted ? { code: m.code, brought: m.brought } : null); setFollowed(m.followed); }).catch(() => undefined);
  }, [id, user]);

  const onVote = async () => {
    setError("");
    if (!user) {
      addNeed({ id, title: post.title, from });
      setWaiting(true); sfx("happy"); logEvent("need.tapped.v1");
      return;
    }
    if (!user.emailVerified) { addNeed({ id, title: post.title, from }); setWaiting(true); setError("Confirm your email and this is counted by itself. Only confirmed people count, which keeps the number true."); return; }
    const before = { mark, count: post.voteCount };
    const on = !voted;
    setMark(on ? { code: "", brought: 0 } : null);
    setPost((p) => ({ ...p, voteCount: p.voteCount + (on ? 1 : -1) }));
    if (on) sfx("celebrate");
    try {
      const m = await setVote(id, on, from);
      setPost((p) => ({ ...p, voteCount: m.count }));
      setMark(m.on ? { code: m.code, brought: m.brought } : null);
      if (m.on) { markMission("voted"); if (from) logEvent("need.joined.v1"); }
      logEvent(m.on ? "demand_post.voted.v1" : "demand_post.unvoted.v1", { category: post.category });
    } catch (e) {
      setMark(before.mark);
      setPost((p) => ({ ...p, voteCount: before.count }));
      setError(say(e, "That did not save. Try again."));
    }
  };

  const onFollow = async () => {
    if (!user) { router.push(`/sign-in?next=/demand/${id}`); return; }
    if (!user.emailVerified) {
      setError("Following requires a verified email. Verify from the Account page first.");
      return;
    }
    setError("");
    const previous = { followed, count: post.followCount };
    const next = !followed;
    setFollowed(next);
    setPost({ ...post, followCount: post.followCount + (next ? 1 : -1) });
    try {
      const { on: result, count } = await setFollow(post.id, next);
      setPost({ ...post, followCount: count });
      logEvent(result ? "demand_post.followed.v1" : "demand_post.unfollowed.v1", { category: post.category });
    } catch (e) {
      setFollowed(previous.followed);
      setPost({ ...post, followCount: previous.count });
      setError(say(e, "Follow didn't save. Try again."));
    }
  };

  const submitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) { router.push(`/sign-in?next=/demand/${id}`); return; }
    if (!user.emailVerified) { setError("Commenting requires a verified email. Verify from the Account page first."); return; }
    const parsed = commentSchema.safeParse({ body: commentBody });
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Check your comment."); return; }
    setBusy(true);
    setError("");
    try {
      await addComment(post.id, parsed.data.body);
      logEvent("demand_comment.created.v1", { category: post.category });
      setCommentBody("");
      await load(true);
    } catch (e) {
      setError(say(e, "Your comment couldn't be posted. Try again."));
    } finally {
      setBusy(false);
    }
  };

  const submitClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !profile?.verifiedCreator) return;
    const parsed = claimSchema.safeParse(claimForm);
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Check the solution details."); return; }
    setBusy(true);
    setError("");
    try {
      await addClaim(post.id, parsed.data);
      logEvent("demand_claim.created.v1", { category: post.category });
      setClaimForm({ title: "", description: "", listingUrl: "" });
      setClaimOpen(false);
      await load(true);
    } catch (e) {
      setError(say(e, "Your solution couldn't be attached. Try again."));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      {celebrate && (
        <div className="anim-pop rounded-xl border border-[var(--trust)]/30 bg-[var(--trust)]/5 p-4" role="status">
          <p className="font-display text-sm font-bold text-[var(--trust-strong)]">Your request is live on the board.</p>
          <p className="mt-1 text-sm text-[var(--muted)]">
            You are its first lamp. Send it to one person who has the same problem.
          </p>
        </div>
      )}
      <article>
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone="neutral">{post.category}</Pill>
          {post.budgetBand !== "unspecified" && <Pill tone="neutral">{BUDGET_LABELS[post.budgetBand]}</Pill>}
          {post.urgency !== "exploring" && <Pill tone="demand">{URGENCY_LABELS[post.urgency]}</Pill>}
        </div>
        <h1 className="font-display mt-3 text-2xl font-bold leading-snug">{post.title}</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">{id.startsWith("gap-") ? post.authorName : `Requested by ${post.authorName}`}</p>
        <p className="mt-4 whitespace-pre-wrap text-[15px] leading-relaxed">{post.description}</p>
        {post.tags.length > 0 && (
          <div className="mt-4 flex flex-wrap gap-2">
            {post.tags.map((t) => (<Pill key={t} tone="neutral">#{t}</Pill>))}
          </div>
        )}
        {initial.closedBy && <p className="mt-5 rounded-2xl bg-[var(--trust)]/10 p-4 font-medium">Found one: <Link href={`/tools/${initial.closedBy.slug}`} className="font-semibold text-[var(--trust-strong)] underline underline-offset-4">{initial.closedBy.name}</Link> does this and is in our list now.</p>}
        <div className="mt-6 rounded-2xl bg-[var(--ink)] p-5 text-white">
          <Lamps count={post.voteCount} waiting={waiting && !voted} dark size={21} />
          <p className="mt-3 font-display text-lg font-bold tabular-nums" aria-live="polite">{post.voteCount === 0 ? "Nobody has asked for this yet" : `${post.voteCount} ${post.voteCount === 1 ? "person needs" : "people need"} this`}</p>
          <p className="mt-1 text-sm text-white/75">{post.voteCount >= TELL_AT ? "Every builder we have verified has been told." : `One lamp for each confirmed person. At ${TELL_AT}, every builder we have verified is told.`}</p>
          <div className="mt-4 flex flex-wrap items-center gap-3">
            {waiting && !user ? <Link href={`/sign-in?mode=signup&for=need&next=${encodeURIComponent(`/demand/${id}`)}`} className="press inline-flex min-h-12 items-center rounded-xl bg-[#ffc247] px-6 font-semibold text-[var(--ink)]">Join free to be counted</Link>
              : <button type="button" onClick={() => void onVote()} aria-pressed={voted} className={`press min-h-12 rounded-xl px-6 font-semibold ${voted ? "border border-white/35" : "bg-[#ffc247] text-[var(--ink)]"}`}>{voted ? "You need this. Undo?" : from ? "I need this too" : "I need this"}</button>}
            <button type="button" onClick={onFollow} aria-pressed={followed} className="press min-h-12 rounded-xl border border-white/35 px-5 font-semibold">{followed ? "Following" : "Just follow"}</button>
          </div>
          {waiting && !user && <p className="anim-rise mt-3 text-sm text-white/75">Saved on this device. You will also hear when someone builds it or we list it.</p>}
        </div>
        {(voted || post.voteCount > 0) && <div className="mt-4"><ShareNeed id={post.id} title={post.title} count={post.voteCount} code={mark?.code ?? ""} brought={mark?.brought ?? 0} /></div>}
        {error && <div className="mt-4"><ErrorNote message={error} /></div>}
        <div className="mt-4">
          <ReportButton targetType="demandPost" targetPath={`demandPosts/${post.id}`} targetLabel={post.title} />
        </div>
      </article>

      <section aria-labelledby="claims-heading" className="rounded-xl border border-[var(--line)] bg-white p-5">
        <div className="flex items-center justify-between gap-4">
          <h2 id="claims-heading" className="font-display text-lg font-bold">
            Solutions offered <span className="text-[var(--muted)]">({claims.length})</span>
          </h2>
          {profile?.verifiedCreator ? (
            <Button variant="secondary" onClick={() => setClaimOpen((v) => !v)}>
              {claimOpen ? "Close" : "I built this"}
            </Button>
          ) : user ? (
            <Link href="/account" className="text-xs text-[var(--muted)] hover:underline">
              Apply for Verified Creator to offer solutions
            </Link>
          ) : null}
        </div>

        {claimOpen && profile?.verifiedCreator && (
          <form onSubmit={submitClaim} className="mt-4 space-y-4 rounded-lg border border-[var(--line)] p-4">
            <Field label="Solution name" htmlFor="claim-title">
              <TextInput id="claim-title" value={claimForm.title} maxLength={120} onChange={(e) => setClaimForm({ ...claimForm, title: e.target.value })} />
            </Field>
            <Field label="How it solves this request" htmlFor="claim-desc">
              <TextArea id="claim-desc" rows={3} value={claimForm.description} maxLength={1000} onChange={(e) => setClaimForm({ ...claimForm, description: e.target.value })} />
            </Field>
            <Field label="Link to your solution" htmlFor="claim-url" hint="https:// link to your product, demo, or docs.">
              <TextInput id="claim-url" type="url" value={claimForm.listingUrl} onChange={(e) => setClaimForm({ ...claimForm, listingUrl: e.target.value })} />
            </Field>
            <Button type="submit" disabled={busy}>{busy ? "Attaching…" : "Attach solution"}</Button>
          </form>
        )}

        {claims.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--muted)]">
            Nothing yet. If you built something that does this, offer it here.
          </p>
        ) : (
          <ul className="mt-4 space-y-3">
            {claims.map((c) => (
              <li key={c.id} className="rounded-lg border border-[var(--line)] p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{c.title}</span>
                  <VerifiedBadge />
                </div>
                {c.description && <p className="mt-1 text-sm text-[var(--muted)]">{c.description}</p>}
                <p className="mt-2 text-xs text-[var(--muted)]">
                  by {c.creatorName} ·{" "}
                  <a href={leavingUrl(c.listingUrl)} target="_blank" rel="nofollow noopener" className="font-medium text-[var(--trust-strong)] hover:underline">
                    View solution ↗
                  </a>{" "}
                  <span className="text-[var(--muted)]">(external link — transaction happens off LaunchLayer)</span>
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="comments-heading">
        <h2 id="comments-heading" className="font-display text-lg font-bold">
          Discussion <span className="text-[var(--muted)]">({comments.length})</span>
        </h2>
        <ul className="mt-4 space-y-3">
          {comments.map((c) => (
            <li key={c.id} className="rounded-lg border border-[var(--line)] bg-white p-4">
              <p className="text-sm font-semibold">{c.authorName}</p>
              <p className="mt-1 whitespace-pre-wrap text-sm text-[var(--ink)]">{c.body}</p>
            </li>
          ))}
        </ul>
        {user ? (
          <form onSubmit={submitComment} className="mt-4 space-y-3">
            <Field label="Add to the discussion" htmlFor="comment">
              <TextArea id="comment" rows={3} value={commentBody} maxLength={2000} onChange={(e) => setCommentBody(e.target.value)} placeholder="Clarify the need, share constraints, or ask the requester a question." />
            </Field>
            <Button type="submit" disabled={busy}>{busy ? "Posting…" : "Post comment"}</Button>
          </form>
        ) : (
          <p className="mt-4 text-sm text-[var(--muted)]">
            <Link href="/sign-in" className="font-semibold text-[var(--trust-strong)] hover:underline">Sign in</Link> to join the discussion.
          </p>
        )}
      </section>
    </div>
  );
}
