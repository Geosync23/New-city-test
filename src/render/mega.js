// All fixed geometry of the town in one buffer. Pieces are chosen on the CPU (distance, view, hidden behind houses) and
// drawn with a single multi-draw call per pass.
import * as THREE from 'three';
import { Builder } from './builder.js';

/** what the houses hide, seen from the camera: per azimuth bin a few steps of (distance, elevation) */
const BINS = 720, STEPS = 6, TAU = Math.PI * 2;
export class Horizon {
  constructor() { this.d = new Float32Array(BINS * STEPS); this.e = new Float32Array(BINS * STEPS); this.n = new Uint8Array(BINS); this.on = false; this.x = this.y = this.z = 0; }
  /** boxes: houses {x0,z0,x1,z1,top} */
  build(cx, cy, cz, boxes, reach = 330) {
    this.x = cx; this.y = cy; this.z = cz; this.n.fill(0); this.on = true; const L = this.list || (this.list = []); L.length = 0;
    for (const h of boxes) { const far = Math.hypot(Math.max(Math.abs(h.x0 - cx), Math.abs(h.x1 - cx)), Math.max(Math.abs(h.z0 - cz), Math.abs(h.z1 - cz))); if (cx > h.x0 - 0.3 && cx < h.x1 + 0.3 && cz > h.z0 - 0.3 && cz < h.z1 + 0.3 || far > reach) continue; h._far = far; L.push(h); }
    L.sort((a, b) => a._far - b._far);
    for (const h of L) { span(h, cx, cz); const near = S.d, t = h.top - cy, e = t > 0 ? t / h._far : t / Math.max(0.5, near); let a = Math.ceil(S.a), b = Math.floor(S.b); for (let k = a; k < b; k++) { const q = ((k % BINS) + BINS) % BINS, n = this.n[q], o = q * STEPS; if (n && this.e[o + n - 1] >= e) continue; const w = n < STEPS ? n : STEPS - 1; if (n >= STEPS) continue; this.d[o + w] = h._far; this.e[o + w] = e; this.n[q] = w + 1; } }
  }
  /** can any part of the box be seen? */
  sees(b) {
    if (!this.on) return true; const x = this.x, z = this.z; if (x > b.x0 - 1 && x < b.x1 + 1 && z > b.z0 - 1 && z < b.z1 + 1) return true;
    span(b, x, z); const dn = S.d, t = b.y1 - this.y, far = Math.hypot(Math.max(Math.abs(b.x0 - x), Math.abs(b.x1 - x)), Math.max(Math.abs(b.z0 - z), Math.abs(b.z1 - z))), e = t > 0 ? t / Math.max(0.5, dn) : t / far;
    for (let k = Math.floor(S.a); k <= Math.ceil(S.b); k++) { const q = ((k % BINS) + BINS) % BINS, o = q * STEPS; let h = -1e9; for (let i = this.n[q] - 1; i >= 0; i--) if (this.d[o + i] <= dn + 0.05) { h = this.e[o + i]; break; } if (e > h) return true; }
    return false;
  }
  point(x, y, z, r, h) { P.x0 = x - r; P.x1 = x + r; P.z0 = z - r; P.z1 = z + r; P.y1 = y + h; return this.sees(P); }
}
const S = { a: 0, b: 0, d: 0 }, P = { x0: 0, x1: 0, z0: 0, z1: 0, y1: 0 };
function span(b, x, z) { // azimuth interval in bins and nearest distance
  const mx = (b.x0 + b.x1) / 2, mz = (b.z0 + b.z1) / 2, m = Math.atan2(mz - z, mx - x); let lo = 0, hi = 0; for (let k = 0; k < 4; k++) { let a = Math.atan2((k & 2 ? b.z1 : b.z0) - z, (k & 1 ? b.x1 : b.x0) - x) - m; if (a > Math.PI) a -= TAU; else if (a < -Math.PI) a += TAU; if (a < lo) lo = a; if (a > hi) hi = a; }
  S.a = (m + lo) / TAU * BINS; S.b = (m + hi) / TAU * BINS; S.d = Math.hypot(Math.max(b.x0 - x, x - b.x1, 0), Math.max(b.z0 - z, z - b.z1, 0));
}

const ATT = [['position', Float32Array, 3, false], ['aN', Int8Array, 4, true], ['aCol', Uint8Array, 4, true], ['aUV', Float32Array, 2, false], ['aB', Uint8Array, 4, false]];
const PAK = [['aP', Uint16Array, 4, false], ATT[1], ATT[2], ['aUV', Int16Array, 2, false], ATT[4]];
/** 24 instead of 32 bytes per vertex: positions on a grid of half a millimetre (x, z 22 bits over 2200 m, y 20 bits over 512 m), texture coordinates in 1/1000 up to 32, else in 1/100 (marked in the flag byte) */
function pack(d) {
  const [p, , , uv, B] = d, n = p.length / 3, P = new Uint16Array(n * 4), T = new Int16Array(n * 2), q = (v, o, r, b) => Math.max(0, Math.min(2 ** b - 1, Math.round((v + o) / r * 2 ** b)));
  for (let i = 0; i < n; i++) {
    const x = q(p[i * 3], 1100, 2200, 22), y = q(p[i * 3 + 1], 100, 512, 20), z = q(p[i * 3 + 2], 1100, 2200, 22), o = i * 4; P[o] = x >> 6; P[o + 1] = y >> 4; P[o + 2] = z >> 6; P[o + 3] = (x & 63) | (z & 63) << 6 | (y & 15) << 12;
    const u = uv[i * 2], v = uv[i * 2 + 1], big = Math.abs(u) > 32 || Math.abs(v) > 32, k = big ? 100 : 1000; T[i * 2] = Math.max(-32767, Math.min(32767, Math.round(u * k))); T[i * 2 + 1] = Math.max(-32767, Math.min(32767, Math.round(v * k))); if (big) B[o + 1] |= 16;
  }
  return [P, d[1], d[2], T, B, d[5]];
}
const hash = d => { let h = 2166136261; for (const a of d) { const u = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < u.length; i++) h = Math.imul(h ^ u[i], 16777619); h = Math.imul(h ^ u.length, 16777619); } return h >>> 0; };
const same = (a, b) => a.every((u, k) => u.length === b[k].length && u.every((v, i) => v === b[k][i]));
const IW = 64; // entries per row of the table that says where shared pieces stand
export const drawTable = () => ({ uDrawT: { value: null }, uDrawN: { value: 0 } });
export class Mega {
  constructor() { this.parts = []; this.blocks = []; this.protos = new Map(); this.nv = 0; this.ni = 0; }
  block(data) { const e = { start: this.ni, base: this.nv, data }; this.nv += data[1].length / 4; this.ni += data[5].length; this.blocks.push(e); return e; }
  /** o: {kind, far: draw up to this distance, from: draw from this distance, cast: 0 none 1 near+far 2 near only 3 far only, h: house, room} */
  add(b, o = {}) {
    if (!b.i.length) return null; const d = b.typed(), g = this.block(this.keep ? d : pack(d)), e = { far: 1e9, from: 0, cast: 1, ...o, ...bounds(d[0]), start: g.start, base: g.base, nv: d[0].length / 3, count: b.i.length, data: this.keep ? d : null }; this.parts.push(e); return e;
  }
  /** a model built around its own origin that stands at x,y,z turned by a: equal models are stored once */
  place(b, x, y, z, a, o = {}) {
    if (!b.i.length) return null; const d = b.typed(), w = d[0], c = Math.cos(a), s = Math.sin(a), k = pack(d), h = hash(k); let L = this.protos.get(h), g = L?.find(q => same(q.data, k)); if (!g) { g = this.block(k); L ? L.push(g) : this.protos.set(h, [g]); g.first = true; }
    for (let i = 0; i < w.length; i += 3) { const u = w[i], v = w[i + 2]; w[i] = x + u * c + v * s; w[i + 1] += y; w[i + 2] = z - u * s + v * c; }
    const e = { far: 1e9, from: 0, cast: 1, ...o, ...bounds(w), start: g.start, base: g.base, nv: g.first ? w.length / 3 : 0, count: b.i.length, tf: [x, y, z, a] }; g.first = false; this.parts.push(e); return e;
  }
  /** cut a large batch into square cells so that it can be culled */
  split(b, size, o = {}) {
    const cells = new Map(), I = b.i, P = b.p; for (let t = 0; t < I.length; t += 3) { const x = (P[I[t] * 3] + P[I[t + 1] * 3] + P[I[t + 2] * 3]) / 3, z = (P[I[t] * 3 + 2] + P[I[t + 1] * 3 + 2] + P[I[t + 2] * 3 + 2]) / 3, k = Math.floor(x / size) * 4096 + Math.floor(z / size); let c = cells.get(k); if (!c) cells.set(k, c = []); c.push(t); }
    const map = new Int32Array(P.length / 3).fill(-1); for (const T of cells.values()) { const q = new Builder(), used = []; for (const t of T) for (let k = 0; k < 3; k++) { const v = I[t + k]; if (map[v] < 0) { map[v] = used.length; used.push(v); q.p.push(P[v * 3], P[v * 3 + 1], P[v * 3 + 2]); q.n.push(b.n[v * 4], b.n[v * 4 + 1], b.n[v * 4 + 2], b.n[v * 4 + 3]); q.c.push(b.c[v * 4], b.c[v * 4 + 1], b.c[v * 4 + 2], b.c[v * 4 + 3]); q.uv.push(b.uv[v * 2], b.uv[v * 2 + 1]); q.b.push(b.b[v * 4], b.b[v * 4 + 1], b.b[v * 4 + 2], b.b[v * 4 + 3]); } q.i.push(map[v]); } for (const v of used) map[v] = -1; this.add(q, o); }
  }
  build() {
    const g = this.g = new THREE.BufferGeometry(); (this.keep ? ATT : PAK).forEach(([n, T, s, norm], k) => { const a = new T(this.nv * s); for (const p of this.blocks) { a.set(p.data[k], p.base * s); if (!this.keep) p.data[k] = null; } g.setAttribute(n, new THREE.BufferAttribute(a, s, norm)); }); g.setAttribute('normal', g.attributes.aN);
    const ix = new Uint32Array(this.ni); for (const p of this.blocks) { const d = p.data[5], o = p.start, b = p.base; for (let i = 0; i < d.length; i++) ix[o + i] = d[i] + b; p.data = null; } for (const p of this.parts) p.data = null; this.protos = null; g.setIndex(new THREE.BufferAttribute(ix, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); g.boundingBox = new THREE.Box3(new THREE.Vector3(-1e5, -1e5, -1e5), new THREE.Vector3(1e5, 1e5, 1e5)); this.bytes = this.nv * (this.keep ? 32 : 24) + this.ni * 4;
    const free = function () { this.array = null; }; if (!this.keep) for (const k in g.attributes) g.attributes[k].onUpload(free); g.index.onUpload(free); return g;
  }
  /** a drawable selection of pieces; table: uniforms of its material that place the shared pieces */
  view(mat, table = null) {
    const m = new THREE.Mesh(this.g, mat), n = this.parts.length; m.isBatchedMesh = true; m._multiDrawStarts = new Int32Array(n); m._multiDrawCounts = new Int32Array(n); m._multiDrawCount = 0; m._colorsTexture = null; m._matricesTexture = m._indirectTexture = null; m.frustumCulled = false; m.matrixAutoUpdate = false; m.castShadow = false; m.receiveShadow = true; m.sel = [];
    m.table = table; m.D = new Float32Array(IW * 4 * 4); m.nI = 0; return m;
  }
  /** keep pieces for which f(p) holds; shared pieces come first, neighbours in the buffer are joined */
  select(m, f) {
    let n = 0, end = -1, tris = 0; const A = m._multiDrawStarts, B = m._multiDrawCounts, S = m.sel, log = m.log; S.length = 0;
    for (const p of this.parts) { if (!f(p)) continue; tris += p.count; if (log) log.push(p); if (p.tf) { const o = n * 4; if (o + 4 > m.D.length) { const q = new Float32Array(m.D.length * 2); q.set(m.D); m.D = q; } m.D.set(p.tf, o); A[n] = p.start * 4; B[n++] = p.count; } else S.push(p); }
    m.nI = n; for (const p of S) { if (p.start === end) B[n - 1] += p.count; else { A[n] = p.start * 4; B[n++] = p.count; } end = p.start + p.count; }
    m._multiDrawCount = n; m.visible = n > 0; m.tris = tris / 3; if (m.table) place(m.table, m.D, m.nI); return tris / 3;
  }
}
/** write the places of the first n draws into the table */
export function place(t, D, n) {
  t.uDrawN.value = n; if (!n && t.uDrawT.value) return; const h = Math.max(4, Math.ceil(n / IW)); let T = t.uDrawT.value; if (!T || T.image.height < h) { T?.dispose(); T = t.uDrawT.value = new THREE.DataTexture(new Float32Array(IW * 4 * Math.ceil(h * 1.5)), IW, Math.ceil(h * 1.5), THREE.RGBAFormat, THREE.FloatType); T.minFilter = T.magFilter = THREE.NearestFilter; }
  T.image.data.set(D.subarray(0, n * 4)); T.needsUpdate = true;
}
function bounds(p) { let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; for (let i = 0; i < p.length; i += 3) { const x = p[i], y = p[i + 1], z = p[i + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; } return { x0, y0, z0, x1, y1, z1, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, cz: (z0 + z1) / 2, r: Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 }; }
/** vertex shader part: unpacks a vertex and moves it to the place of its draw */
export const MEGAV = `
attribute vec4 aP; uniform highp sampler2D uDrawT; uniform int uDrawN;
#ifndef GL_ANGLE_multi_draw
#define gl_DrawID _gl_DrawID
uniform int _gl_DrawID;
#endif
vec3 mgP(){ float ex = mod(aP.w,64.0), ez = mod(floor(aP.w/64.0),64.0), ey = floor(aP.w/4096.0); return vec3((aP.x*64.0+ex)*(2200.0/4194304.0)-1100.0, (aP.y*16.0+ey)*(512.0/1048576.0)-100.0, (aP.z*64.0+ez)*(2200.0/4194304.0)-1100.0); }
vec4 mgT(){ return gl_DrawID < uDrawN ? texelFetch(uDrawT, ivec2(gl_DrawID % ${IW}, gl_DrawID / ${IW}), 0) : vec4(0.0); }
vec3 mgR(vec3 v, float a){ float c = cos(a), s = sin(a); return vec3(v.x*c+v.z*s, v.y, v.z*c-v.x*s); }
`;
/** pieces that can be moved one by one (doors, slats, lift cabs): same buffer idea, positions rewritten on change */
export class Movables extends Mega {
  constructor() { super(); this.keep = true; }
  build() { const src = this.parts.map(p => [p.data[0].slice(), p.data[1].slice()]); super.build(); this.parts.forEach((p, i) => { p.src = src[i]; p.on = true; p.lx = p.cx; p.r0 = p.r; }); return this.g; }
  /** place piece p at x,y,z turned by a */
  set(p, x, y, z, a, on = true) {
    p.on = on; if (!on || p.X === x && p.Y === y && p.Z === z && p.A === a) return; p.X = x; p.Y = y; p.Z = z; p.A = a; const c = Math.cos(a), s = Math.sin(a), P = this.g.attributes.position, N = this.g.attributes.aN, [q, n] = p.src, k0 = p.base; let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
    for (let i = 0, k = k0 * 3, m = k0 * 4, j = 0; i < q.length; i += 3, k += 3, m += 4, j += 4) { const vx = x + q[i] * c + q[i + 2] * s, vy = y + q[i + 1], vz = z - q[i] * s + q[i + 2] * c; P.array[k] = vx; P.array[k + 1] = vy; P.array[k + 2] = vz; N.array[m] = Math.round(n[j] * c + n[j + 2] * s); N.array[m + 2] = Math.round(-n[j] * s + n[j + 2] * c); if (vx < x0) x0 = vx; if (vx > x1) x1 = vx; if (vy < y0) y0 = vy; if (vy > y1) y1 = vy; if (vz < z0) z0 = vz; if (vz > z1) z1 = vz; }
    p.x0 = x0; p.x1 = x1; p.y0 = y0; p.y1 = y1; p.z0 = z0; p.z1 = z1; p.cx = (x0 + x1) / 2; p.cy = (y0 + y1) / 2; p.cz = (z0 + z1) / 2; const len = q.length; P.addUpdateRange(k0 * 3, len); P.needsUpdate = true; N.addUpdateRange(k0 * 4, len / 3 * 4); N.needsUpdate = true;
  }
}
