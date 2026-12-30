// File: scripts/check-host.mjs
// Purpose: After a deployment, checks from outside that the site is set up properly. Reads only.
// Usage:  npm run host:check -- https://www.launchlayer.me
const base = (process.argv[2] ?? "").replace(/\/+$/, "");
if (!/^https?:\/\/[^/]+$/.test(base)) { console.error("Usage: npm run host:check -- https://www.launchlayer.me"); process.exit(1); }
const host = new URL(base).host;
const live = !/^(localhost|127\.)/.test(host);
let bad = 0;
const say = (ok, what, fix = "") => { if (!ok) bad++; console.log(`${ok ? "OK  " : "FIX "} ${what}${ok || !fix ? "" : `\n       ${fix}`}`); };
const get = (p, o = {}) => fetch(p.startsWith("http") ? p : base + p, { signal: AbortSignal.timeout(20_000), redirect: "manual", ...o }).catch((e) => ({ status: 0, headers: new Headers(), text: async () => "", json: async () => ({}), error: e.message }));

const home = await get("/");
const html = await home.text();
say(home.status === 200, `Home page answers (${home.status})`, "Look at the backend's logs in the Firebase console.");
const canon = /<link rel="canonical" href="([^"]+)"/.exec(html)?.[1] ?? "none";
if (live) say(canon.replace(/\/$/, "") === base || host.endsWith(".hosted.app"), `Search engines are told the main address is ${canon}`, "Set NEXT_PUBLIC_SITE_URL in apphosting.yaml and deploy again.");
say(/public/.test(home.headers.get("cache-control") ?? "") && !home.headers.has("set-cookie"), "Google's network may keep a copy of public pages", "HOST_PLATFORM must be firebase in apphosting.yaml, for BUILD.");
say(/no-store/.test((await get("/tools?q=test")).headers.get("cache-control") ?? "no-store"), "Search results are never shared between visitors");
const h = await get("/api/health"); const j = await h.json().catch(() => ({}));
say(h.status === 200 && j.database === "ok", `Database: ${j.database ?? h.status}`, "Give the backend's service account the role “Firebase Admin SDK Administrator Service Agent” in Google Cloud, IAM.");
say(j.dailyJob === "ok", `Daily job: ${j.dailyJob ?? "unknown"}`, "Create the timers in docs/DEPLOYMENT.md, then press Force run once in Cloud Scheduler.");
say((await get("/api/cron/publish", { headers: { Authorization: "Bearer wrong" } })).status === 401, "Strangers cannot start the daily job");
say([401, 503].includes((await get("/api/ops/overview")).status), "Strangers cannot read Operations");
for (const p of ["/robots.txt", "/sitemap.xml", "/demand", "/manifest.webmanifest"]) { const r = await get(p); say(r.status === 200, `${p} (${r.status})`); }
if (live && !host.endsWith(".hosted.app")) {
  const other = host.startsWith("www.") ? host.slice(4) : `www.${host}`;
  const r = await get(`https://${other}/`);
  say([301, 302, 307, 308].includes(r.status) && (r.headers.get("location") ?? "").startsWith(base), `${other} leads to ${host} (${r.status || r.error})`, "Add it as a second domain and tick “redirect” to the main one.");
  const plain = await get(`http://${host}/`);
  say(plain.status >= 300 && plain.status < 400, "The insecure http address leads to https");
}
const times = [];
for (let i = 0; i < 5; i++) { const t = performance.now(); await (await get("/")).text(); times.push(performance.now() - t); }
console.log(`     Home page, five tries: ${times.map((t) => `${Math.round(t)} ms`).join(", ")}. The first can be slow if the server was asleep.`);
console.log(bad ? `\n${bad} to fix.` : "\nEverything checked is right.");
process.exit(bad ? 1 : 0);
