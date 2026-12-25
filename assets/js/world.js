// orchard · the world: one night orchard of gold coins. Each coin is a wallet; each leaf is an hour it was paid; the newest leaf is gold.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const rng = s => () => (s = (s * 48271) % 2147483647) / 2147483647;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), lerp = (a, b, t) => a + (b - a) * t;
const ease = t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, eout = t => 1 - Math.pow(1 - t, 3);
function soft(col, a, p = 2.2){ const N = 256, c = document.createElement("canvas"); c.width = c.height = N; const x = c.getContext("2d"), g = x.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N / 2);
  for (let i = 0; i <= 24; i++) { const t = i / 24; g.addColorStop(t, `rgba(${col},${(a * Math.pow(1 - t, p)).toFixed(4)})`); } x.fillStyle = g; x.fillRect(0, 0, N, N); const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; return tx; }

// ---- growth: hours paid -> how grown the plant looks (0..1). 720 hours (30 days) is a full sapling.
export const STAGES = [["Coin", 0], ["Seed", 1], ["Sprout", 24], ["Sapling", 168], ["Tree", 720]];
export const stageOf = h => { let s = 0; STAGES.forEach(([, at], i) => { if (h >= at) s = i; }); return s; };
export const growthOf = h => h <= 0 ? 0 : clamp(Math.log(1 + h) / Math.log(1 + 720), .08, 1);
export const MAXLEAF = 15;

// ---- genome: 32 bytes of sha256(wallet) -> how this wallet's plant grows
export function traits(b){ b = b || new Uint8Array(32).fill(128); const f = i => b[i] / 255;
  return { curve: .025 + f(0) * .08, phase: f(1) * 6.28, twist: 1.35 + f(2) * 1.25, leaf: .36 + f(3) * .12, tilt: .78 + f(4) * .32, hue: .27 + f(5) * .08,
    light: .2 + f(6) * .1, height: .88 + f(7) * .26, round: f(8), seed: 1 + (b[9] << 8 | b[10]), spin: f(11) * 6.28, mark: b[12] % 8, gold: f(13) }; }

const LEAF = (() => { const s = new THREE.Shape(); s.moveTo(0, 0); s.bezierCurveTo(.5, .2, .46, .85, 0, 1.25); s.bezierCurveTo(-.46, .85, -.5, .2, 0, 0); const g = new THREE.ShapeGeometry(s, 20);
  const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i); P.setZ(i, Math.abs(x) * .38 + y * y * .1 - Math.sin(y / 1.25 * Math.PI) * .05); } g.computeVertexNormals(); return g; })();

function makeMats(){ return {
  gold: new THREE.MeshPhysicalMaterial({ color: 0xe0b060, metalness: 1, roughness: .32, clearcoat: .3 }),
  deep: new THREE.MeshPhysicalMaterial({ color: 0xa87a30, metalness: 1, roughness: .4 }),
  stem: new THREE.MeshPhysicalMaterial({ color: 0x3c5e35, roughness: .5, clearcoat: .3 }),
  goldLeaf: new THREE.MeshPhysicalMaterial({ color: 0xffd27a, emissive: 0xffa630, emissiveIntensity: .85, metalness: .9, roughness: .22, side: THREE.DoubleSide }),
  rim: new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
}; }
// one coin geometry for the whole orchard: turned face, raised rim, reeded edge
function coinGeos(){ const face = []; for (let k = 0; k <= 86; k++) face.push([.865 - k * .01, .125 + (k % 2) * .0018]);
  const prof = [[0, 0], [.97, 0], [1, .025], [1, .13], [.97, .155], [.9, .155], [.875, .125], ...face, [0, .125]].map(([x, y]) => new THREE.Vector2(x, y));
  const body = new THREE.LatheGeometry(prof, 96), det = [];
  for (const r of [.78, .8]) { const t = new THREE.TorusGeometry(r, .006, 6, 120); t.rotateX(Math.PI / 2); t.translate(0, .126, 0); det.push(t); }
  for (let i = 0; i < 140; i++) { const a = i / 140 * Math.PI * 2, b = new THREE.BoxGeometry(.008, .09, .012); b.rotateY(-a); b.translate(Math.cos(a) * 1.002, .078, Math.sin(a) * 1.002); det.push(b); }
  const ring = new THREE.TorusGeometry(1.01, .012, 6, 120); ring.rotateX(Math.PI / 2); ring.translate(0, .15, 0);
  return { body, det: mergeGeometries(det), ring }; }
// the mark struck into the face: a leaf and the wallet's short code, as a bump map
function markTex(code){ const N = 512, c = document.createElement("canvas"); c.width = c.height = N; const x = c.getContext("2d"); x.fillStyle = "#000"; x.fillRect(0, 0, N, N);
  x.fillStyle = "#fff"; x.strokeStyle = "#fff"; x.textAlign = "center"; x.textBaseline = "middle";
  x.font = "600 30px 'JB', monospace"; const txt = (code || "ORCHARD · MONEY DOES GROW ON TREES · ").toUpperCase(); const R = 196;
  for (let i = 0; i < txt.length; i++) { const a = -Math.PI / 2 + i / txt.length * Math.PI * 2; x.save(); x.translate(N / 2 + Math.cos(a) * R, N / 2 + Math.sin(a) * R); x.rotate(a + Math.PI / 2); x.fillText(txt[i], 0, 0); x.restore(); }
  x.lineWidth = 7; x.beginPath(); x.moveTo(N / 2, N / 2 + 96); x.bezierCurveTo(N / 2 + 92, N / 2 + 40, N / 2 + 84, N / 2 - 70, N / 2, N / 2 - 130); x.bezierCurveTo(N / 2 - 84, N / 2 - 70, N / 2 - 92, N / 2 + 40, N / 2, N / 2 + 96); x.stroke();
  x.lineWidth = 4; x.beginPath(); x.moveTo(N / 2, N / 2 + 120); x.lineTo(N / 2, N / 2 - 100); x.stroke();
  const t = new THREE.CanvasTexture(c); t.anisotropy = 4; return t; }

// a plant on a coin. grow(g) sets how far along it is (0 = bare coin, 1 = full)
class Plant { constructor(G, M, tr, opts){ this.tr = tr; this.g = 0; this.o = opts || {}; const r = rng(tr.seed);
    this.root = new THREE.Group(); this.root.rotation.y = tr.spin;
    this.coin = new THREE.Group(); this.coin.add(new THREE.Mesh(G.body, M.gold), new THREE.Mesh(G.det, M.deep)); this.rim = new THREE.Mesh(G.ring, M.rim.clone()); this.coin.add(this.rim);
    if (this.o.mark) { this.faceMat = new THREE.MeshPhysicalMaterial({ color: 0xe0b060, metalness: 1, roughness: .34, bumpMap: markTex(this.o.mark), bumpScale: 2.2, transparent: true, opacity: 1 });
      const f = new THREE.Mesh(new THREE.CircleGeometry(.86, 96), this.faceMat); f.rotation.x = -Math.PI / 2; f.position.y = .1272; this.coin.add(f); }
    this.root.add(this.coin);
    const pts = []; for (let i = 0; i <= 8; i++) { const t = i / 8; pts.push(new THREE.Vector3(Math.sin(t * 2.6 + tr.phase) * tr.curve * t, t, Math.cos(t * 2.1 + tr.phase) * tr.curve * .7 * t)); }
    this.cur = new THREE.CatmullRomCurve3(pts); const tube = new THREE.TubeGeometry(this.cur, 48, .036, 10, false), P = tube.attributes.position;
    for (let i = 0; i < P.count; i++) { const y = P.getY(i), c = this.cur.getPoint(clamp(y, 0, 1)), k = 1 - y * .55; P.setX(i, c.x + (P.getX(i) - c.x) * k); P.setZ(i, c.z + (P.getZ(i) - c.z) * k); } tube.computeVertexNormals();
    this.stem = new THREE.Mesh(tube, M.stem); this.stem.position.y = .12; this.root.add(this.stem);
    this.knot = new THREE.Mesh(new THREE.SphereGeometry(.05, 12, 8), M.stem); this.knot.position.y = .12; this.knot.scale.y = .5; this.root.add(this.knot);
    const green = new THREE.MeshPhysicalMaterial({ color: new THREE.Color().setHSL(tr.hue, .42, tr.light), roughness: .6, clearcoat: .1, side: THREE.DoubleSide });
    this.leaves = []; for (let i = 0; i < MAXLEAF; i++) { const L = new THREE.Mesh(LEAF, green); L.userData = { s: tr.leaf + r() * .09, tilt: tr.tilt + r() * .22, yaw: i * tr.twist + (i & 1) * Math.PI, ph: r() * 6.28 }; this.root.add(L); this.leaves.push(L); }
    this.gold = new THREE.Mesh(LEAF, M.goldLeaf); this.gold.name = "gold"; this.root.add(this.gold);
    this.grow(0); }
  height(){ return (this.o.h || 1.7) * this.tr.height * lerp(.3, 1, this.g); }
  place(L, t, s, yaw, tilt, faceCam){ const H = this.height(), c = this.cur.getPoint(t); L.position.set(c.x * H * .6, .12 + c.y * H, c.z * H * .6);
    const d = new THREE.Vector3(Math.cos(yaw) * Math.sin(tilt), Math.cos(tilt), Math.sin(yaw) * Math.sin(tilt)).normalize(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
    const n = new THREE.Vector3(0, 0, 1).applyQuaternion(q), up = faceCam || new THREE.Vector3(0, 1, 0), want = up.clone().sub(d.clone().multiplyScalar(up.dot(d)));
    if (want.lengthSq() > 1e-4) { want.normalize(); let a = Math.acos(clamp(n.dot(want), -1, 1)); if (new THREE.Vector3().crossVectors(n, want).dot(d) < 0) a = -a; q.premultiply(new THREE.Quaternion().setFromAxisAngle(d, a)); }
    L.quaternion.copy(q); L.scale.setScalar(Math.max(1e-4, s)); }
  grow(g, time){ this.g = clamp(g, 0, 1); const on = this.g > 0, H = this.height(); this.stem.visible = this.knot.visible = this.gold.visible = on; this.stem.scale.set(1, H, 1);
    const nL = on ? 2 + this.g * (MAXLEAF - 2) : 0, sway = time ? Math.sin(time * .9 + this.tr.phase) * .04 : 0;
    this.leaves.forEach((L, i) => { const u = L.userData, k = clamp(nL - i, 0, 1), t = .2 + .68 * (i / Math.max(1, nL)); L.visible = k > 0;
      if (k > 0) this.place(L, Math.min(t, .9), u.s * eout(k) * lerp(.75, 1, this.g), u.yaw + sway + (time ? Math.sin(time * 1.3 + u.ph) * .03 : 0), u.tilt); });
    if (on) { const back = this.root.rotation.y; this.place(this.gold, 1, (this.tr.leaf + .1) * lerp(.7, 1, this.g) * (this.o.goldK || 1), Math.PI / 2 - back + .6 + sway, .45, new THREE.Vector3(Math.sin(-back) * .0, .35, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), -back).normalize()); } }
  goldPos(){ return this.gold.localToWorld(new THREE.Vector3(0, .6, 0)); } }

// ---- the world
export class World {
  constructor(canvas, o){ this.o = o || {}; this.cv = canvas; const low = this.low = !!this.o.low; const dpr = Math.min(window.devicePixelRatio || 1, low ? 1 : 1.75);
    const R = this.R = new THREE.WebGLRenderer({ canvas, antialias: !low, alpha: false, powerPreference: "high-performance", preserveDrawingBuffer: !!this.o.keep }); R.setPixelRatio(dpr);
    R.toneMapping = THREE.ACESFilmicToneMapping; R.outputColorSpace = THREE.SRGBColorSpace;
    const S = this.S = new THREE.Scene(); S.background = new THREE.Color(0x070504); S.fog = new THREE.Fog(0x070504, 7, 26);
    { const E = new THREE.Scene(); E.background = new THREE.Color(0x030202); const pan = (col, i, pos, sz) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(...sz), new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(i), side: THREE.DoubleSide })); m.position.set(...pos); m.lookAt(0, 0, 0); E.add(m); };
      pan(0xffd8a0, 3.5, [0, 4, -5], [9, .5]); pan(0xffb060, 2.2, [-6, 2, 2], [.6, 6]); pan(0xfff0dc, 1.6, [6, 3, -1], [.5, 5]); pan(0x2a1a0a, 1, [0, -4, 0], [10, 10]); pan(0x6a4420, 1, [0, 8, 0], [6, 6]);
      S.environment = new THREE.PMREMGenerator(R).fromScene(E, .03).texture; }
    this.cam = new THREE.PerspectiveCamera(30, 1, .1, 120);
    const key = new THREE.SpotLight(0xffd8a8, 22, 20, .5, .8, 2); key.position.set(1.5, 7, 3); key.target.position.set(0, .6, 0); S.add(key, key.target);
    const rim = new THREE.DirectionalLight(0xffe2c0, .8); rim.position.set(-3, 3, -5); S.add(rim, new THREE.AmbientLight(0xffffff, .05), new THREE.HemisphereLight(0xffd9a8, 0x1a0e04, .55));
    this.front = new THREE.PointLight(0xffc070, 3, 6, 2); this.front.position.set(0, 1.4, 1.6); S.add(this.front);
    this.M = makeMats(); this.G = coinGeos();
    // the orchard: rows of coins around the hero, each with its own plant
    this.rows = []; const r = rng(77), spots = []; for (const [z, n, gap] of [[-4.2, 7, 3.2], [-7.6, 9, 3.3], [-11.2, 11, 3.4], [-15, 13, 3.6]]) for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * gap + (r() - .5) * .6; if (Math.abs(x) < 1.6 && z > -5) continue; spots.push([x, z + (r() - .5) * .8]); }
    if (low) spots.length = Math.min(spots.length, 16);
    spots.forEach(([x, z], i) => { const b = new Uint8Array(32); for (let k = 0; k < 32; k++) b[k] = (r() * 256) | 0; const p = new Plant(this.G, this.M, traits(b), { h: 1.5 }); p.root.position.set(x, 0, z); p.root.scale.setScalar(.82);
      p.base = Math.pow(r(), 1.4); p.grow(p.base); S.add(p.root); this.rows.push(p); });
    // the hero: the coin you're looking at (a wallet's plant once one is planted)
    this.hero = null; this.setPlant(traits(null), "ORCHARD · MONEY DOES GROW ON TREES · ");
    // light under the hero, glow at the gold leaf, gold dust
    const add = (tex, pos, sc, rot) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); m.position.set(...pos); m.scale.set(...sc); if (rot) m.rotation.x = rot; S.add(m); return m; };
    this.pool = add(soft("255,160,70", .55), [0, .003, 0], [4.2, 4.2, 1], -Math.PI / 2);
    this.pools = this.rows.map(p => add(soft("255,160,70", .2), [p.root.position.x, .003, p.root.position.z], [2.6, 2.6, 1], -Math.PI / 2));
    this.halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft("255,190,90", .5), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); this.halo.scale.setScalar(1.4); S.add(this.halo);
    const dust = this.dust = []; { const tex = soft("255,205,120", 1); for (let i = 0; i < (low ? 18 : 44); i++) { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); s.userData = { t: r(), x: (r() - .5), z: (r() - .5) * .5, s: .02 + r() * .035, v: .05 + r() * .06 }; S.add(s); dust.push(s); } }
    { const P = []; for (let i = 0; i < 400; i++) P.push((r() - .5) * 70, 2 + r() * 22, -16 - r() * 24); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); S.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0xffe6c8, size: .06, transparent: true, opacity: .35, fog: false }))); }
    // the hour, drawn: fees falling in, lines out to the holders, gold travelling down them
    { const N = 60, g = new THREE.BufferGeometry(), P = new Float32Array(N * 3); g.setAttribute("position", new THREE.BufferAttribute(P, 3)); this.fees = new THREE.Points(g, new THREE.PointsMaterial({ map: soft("255,255,255", 1), size: .09, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: 0xdfe8ff, opacity: 0 }));
      this.fees.userData.seed = Array.from({ length: N }, () => [r() - .5, r() - .5, r()]); S.add(this.fees); }
    this.near = this.rows.slice().sort((a, b) => a.root.position.length() - b.root.position.length()).slice(0, 7);
    this.arcs = this.near.map(p => { const a = new THREE.Vector3(0, .2, 0), b = p.root.position.clone().setY(.2), m = a.clone().lerp(b, .5).setY(1.4 + b.length() * .12), c = new THREE.QuadraticBezierCurve3(a, m, b);
      const line = new THREE.Mesh(new THREE.TubeGeometry(c, 40, .008, 4, false), new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false })); S.add(line);
      const spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: soft("255,210,120", 1), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 })); spark.scale.setScalar(.22); S.add(spark); return { c, line, spark, p }; });
    // composer
    this.C = new EffectComposer(R); this.C.addPass(new RenderPass(S, this.cam)); if (!low) { this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .6, .6, .8); this.C.addPass(this.bloom); } this.C.addPass(new OutputPass());
    // camera states, one per section
    this.states = {
      intro: { cam: [0, 1.3, 4.4], look: [0, .45, 0], shift: 0, rows: 0, g: 0 },
      hero: { cam: [0, 2.6, 8.4], look: [0, 1.0, 0], shift: .21, rows: 1 },
      hour: { cam: [.6, 2.2, 6.6], look: [0, .9, 0], shift: -.2, rows: 1 },
      tree: { cam: [0, 2.3, 7.2], look: [0, 1.0, 0], shift: .2, rows: .6 },
      growth: { cam: [-.4, 2.2, 7], look: [0, 1.0, 0], shift: -.2, rows: .6 },
      wide: { cam: [0, 7.5, 15.5], look: [0, 0, -4], shift: 0, rows: 1 },
      close: { cam: [0, 2.6, 10.5], look: [0, -.35, 0], shift: 0, rows: 1 },
    };
    this.cur = { cam: new THREE.Vector3(...this.states.hero.cam), look: new THREE.Vector3(...this.states.hero.look), shift: .21, rows: 1 };
    this.target = "hero"; this.hour = { step: -1, t: 0 }; this.baseG = .62; this.heroG = .62; this.gNow = .62; this.introT = null; this.t0 = performance.now(); this.last = this.t0;
    this.resize(); addEventListener("resize", () => this.resize()); }
  setPlant(tr, mark){ if (this.hero) { this.S.remove(this.hero.root); }
    this.hero = new Plant(this.G, this.M, tr, { h: 1.7, mark, goldK: .85 }); this.hero.root.rotation.y = .5; this.hero.grow(this.gNow || 0); this.S.add(this.hero.root); return this.hero; }
  resize(){ const w = innerWidth, h = innerHeight; this.R.setSize(w, h, false); this.C.setSize(w, h); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); this.w = w; this.h = h;
    if (this.bloom) this.bloom.resolution.set(w / 2, h / 2); }
  go(name){ if (this.states[name]) this.target = name; }
  intro(t){ this.introT = t; }   // 0..1 while the intro plays, null after
  frame(now){ now = now || performance.now(); const dt = Math.min(.05, (now - this.last) / 1000); this.last = now; const time = (now - this.t0) / 1000;
    let st = this.states[this.target], k = 1 - Math.pow(.025, dt);
    if (this.introT != null) { const t = this.introT, a = this.states.intro, b = this.states.hero, m = ease(clamp((t - .62) / .38, 0, 1));
      st = { cam: a.cam.map((v, i) => lerp(v, b.cam[i], m)), look: a.look.map((v, i) => lerp(v, b.look[i], m)), shift: lerp(0, b.shift * (this.w > 820 ? 1 : 0), m), rows: m }; k = 1; }
    const shift = this.w > 820 ? st.shift : 0;
    this.cur.cam.lerp(new THREE.Vector3(...st.cam), k); this.cur.look.lerp(new THREE.Vector3(...st.look), k); this.cur.shift = lerp(this.cur.shift, shift, k); this.cur.rows = lerp(this.cur.rows, st.rows, k);
    const mob = this.w <= 820; this.cam.position.copy(this.cur.cam).multiplyScalar(mob ? 1.55 : 1); this.cam.lookAt(this.cur.look);
    this.cam.setViewOffset(this.w, this.h, -this.cur.shift * this.w, mob ? this.h * .24 : 0, this.w, this.h);
    // the hero: coin falls, lands, the sprout grows, the gold leaf lights
    const H = this.hero; let g = this.heroG, fall = 0, glow = 1;
    if (this.introT != null) { const t = this.introT; fall = 1 - eout(clamp((t - .08) / .16, 0, 1)); g = this.heroG * ease(clamp((t - .32) / .3, 0, 1)); glow = clamp((t - .6) / .08, 0, 1);
      H.root.position.y = fall * 3.2; H.root.rotation.z = fall * .6; H.root.rotation.y = .5 + fall * 6; this.pool.material.opacity = clamp((t - .24) / .1, 0, 1); }
    else { H.root.position.y = 0; H.root.rotation.z = 0; this.pool.material.opacity = 1; }
    this.gNow = lerp(this.gNow, g, this.introT != null ? 1 : 1 - Math.pow(.05, dt)); H.grow(this.gNow, time);
    H.gold.material.emissiveIntensity = .85 * glow; H.gold.visible = H.gold.visible && glow > .02;
    this.rows.forEach((p, i) => { p.root.visible = this.cur.rows > .02; p.grow(p.base, time + i); }); this.pools.forEach(m => m.material.opacity = this.cur.rows);
    this.S.updateMatrixWorld(); const gp = H.goldPos(); this.halo.position.copy(gp); this.halo.material.opacity = glow * (this.gNow > .02 ? 1 : 0);
    this.dust.forEach(s => { const u = s.userData; u.t = (u.t + dt * u.v) % 1; s.position.set(gp.x + u.x * (.3 + u.t * 1.6), gp.y + .1 + u.t * 2.2, gp.z + u.z); s.scale.setScalar(u.s); s.material.opacity = glow * (1 - u.t) * .8; });
    this.drawHour(dt, time);
    this.C.render(); }
  // the six minutes of a harvest, step = 0..5 and t = 0..1 within it
  setHour(step, t){ this.hour.step = step; this.hour.t = t; }
  drawHour(dt, time){ const { step, t } = this.hour, on = this.target === "hour" ? 1 : 0, P = this.fees.geometry.attributes.position, sd = this.fees.userData.seed;
    const fall = on && step === 0 ? 1 : on && step === 3 ? 1 : 0; this.fees.material.opacity = lerp(this.fees.material.opacity, fall * .9, .1);
    this.fees.material.color.lerp(new THREE.Color(step === 3 ? 0xffc668 : 0xdfe8ff), .08);
    for (let i = 0; i < sd.length; i++) { const [x, z, o] = sd[i], u = (o + time * .35) % 1, y = step === 3 ? .2 + u * 1.6 : 3.2 - u * 3.1, rr = step === 3 ? .2 + u * .8 : (1 - u) * 1.2 + .1;
      P.setXYZ(i, x * rr * 2, y, z * rr * 2); } P.needsUpdate = true;
    this.near.forEach((p, i) => { const want = on && (step === 1 || step === 5) ? .5 + .5 * Math.sin(time * 4 - i * .7) : on && step >= 2 ? .25 : 0; p.rim.material.opacity = lerp(p.rim.material.opacity, want, .1); });
    this.hero.rim.material.opacity = lerp(this.hero.rim.material.opacity, on && step >= 0 ? .55 : 0, .1);
    this.arcs.forEach((a, i) => { const want = on && step >= 2 && step <= 4 ? .55 : 0; a.line.material.opacity = lerp(a.line.material.opacity, want, .08);
      const go = on && step === 4, u = (time * .45 + i * .13) % 1; a.spark.material.opacity = lerp(a.spark.material.opacity, go ? 1 - u * .3 : 0, .15); a.spark.position.copy(a.c.getPoint(u)); });
    this.heroG = this.target === "hour" && step === 5 ? Math.min(1, this.baseG + .08 * eout(t)) : this.baseG; }
  setGrowth(g){ this.baseG = clamp(g, 0, 1); this.heroG = this.baseG; }
  snapshot(){ this.C.render(); return this.cv.toDataURL("image/png"); } }
