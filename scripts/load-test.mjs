// File: scripts/load-test.mjs
// Purpose: How the built site copes with many visitors at once. Local use only: it refuses other
// hosts, because load on a live site costs money and may break the host's terms.
// Usage:  npm run build && npm start      then:  npm run load -- [people=50] [seconds=15]

const base = process.env.BASE ?? "http://localhost:3000";
if (!["localhost", "127.0.0.1"].includes(new URL(base).hostname)) { console.error("Only for localhost."); process.exit(1); }
const people = Number(process.argv[2] ?? 50);
const seconds = Number(process.argv[3] ?? 15);
const PATHS = ["/", "/tools/chatgpt", "/tasks/generate-images", "/tools?q=video", "/compare/chatgpt-vs-claude", "/api/v1/tools?q=logo&limit=10", "/pricing"];
const stats = Object.fromEntries(PATHS.map((p) => [p, { ms: [], bad: {} }]));
const end = Date.now() + seconds * 1000;
await Promise.all(Array.from({ length: people }, async (_, i) => {
  for (let n = i; Date.now() < end; n++) {
    const p = PATHS[n % PATHS.length];
    const t = performance.now();
    try { const r = await fetch(base + p, { headers: { "x-forwarded-for": `10.0.${i % 250}.${n % 250}` } }); await r.arrayBuffer(); stats[p].ms.push(performance.now() - t); if (r.status !== 200) stats[p].bad[r.status] = (stats[p].bad[r.status] ?? 0) + 1; } catch { stats[p].bad.failed = (stats[p].bad.failed ?? 0) + 1; }
  }
}));
const q = (a, f) => (a.length ? Math.round([...a].sort((x, y) => x - y)[Math.floor((a.length - 1) * f)]) : 0);
const all = Object.values(stats).flatMap((s) => s.ms);
console.log(`${people} at once for ${seconds} s: ${all.length} requests, ${Math.round(all.length / seconds)} a second`);
for (const [p, s] of [...Object.entries(stats), ["all", { ms: all, bad: {} }]]) console.log(p.padEnd(34), `typical ${q(s.ms, 0.5)} ms`.padEnd(18), `slowest 5% over ${q(s.ms, 0.95)} ms`.padEnd(28), JSON.stringify(s.bad));
process.exitCode = Object.values(stats).some((s) => Object.keys(s.bad).length) ? 1 : 0;
