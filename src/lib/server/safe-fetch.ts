// File: src/lib/server/safe-fetch.ts
// Purpose: Outbound GETs to addresses that users supply (source links, ownership checks).
// SSRF defence: https on port 443 only, every resolved address must be public, and the socket is
// pinned to the address that was checked, so DNS cannot change between the check and the request.

import "server-only";
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import { request } from "node:https";
import { BlockList, isIP } from "node:net";

const blocked = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 4], ["240.0.0.0", 4]] as const) blocked.addSubnet(net, bits, "ipv4");
const publicV6 = new BlockList();
publicV6.addSubnet("2000::", 3, "ipv6");
for (const [net, bits] of [["2001:db8::", 32], ["2001::", 32], ["2002::", 16], ["2001:10::", 28], ["3fff::", 20]] as const) blocked.addSubnet(net, bits, "ipv6");

export function isPublicAddress(ip: string): boolean {
  const v = isIP(ip);
  if (v === 4) return !blocked.check(ip, "ipv4");
  // Only global unicast, which excludes loopback, link-local, unique-local, NAT64 and mapped IPv4.
  if (v === 6) return publicV6.check(ip, "ipv6") && !blocked.check(ip, "ipv6");
  return false;
}

export function checkUrl(raw: string): URL {
  const u = new URL(raw);
  if (u.protocol !== "https:") throw new Error("Only https links are allowed");
  if (u.port && u.port !== "443") throw new Error("Only the standard https port is allowed");
  if (u.username || u.password) throw new Error("Links cannot contain credentials");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (isIP(host) ? !isPublicAddress(host) : !host.includes(".") || /\.(local|internal|localhost|home|lan|corp)\.?$/i.test(host)) throw new Error("That address is not public");
  return u;
}

export interface Fetched { status: number; url: string; body: string; contentType: string }

export async function safeFetch(raw: string, opts: { timeoutMs?: number; maxBytes?: number; redirects?: number; sameHost?: boolean } = {}): Promise<Fetched> {
  const { timeoutMs = 8000, maxBytes = 512_000, redirects = 3, sameHost = false } = opts;
  const deadline = Date.now() + timeoutMs;
  const bare = (h: string) => h.replace(/^www\./, "");
  let url = checkUrl(raw);
  const origin = bare(url.hostname);
  for (let hop = 0; ; hop++) {
    const res = await once(url, deadline - Date.now(), maxBytes);
    if (res.status >= 300 && res.status < 400 && res.location) {
      if (hop >= redirects) throw new Error("Too many redirects");
      url = checkUrl(new URL(res.location, url).toString());
      if (sameHost && bare(url.hostname) !== origin) throw new Error("The site redirected to a different domain");
      continue;
    }
    return { status: res.status, url: url.toString(), body: res.body, contentType: res.contentType };
  }
}

function once(url: URL, timeoutMs: number, maxBytes: number): Promise<{ status: number; location?: string; body: string; contentType: string }> {
  return new Promise((resolve, reject) => {
    if (timeoutMs <= 0) return reject(new Error("Timed out"));
    const req = request(
      url,
      {
        method: "GET",
        agent: false,
        headers: { "User-Agent": "LaunchLayerBot/1.0 (+https://www.launchlayer.me/editorial-policy)", Accept: "text/html,text/plain;q=0.9,*/*;q=0.1", "Accept-Encoding": "identity" },
        lookup: (host, options, cb) => {
          dnsLookup(host, { all: true, verbatim: true }, (err, addresses: LookupAddress[]) => {
            if (err) return cb(err, "", 4);
            if (!addresses.length || !addresses.every((a) => isPublicAddress(a.address))) return cb(new Error("That address is not public"), "", 4);
            if ((options as { all?: boolean }).all) return (cb as unknown as (e: null, a: LookupAddress[]) => void)(null, addresses);
            cb(null, addresses[0]!.address, addresses[0]!.family);
          });
        },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const done = (body: string) => { clearTimeout(timer); resolve({ status, location: res.headers.location, body, contentType: String(res.headers["content-type"] ?? "") }); };
        if (status >= 300 && status < 400) { done(""); req.destroy(); return; }
        const chunks: Buffer[] = [];
        let size = 0;
        res.on("data", (c: Buffer) => {
          size += c.length;
          chunks.push(c);
          if (size >= maxBytes) { done(Buffer.concat(chunks).subarray(0, maxBytes).toString("utf8")); req.destroy(); }
        });
        res.on("end", () => done(Buffer.concat(chunks).toString("utf8")));
        res.on("error", reject);
      },
    );
    const timer = setTimeout(() => req.destroy(new Error("Timed out")), timeoutMs);
    req.on("error", (e) => { clearTimeout(timer); reject(e); });
    req.end();
  });
}
