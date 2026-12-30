// File: scripts/make-icons.mjs
// Purpose: Draw every icon and splash image from one source: web, iPhone, iPad, Android, Windows, macOS.
// Usage: npm run icons        (uses sharp, which Next.js already installs)
//
// Rules built in: the face fills about 70% of an icon, stays inside the 80% circle Android may crop
// to, has no text, and uses warm yellow so it stands apart from the many blue icons.

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import sharp from "sharp";

const NAVY = "#14213d";
const defs = `<defs><linearGradient id="bg" x1="0" y1="0" x2=".5" y2="1"><stop offset="0" stop-color="#ffdc73"/><stop offset="1" stop-color="#ffb021"/></linearGradient><linearGradient id="b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1fb796"/><stop offset="1" stop-color="#0b6f5b"/></linearGradient><radialGradient id="l" cx=".38" cy=".32" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#fff3bf"/><stop offset="1" stop-color="#ffe07a"/></radialGradient></defs>`;
/** Lumi's head in a 120 x 116 box. Matches src/components/LumiFace.tsx. */
const head = (small) => `<path d="M60 24 Q59 17 63 13" stroke="#0a5f4e" stroke-width="${small ? 6 : 5}" stroke-linecap="round" fill="none"/><circle cx="64" cy="8" r="${small ? 9.5 : 8.5}" fill="url(#l)" stroke="#0a5f4e" stroke-width="${small ? 0 : 2.4}"/>
<circle cx="17" cy="62" r="7" fill="#0a5f4e"/><circle cx="103" cy="62" r="7" fill="#0a5f4e"/>
<path d="M60 22 C92 22 103 34 103 63 C103 97 92 110 60 110 C28 110 17 97 17 63 C17 34 28 22 60 22 Z" fill="url(#b)"/>
${small ? "" : `<path d="M31 40 Q36 29 50 28" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".45"/>`}
<rect x="${small ? 25 : 28}" y="${small ? 38 : 40}" width="${small ? 70 : 64}" height="${small ? 52 : 46}" rx="${small ? 24 : 22}" fill="#fff7e6"/>
${small ? "" : `<ellipse cx="37" cy="70" rx="5" ry="3.2" fill="#ff9d8a" opacity=".8"/><ellipse cx="83" cy="70" rx="5" ry="3.2" fill="#ff9d8a" opacity=".8"/>`}
<ellipse cx="46" cy="${small ? 60 : 58}" rx="${small ? 8 : 6.6}" ry="${small ? 10.5 : 8.8}" fill="${NAVY}"/><ellipse cx="74" cy="${small ? 60 : 58}" rx="${small ? 8 : 6.6}" ry="${small ? 10.5 : 8.8}" fill="${NAVY}"/>
<circle cx="48.4" cy="54.5" r="${small ? 3 : 2.5}" fill="#fff"/><circle cx="76.4" cy="54.5" r="${small ? 3 : 2.5}" fill="#fff"/>
${small ? "" : `<path d="M52 69 Q60 80 68 69 Z" fill="${NAVY}" stroke="${NAVY}" stroke-width="2.6" stroke-linejoin="round"/>`}`;
/** One colour with cut-outs, for Android's themed icons and Safari's pinned tab. */
const mono = (c) => `<path d="M60 24 Q59 17 63 13" stroke="${c}" stroke-width="5" stroke-linecap="round" fill="none"/><circle cx="64" cy="8" r="8.5" fill="${c}"/><path fill-rule="evenodd" fill="${c}" d="M60 22 C92 22 103 34 103 55 a7 7 0 0 1 0 14 C101 98 90 110 60 110 C30 110 19 98 17 69 a7 7 0 0 1 0 -14 C17 34 28 22 60 22 Z M50 40 a22 22 0 0 0 -22 22 v2 a22 22 0 0 0 22 22 h20 a22 22 0 0 0 22 -22 v-2 a22 22 0 0 0 -22 -22 Z"/><ellipse cx="46" cy="59" rx="6.6" ry="8.8" fill="${c}"/><ellipse cx="74" cy="59" rx="6.6" ry="8.8" fill="${c}"/><path d="M53 71 Q60 79 67 71" stroke="${c}" stroke-width="4" stroke-linecap="round" fill="none"/>`;

/** @param fill share of the canvas the character takes. @param bg "square" | "round" | "none" */
function svg({ w = 512, h = w, fill = 0.72, bg = "square", radius = 0, small = false, art }) {
  const s = (Math.min(w, h) * fill) / 116;
  const plate = bg === "none" ? "" : bg === "round" ? `<circle cx="${w / 2}" cy="${h / 2}" r="${w / 2}" fill="url(#bg)"/>` : `<rect width="${w}" height="${h}" rx="${radius}" fill="url(#bg)"/>`;
  // The bulb leans right and the ears stick out evenly, so x=60 and y=55 are the optical centre.
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${defs}${plate}<g transform="translate(${w / 2 - 60 * s} ${h / 2 - 55 * s}) scale(${s})">${art ?? head(small)}</g></svg>`;
}
const out = (p, data) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, data); };
async function png(p, o, { opaque = false } = {}) {
  let i = sharp(Buffer.from(svg(o)));
  if (opaque) i = i.flatten({ background: "#ffc247" }).removeAlpha();
  out(p, await i.png({ compressionLevel: 9 }).toBuffer());
}

// Web
out("public/icons/lumi.svg", svg({ w: 512, radius: 116, fill: 0.76 }));
out("public/icons/lumi-mono.svg", svg({ w: 512, bg: "none", fill: 0.92, art: mono("#000") }));
out("public/brand/logo.svg", svg({ w: 512, radius: 116, fill: 0.76 }));
for (const n of [192, 512]) {
  await png(`public/icons/icon-${n}.png`, { w: n, radius: n * 0.225, fill: 0.76 });
  await png(`public/icons/icon-maskable-${n}.png`, { w: n, fill: 0.62 }, { opaque: true });
}
await png("public/icons/icon-mono-512.png", { w: 512, bg: "none", fill: 0.62, art: mono("#000") });
await png("public/icons/apple-touch-icon.png", { w: 180, fill: 0.76 }, { opaque: true });
for (const n of [16, 32, 48]) await png(`public/icons/favicon-${n}.png`, { w: n, radius: n * 0.2, fill: 0.92, small: true });
// favicon.ico: three PNGs in one file, for old browsers and Windows.
const icons = await Promise.all([16, 32, 48].map(async (n) => ({ n, d: await sharp(Buffer.from(svg({ w: n, radius: n * 0.2, fill: 0.92, small: true }))).png().toBuffer() })));
const dir = Buffer.alloc(6 + 16 * icons.length);
dir.writeUInt16LE(1, 2); dir.writeUInt16LE(icons.length, 4);
let at = dir.length;
icons.forEach(({ n, d }, i) => { const o = 6 + 16 * i; dir[o] = n; dir[o + 1] = n; dir.writeUInt16LE(1, o + 4); dir.writeUInt16LE(32, o + 6); dir.writeUInt32LE(d.length, o + 8); dir.writeUInt32LE(at, o + 12); at += d.length; });
out("public/favicon.ico", Buffer.concat([dir, ...icons.map((i) => i.d)]));

// iPhone and iPad splash screens: [css width, css height, pixel ratio]
export const IOS = [[320, 568, 2], [375, 667, 2], [414, 736, 3], [375, 812, 3], [414, 896, 2], [414, 896, 3], [390, 844, 3], [393, 852, 3], [402, 874, 3], [420, 912, 3], [428, 926, 3], [430, 932, 3], [440, 956, 3], [744, 1133, 2], [768, 1024, 2], [810, 1080, 2], [820, 1180, 2], [834, 1112, 2], [834, 1194, 2], [834, 1210, 2], [1024, 1366, 2], [1032, 1376, 2]];
for (const [w, h, r] of IOS) out(`public/splash/${w}x${h}@${r}.png`, await sharp(Buffer.from(svg({ w: w * r, h: h * r, fill: 0.4 }))).flatten({ background: "#ffc247" }).removeAlpha().png({ palette: true, colours: 128, compressionLevel: 9 }).toBuffer());

// Android app: adaptive icon layers (108 dp, only the middle 66 dp is always visible), older icons, splash icon.
const RES = "mobile/android/res";
for (const [d, k] of [["mdpi", 1], ["hdpi", 1.5], ["xhdpi", 2], ["xxhdpi", 3], ["xxxhdpi", 4]]) {
  await png(`${RES}/mipmap-${d}/ic_launcher_foreground.png`, { w: 108 * k, bg: "none", fill: 0.47 });
  await png(`${RES}/mipmap-${d}/ic_launcher_monochrome.png`, { w: 108 * k, bg: "none", fill: 0.45, art: mono("#fff") });
  await png(`${RES}/mipmap-${d}/ic_launcher.png`, { w: 48 * k, radius: 48 * k * 0.225, fill: 0.76 });
  await png(`${RES}/mipmap-${d}/ic_launcher_round.png`, { w: 48 * k, bg: "round", fill: 0.68 });
  await png(`${RES}/drawable-${d}/ic_stat_lumi.png`, { w: 24 * k, bg: "none", fill: 0.92, art: mono("#fff") });
  await png(`${RES}/drawable-${d}/splash_icon.png`, { w: 288 * k, bg: "none", fill: 0.5 });
}
const adaptive = `<?xml version="1.0" encoding="utf-8"?>\n<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">\n    <background android:drawable="@drawable/ic_launcher_background" />\n    <foreground android:drawable="@mipmap/ic_launcher_foreground" />\n    <monochrome android:drawable="@mipmap/ic_launcher_monochrome" />\n</adaptive-icon>\n`;
out(`${RES}/mipmap-anydpi-v26/ic_launcher.xml`, adaptive);
out(`${RES}/mipmap-anydpi-v26/ic_launcher_round.xml`, adaptive);
out(`${RES}/drawable/ic_launcher_background.xml`, `<?xml version="1.0" encoding="utf-8"?>\n<shape xmlns:android="http://schemas.android.com/apk/res/android" android:shape="rectangle">\n    <gradient android:angle="270" android:startColor="#FFDC73" android:endColor="#FFB021" />\n</shape>\n`);

// Store pages. Both stores refuse a transparent icon or round the corners themselves.
await png("mobile/store/play-icon-512.png", { w: 512, fill: 0.72 }, { opaque: true });
await png("mobile/store/app-store-icon-1024.png", { w: 1024, fill: 0.74 }, { opaque: true });
await png("mobile/store/windows-tile-300.png", { w: 300, fill: 0.7 }, { opaque: true });
console.log("Icons written to public/icons, public/splash and mobile/.");
