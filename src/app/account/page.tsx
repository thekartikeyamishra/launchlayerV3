// File: src/app/account/page.tsx
// Purpose: Profile, Verified Creator application, my posts, data export (DPDP/GDPR), account deletion.

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { deleteUser, sendEmailVerification } from "firebase/auth";
import { FirebaseError } from "firebase/app";
import { useAuth } from "@/context/AuthContext";
import { deleteMyPersonalData, getSuspension, type Suspension, fetchMyPosts, fetchMyReviews, fetchSavedTools, requestVerifiedCreator, withdrawPost } from "@/lib/db";
import { say } from "@/lib/community-client";
import type { DemandPost } from "@/lib/types";
import { logEvent } from "@/lib/analytics";
import DemandCard from "@/components/DemandCard";
import DigestSettings from "@/components/DigestSettings";
import { TASKS } from "@/lib/tasks-data";
import ContributionCard from "@/components/ContributionCard";
import { Button, ErrorNote, Pill, Skeleton, VerifiedBadge } from "@/components/ui";

const DIGEST_TASKS = TASKS.map(({ slug, title }) => ({ slug, title }));

export default function AccountPage() {
  const { user, profile, loading, refreshProfile } = useAuth();
  const router = useRouter();
  const [myPosts, setMyPosts] = useState<DemandPost[] | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [suspension, setSuspension] = useState<Suspension | null>(null);

  useEffect(() => {
    if (user) void getSuspension(user.uid).then(setSuspension);
  }, [user]);

  useEffect(() => {
    if (!user) return;
    void (async () => {
      try {
        setMyPosts(await fetchMyPosts(user.uid));
      } catch {
        setMyPosts([]);
      }
    })();
  }, [user]);

  if (loading) return <Skeleton className="h-96" />;
  if (!user) {
    return (
      <p className="text-sm text-[var(--muted)]">
        <Link href="/sign-in" className="font-semibold text-[var(--trust-strong)] hover:underline">Sign in</Link> to manage your account.
      </p>
    );
  }

  /** These live behind the server API. 503 means the server part is not set up, so nothing is stored there. */
  const api = async (path: string, body?: object): Promise<Record<string, unknown>> => {
    const res = await fetch(path, { method: body ? "POST" : "GET", headers: { Authorization: `Bearer ${await user.getIdToken()}`, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
    if (res.status === 503) return {};
    if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "The server did not answer.");
    return (await res.json()) as Record<string, unknown>;
  };

  const exportData = async () => {
    const [savedTools, reviews, productClaims, billing, support, activity, aiStack, circle, digest] = await Promise.all([
      fetchSavedTools(user.uid).catch(() => []),
      fetchMyReviews(user.uid).catch(() => []),
      api("/api/claims").then((r) => r.claims ?? []).catch(() => "Could not be loaded. Try again."),
      api("/api/billing").then((r) => ({ orders: r.orders ?? [], payments: r.payments ?? [], sponsorships: r.sponsorships ?? [] })).catch(() => "Could not be loaded. Try again."),
      api("/api/support").then((r) => r.tickets ?? []).catch(() => "Could not be loaded. Try again."),
      api("/api/me").catch(() => "Could not be loaded. Try again."),
      api("/api/ai-stack").then((r) => r.stack).catch(() => "Could not be loaded. Try again."),
      api("/api/community?what=circle").then((r) => r.circle).catch(() => "Could not be loaded. Try again."),
      api("/api/community?what=digest").then((r) => r.digest).catch(() => "Could not be loaded. Try again."),
    ]);
    const payload = {
      exportedAt: new Date().toISOString(),
      account: { uid: user.uid, email: user.email, displayName: user.displayName, emailVerified: user.emailVerified },
      profile,
      demandPosts: myPosts ?? [],
      savedTools,
      toolReviews: reviews,
      productClaims,
      billing,
      supportRequests: support,
      contribution: activity,
      aiStack,
      circle,
      weeklyDigest: digest,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "launchlayer-my-data.json";
    a.click();
    URL.revokeObjectURL(url);
  };

  const applyVerified = async () => {
    setBusy(true);
    setError("");
    try {
      await requestVerifiedCreator(user.uid);
      logEvent("verified_creator.requested.v1");
      await refreshProfile();
      setNotice("Application received. Verification is a manual review — you'll see the badge on your account once approved.");
    } catch {
      setError("The application couldn't be submitted. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const removeAccount = async () => {
    const confirmed = window.confirm(
      "Delete your LaunchLayer account? Any paid plan is cancelled first. Your profile, saved tools, notes, reviews and support requests are removed permanently. Payment records are kept as the law requires. Your requests on the demand board stay, without your name, unless you remove them first. Comments you wrote keep the name shown on them: ask us from the Contact page to remove those.",
    );
    if (!confirmed) return;
    // Firebase refuses to delete an account without a fresh sign-in. Check before removing anything,
    // or the person would lose their data and still have an account.
    if (Date.now() - Date.parse(user.metadata.lastSignInTime ?? "") > 4 * 60_000 || !user.metadata.lastSignInTime) {
      setError("For security, sign out, sign back in, and then delete your account within a few minutes. Nothing has been deleted.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      // Billing first: if a plan cannot be cancelled, the account must stay so nobody is charged unseen.
      await api("/api/billing", { action: "closeAll" });
      await api("/api/claims", { action: "withdrawAll" });
      await api("/api/me", { action: "forget" });
      await deleteMyPersonalData(user.uid);
      await deleteUser(user);
      router.push("/");
    } catch (err) {
      if (err instanceof FirebaseError && err.code === "auth/requires-recent-login") {
        setError("For security, deleting an account requires a recent sign-in. Sign out, sign back in, then delete.");
      } else {
        setError(`Your account was not deleted. ${err instanceof Error && !(err instanceof FirebaseError) ? err.message : "Try again."}`);
      }
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-2xl space-y-10">
      {suspension && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
          <p className="font-semibold">Your account can&apos;t post, review or submit right now.</p>
          <p className="mt-1">Reason: {suspension.reason}</p>
          <p className="mt-1">You can still browse, export and delete your data. To appeal, <Link href="/support?topic=appeal" className="underline">contact support</Link>.</p>
        </div>
      )}
      <section>
        <h1 className="font-display text-2xl font-bold">Account</h1>
        <div className="mt-4 rounded-xl border border-[var(--line)] bg-white p-5">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-semibold">{user.displayName ?? "Member"}</p>
            {profile?.verifiedCreator && <VerifiedBadge />}
            {user.emailVerified ? <Pill tone="trust">Email verified</Pill> : <Pill tone="demand">Email not verified</Pill>}
          </div>
          <p className="mt-1 text-sm text-[var(--muted)]">{user.email}</p>
          <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm font-medium text-[var(--trust-strong)]"><Link href="/billing" className="hover:underline">Billing and receipts</Link><Link href="/support" className="hover:underline">Support requests</Link><Link href="/maker" className="hover:underline">Manage your listing</Link></p>
          {!user.emailVerified && (
            <Button
              variant="secondary"
              className="mt-3"
              onClick={async () => {
                try {
                  await sendEmailVerification(user);
                  setNotice("Verification email sent. Check your inbox.");
                } catch {
                  setError("The verification email couldn't be sent right now. Try again shortly.");
                }
              }}
            >
              Send verification email
            </Button>
          )}
        </div>
      </section>

      <section aria-labelledby="creator-heading">
        <h2 id="creator-heading" className="font-display text-lg font-bold">Verified Creator</h2>
        <div className="mt-3 rounded-xl border border-[var(--line)] bg-white p-5 text-sm">
          {profile?.verifiedCreator ? (
            <p className="text-[var(--trust-strong)]">
              You&apos;re a Verified Creator. You can attach solutions to demand posts across the board.
            </p>
          ) : profile?.verifiedCreatorRequest === "pending" ? (
            <p className="text-[var(--muted)]">
              Your application is <strong>pending manual review</strong>. Verification is reviewed by a person, not an algorithm — that&apos;s what makes the badge mean something.
            </p>
          ) : (
            <>
              <p className="text-[var(--muted)]">
                Verified Creators can respond to demand posts with their solutions. Verification requires a verified
                email and a manual review of your profile.
              </p>
              <Button className="mt-3" onClick={applyVerified} disabled={busy || !user.emailVerified}>
                Apply for Verified Creator
              </Button>
              {!user.emailVerified && <p className="mt-2 text-xs text-[var(--muted)]">Verify your email first.</p>}
            </>
          )}
        </div>
      </section>

      <ContributionCard />

      <DigestSettings tasks={DIGEST_TASKS} />

      <section aria-labelledby="myposts-heading">
        <h2 id="myposts-heading" className="font-display text-lg font-bold">My demand posts</h2>
        {myPosts === null ? (
          <Skeleton className="mt-3 h-32" />
        ) : myPosts.length === 0 ? (
          <p className="mt-3 text-sm text-[var(--muted)]">
            You haven&apos;t posted any requests yet.{" "}
            <Link href="/demand/new" className="font-semibold text-[var(--trust-strong)] hover:underline">Post your first</Link>.
          </p>
        ) : (
          <div className="mt-3 space-y-3">
            {myPosts.map((p) => (<div key={p.id}><DemandCard post={p} />{p.status === "active" ? <button type="button" onClick={async () => { if (!window.confirm(`Take “${p.title}” off the board?`)) return; try { await withdrawPost(p.id); setMyPosts((l) => (l ?? []).map((x) => (x.id === p.id ? { ...x, status: "removed" } : x))); } catch (e) { setError(say(e, "That did not work. Try again.")); } }} className="mt-1 min-h-10 text-sm text-[var(--muted)] underline underline-offset-2 hover:text-[var(--ink)]">Take off the board</button> : <p className="mt-1 text-sm text-[var(--muted)]">Not on the board</p>}</div>))}
          </div>
        )}
      </section>

      <section aria-labelledby="privacy-heading">
        <h2 id="privacy-heading" className="font-display text-lg font-bold">Your data</h2>
        <div className="mt-3 flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => void exportData()}>Download my data (JSON)</Button>
          <Button variant="danger" onClick={removeAccount} disabled={busy}>Delete my account</Button>
        </div>
        <p className="mt-2 text-xs text-[var(--muted)]">
          Export and deletion are provided under the DPDP Act and GDPR. See the{" "}
          <Link href="/legal/privacy" className="underline">Privacy Policy</Link> for details.
        </p>
      </section>

      {error && <ErrorNote message={error} />}
      {notice && <p className="rounded-lg border border-[var(--trust)]/30 bg-[var(--trust)]/5 px-4 py-3 text-sm text-[var(--trust-strong)]">{notice}</p>}
    </div>
  );
}
