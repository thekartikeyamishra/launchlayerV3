// File: scripts/backup.mjs
// Purpose: Copy the whole Firestore database to a file on your computer, and restore it.
//
//   npm run backup                              writes backups/<project>-<time>.json
//   npm run backup:restore -- <file> --to <project-id>            shows what would change
//   npm run backup:restore -- <file> --to <project-id> --write    writes it
//
// Needs GOOGLE_APPLICATION_CREDENTIALS (a service-account file kept outside this folder). Each
// document read or written counts towards Firestore usage. Restore adds and overwrites; it never
// deletes. Practise on a separate test project, not on the live one. The file holds personal data:
// store it encrypted. It does not include Firebase Auth accounts (use `firebase auth:export`).
// For a large database use Google's own export instead: see docs/DEPLOYMENT.md.

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { applicationDefault, initializeApp } from "firebase-admin/app";
import { DocumentReference, GeoPoint, getFirestore, Timestamp } from "firebase-admin/firestore";

const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(`--${n}`); return i > -1 ? args[i + 1] : undefined; };
const restore = args[0] === "restore";
const target = restore ? flag("to") : flag("project") ?? process.env.GCLOUD_PROJECT;
if (restore && (!args[1] || !target)) { console.error("Usage: npm run backup:restore -- <file> --to <project-id> [--write]"); process.exit(1); }
const emulator = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
if (!emulator && !process.env.GOOGLE_APPLICATION_CREDENTIALS) { console.error("Set GOOGLE_APPLICATION_CREDENTIALS to your service-account file (outside this folder)."); process.exit(1); }
const project = target ?? (emulator ? "demo-launchlayer" : JSON.parse(readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS, "utf8")).project_id);
initializeApp({ projectId: project, ...(emulator ? {} : { credential: applicationDefault() }) });
const db = getFirestore();

const pack = (v) => {
  if (v instanceof Timestamp) return { $t: [v.seconds, v.nanoseconds] };
  if (v instanceof DocumentReference) return { $r: v.path };
  if (v instanceof GeoPoint) return { $g: [v.latitude, v.longitude] };
  if (Buffer.isBuffer(v) || v instanceof Uint8Array) return { $b: Buffer.from(v).toString("base64") };
  if (typeof v === "number" && !Number.isFinite(v)) return { $n: String(v) };
  if (Array.isArray(v)) return v.map(pack);
  if (v && typeof v === "object") return { $o: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, pack(x)])) };
  return v;
};
const unpack = (v) => {
  if (Array.isArray(v)) return v.map(unpack);
  if (!v || typeof v !== "object") return v;
  if (v.$t) return new Timestamp(v.$t[0], v.$t[1]);
  if (v.$r) return db.doc(v.$r);
  if (v.$g) return new GeoPoint(v.$g[0], v.$g[1]);
  if (v.$b !== undefined) return Buffer.from(v.$b, "base64");
  if (v.$n) return Number(v.$n);
  return Object.fromEntries(Object.entries(v.$o).map(([k, x]) => [k, unpack(x)]));
};

if (!restore) {
  const docs = {};
  const walk = async (cols) => {
    for (const col of cols) {
      // listDocuments also finds "missing" parents that only hold a subcollection.
      const refs = await col.listDocuments();
      for (let i = 0; i < refs.length; i += 100) {
        for (const s of await db.getAll(...refs.slice(i, i + 100))) if (s.exists) docs[s.ref.path] = pack(s.data()).$o;
        await Promise.all(refs.slice(i, i + 100).map(async (r) => walk(await r.listCollections())));
      }
    }
  };
  await walk(await db.listCollections());
  mkdirSync("backups", { recursive: true });
  const file = `backups/${project}-${new Date().toISOString().slice(0, 19).replace(/:/g, "-")}.json`;
  writeFileSync(file, JSON.stringify({ project, at: new Date().toISOString(), count: Object.keys(docs).length, docs }), { mode: 0o600 });
  console.log(`Saved ${Object.keys(docs).length} documents to ${file}. It contains personal data: keep it encrypted.`);
} else {
  const data = JSON.parse(readFileSync(args[1], "utf8"));
  const entries = Object.entries(data.docs);
  const by = {};
  for (const [p] of entries) by[p.split("/")[0]] = (by[p.split("/")[0]] ?? 0) + 1;
  console.log(`${entries.length} documents saved from ${data.project} at ${data.at}, going to ${project}:`);
  for (const [k, n] of Object.entries(by)) console.log(`  ${k}: ${n}`);
  if (!args.includes("--write")) console.log("\nNothing was written. Add --write to restore.");
  else {
    for (let i = 0; i < entries.length; i += 400) {
      const batch = db.batch();
      for (const [path, d] of entries.slice(i, i + 400)) batch.set(db.doc(path), unpack({ $o: d }));
      await batch.commit();
    }
    console.log(`Restored ${entries.length} documents.`);
  }
}
