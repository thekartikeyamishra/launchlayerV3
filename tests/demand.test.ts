import { beforeEach, describe, expect, it, vi } from "vitest";
import { EDITORIAL_TOOLS } from "@/lib/tools-data";
import type { Tool } from "@/lib/directory-types";
import { closedBy, gapOf, openGaps, TELL_AT, weeklyGaps, weekOf } from "@/lib/gaps";
import type { Actor } from "@/lib/server/api";
import { addClaim, addPost, closeGaps, forgetBoard, myMark, needGap, setMember } from "@/lib/server/board";
import { hostedProject } from "@/lib/server/firebase-admin";
import { MemoryStore } from "@/lib/server/store";
import { clientIp } from "@/lib/public-api";

const T: Tool[] = EDITORIAL_TOOLS;
const who = (uid: string, over: Partial<Actor> = {}): Actor => ({ uid, name: uid, email: `${uid}@x.test`, emailVerified: true, role: null, signedInAt: 0, ...over });
const ID = "gap-design-graphics--open";
let store: MemoryStore;
beforeEach(() => { store = new MemoryStore(); });
const notes = (uid: string) => store.list<Record<string, unknown>>(`users/${uid}/notifications`);
const extra = (over: Partial<Tool>): Tool => ({ ...T[0]!, slug: "new-one", name: "New One", tasks: ["design-graphics"], openSource: true, ...over });

describe("gaps in our own directory", () => {
  it("every gap is true: no listing does it", () => {
    const g = openGaps(T);
    expect(g.length).toBeGreaterThan(20);
    for (const x of g) {
      const same = T.filter((t) => t.tasks.includes(x.task));
      expect(x.fact).toContain(`We list ${same.length} `);
      if (x.kind === "open") expect(same.some((t) => t.openSource)).toBe(false);
      if (x.kind === "free") expect(same.some((t) => t.pricing === "free")).toBe(false);
      if (x.kind === "phone") expect(same.some((t) => t.platforms.some((p) => /android|ios/i.test(p)))).toBe(false);
    }
  });
  it("a listing that does it closes the gap; a hidden one does not", () => {
    expect(closedBy([...T, extra({})], ID)?.name).toBe("New One");
    expect(closedBy([...T, extra({ hidden: true })], ID)).toBeNull();
  });
  it("the same five all week, five different jobs, new ones on Monday in India", () => {
    const mon = new Date("2027-01-03T18:30:00Z"); // 4 January, 00:00 in India
    expect(weekOf(new Date(mon.getTime() - 1))).toBe(weekOf(mon) - 1);
    const ids = (d: Date) => weeklyGaps(T, d).map((g) => g.id);
    expect(ids(mon)).toEqual(ids(new Date(mon.getTime() + 6.9 * 86_400_000)));
    expect(ids(mon)).not.toEqual(ids(new Date(mon.getTime() + 7 * 86_400_000)));
    expect(new Set(weeklyGaps(T, mon).map((g) => g.task)).size).toBe(5);
    expect(weeklyGaps([], mon)).toEqual([]);
  });
  it("refuses addresses we never made", () => { for (const x of ["gap-nope--open", "gap-write-code--constructor", "gap-", "x"]) expect(gapOf(T, x)).toBeNull(); });
});

describe("needing something together", () => {
  it("the first person puts a gap on the board, and each person counts once", async () => {
    const a = await needGap(store, who("asha"), T, ID);
    expect(a).toMatchObject({ on: true, count: 1, brought: 0 });
    expect((await needGap(store, who("asha"), T, ID)).count).toBe(1);
    expect((await needGap(store, who("ben"), T, ID)).count).toBe(2);
    expect(await store.get("demandPosts", ID)).toMatchObject({ gap: true, voteCount: 2, authorId: "" });
  });
  it("many first people at the same moment make one request with a true count", async () => {
    await Promise.all(Array.from({ length: 30 }, (_, i) => needGap(store, who(`p${i}`), T, ID)));
    expect(await store.get("demandPosts", ID)).toMatchObject({ voteCount: 30 });
  });
  it("needs a confirmed address, a real gap, and one that is still open", async () => {
    await expect(needGap(store, who("x", { emailVerified: false }), T, ID)).rejects.toThrow();
    await expect(needGap(store, who("x"), T, "gap-nope--open")).rejects.toThrow(/do not know/);
    await expect(needGap(store, who("x"), [...T, extra({})], ID)).rejects.toThrow(/New One does this now/);
  });
  it("shows the sharer who came through their link, and takes it back when they leave", async () => {
    const asha = await needGap(store, who("asha"), T, ID);
    await needGap(store, who("ben"), T, ID, asha.code);
    await setMember(store, who("cara"), ID, "votes", true, asha.code);
    expect(await myMark(store, who("asha"), ID)).toMatchObject({ voted: true, brought: 2 });
    expect(await notes("asha")).toMatchObject([{ type: "joined", actorName: "2" }]);
    await setMember(store, who("ben"), ID, "votes", false);
    expect((await myMark(store, who("asha"), ID)).brought).toBe(1);
    expect(await store.get("demandPosts", ID)).toMatchObject({ voteCount: 2 });
  });
  it("your own link, a made-up link and pressing again bring nobody", async () => {
    const asha = await needGap(store, who("asha"), T, ID);
    await setMember(store, who("asha"), ID, "votes", false);
    await setMember(store, who("asha"), ID, "votes", true, asha.code);
    await setMember(store, who("ben"), ID, "votes", true, "aaaaaaaaaaaa");
    const again = await myMark(store, who("asha"), ID);
    for (let i = 0; i < 3; i++) { await setMember(store, who("cara"), ID, "votes", true, again.code); await setMember(store, who("cara"), ID, "votes", true, again.code); await setMember(store, who("cara"), ID, "votes", false); }
    expect((await myMark(store, who("asha"), ID)).brought).toBe(0);
  });
  it("a link code says nothing about the person", async () => {
    const { code } = await needGap(store, who("asha"), T, ID);
    expect(code).toMatch(/^[a-f0-9]{12}$/);
    await needGap(store, who("ben"), T, ID, code);
    expect(JSON.stringify(await store.get(`demandPosts/${ID}/votes`, "ben"))).not.toContain("asha");
  });
  it("deleting an account takes its votes along", async () => {
    await needGap(store, who("asha"), T, ID); await needGap(store, who("ben"), T, ID); await setMember(store, who("ben"), ID, "follows", true);
    await forgetBoard(store, "ben");
    expect(await store.get("demandPosts", ID)).toMatchObject({ voteCount: 1, followCount: 0 });
    expect(await store.get(`demandPosts/${ID}/votes`, "ben")).toBeNull();
  });
  it("tells verified builders at ten, once", async () => {
    await store.set("users", "maker", { verifiedCreator: true }); await store.set("users", "other", { verifiedCreator: false });
    for (let i = 0; i < TELL_AT - 1; i++) await needGap(store, who(`p${i}`), T, ID);
    expect(await notes("maker")).toHaveLength(0);
    await needGap(store, who("tenth"), T, ID);
    expect(await notes("maker")).toMatchObject([{ type: "ten", postId: ID }]);
    expect(await notes("other")).toHaveLength(0);
    await store.set("users/maker/notifications", `ten-${ID}`, { type: "seen" });
    await setMember(store, who("tenth"), ID, "votes", false); await needGap(store, who("tenth"), T, ID);
    expect(await notes("maker")).toMatchObject([{ type: "seen" }]);
  });
  it("tells everyone who needed it when a listing closes the gap, once", async () => {
    await needGap(store, who("asha"), T, ID); await needGap(store, who("ben"), T, ID);
    expect(await closeGaps(store, T)).toEqual({ closed: [], told: 0 });
    expect(await closeGaps(store, [...T, extra({})])).toEqual({ closed: [ID], told: 2 });
    expect(await notes("ben")).toMatchObject([{ type: "closed", actorName: "New One" }]);
    expect(await closeGaps(store, [...T, extra({})])).toEqual({ closed: [], told: 0 });
  });
  it("tells voters about a solution, but not the builder, and the author only once", async () => {
    const post = { title: "Read handwritten forms", description: "Forty forms a week, typed in by hand today.", category: "Data & Research" as const, budgetBand: "unspecified" as const, urgency: "exploring" as const, tags: [] };
    const id = await addPost(store, who("asha"), post);
    expect(await myMark(store, who("asha"), id)).toMatchObject({ voted: true });
    await setMember(store, who("ben"), id, "votes", true); await setMember(store, who("maker"), id, "votes", true);
    await store.set("users", "maker", { verifiedCreator: true });
    await addClaim(store, who("maker"), id, { title: "Form reader", description: "It reads forms.", listingUrl: "https://x.test" });
    expect(await notes("ben")).toMatchObject([{ type: "solution", actorName: "maker" }]);
    expect(await notes("asha")).toMatchObject([{ type: "claim" }]);
    expect(await notes("maker")).toHaveLength(0);
  });
});

describe("running on Firebase", () => {
  it("uses the server's own identity only where Google runs it", () => {
    expect(hostedProject({ K_SERVICE: "x", FIREBASE_CONFIG: '{"projectId":"p"}' })).toBe("p");
    for (const e of [{}, { FIREBASE_CONFIG: '{"projectId":"p"}' }, { K_SERVICE: "x", FIREBASE_CONFIG: "{bad" }]) expect(hostedProject(e)).toBe("");
  });
  it("takes the visitor's address from the header a visitor cannot write", () => {
    const req = { headers: new Headers({ "x-forwarded-for": "6.6.6.6, 1.2.3.4", "x-fah-client-ip": "1.2.3.4" }) };
    expect(clientIp(req)).toBe("6.6.6.6");
    vi.stubEnv("K_SERVICE", "x"); vi.stubEnv("FIREBASE_CONFIG", "{}");
    expect(clientIp(req)).toBe("1.2.3.4");
    vi.unstubAllEnvs();
  });
});
