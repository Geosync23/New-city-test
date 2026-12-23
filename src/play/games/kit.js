// Props and helpers shared by the hands-on games: rounded boxes, food, parcels, dragging, framing.
import * as THREE from 'three';
import { clamp, damp, mulberry, spring } from '../util.js';
const mats = new Map(), geos = new Map();
export const mat = (c, o = {}) => { const k = c + JSON.stringify(o); if (!mats.has(k)) mats.set(k, new THREE.MeshStandardMaterial({ color: c, roughness: 0.75, metalness: 0, ...o })); return mats.get(k); };
/** box with soft edges; three segments per edge are enough at this size */
export function rbox(w, h, d, r = 0.02) {
  const k = [w, h, d, r].map(v => v.toFixed(3)).join(); if (geos.has(k)) return geos.get(k); r = Math.min(r, w / 2, h / 2, d / 2); const g = new THREE.BoxGeometry(w, h, d, 5, 5, 5), p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(), c = new THREE.Vector3(), half = [w / 2, h / 2, d / 2], S = [-1, -0.45, -0.001, 0.001, 0.45, 1]; void S;
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const [a, e] of [['x', half[0]], ['y', half[1]], ['z', half[2]]]) { const t = Math.round((v[a] / e + 1) * 2.5); v[a] = [-e, -e + r * 0.42, -e + r, e - r, e - r * 0.42, e][t]; } c.set(clamp(v.x, -half[0] + r, half[0] - r), clamp(v.y, -half[1] + r, half[1] - r), clamp(v.z, -half[2] + r, half[2] - r)); const q = v.clone().sub(c), l = q.length(); if (l > 1e-6) { q.divideScalar(l); p.setXYZ(i, c.x + q.x * r, c.y + q.y * r, c.z + q.z * r); n.setXYZ(i, q.x, q.y, q.z); } }
  g.userData.shared = true; geos.set(k, g); return g;
}
export const mesh = (g, m, x = 0, y = 0, z = 0, par) => { const o = new THREE.Mesh(g, typeof m === 'object' ? m : mat(m)); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; par?.add(o); return o; };
export const box = (w, h, d, c, x, y, z, par, r = 0.015) => mesh(rbox(w, h, d, r), c, x, y, z, par);
export const cyl = (r0, r1, h, c, x, y, z, par, n = 20) => { const k = 'c' + [r0, r1, h, n].join(); if (!geos.has(k)) geos.set(k, new THREE.CylinderGeometry(r0, r1, h, n)); return mesh(geos.get(k), c, x, y, z, par); };
export const ball = (r, c, x, y, z, par, sy = 1) => { const k = 's' + r; if (!geos.has(k)) geos.set(k, new THREE.SphereGeometry(r, 20, 14)); const m = mesh(geos.get(k), c, x, y, z, par); m.scale.y = sy; return m; };
export const group = (par, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); par?.add(g); return g; };
export function label(text, { w = 256, h = 128, bg = '#f8f3e6', fg = '#1d1b19', font = '700 44px "Barlow Condensed","Roboto Condensed","Arial Narrow",sans-serif', draw } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); } x.fillStyle = fg; x.font = font; x.textAlign = 'center'; x.textBaseline = 'middle'; const L = String(text).split('\n'), s = parseInt(font.match(/(\d+)px/)[1]) * 1.05; L.forEach((l, i) => x.fillText(l, w / 2, h / 2 + (i - (L.length - 1) / 2) * s, w - 14)); draw?.(x, w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export const plane = (w, h, tex, x, y, z, par, o = {}) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, transparent: !!o.alpha, ...o.mat })); m.position.set(x, y, z); par?.add(m); return m; };
/** groceries, about life size, standing on y=0 */
export function food(id) {
  const g = group(), c = (r0, r1, h, col, y, n) => cyl(r0, r1, h, col, 0, y, 0, g, n);
  switch (id) {
    case 'bread': { const b = ball(0.1, 0xc98544, 0, 0.065, 0, g, 0.68); b.scale.set(1.45, 0.72, 0.85); for (const x of [-0.06, 0, 0.06]) { const s = box(0.012, 0.01, 0.11, 0xe9c48c, x, 0.133, 0, g, 0.004); s.rotation.y = 0.5; } break; }
    case 'milk': box(0.09, 0.19, 0.09, 0xf7f7f2, 0, 0.095, 0, g, 0.008); box(0.092, 0.06, 0.092, 0x3f86c6, 0, 0.09, 0, g, 0.008); { const r = box(0.09, 0.03, 0.02, 0xf7f7f2, 0, 0.215, 0, g, 0.006); r.scale.y = 1.4; } cyl(0.016, 0.016, 0.02, 0xd8432f, 0, 0.2, 0.03, g); break;
    case 'eggs': box(0.25, 0.05, 0.12, 0xb9b0a2, 0, 0.025, 0, g, 0.015); for (let i = 0; i < 8; i++) ball(0.023, i % 3 ? 0xe8c29a : 0xf3e3cb, -0.087 + (i % 4) * 0.058, 0.06, i < 4 ? -0.028 : 0.028, g, 1.25); break;
    case 'tomato': for (const [x, z, r] of [[-0.05, 0, 0.045], [0.05, 0.02, 0.05], [0, -0.06, 0.042]]) { ball(r, 0xd93a24, x, r * 0.9, z, g, 0.88); const s = cyl(0.002, 0.022, 0.008, 0x3f7d34, x, r * 1.76, z, g, 5); void s; } break;
    case 'pasta': box(0.12, 0.2, 0.05, 0x2c5da8, 0, 0.1, 0, g, 0.012); box(0.08, 0.09, 0.053, 0xf0c65a, 0, 0.085, 0, g, 0.01); break;
    case 'cheese': { const m = cyl(0.11, 0.11, 0.07, 0xf2b93b, 0, 0.035, 0, g, 3); m.scale.z = 0.8; cyl(0.112, 0.112, 0.055, 0xd8882a, 0, 0.034, 0.004, g, 3).scale.z = 0.8; break; }
    case 'fish': { const b = ball(0.07, 0x7fa3b4, 0, 0.045, 0, g, 0.55); b.scale.set(2, 0.62, 0.7); const t = cyl(0.001, 0.05, 0.07, 0x5d8293, 0.15, 0.045, 0, g, 4); t.rotation.z = Math.PI / 2; t.scale.z = 0.3; ball(0.009, 0x111111, -0.095, 0.06, 0.036, g); break; }
    case 'apples': for (const [x, z] of [[-0.05, 0], [0.045, 0.02], [0, -0.06]]) { ball(0.042, x > 0 ? 0xb9d04a : 0xc9342c, x, 0.04, z, g, 0.92); cyl(0.003, 0.003, 0.02, 0x5b3a1e, x, 0.084, z, g, 5); } break;
    case 'onion': for (const [x, z] of [[-0.045, 0], [0.045, 0.01]]) { ball(0.045, 0xc98a4c, x, 0.043, z, g, 0.95); cyl(0.002, 0.012, 0.03, 0xd9b27c, x, 0.095, z, g, 6); } break;
    case 'greens': for (let i = 0; i < 9; i++) { const a = i * 0.7, b = ball(0.05, i % 2 ? 0x4f9a3a : 0x6cb648, Math.cos(a) * 0.045, 0.055 + (i % 3) * 0.018, Math.sin(a) * 0.045, g, 0.8); b.scale.x = 0.7; b.rotation.y = a; } break;
    case 'coffee': box(0.1, 0.19, 0.065, 0x4a2a1a, 0, 0.095, 0, g, 0.014); box(0.07, 0.07, 0.068, 0xf0d9a8, 0, 0.09, 0, g, 0.01); break;
    case 'cake': cyl(0.11, 0.11, 0.07, 0xf1d36b, 0, 0.05, 0, g, 28); cyl(0.113, 0.113, 0.025, 0xfff7e4, 0, 0.092, 0, g, 28); cyl(0.14, 0.14, 0.012, 0xffffff, 0, 0.008, 0, g, 28); for (let i = 0; i < 6; i++) ball(0.012, 0xf6c92f, Math.cos(i * 1.047) * 0.08, 0.11, Math.sin(i * 1.047) * 0.08, g); break;
    case 'soap': box(0.09, 0.05, 0.06, 0x7cc3b2, 0, 0.025, 0, g, 0.018); break;
    case 'flowers': cyl(0.045, 0.02, 0.2, 0xe9dcc0, 0, 0.1, 0, g, 9); for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.02 + (i % 3) * 0.02; ball(0.028, [0xe8556a, 0xf4c63d, 0xf7f0e8, 0xd97fc0][i % 4], Math.cos(a) * r, 0.23 + (i % 2) * 0.03, Math.sin(a) * r, g, 0.75); } break;
    default: box(0.14, 0.14, 0.14, 0xc99a63, 0, 0.07, 0, g); }
  void c; return g;
}
const PSZ = [[0.34, 0.24, 0.28], [0.5, 0.34, 0.38], [0.62, 0.52, 0.5], [0.95, 0.62, 0.6]]; export const parcelSize = s => PSZ[clamp(s | 0, 0, 3)];
/** a cardboard parcel standing on y=0 with tape, address label and handling marks */
export function parcel({ size = 1, fragile = false, weight = 1, text = '', seed = 1, tone } = {}, dim) {
  const [w, h, d] = dim || parcelSize(size), g = group(), r = mulberry(seed * 7919 + 13), col = tone ?? [0xc8965c, 0xbd8850, 0xd3a56c, 0xb98a5a][Math.floor(r() * 4)]; box(w, h, d, col, 0, h / 2, 0, g, 0.012); const tape = [0xe6cf9b, 0xd8b98a, 0x9c6b3b][Math.floor(r() * 3)]; box(0.06, h + 0.004, d + 0.004, tape, 0, h / 2, 0, g, 0.012); if (text) { const p = plane(Math.min(0.24, w * 0.5), Math.min(0.12, h * 0.45), label(text, { font: '700 40px "Barlow Condensed","Arial Narrow",sans-serif' }), w * 0.22, h * 0.6, d / 2 + 0.004, g); p.castShadow = false; }
  if (fragile) { const t = label('', { w: 128, h: 128, bg: '#d8402b', draw(x) { x.strokeStyle = x.fillStyle = '#fff'; x.lineWidth = 9; x.lineJoin = 'round'; x.beginPath(); x.moveTo(42, 22); x.lineTo(86, 22); x.lineTo(80, 62); x.quadraticCurveTo(64, 82, 48, 62); x.closePath(); x.stroke(); x.beginPath(); x.moveTo(64, 74); x.lineTo(64, 104); x.moveTo(44, 106); x.lineTo(84, 106); x.moveTo(66, 24); x.lineTo(58, 42); x.lineTo(68, 50); x.stroke(); } }); plane(0.13, 0.13, t, -w * 0.28, h * 0.5, d / 2 + 0.005, g); }
  if (weight > 12) { const t = label(Math.round(weight) + ' kg', { w: 128, h: 64, bg: '#1d1b19', fg: '#ffd23d', font: '800 40px "Barlow Condensed","Arial Narrow",sans-serif' }); plane(0.17, 0.085, t, -w * 0.27, h * (fragile ? 0.85 : 0.75), d / 2 + 0.005, g); } g.userData = { w, h, d }; return g;
}
/** places the camera so that a w x h window around c fits on any screen. dir = from target towards camera */
export function fit(o, c, dir, w, h, fov = 32, aspect = 1, shift = 0, maxD = 99) {
  const l = Math.hypot(dir[0], dir[1], dir[2]), t = Math.tan(fov * Math.PI / 360), D = Math.max(h / 2 / t, w / 2 / t / aspect); o.look.set(c[0] ?? c.x, (c[1] ?? c.y) - shift * h, c[2] ?? c.z); const G = globalThis.G, ex = dir[0] / l * D, ey = dir[1] / l * D, ez = dir[2] / l * D; let k = 1;
  // a wall in the way: come closer and open the lens, the picture stays the same
  if (G?.space) { k = Math.max(0.24, G.space.ray(o.look.x, o.look.y + 0.05, o.look.z, o.look.x + ex, o.look.y + ey, o.look.z + ez, 0.1)); if (k < 1) k = Math.max(0.24, k - 0.12 / D); const rm = G.map.roomById?.(G.player.room), top = rm ? (rm.y1 ?? 99) - 0.3 : 1e9; if (ey > 0 && o.look.y + ey * k > top) k = Math.max(0.24, (top - o.look.y) / ey); k = Math.min(k, maxD / D); } o.k = o.k == null ? k : damp(o.k, k, 6, 0.016); k = o.k;
  o.eye.set(o.look.x + ex * k, o.look.y + ey * k, o.look.z + ez * k); o.fov = Math.min(88, 2 * Math.atan(t / k) * 180 / Math.PI);
}
const ray = new THREE.Raycaster(), nd = new THREE.Vector2();
export const cast = (G, x, y) => { nd.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); ray.setFromCamera(nd, G.camera); return ray; };
export const onPlane = (G, x, y, n, p, out = new THREE.Vector3()) => cast(G, x, y).ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(n, p), out);
export const hitObj = (G, x, y, list) => { const h = cast(G, x, y).intersectObjects(list, true)[0]; if (!h) return null; let o = h.object; while (o && !list.includes(o)) o = o.parent; return { obj: o, point: h.point }; };
export const toScreen = (G, v) => { const p = new THREE.Vector3().copy(v).project(G.camera); return [(p.x * 0.5 + 0.5) * innerWidth, (0.5 - p.y * 0.5) * innerHeight]; };
/** squashy scale spring for juice: s.kick(), s.update(dt, obj) */
export const squash = (base = 1) => { const s = { x: 1, v: 0 }; return { kick(k = 5) { s.v += k; }, update(dt, o) { spring(s, 1, 24, 0.32, dt); const y = clamp(s.x, 0.5, 1.6); o.scale.set(base / Math.sqrt(y), base * y, base / Math.sqrt(y)); } }; };
/** tiny tween list */
export function tweens() { const L = []; return { add: (T, f, o = {}) => new Promise(r => L.push({ t: -(o.delay || 0), T, f, r, e: o.ease || (k => k * k * (3 - 2 * k)) })), update(dt) { for (let i = L.length - 1; i >= 0; i--) { const t = L[i]; t.t += dt; if (t.t < 0) continue; const k = Math.min(1, t.t / t.T); t.f(t.e(k), k); if (k >= 1) { L.splice(i, 1); t.r(); } } }, get n() { return L.length; } }; }
export const back = k => 1 + 2.7 * (k - 1) ** 3 + 1.7 * (k - 1) ** 2;
/** the one key light all games share (always in the scene, so no shader has to be rebuilt) */
export function light(ctx, p, i = 3, d = 5) { const L = ctx.G.keyLight; if (!L) return; L.position.copy(p); L.userData.want = i; L.distance = d; ctx.defer(() => { L.userData.want = 0; }); }
/** a frame placed at a spot: x right, y up, z towards the player who faces -z */
export function stage(ctx, at) { const g = group(); g.position.set(at.x, at.y, at.z); g.rotation.y = at.rot ?? at.yaw ?? 0; ctx.add(g); g.updateMatrixWorld(true); const q = g.quaternion; light(ctx, new THREE.Vector3(-0.5, 2.1, 0.7).applyMatrix4(g.matrixWorld)); return { g, w: (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(g.matrixWorld), dir: (x, y, z) => new THREE.Vector3(x, y, z).applyQuaternion(q) }; }
export { THREE, clamp, damp, spring };

/** which side of a stage has more room for the camera: 1 or -1 */
export function side(G, S, at, dir, D) { let b = 1, bk = -1; for (const s of [1, -1]) { const a = S.w(...at), d = S.dir(dir[0] * s, dir[1], dir[2]).normalize(), k = G.space.ray(a.x, a.y, a.z, a.x + d.x * D, a.y + d.y * D, a.z + d.z * D, 0.15); if (k > bk + 0.02) { bk = k; b = s; } } return b; }

/** gestures for hint(): plain descriptions of what a finger would do */
export const H = { tap: (x, y) => ({ gesture: 'tap', from: [x, y], to: [x, y], ms: 40 }), drag: (a, b, ms = 400) => ({ gesture: 'drag', from: a, to: b, ms }), swipe: (a, b, ms = 130) => ({ gesture: 'swipe', from: a, to: b, ms }), hold: (x, y, ms) => ({ gesture: 'hold', from: [x, y], to: [x, y], ms }), button: b => { if (!b || b.disabled || !b.isConnected) return null; const r = b.getBoundingClientRect(); return H.tap(r.left + r.width / 2, r.top + r.height / 2); } };
