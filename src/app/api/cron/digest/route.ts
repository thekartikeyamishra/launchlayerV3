// File: src/app/api/cron/digest/route.ts
// Purpose: Weekly digest sender, run daily by a timer (docs/DEPLOYMENT.md). Each subscriber gets at
// most one email per ISO week; daily runs drain the queue within provider limits
// (DIGEST_MAX_PER_RUN, default 100 = Resend free tier/day).
// Fail-safes: requires CRON_SECRET; sends nothing unless every legal/email setting is present;
// ?dry=1 previews without sending; skips people with nothing new.

import { createHash, timingSafeEqual } from "node:crypto";
import { adminConfigured, adminDb } from "@/lib/admin-server";
import { buildDigest, isoWeek, type DigestContent, type DigestSubscriber } from "@/lib/digest";
import { unsubscribeToken } from "@/lib/digest-token";
import { fetchApprovedStacks } from "@/lib/stacks-server";
import { getAllTools, TASKS } from "@/lib/directory";
import { fetchRecentPostMetas, LEGAL_ENTITY, SITE_URL } from "@/lib/site";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const WINDOW_MS = 7 * 86400_000;

async function loadContent(): Promise<DigestContent> {
  const since = Date.now() - WINDOW_MS;
  const [stacks, tools, posts] = await Promise.all([fetchApprovedStacks(), getAllTools(), fetchRecentPostMetas(60)]);
  return {
    stacks: stacks.filter((s) => {
      const at = Date.parse(s.approvedAt ?? s.createdAt ?? "");
      return Number.isFinite(at) && at >= since;
    }),
    tools: tools.filter((t) => Date.parse(`${t.reviewedAt}T00:00:00Z`) >= since),
    demand: [...posts].sort((a, b) => b.voteCount - a.voteCount).slice(0, 3).map((p) => ({ id: p.id, title: p.title, voteCount: p.voteCount, category: p.category })),
    toolNames: new Map(tools.map((t) => [t.slug, t.name])),
    taskTitles: new Map(TASKS.map((t) => [t.slug, t.title])),
    tasksByTool: new Map(tools.map((t) => [t.slug, t.tasks])),
  };
}

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const given = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${secret ?? ""}`);
  if (!secret || secret.length < 16 || given.length !== want.length || !timingSafeEqual(given, want)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const dry = new URL(req.url).searchParams.get("dry") === "1";
  const missing = ["FIREBASE_SERVICE_ACCOUNT", "DIGEST_SECRET", "RESEND_API_KEY", "DIGEST_FROM", "DIGEST_POSTAL_ADDRESS"].filter((k) => (k === "FIREBASE_SERVICE_ACCOUNT" ? !adminConfigured() : !process.env[k]));
  if (!adminConfigured()) return Response.json({ error: "FIREBASE_SERVICE_ACCOUNT not set", missing }, { status: 503 });
  if (!dry && missing.length) return Response.json({ error: "Digest disabled until all settings are present", missing }, { status: 503 });

  const db = await adminDb();
  const week = isoWeek();
  const cap = Math.min(Math.max(Number(process.env.DIGEST_MAX_PER_RUN) || 100, 1), 1000);
  const content = await loadContent();

  const snap = await db.collection("digestSubscribers").where("active", "==", true).limit(5000).get();
  const queue: Array<{ sub: DigestSubscriber; ref: FirebaseFirestore.DocumentReference }> = [];
  // Whoever has waited longest goes first. In a fixed order, a big list would never reach its end.
  const last = (d: FirebaseFirestore.QueryDocumentSnapshot) => String(d.get("lastSentWeek") ?? "");
  for (const doc of [...snap.docs].sort((a, b) => last(a).localeCompare(last(b)))) {
    const d = doc.data();
    if (d.lastSentWeek === week || typeof d.email !== "string") continue;
    queue.push({ sub: { uid: doc.id, email: d.email, topics: Array.isArray(d.topics) ? d.topics.map(String).slice(0, 5) : [] }, ref: doc.ref });
  }

  const outgoing: Array<{ ref: FirebaseFirestore.DocumentReference; payload: Record<string, unknown> }> = [];
  const skippedRefs: FirebaseFirestore.DocumentReference[] = [];
  let sample: { subject: string; html: string } | null = null;
  for (const { sub, ref } of queue) {
    if (outgoing.length >= cap) break;
    const unsub = `${SITE_URL}/api/digest/unsubscribe?u=${sub.uid}&t=${dry && !process.env.DIGEST_SECRET ? "preview" : unsubscribeToken(sub.uid)}`;
    const built = buildDigest(sub, content, {
      site: SITE_URL,
      unsubscribe: unsub,
      manage: `${SITE_URL}/account#digest`,
      postalAddress: process.env.DIGEST_POSTAL_ADDRESS ?? "(postal address)",
      legalEntity: LEGAL_ENTITY,
    });
    if (!built) {
      skippedRefs.push(ref); // nothing new for this person this week — no email, no retry today
      continue;
    }
    sample ??= { subject: built.subject, html: built.html };
    outgoing.push({
      ref,
      payload: {
        from: process.env.DIGEST_FROM,
        to: [sub.email],
        subject: built.subject,
        html: built.html,
        text: built.text,
        headers: { "List-Unsubscribe": `<${unsub}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
      },
    });
  }

  if (dry) {
    return Response.json({ week, subscribers: snap.size, due: queue.length, wouldSend: outgoing.length, nothingNew: skippedRefs.length, content: { stacks: content.stacks.length, tools: content.tools.length }, sample });
  }

  let sent = 0;
  const failures: string[] = [];
  for (let i = 0; i < outgoing.length; i += 100) {
    const chunk = outgoing.slice(i, i + 100);
    const res = await fetch("https://api.resend.com/emails/batch", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, "Content-Type": "application/json", "Idempotency-Key": `digest-${week}-${createHash("sha256").update(chunk.map((c) => c.ref.id).join()).digest("hex").slice(0, 32)}` },
      body: JSON.stringify(chunk.map((c) => c.payload)),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      failures.push(`batch ${i / 100}: HTTP ${res.status}`);
      break; // stop on provider errors (quota, auth) — tomorrow's run resumes where we left off
    }
    const batch = db.batch();
    for (const c of chunk) batch.update(c.ref, { lastSentWeek: week });
    await batch.commit();
    sent += chunk.length;
  }
  if (skippedRefs.length) {
    const batch = db.batch();
    for (const ref of skippedRefs.slice(0, 450)) batch.update(ref, { lastSentWeek: week });
    await batch.commit();
  }
  return Response.json({ week, sent, nothingNew: skippedRefs.length, remaining: Math.max(0, queue.length - sent - skippedRefs.length), failures });
}
