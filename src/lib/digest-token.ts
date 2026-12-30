// File: src/lib/digest-token.ts
// Purpose: Signed unsubscribe tokens (server-only). A link can unsubscribe exactly one person.
import { createHmac, timingSafeEqual } from "node:crypto";

function secret(): string {
  const s = process.env.DIGEST_SECRET;
  if (!s || s.length < 32) throw new Error("DIGEST_SECRET must be set (32+ random characters).");
  return s;
}

export function unsubscribeToken(uid: string): string {
  return createHmac("sha256", secret()).update(`unsub:${uid}`).digest("base64url").slice(0, 32);
}

export function verifyUnsubscribeToken(uid: string, token: string): boolean {
  if (!/^[A-Za-z0-9_-]{32}$/.test(token) || !/^[A-Za-z0-9]{6,128}$/.test(uid)) return false;
  const expected = Buffer.from(unsubscribeToken(uid));
  const given = Buffer.from(token);
  return expected.length === given.length && timingSafeEqual(expected, given);
}
