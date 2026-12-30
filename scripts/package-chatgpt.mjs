// File: scripts/package-chatgpt.mjs
// Purpose: Build the ChatGPT plugin upload ZIP (plugin.json + mcp.json + assets at the ZIP root).
// No dependencies (Node 22+ has zlib.crc32). Output: dist/launchlayer-chatgpt.zip
// Usage: npm run package:chatgpt

import { readFileSync, readdirSync, statSync, mkdirSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { deflateRawSync, crc32 } from "node:zlib";

const SRC = "integrations/chatgpt";
const SKIP = new Set(["REVIEW.md"]); // review notes go in the dashboard, not the package

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const files = walk(SRC).filter((p) => !SKIP.has(relative(SRC, p)));

// Pre-flight: valid JSON, referenced logo exists, no secrets.
const plugin = JSON.parse(readFileSync(join(SRC, "plugin.json"), "utf8"));
JSON.parse(readFileSync(join(SRC, "mcp.json"), "utf8"));
const logo = plugin.extensions?.["com.openai.interface"]?.logo;
if (!logo || !files.some((f) => relative(SRC, f).split(sep).join("/") === logo)) throw new Error(`Logo "${logo}" not found in ${SRC}`);
for (const f of files) {
  const text = f.endsWith(".json") || f.endsWith(".md") ? readFileSync(f, "utf8") : "";
  if (/(api[_-]?key|secret|password|token)\s*["':=]/i.test(text)) throw new Error(`Possible secret in ${f} — remove it.`);
  if (text.includes(".app.json")) throw new Error(`${f} references .app.json — not allowed in a public package.`);
}

const DOS_DATE = ((new Date().getFullYear() - 1980) << 9) | ((new Date().getMonth() + 1) << 5) | new Date().getDate();
const local = [];
const central = [];
let offset = 0;
for (const f of files) {
  const name = Buffer.from(relative(SRC, f).split(sep).join("/"));
  const data = readFileSync(f);
  const comp = deflateRawSync(data);
  const crc = crc32(data) >>> 0;
  const h = Buffer.alloc(30);
  h.writeUInt32LE(0x04034b50, 0); h.writeUInt16LE(20, 4); h.writeUInt16LE(0, 6); h.writeUInt16LE(8, 8);
  h.writeUInt16LE(0, 10); h.writeUInt16LE(DOS_DATE, 12); h.writeUInt32LE(crc, 14); h.writeUInt32LE(comp.length, 18); h.writeUInt32LE(data.length, 22);
  h.writeUInt16LE(name.length, 26); h.writeUInt16LE(0, 28);
  local.push(h, name, comp);
  const c = Buffer.alloc(46);
  c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0, 8); c.writeUInt16LE(8, 10);
  c.writeUInt16LE(0, 12); c.writeUInt16LE(DOS_DATE, 14); c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(data.length, 24);
  c.writeUInt16LE(name.length, 28); c.writeUInt32LE(offset, 42);
  central.push(c, name);
  offset += 30 + name.length + comp.length;
}
const cd = Buffer.concat(central);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
mkdirSync("dist", { recursive: true });
writeFileSync("dist/launchlayer-chatgpt.zip", Buffer.concat([...local, cd, end]));
console.log(`dist/launchlayer-chatgpt.zip — ${files.length} files: ${files.map((f) => relative(SRC, f)).join(", ")}`);
