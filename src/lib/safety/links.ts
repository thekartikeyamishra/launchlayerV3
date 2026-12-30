// File: src/lib/safety/links.ts
// Purpose: Explains why a link deserves a second look. Pattern checks can only ever say "be
// careful". Only a threat database (see server/link-check.ts) may call a link dangerous.

export interface LinkReport { level: "ok" | "caution" | "danger"; host: string; reasons: string[] }

const SHORTENERS = new Set(["bit.ly", "tinyurl.com", "t.co", "goo.gl", "is.gd", "ow.ly", "buff.ly", "cutt.ly", "rb.gy", "shorturl.at", "t.ly", "tiny.cc", "rebrand.ly", "s.id"]);
/** Names scammers copy most, and where they really live. */
const BRANDS: Record<string, string[]> = {
  paypal: ["paypal.com"], google: ["google.com", "google.co.in", "withgoogle.com", "googleblog.com"], microsoft: ["microsoft.com"], apple: ["apple.com"], amazon: ["amazon.com", "amazon.in"], whatsapp: ["whatsapp.com"],
  facebook: ["facebook.com"], instagram: ["instagram.com"], openai: ["openai.com"], chatgpt: ["chatgpt.com"], razorpay: ["razorpay.com"], paytm: ["paytm.com"], phonepe: ["phonepe.com"], netflix: ["netflix.com"], launchlayer: ["launchlayer.me"], binance: ["binance.com"],
};
const TWO_PART = new Set(["co.in", "co.uk", "com.au", "co.jp", "com.br", "org.in", "gov.in", "net.in", "ac.in", "co.nz", "com.sg"]);

export function registrable(host: string): string {
  const p = host.split(".");
  return p.slice(TWO_PART.has(p.slice(-2).join(".")) ? -3 : -2).join(".");
}

/** Edits needed to turn one word into the other, stopping early once it is clearly far. */
function distance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 1) return 9;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length]!;
}
const plain = (s: string) => s.replace(/0/g, "o").replace(/[1l]/g, "i").replace(/3/g, "e").replace(/5/g, "s").replace(/rn/g, "m");

export function inspectLink(raw: string): LinkReport | null {
  let u: URL;
  try { u = new URL(raw.trim()); } catch { return null; }
  if (u.protocol !== "https:" && u.protocol !== "http:") return null;
  const host = u.hostname.toLowerCase();
  const reasons: string[] = [];
  const add = (cond: boolean, why: string) => { if (cond) reasons.push(why); };
  const domain = registrable(host);

  add(u.protocol === "http:", "The connection is not encrypted, so others on the network could read what you type.");
  add(Boolean(u.username || u.password), "The address has text before an @ sign, a trick used to hide the real site.");
  add(/^[\d.]+$/.test(host) || host.startsWith("["), "It uses a numeric address instead of a site name.");
  add(host.split(".").some((p) => p.startsWith("xn--")), "The site name uses special characters that can imitate another name.");
  add(SHORTENERS.has(domain), "It is a shortened link, so the real destination is hidden.");
  add(Boolean(u.port) && u.port !== "443" && u.port !== "80", "It uses an unusual port.");
  add(/\.(exe|msi|scr|bat|cmd|apk|dmg|pkg|jar|vbs|ps1|iso)$/i.test(u.pathname), "It downloads a program directly.");
  add([...u.searchParams.values()].some((v) => /^https?:\/\//i.test(v)), "It may forward you to a different site.");

  const name = domain.split(".")[0]!;
  for (const [brand, homes] of Object.entries(BRANDS)) {
    if (homes.includes(domain)) break;
    const words = host.split(/[.-]/);
    if (words.includes(brand) || plain(name) === plain(brand) || (name.length >= 7 && distance(plain(name), plain(brand)) <= 1)) {
      reasons.push(`The name looks like ${brand}, but it is not ${homes[0]}.`);
      break;
    }
  }
  return { level: reasons.length ? "caution" : "ok", host, reasons };
}

export const leavingUrl = (url: string) => `/leaving?u=${encodeURIComponent(url)}`;
