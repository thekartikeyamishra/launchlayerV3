// File: src/components/world/scene.ts
// Purpose: Lumi's town in 3D. Built from simple shapes in code: no model files, no textures to
// download. This file and three.js load only on /world.

import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import type { AvatarLook } from "@/lib/avatar";

export interface Place { slug: string; name: string }
export interface WorldApi { goTo(i: number): void; key(code: string, down: boolean): void; dress(a: AvatarLook): void; visited(slugs: Set<string>): void; dispose(): void }
export interface WorldEvents { near(i: number | null): void; labels(p: Array<{ x: number; y: number; show: boolean }>): void; step(): void }

const RING = 17;
const EDGE = 23.5;
const COLORS = [0xffb93a, 0xff8f7a, 0x7fc8f8, 0xb79cf7, 0xf7a1c4, 0x5fd0b0, 0xffd76a, 0x8fd3ff, 0xff9e5e, 0xa5e07f, 0x9aa8ff, 0xffa8a8, 0x79dcc9];

const mat = (color: number, extra: T.MeshStandardMaterialParameters = {}) => new T.MeshStandardMaterial({ color, roughness: 0.78, ...extra });
function mesh(g: T.BufferGeometry, m: T.Material | number, x = 0, y = 0, z = 0, shadow = true): T.Mesh {
  const o = new T.Mesh(g, typeof m === "number" ? mat(m) : m);
  o.position.set(x, y, z);
  o.castShadow = shadow;
  o.receiveShadow = shadow;
  return o;
}
const box = (w: number, h: number, d: number, r = 0.15) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2.1, h / 2.1, d / 2.1));
const ball = (r: number, n = 18) => new T.SphereGeometry(r, n, n);
const rod = (a: number, b: number, h: number, n = 18) => new T.CylinderGeometry(a, b, h, n);

/** The sign floating over each building, so every place can be told apart without reading. */
function sign(slug: string): T.Group {
  const g = new T.Group();
  const NAVY = 0x14213d, W = 0xffffff, R = 0xf0476c, Y = 0xffcb3d, G = 0x0e7c66;
  const add = (...m: T.Object3D[]) => { g.add(...m); return g; };
  switch (slug) {
    case "chat-assistants": { const tail = mesh(new T.ConeGeometry(0.28, 0.6, 12), W, -0.45, -0.6, 0); tail.rotation.z = 0.6; return add(mesh(box(1.8, 1.1, 0.5, 0.4), W), tail, ...[-0.45, 0, 0.45].map((x) => mesh(ball(0.12), G, x, 0, 0.27))); }
    case "writing": { const p = new T.Group(); const tip = mesh(new T.ConeGeometry(0.22, 0.45, 12), 0xf6d9b0, 0, -0.95, 0); tip.rotation.x = Math.PI; p.add(mesh(rod(0.22, 0.22, 1.5, 12), Y), tip, mesh(rod(0.23, 0.23, 0.25, 12), R, 0, 0.8, 0)); p.rotation.z = -0.6; return add(p); }
    case "image-generation": { const hill = mesh(new T.ConeGeometry(0.42, 0.7, 4), G, -0.2, -0.12, 0.12); return add(mesh(box(1.7, 1.3, 0.2), W), mesh(box(1.45, 1.05, 0.22, 0.05), 0x9fdcf5), hill, mesh(ball(0.16), Y, 0.42, 0.28, 0.14)); }
    case "video": { const lens = mesh(new T.ConeGeometry(0.42, 0.7, 4), NAVY, 0.95, 0, 0); lens.rotation.z = Math.PI / 2; const reel = (x: number) => { const m = mesh(rod(0.34, 0.34, 0.3), R, x, 0.68, 0); m.rotation.x = Math.PI / 2; return m; }; return add(mesh(box(1.4, 0.85, 0.6), NAVY), lens, reel(-0.35), reel(0.35)); }
    case "audio-voice": return add(mesh(new T.CapsuleGeometry(0.36, 0.55, 6, 16), 0x9aa8ff, 0, 0.35, 0), mesh(rod(0.06, 0.06, 0.8), NAVY, 0, -0.5, 0), mesh(rod(0.42, 0.42, 0.1), NAVY, 0, -0.9, 0));
    case "coding": { const bar = (x: number, y: number, r: number) => { const m = mesh(box(0.5, 0.11, 0.08, 0.04), 0x5fe0c0, x, y, 0.16); m.rotation.z = r; return m; }; return add(mesh(box(1.8, 1.2, 0.22), NAVY), bar(-0.45, 0.14, 0.6), bar(-0.45, -0.14, -0.6), bar(0.45, 0.14, -0.6), bar(0.45, -0.14, 0.6), mesh(box(0.3, 0.4, 0.2, 0.05), 0x8b98b0, 0, -0.75, 0)); }
    case "research": { const h = mesh(rod(0.11, 0.11, 0.9), NAVY, 0.62, -0.62, 0); h.rotation.z = 0.78; const glass = mesh(rod(0.5, 0.5, 0.06, 28), mat(0xbfeaff, { transparent: true, opacity: 0.6 }), 0, 0, 0, false); glass.rotation.x = Math.PI / 2; return add(mesh(new T.TorusGeometry(0.55, 0.12, 12, 28), NAVY), glass, h); }
    case "productivity": { const f = mesh(rod(0.75, 0.75, 0.18, 32), W); f.rotation.x = Math.PI / 2; const b = mesh(new T.TorusGeometry(0.76, 0.1, 12, 32), R); const m = mesh(box(0.09, 0.5, 0.06, 0.03), NAVY, 0, 0.22, 0.13); const h = mesh(box(0.38, 0.09, 0.06, 0.03), NAVY, 0.16, 0, 0.13); return add(f, b, m, h); }
    case "design": { const p = mesh(rod(0.85, 0.85, 0.14, 28), 0xf6d9b0); p.rotation.x = Math.PI / 2; p.scale.set(1, 1, 0.8); return add(p, ...[[R, -0.4, 0.2], [Y, 0, 0.42], [G, 0.4, 0.2], [0x5a7cff, 0.35, -0.25]].map(([c, x, y]) => mesh(ball(0.15), c!, x, y, 0.1))); }
    case "marketing": { const c = mesh(new T.CylinderGeometry(0.62, 0.18, 1.1, 20), R, 0.25, 0, 0); c.rotation.z = -Math.PI / 2; const back = mesh(rod(0.24, 0.24, 0.4), W, -0.5, 0, 0); back.rotation.z = Math.PI / 2; return add(c, back, mesh(box(0.16, 0.5, 0.16, 0.05), NAVY, -0.35, -0.4, 0)); }
    case "automation": { const gear = (r: number, c: number, x: number, y: number) => { const q = new T.Group(); q.add(mesh(new T.TorusGeometry(r, r * 0.34, 10, 24), c)); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const t = mesh(box(r * 0.42, r * 0.42, r * 0.5, 0.04), c, Math.cos(a) * r * 1.42, Math.sin(a) * r * 1.42, 0); t.rotation.z = a; q.add(t); } q.position.set(x, y, 0); return q; }; return add(gear(0.42, 0x8b98b0, -0.3, 0.1), gear(0.26, Y, 0.62, -0.32)); }
    case "customer-support": return add(mesh(new T.TorusGeometry(0.62, 0.1, 10, 24, Math.PI), NAVY), mesh(box(0.28, 0.55, 0.4, 0.13), R, -0.62, -0.18, 0), mesh(box(0.28, 0.55, 0.4, 0.13), R, 0.62, -0.18, 0), mesh(ball(0.1), NAVY, 0.25, -0.62, 0.25));
    default: { const top = mesh(box(1.5, 0.12, 1.5, 0.05), NAVY, 0, 0.2, 0); top.rotation.y = Math.PI / 4; return add(top, mesh(rod(0.45, 0.5, 0.4), NAVY, 0, -0.08, 0), mesh(rod(0.03, 0.03, 0.6), Y, 0.7, -0.1, 0), mesh(ball(0.1), Y, 0.7, -0.42, 0)); }
  }
}

function person() {
  const g = new T.Group();
  const skin = mat(0xc98d63), hair = mat(0x2a1a12), top = mat(0xf0476c), leg = mat(0x2d3a5a), shoe = mat(0xffffff);
  const limb = (m: T.Material, x: number, y: number, len: number, r: number) => { const p = new T.Group(); p.position.set(x, y, 0); p.add(mesh(new T.CapsuleGeometry(r, len, 4, 10), m, 0, -len / 2, 0)); return p; };
  const legL = limb(leg, -0.2, 0.78, 0.45, 0.16), legR = limb(leg, 0.2, 0.78, 0.45, 0.16);
  legL.add(mesh(box(0.32, 0.2, 0.46, 0.09), shoe, 0, -0.62, 0.06)); legR.add(mesh(box(0.32, 0.2, 0.46, 0.09), shoe, 0, -0.62, 0.06));
  const body = mesh(new T.CapsuleGeometry(0.4, 0.45, 6, 16), top, 0, 1.2, 0);
  const armL = limb(top, -0.5, 1.45, 0.42, 0.13), armR = limb(top, 0.5, 1.45, 0.42, 0.13);
  armL.add(mesh(ball(0.14, 12), skin, 0, -0.52, 0)); armR.add(mesh(ball(0.14, 12), skin, 0, -0.52, 0));
  armL.rotation.z = -0.22; armR.rotation.z = 0.22;
  const head = new T.Group(); head.position.y = 2.2;
  const eye = (x: number) => mesh(ball(0.075, 10), 0x14213d, x, 0, 0.5, false);
  const cap = mesh(new T.SphereGeometry(0.6, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), hair, 0, 0.1, -0.06); cap.rotation.x = -0.42;
  const long = mesh(box(1.12, 1, 0.5, 0.24), hair, 0, -0.3, -0.34), bun = mesh(ball(0.27), hair, 0, 0.72, -0.12);
  const smile = mesh(new T.TorusGeometry(0.13, 0.028, 8, 14, Math.PI), 0x14213d, 0, -0.16, 0.5, false); smile.rotation.z = Math.PI;
  const hatCap = new T.Group(); hatCap.add(mesh(new T.SphereGeometry(0.62, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.45), 0x0e7c66, 0, 0.12, 0), mesh(box(0.8, 0.07, 0.5, 0.03), 0x0e7c66, 0, 0.24, 0.62));
  const party = mesh(new T.ConeGeometry(0.34, 0.8, 18), 0xffcb3d, 0, 0.92, 0); const crown = mesh(rod(0.42, 0.34, 0.32, 7), mat(0xffcb3d, { metalness: 0.4, roughness: 0.35 }), 0, 0.72, 0);
  head.add(mesh(ball(0.54, 24), skin), eye(-0.19), eye(0.19), smile, cap, long, bun, hatCap, party, crown);
  g.add(legL, legR, body, armL, armR, head);
  return { g, legL, legR, armL, armR, head, dress(a: AvatarLook) {
    skin.color.set(a.skin); hair.color.set(a.hairColor); top.color.set(a.top);
    cap.visible = a.hair !== "none"; long.visible = a.hair === "long"; bun.visible = a.hair === "bun" && a.hat === "none";
    hatCap.visible = a.hat === "cap"; party.visible = a.hat === "party"; crown.visible = a.hat === "crown";
  } };
}

function lumi() {
  const g = new T.Group();
  const face = mesh(box(0.78, 0.56, 0.12, 0.24), 0xfff7e6, 0, 0.82, 0.46, false);
  const bulbMat = mat(0xffd561, { emissive: 0xffb000, emissiveIntensity: 1.1 });
  const eye = (x: number) => { const m = mesh(ball(0.085, 12), 0x14213d, x, 0.85, 0.53, false); m.scale.set(0.85, 1.2, 0.4); return m; };
  const eyes = [eye(-0.17), eye(0.17)];
  const smile = mesh(new T.TorusGeometry(0.08, 0.022, 8, 12, Math.PI), 0x14213d, 0, 0.72, 0.53, false); smile.rotation.z = Math.PI;
  g.add(mesh(box(1.08, 1.05, 0.92, 0.38), 0x17a184, 0, 0.8, 0), face, ...eyes, smile, mesh(ball(0.1), 0x0a5f4e, -0.56, 0.82, 0), mesh(ball(0.1), 0x0a5f4e, 0.56, 0.82, 0), mesh(rod(0.035, 0.035, 0.25), 0x0a5f4e, 0.03, 1.42, 0), mesh(ball(0.14), bulbMat, 0.05, 1.6, 0), mesh(ball(0.15), 0x0a5f4e, -0.22, 0.2, 0.05), mesh(ball(0.15), 0x0a5f4e, 0.22, 0.2, 0.05));
  return { g, eyes, bulbMat };
}

export function createWorld(canvas: HTMLCanvasElement, places: Place[], look: AvatarLook, on: WorldEvents, calm: boolean): WorldApi {
  const r = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: "low-power" });
  r.shadowMap.enabled = true;
  const scene = new T.Scene();
  scene.background = new T.Color(0xbdeafa);
  scene.fog = new T.Fog(0xbdeafa, 34, 70);
  const cam = new T.PerspectiveCamera(42, 1, 0.1, 120);
  scene.add(new T.HemisphereLight(0xffffff, 0xa8d8b0, 1.9));
  const sun = new T.DirectionalLight(0xfff1d0, 2.3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 60 });
  sun.shadow.bias = -0.0015;
  scene.add(sun, sun.target);

  // Island
  const ground = mesh(rod(26, 24, 2, 64), 0xaee3a4, 0, -1, 0); ground.castShadow = false;
  const sand = mesh(rod(28.5, 25, 1.6, 64), 0xf7e3b5, 0, -1.35, 0, false);
  const sea = mesh(new T.CircleGeometry(90, 48), 0x7cd0ef, 0, -1.7, 0, false); sea.rotation.x = -Math.PI / 2;
  const plaza = mesh(rod(5.4, 5.4, 0.08, 48), 0xfff0cf, 0, 0.03, 0); plaza.castShadow = false;
  scene.add(ground, sand, sea, plaza);

  const homes = places.map((p, i) => {
    const a = (i / places.length) * Math.PI * 2 - Math.PI / 2;
    const at = new T.Vector3(Math.cos(a) * RING, 0, Math.sin(a) * RING);
    const g = new T.Group();
    const c = COLORS[i % COLORS.length]!;
    const glow = mat(0xdff4ff, { emissive: 0xffc53d, emissiveIntensity: 0 });
    const roof = mesh(new T.ConeGeometry(2.45, 1.35, 4), new T.Color(c).multiplyScalar(0.78).getHex(), 0, 3.15, 0); roof.rotation.y = Math.PI / 4;
    const s = sign(p.slug); s.position.y = 5.1; s.scale.setScalar(1.05);
    g.add(mesh(box(3.1, 2.5, 2.8, 0.3), c, 0, 1.25, 0), roof, mesh(box(0.85, 1.45, 0.2, 0.1), 0x7b4a2d, 0, 0.75, 1.4), mesh(ball(0.07, 8), 0xffcb3d, 0.25, 0.75, 1.53), mesh(box(0.65, 0.65, 0.16, 0.08), glow, -1.02, 1.5, 1.38), mesh(box(0.65, 0.65, 0.16, 0.08), glow, 1.02, 1.5, 1.38), s);
    g.position.copy(at);
    g.lookAt(0, 0, 0);
    g.traverse((o) => { o.userData.place = i; });
    const path = mesh(new T.BoxGeometry(1.5, 0.06, RING - 6.4), 0xfff0cf, Math.cos(a) * (RING + 3) / 2 * 0.985, 0.02, Math.sin(a) * (RING + 3) / 2 * 0.985); path.castShadow = false; path.lookAt(0, 0.02, 0);
    scene.add(g, path);
    return { at, g, s, glow, door: at.clone().multiplyScalar((RING - 3.6) / RING) };
  });
  // Trees between the houses and around the edge, always in the same spots.
  const trunk = rod(0.14, 0.18, 0.8, 8), leaf = new T.ConeGeometry(0.85, 1.7, 9), round = ball(0.85, 12), wood = mat(0x8a5a3a), greens = [mat(0x58b368), mat(0x3f9d63), mat(0x7cc66b)];
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2 + 0.09;
    const d = i % 2 ? 22.6 + Math.sin(i * 7.3) * 0.9 : 10.5 + Math.sin(i * 3.1) * 1.4;
    const x = Math.cos(a) * d, z = Math.sin(a) * d;
    if (homes.some((h) => Math.hypot(h.at.x - x, h.at.z - z) < 3.4 || Math.abs(Math.atan2(z, x) - Math.atan2(h.at.z, h.at.x)) < 0.17 && d < RING)) continue;
    const k = 0.8 + (Math.sin(i * 12.9) + 1) * 0.25;
    const t = new T.Group(); t.add(mesh(trunk, wood, 0, 0.4, 0), mesh(i % 3 ? round : leaf, greens[i % 3]!, 0, 1.55, 0)); t.position.set(x, 0, z); t.scale.setScalar(k); scene.add(t);
  }
  const clouds = [[-14, 13, -20], [12, 15, -26], [24, 12, -8]].map(([x, y, z]) => { const g = new T.Group(); const m = mat(0xffffff, { fog: false }); g.add(mesh(ball(1.5, 12), m, 0, 0, 0, false), mesh(ball(1.1, 12), m, 1.5, -0.2, 0, false), mesh(ball(1.2, 12), m, -1.5, -0.2, 0.2, false)); g.position.set(x!, y!, z!); scene.add(g); return g; });

  const me = person(); me.dress(look); me.g.position.set(0, 0, 2.5); scene.add(me.g);
  const pal = lumi(); pal.g.position.set(1.6, 0, 3.2); scene.add(pal.g);

  const keys = new Set<string>();
  let target: T.Vector3 | null = null;
  let near: number | null = null;
  // Weak devices: first drop shadows and sharpness, then the frame rate, so the page stays usable.
  let slow = 0, quality = 2, skip = 0;
  let heading = 0, stride = 0, lastStep = 0, frame = 0, last = performance.now(), alive = true, shown = true;
  const cen = new T.Vector3(0, 0, 2.5), v = new T.Vector3(), ray = new T.Raycaster(), ptr = new T.Vector2();
  const aim = (i: number) => { target = homes[i]!.door.clone(); };

  const size = () => { const w = canvas.clientWidth, h = canvas.clientHeight; if (!w || !h) return; r.setPixelRatio(quality === 2 ? Math.min(window.devicePixelRatio, 1.75) : quality === 1 ? 1 : 0.6); r.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 56 : 42; cam.updateProjectionMatrix(); };
  const ro = new ResizeObserver(size); ro.observe(canvas); size();
  let down: { x: number; y: number } | null = null;
  const pd = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY }; };
  const pu = (e: PointerEvent) => {
    // A drag is someone scrolling the page, not walking.
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 10) return;
    const b = canvas.getBoundingClientRect();
    ptr.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
    ray.setFromCamera(ptr, cam);
    const hit = ray.intersectObjects([ground, ...homes.map((h) => h.g)], true)[0];
    if (!hit) return;
    const place = hit.object.userData.place as number | undefined;
    if (place !== undefined) aim(place); else target = new T.Vector3(hit.point.x, 0, hit.point.z);
  };
  canvas.addEventListener("pointerdown", pd);
  canvas.addEventListener("pointerup", pu);
  const io = new IntersectionObserver(([e]) => { shown = e?.isIntersecting ?? true; if (shown) wake(); }); io.observe(canvas);
  const vis = () => { if (!document.hidden) wake(); };
  document.addEventListener("visibilitychange", vis);

  const spin = (from: number, to: number, k: number) => { const d = ((to - from + Math.PI * 3) % (Math.PI * 2)) - Math.PI; return from + d * k; };
  function tick(now: number) {
    frame = 0;
    if (!alive || !shown || document.hidden) return;
    if (quality === 0 && now - skip < 90) { frame = requestAnimationFrame(tick); return; }
    skip = now;
    const gapMs = now - last;
    const dt = Math.min(quality === 0 ? 0.12 : 0.05, (now - last) / 1000); last = now;
    const t = now / 1000;
    const p = me.g.position;
    v.set((keys.has("right") ? 1 : 0) - (keys.has("left") ? 1 : 0), 0, (keys.has("down") ? 1 : 0) - (keys.has("up") ? 1 : 0));
    if (v.lengthSq()) target = null;
    else if (target) { v.subVectors(target, p).setY(0); if (v.length() < 0.25) { target = null; v.set(0, 0, 0); } }
    const moving = v.lengthSq() > 0;
    if (moving) {
      v.normalize(); heading = spin(heading, Math.atan2(v.x, v.z), 1 - Math.exp(-12 * dt));
      p.addScaledVector(v, 7.5 * dt);
      for (const h of homes) { const dx = p.x - h.at.x, dz = p.z - h.at.z, d = Math.hypot(dx, dz); if (d < 2.6) { p.x = h.at.x + (dx / (d || 1)) * 2.6; p.z = h.at.z + (dz / (d || 1)) * 2.6; if (target) target = null; } }
      const d = Math.hypot(p.x, p.z); if (d > EDGE) { p.x *= EDGE / d; p.z *= EDGE / d; target = null; }
      stride += dt * 11;
      if (now - lastStep > 330) { lastStep = now; on.step(); }
    }
    const swing = moving ? Math.sin(stride) * 0.75 : 0;
    me.legL.rotation.x = swing; me.legR.rotation.x = -swing; me.armL.rotation.x = -swing * 0.8; me.armR.rotation.x = swing * 0.8;
    p.y = moving ? Math.abs(Math.sin(stride)) * 0.1 : 0; me.g.rotation.y = heading;
    if (!calm && !moving) me.head.rotation.z = Math.sin(t * 1.3) * 0.04;

    // Lumi trots after you, then faces you.
    const l = pal.g.position; const gap = Math.hypot(p.x - l.x, p.z - l.z);
    if (gap > 2.1) { const k = Math.min(1, dt * (gap > 6 ? 5 : 3.2)); l.x += (p.x - l.x) * k * 0.9; l.z += (p.z - l.z) * k * 0.9; }
    l.y = gap > 2.2 ? Math.abs(Math.sin(t * 10)) * 0.4 : calm ? 0 : Math.abs(Math.sin(t * 2.4)) * 0.08;
    pal.g.rotation.y = spin(pal.g.rotation.y, gap > 2.2 ? Math.atan2(p.x - l.x, p.z - l.z) : 0.25, 1 - Math.exp(-8 * dt));
    const blink = !calm && t % 4 > 3.86 ? 0.15 : 1.2; pal.eyes.forEach((e) => { e.scale.y = blink; });

    if (!calm) { homes.forEach((h, i) => { h.s.rotation.y = Math.sin(t * 0.8 + i) * 0.5; h.s.position.y = 5.1 + Math.sin(t * 1.5 + i) * 0.13; }); clouds.forEach((c, i) => { c.position.x += dt * 0.25; if (c.position.x > 34) c.position.x = -34 - i * 3; }); }
    let best: number | null = null, bd = 5.2;
    homes.forEach((h, i) => { const d = Math.hypot(p.x - h.at.x, p.z - h.at.z); if (d < bd) { bd = d; best = i; } });
    if (best !== near) { near = best; on.near(near); }

    cen.lerp(p, 1 - Math.exp(-4 * dt));
    const far = cam.aspect < 1 ? 1.12 : 1;
    cam.position.set(cen.x * 0.94, 11.2 * far, cen.z + 16.5 * far); cam.lookAt(cen.x, 2.9, cen.z - 2.4);
    sun.position.set(cen.x + 9, 19, cen.z + 9); sun.target.position.copy(cen);
    r.render(scene, cam);
    slow = quality > 0 && gapMs > 45 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 12 && quality > 0) { slow = 0; quality -= 1; r.shadowMap.enabled = false; sun.castShadow = false; size(); }
    const w = canvas.clientWidth, h2 = canvas.clientHeight;
    on.labels(homes.map((h) => { v.set(h.at.x, 6.3, h.at.z); const dist = v.distanceTo(cam.position); v.project(cam); return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h2, show: v.z < 1 && Math.abs(v.x) < 1.05 && v.y < 1 && v.y > -1 && dist < 38 }; }));
    frame = requestAnimationFrame(tick);
  }
  function wake() { if (!frame && alive) { last = performance.now(); frame = requestAnimationFrame(tick); } }
  wake();

  return {
    goTo: aim,
    key: (k, d) => { if (d) keys.add(k); else keys.delete(k); },
    dress: me.dress,
    visited: (s) => places.forEach((p, i) => { homes[i]!.glow.emissiveIntensity = s.has(p.slug) ? 1.3 : 0; }),
    dispose() {
      alive = false; cancelAnimationFrame(frame); ro.disconnect(); io.disconnect();
      document.removeEventListener("visibilitychange", vis); canvas.removeEventListener("pointerdown", pd); canvas.removeEventListener("pointerup", pu);
      scene.traverse((o) => { if (o instanceof T.Mesh) { o.geometry.dispose(); for (const m of [o.material].flat()) (m as T.Material).dispose(); } });
      r.dispose();
    },
  };
}
