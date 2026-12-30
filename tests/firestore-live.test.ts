// Runs only when FIRESTORE_EMULATOR_HOST is set: real firebase-admin client against an emulator.
//   npx firebase emulators:exec --only firestore --project demo-launchlayer "npm test"
import { initializeApp } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { describe, expect, it } from "vitest";
import { withBudget, type UsageDay } from "@/lib/server/ai/budget";
import type { Actor } from "@/lib/server/api";
import { addPost, forgetBoard, setMember, setSaved } from "@/lib/server/board";
import { addQuestions, contentOf, createArticle, decideOpportunity, listOpportunities, listVersions, refreshOpportunities, saveArticle, transitionArticle } from "@/lib/server/content-service";
import { FirestoreStore } from "@/lib/server/store";
import type { PublishedArticle } from "@/lib/content/types";

describe.skipIf(!process.env.FIRESTORE_EMULATOR_HOST)("Firestore client", () => {
  const db = process.env.FIRESTORE_EMULATOR_HOST ? getFirestore(initializeApp({ projectId: "demo-launchlayer" }, "live-test")) : (null as never);
  if (db) db.settings({ ignoreUndefinedProperties: true });
  const store = new FirestoreStore(db);
  const actor: Actor = { uid: "u", name: "Editor", email: "", emailVerified: true, role: "editor", signedInAt: Date.now() };

  it("reads, lists, deletes and runs atomic updates", async () => {
    const col = `t${Date.now()}`;
    await store.setMany(col, [{ id: "a", doc: { k: "x", n: 1, gone: undefined } }, { id: "b", doc: { k: "x", n: 3 } }, { id: "c", doc: { k: "y", n: 2 } }]);
    expect(await store.get(col, "a")).toEqual({ k: "x", n: 1 });
    expect(await store.get(col, "zz")).toBeNull();
    expect((await store.list<{ n: number }>(col, { orderBy: "n", dir: "desc" })).map((d) => d.n)).toEqual([3, 2, 1]);
    expect((await store.list<{ n: number }>(col, { where: ["k", "x"], orderBy: "n", dir: "asc" })).map((d) => d.n)).toEqual([1, 3]);
    await store.tx<{ n: number }>(col, "a", (c) => ({ ...c!, n: c!.n + 1 }));
    expect(await store.get(col, "a")).toMatchObject({ n: 2 });
    expect(await store.tx(col, "a", () => null)).toBeNull();
    await store.delete(col, ["a", "b", "c"]);
    expect(await store.list(col)).toEqual([]);
  });
  it("runs the whole flow from question to published article", async () => {
    const tag = `zebra${Date.now().toString(26).replace(/\d/g, (d) => "qrstuvwxyz"[Number(d)]!)}`;
    await addQuestions(store, "import", [{ text: `${tag} for ${tag}land`, impressions: 10, clicks: 1, position: 8 }], "replace");
    await refreshOpportunities(store, actor);
    const op = (await listOpportunities(store)).find((o) => o.topic.includes(tag))!;
    await decideOpportunity(store, actor, op.id, "approved", "Reviewed by the owner before publishing");
    const day = new Date().toISOString().slice(0, 10);
    const a = await createArticle(store, actor, { title: `Guide ${tag}`, kind: "guide", opportunityId: op.id });
    const s = await saveArticle(store, actor, a.id, { ...contentOf(a), description: "A practical description that is long enough to be useful in search results.", originalContribution: "Built from questions asked on our own demand board.", lastVerified: day, sources: [{ url: "https://docs.example.org/x", title: "Docs", publisher: "", type: "primary", publishedOn: null, accessedOn: day, notes: "" }], body: `Answer first.[^1] It cannot do everything.\n\n${Array.from({ length: 80 }, (_, i) => `${tag}${"abcdefghij"[i % 10]}${"klmnopqr"[Math.floor(i / 10)]} keeps this unique.`).join(" ")}` }, a.version);
    expect((await listVersions(store, a.id)).map((v) => v.version)).toEqual([1]);
    await transitionArticle(store, actor, s.id, { to: "IN_REVIEW" });
    await transitionArticle(store, actor, s.id, { to: "APPROVED", attested: true });
    await transitionArticle(store, actor, s.id, { to: "PUBLISHED" });
    expect(await store.get<PublishedArticle>("publishedArticles", a.slug)).toMatchObject({ withdrawn: false, title: `Guide ${tag}` });
  });
  it("changes several documents together, in subcollections too, and counts each person once", async () => {
    const who = (uid: string): Actor => ({ ...actor, uid, name: uid, role: null });
    const tag = `v${Date.now().toString(36)}`;
    const id = await addPost(store, who(`${tag}-author`), { title: "Reads old bills", description: "Hundreds of paper bills, one total.", category: "x", budgetBand: "unspecified", urgency: "exploring", tags: [] } as never);
    const votes = Array.from({ length: 12 }, (_, i) => who(`${tag}-${i}`));
    // One at a time: the open-source emulator used here does not isolate transactions, so it loses
    // simultaneous writes that Google's database is documented to serialise. Simultaneous votes are
    // tested against the in-memory store in failsafe.test.ts.
    for (const a of [...votes, votes[0]!, votes[0]!]) await setMember(store, a, id, "votes", true);
    expect(await store.get(`demandPosts`, id)).toMatchObject({ voteCount: 13 });
    expect(await store.list(`demandPosts/${id}/votes`)).toHaveLength(13);
    expect((await store.get<{ createdAt: { toDate(): Date } }>("demandPosts", id))!.createdAt.toDate()).toBeInstanceOf(Date);
    await setMember(store, votes[0]!, id, "votes", false);
    expect(await store.get(`demandPosts/${id}/votes`, votes[0]!.uid)).toBeNull();
    await setSaved(store, votes[1]!, { slug: tag, name: "T" }, true);
    await forgetBoard(store, votes[1]!.uid);
    expect(await store.get("toolStats", tag)).toEqual({ saveCount: 0 });
    await expect(store.txMany([["demandPosts", id]], () => { throw new Error("stop"); })).rejects.toThrow("stop");
  }, 60_000);
  it("keeps the AI budget correct", async () => {
    const now = new Date(Date.UTC(2020, 0, 1 + Math.floor(Math.random() * 9999)));
    await withBudget(store, { uid: "u", task: "t", estimate: 10 }, async () => ({ inputTokens: 5, outputTokens: 5, cachedTokens: 0 }), {}, now);
    expect(await store.get<UsageDay>("aiUsage", now.toISOString().slice(0, 10))).toMatchObject({ calls: 1, reservedTokens: 0, inputTokens: 5 });
  });
});
