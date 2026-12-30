// File: src/lib/server/claims-service.ts
// Purpose: Makers prove they control a listed product's website, then propose corrections.
// Ownership is checked by a token on the site itself. Editors approve every change. Claiming
// never affects ranking.

import "server-only";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { cleanText } from "@/lib/content/text";
import { getAllTools, hostOf } from "@/lib/directory";
import type { Tool } from "@/lib/directory-types";
import { UserError, type Actor } from "./api";
import { audit } from "./audit";
import { safeFetch, type Fetched } from "./safe-fetch";
import type { Store } from "./store";

const line = (min: number, max: number) => z.string().trim().min(min).max(max).transform(cleanText);
export const listingEditSchema = z.object({
  tagline: line(10, 120),
  description: line(60, 1200),
  bestFor: line(0, 200),
  pricing: z.enum(["free", "freemium", "paid", "free-trial"]),
  api: z.boolean(),
  openSource: z.boolean(),
  platforms: z.array(line(2, 30)).min(1, "List at least one platform.").max(8),
});
export type ListingEdit = z.output<typeof listingEditSchema>;

export interface Claim {
  id: string; uid: string; userName: string; slug: string; toolName: string; host: string; token: string;
  status: "pending" | "verified"; createdAt: string; verifiedAt: string | null;
  edit: ListingEdit | null; editStatus: "none" | "pending" | "approved" | "rejected"; editNote: string; updatedAt: string;
}

const C = "listingClaims";
export const MAX_CLAIMS = 10;
export const META_NAME = "launchlayer-verification";
/** Anyone can publish pages on these hosts, so controlling one page there is not proof of ownership. */
const SHARED_HOSTS = /(^|\.)(github\.com|huggingface\.co|chromewebstore\.google\.com|play\.google\.com|apps\.apple\.com|notion\.site|medium\.com|producthunt\.com|sites\.google\.com|facebook\.com|x\.com)$/;

async function tool(slug: string): Promise<Tool> {
  const t = (await getAllTools()).find((x) => x.slug === slug);
  if (!t) throw new UserError("That product is not in the directory.", 404);
  return t;
}
const mine = async (store: Store, actor: Actor, id: string) => {
  const c = await store.get<Claim>(C, id);
  if (!c || c.uid !== actor.uid) throw new UserError("That claim does not exist.", 404);
  return c;
};

export const listMine = (store: Store, actor: Actor) => store.list<Claim>(C, { where: ["uid", actor.uid], orderBy: "createdAt" });

export async function startClaim(store: Store, actor: Actor, slug: string): Promise<Claim> {
  if (!actor.emailVerified) throw new UserError("Verify your email address first (Account page).", 403);
  if (await store.get("suspensions", actor.uid)) throw new UserError("Your account is suspended from contributing.", 403);
  const t = await tool(slug);
  const host = hostOf(t.url);
  if (SHARED_HOSTS.test(host)) throw new UserError(`This listing points to ${host}, which we cannot verify automatically. Use the contact page and we will check it by hand.`, 422);
  const id = `${slug}__${actor.uid}`;
  const existing = await store.get<Claim>(C, id);
  if (existing) return existing;
  if ((await listMine(store, actor)).length >= MAX_CLAIMS) throw new UserError(`You can claim up to ${MAX_CLAIMS} products. Contact us if you make more.`, 409);
  const at = new Date().toISOString();
  const c: Claim = { id, uid: actor.uid, userName: actor.name, slug, toolName: t.name, host, token: randomBytes(18).toString("base64url"), status: "pending", createdAt: at, verifiedAt: null, edit: null, editStatus: "none", editNote: "", updatedAt: at };
  await store.set(C, id, c);
  return c;
}

/** The token must be in a real <meta> tag in the page, not merely mentioned in comments or scripts. */
export function hasMetaToken(html: string, token: string): boolean {
  const markup = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style|textarea|template|noscript)\b[\s\S]*?<\/\1>/gi, "");
  return [...markup.matchAll(/<meta\b[^>]*>/gi)].some(([tag]) => {
    const a = (n: string) => new RegExp(`\\s${n}\\s*=\\s*["']([^"']*)["']`, "i").exec(tag)?.[1];
    return a("name")?.toLowerCase() === META_NAME && a("content") === token;
  });
}

export async function verifyClaim(store: Store, actor: Actor, id: string, get: (u: string) => Promise<Fetched> = (u) => safeFetch(u, { sameHost: true })): Promise<Claim> {
  const c = await mine(store, actor, id);
  if (c.status === "verified") return c;
  const t = await tool(c.slug);
  if (hostOf(t.url) !== c.host) throw new UserError("The listing's website changed. Start the claim again.", 409);
  const origin = new URL(t.url).origin;
  const [file, page] = await Promise.allSettled([get(`${origin}/.well-known/${META_NAME}.txt`), get(t.url)]);
  const okFile = file.status === "fulfilled" && file.value.status === 200 && !/html/i.test(file.value.contentType) && file.value.body.trim() === c.token;
  const okPage = page.status === "fulfilled" && page.value.status === 200 && hasMetaToken(page.value.body, c.token);
  if (!okFile && !okPage) {
    const why = page.status === "rejected" && file.status === "rejected" ? `We could not open ${c.host}. ` : "";
    throw new UserError(`${why}We did not find your code on ${c.host}. Add the tag or the file, publish your site, then check again.`, 422);
  }
  const at = new Date().toISOString();
  const next: Claim = { ...c, status: "verified", verifiedAt: at, updatedAt: at };
  await store.set(C, id, next);
  await audit(store, actor, "claim.verified", c.slug, okFile ? "file" : "meta tag");
  return next;
}

export async function proposeEdit(store: Store, actor: Actor, id: string, edit: ListingEdit): Promise<Claim> {
  const c = await mine(store, actor, id);
  if (c.status !== "verified") throw new UserError("Verify ownership first.", 403);
  if (await store.get("suspensions", actor.uid)) throw new UserError("Your account is suspended from contributing.", 403);
  const next: Claim = { ...c, edit, editStatus: "pending", editNote: "", updatedAt: new Date().toISOString() };
  await store.set(C, id, next);
  return next;
}

export async function deleteClaim(store: Store, actor: Actor, id: string): Promise<void> {
  await mine(store, actor, id);
  await store.delete(C, [id]);
}

export const listForReview = async (store: Store) => (await store.list<Claim>(C, { orderBy: "updatedAt" })).map(({ token: _t, ...c }) => c);

export async function decideEdit(store: Store, actor: Actor, id: string, approve: boolean, note: string): Promise<void> {
  const c = await store.get<Claim>(C, id);
  if (!c?.edit || c.editStatus !== "pending") throw new UserError("There is no pending change on this claim.", 409);
  if (!approve && note.trim().length < 5) throw new UserError("Tell the maker why (at least 5 characters).", 422);
  if (approve) {
    const t = await tool(c.slug);
    const { slug: _s, source: _src, ...rest } = t;
    await store.set("tools", c.slug, { ...rest, ...c.edit, reviewedAt: new Date().toISOString().slice(0, 10), makerVerified: true });
  }
  await store.set(C, id, { ...c, editStatus: approve ? "approved" : "rejected", editNote: note.trim(), updatedAt: new Date().toISOString() });
  await audit(store, actor, approve ? "listing.edit_approved" : "listing.edit_rejected", c.slug, note);
}
