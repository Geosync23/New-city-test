// Street grid, heights, blocks. Pure functions, no dependencies.
export const X = [-205, -128, -40, 38, 122, 205];
export const Z = [-205, -125, -45, 40, 120, 205];
export const H = [
  [38, 40, 34, 27, 21, 16],
  [32, 31, 25, 18, 14, 11],
  [22, 20, 14, 9, 6.8, 6.4],
  [13, 11, 7, 6.2, 5.6, 5.2],
  [5.5, 5.2, 4.8, 4.5, 4.5, 4.8],
  [8, 7.5, 6.5, 6.5, 7.5, 10],
];
export const HALF = 9, ROAD = 5.5, KERB = 0.14, SERP = 14, LIMIT = 214;
export const CANAL = { z0: 151, z1: 164, y: 1.0, quay: 2.7, n0: 144.5, s1: 170.5 };
export const NS = ['Ridge Lane', 'Serpentine Hill', "Cooper's Steps", 'Lantern Avenue', 'Pigeon Street', 'Harbour Rise'];
export const EW = ['Crown Road', 'Observatory Street', 'Meridian Street', 'Market Street', 'Viaduct Street', 'Orchard Road'];
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
const ease = t => { const f = 0.12, k = 1 / (1 - f); t = clamp(t, 0, 1); return t < f ? k * t * t / (2 * f) : t > 1 - f ? 1 - k * (1 - t) * (1 - t) / (2 * f) : k * (t - f / 2); };
/** zebras in the middle of a block: x on the east-west street j */
export const ZEBRAS = [{ x: -4, j: 4, w: 3 }, { x: -1, j: 3, w: 3 }];
export const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// kind of the street piece between grid points: ns(i, j) = along z on line X[i], from row j to j+1
export function nsKind(i, j) {
  if (i === 1 && j === 0) return null;           // inside Ridge Park
  if (i === 1 && j === 1) return 'serpentine';
  if (i === 2 && j === 1) return 'steps';
  if (j === 4) return 'bridge';
  return 'road';
}
export const halfNS = (i, j) => (i === 1 && j === 1 ? SERP : HALF);

const STEP_FLIGHTS = 4;
function stepsProfile(t) { // landings with four flights
  const n = STEP_FLIGHTS, s = clamp(t, 0, 1) * n, k = Math.min(n - 1, Math.floor(s)), f = s - k;
  return (k + clamp((f - 0.36) / 0.34, 0, 1)) / n;
}
export function isFlight(t) { const s = clamp(t, 0, 1) * STEP_FLIGHTS, f = s - Math.floor(s); return f > 0.36 && f < 0.7; }
export function nsHeight(i, j, z, plain) {
  const a = Z[j] + HALF, b = Z[j + 1] - HALF, t = (z - a) / (b - a), k = nsKind(i, j);
  const e = k === 'steps' && !plain ? stepsProfile(t) : ease(t);
  let h = H[j][i] + (H[j + 1][i] - H[j][i]) * e;
  if (k === 'bridge') h += 1.3 * smooth(1 - Math.abs(z - 157.5) / 24);
  return h;
}
export function ewHeight(j, i, x) {
  const a = X[i] + HALF, b = X[i + 1] - HALF;
  return H[j][i] + (H[j][i + 1] - H[j][i]) * ease((x - a) / (b - a));
}
const idx = (A, v) => { let i = 0; while (i < A.length - 2 && v > A[i + 1]) i++; return i; };
// heights along the whole line, junction plates included
export function lineNS(i, z, plain) {
  for (let j = 0; j < 6; j++) if (Math.abs(z - Z[j]) <= HALF) return H[j][i];
  return nsHeight(i, idx(Z, z), z, plain);
}
export function lineEW(j, x) {
  for (let i = 0; i < 6; i++) if (Math.abs(x - X[i]) <= HALF) return H[j][i];
  return ewHeight(j, idx(X, x), x);
}
/** Serpentine Hill: three wide bends made of arcs with 12 m radius, as a table over the 62 m between the junctions */
const SERPT = (() => {
  const R = 12, h = 3.95, a = Math.acos(1 - h / R), b = Math.acos(1 - h / (2 * R)), turns = [b, -b - a, 2 * a, -a - b, b], P = [[0, 0]]; let hd = 0, x = 0, z = 0; for (const t of turns) { const n = Math.ceil(Math.abs(t) * R / 0.05); for (let k = 0; k < n; k++) { hd += t / n; x += Math.sin(hd) * Math.abs(t) * R / n; z += Math.cos(hd) * Math.abs(t) * R / n; P.push([z, x]); } }
  const len = z, T = new Float32Array(621); let k = 0; for (let i = 0; i <= 620; i++) { const q = i / 620 * len; while (k < P.length - 2 && P[k + 1][0] < q) k++; const [z0, x0] = P[k], [z1, x1] = P[k + 1]; T[i] = x0 + (x1 - x0) * Math.max(0, Math.min(1, (q - z0) / (z1 - z0))); }
  const o = T.slice(); for (let i = 0; i <= 620; i++) { let u = 0, n = 0; for (let j = -12; j <= 12; j++) { const c = Math.max(0, Math.min(620, i + j)); u += o[c]; n++; } T[i] = u / n - x * (i / 620); } return T;
})();
export const serpX = z => { const u = clamp((z + 116) * 10, 0, 620), i = Math.min(619, u | 0); return X[1] + SERPT[i] + (SERPT[i + 1] - SERPT[i]) * (u - i); };
export const serpHalf = z => { const s = (serpX(z + 0.3) - serpX(z - 0.3)) / 0.6, t = Math.min(z + 116, -54 - z) / 8; return (4.5 + clamp(1 - t, 0, 1)) * Math.sqrt(1 + s * s); };

// blocks: inner rectangles between pavements
export const BLOCKS = [];
for (let r = 0; r < 5; r++) for (let c = 0; c < 5; c++) {
  if (r === 0 && c === 1) continue;
  const c1 = r === 0 && c === 0 ? 2 : c + 1;
  const b = { id: 'r' + r + 'c' + c, r, c, i0: c, i1: c1, x0: X[c] + HALF, x1: X[c1] - HALF, z0: Z[r] + HALF, z1: Z[r + 1] - HALF, zones: [] };
  if (r === 1 && c === 0) b.x1 = X[1] - SERP;
  if (r === 1 && c === 1) b.x0 = X[1] + SERP;
  BLOCKS.push(b);
}
export const blockOf = (x, z) => BLOCKS.find(b => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) || null;
export const BLOCK = id => BLOCKS.find(b => b.id === id);
export function patch(b, x, z) { // smooth ground spanned between the four streets
  const u = (x - b.x0) / (b.x1 - b.x0), v = (z - b.z0) / (b.z1 - b.z0);
  const N = lineEW(b.r, x), S = lineEW(b.r + 1, x);
  if (b.r === 4) return N + (S - N) * v;
  const W = lineNS(b.i0, z, true), E = lineNS(b.i1, z, true);
  const a = H[b.r][b.i0], e = H[b.r][b.i1], d = H[b.r + 1][b.i0], f = H[b.r + 1][b.i1];
  return (1 - v) * N + v * S + (1 - u) * W + u * E - ((1 - u) * (1 - v) * a + u * (1 - v) * e + (1 - u) * v * d + u * v * f);
}
const G2 = (x, z, cx, cz, rx, rz) => { const a = (x - cx) / rx, b = (z - cz) / rz, d = a * a + b * b; return d >= 1 ? 0 : (1 - d) * (1 - d); };
// the ridge: a hill with a flat crown for the lookout
export const PEAK = { x: -118, z: -166, y: 47.5 };
function ridge(b, x, z) {
  const base = patch(b, x, z), edge = smooth(Math.min(x - b.x0, b.x1 - x, z - b.z0, b.z1 - z) / 22);
  const d = Math.hypot((x - PEAK.x) / 1.35, z - PEAK.z), crown = smooth((46 - d) / 38) * edge;
  const h = base + edge * (3.2 * G2(x, z, -172, -160, 26, 30) + 2.5 * G2(x, z, -75, -170, 24, 26) - 1.6 * G2(x, z, -150, -140, 12, 12));
  return h + (PEAK.y - h) * crown;
}
export function zoneAt(b, x, z) { for (let k = b.zones.length - 1; k >= 0; k--) { const q = b.zones[k]; if (x >= q.x0 && x <= q.x1 && z >= q.z0 && z <= q.z1) return q; } return null; }
export function zoneY(q, x, z) {
  if (q.y1 === undefined) return q.y;
  const t = q.axis === 'x' ? (x - q.x0) / (q.x1 - q.x0) : (z - q.z0) / (q.z1 - q.z0);
  return q.y + (q.y1 - q.y) * t;
}
export function blockHeight(b, x, z) {
  const q = zoneAt(b, x, z);
  if (q && q.y !== undefined) return zoneY(q, x, z);
  return b.id === 'r0c0' ? ridge(b, x, z) : patch(b, x, z);
}
// where am I: {t:'j'|'ns'|'ew'|'b'|'out', ...}
export function locate(x, z) {
  if (Math.abs(x) > LIMIT || Math.abs(z) > LIMIT) return { t: 'out' };
  let ix = -1, jz = -1;
  for (let i = 0; i < 6; i++) { if (Math.abs(x - X[i]) <= HALF) ix = i; if (Math.abs(z - Z[i]) <= HALF) jz = i; }
  if (jz >= 0) return ix >= 0 ? { t: 'j', i: ix, j: jz } : { t: 'ew', i: idx(X, x), j: jz, d: z - Z[jz] };
  const j = idx(Z, z);
  if (j === 1 && Math.abs(x - X[1]) <= SERP) ix = 1;
  if (ix >= 0 && nsKind(ix, j)) return { t: 'ns', i: ix, j, d: x - X[ix] };
  const b = blockOf(x, z);
  return b ? { t: 'b', b } : { t: 'out' };
}
export function armKind(i, j, dir) { // n e s w of junction (i,j)
  if (dir === 'n') return j > 0 ? nsKind(i, j - 1) : null;
  if (dir === 's') return j < 5 ? nsKind(i, j) : null;
  if (dir === 'w') return i > 0 ? 'road' : null;
  return i < 5 || j === 4 ? 'road' : null;
}
export const drivable = k => !!k && k !== 'steps';
function onMissingArm(l, x, z) {
  const dx = x - X[l.i], dz = z - Z[l.j];
  if (dz < -ROAD) return !drivable(armKind(l.i, l.j, 'n'));
  if (dz > ROAD) return !drivable(armKind(l.i, l.j, 's'));
  if (dx < -ROAD) return !armKind(l.i, l.j, 'w');
  if (dx > ROAD) return !armKind(l.i, l.j, 'e');
  return false;
}
export function groundAt(x, z) {
  let l = locate(x, z);
  if (l.t === 'out') { x = clamp(x, -LIMIT, LIMIT); z = clamp(z, -LIMIT, LIMIT); l = locate(x, z); }
  if (l.t === 'b') return blockHeight(l.b, x, z);
  if (l.t === 'j') {
    const dx = Math.abs(x - X[l.i]), dz = Math.abs(z - Z[l.j]);
    return H[l.j][l.i] + (dx > ROAD && dz > ROAD || onMissingArm(l, x, z) ? KERB : 0);
  }
  if (l.t === 'ew') return ewHeight(l.j, l.i, x) + (Math.abs(l.d) > ROAD ? KERB : 0);
  if (l.t === 'ns') {
    const k = nsKind(l.i, l.j), h = nsHeight(l.i, l.j, z);
    if (k === 'steps') return h + KERB;
    if (k === 'serpentine') return h + (Math.abs(x - serpX(z)) > serpHalf(z) ? KERB : 0);
    return h + (Math.abs(l.d) > ROAD ? KERB : 0);
  }
  return 0;
}
export function surfaceAt(x, z) {
  const l = locate(x, z);
  if (l.t === 'out') return 'grass';
  if (l.t === 'j') {
    const dx = Math.abs(x - X[l.i]), dz = Math.abs(z - Z[l.j]);
    if (dx > ROAD && dz > ROAD || onMissingArm(l, x, z)) return 'pave';
    return dx > 6 || dz > 6 ? 'cross' : 'road';
  }
  if (l.t === 'ew') return Math.abs(l.d) > ROAD ? 'pave' : ZEBRAS.some(q => q.j === l.j && Math.abs(x - q.x) < q.w / 2) ? 'cross' : 'road';
  if (l.t === 'ns') {
    const k = nsKind(l.i, l.j);
    if (k === 'steps') { const a = Z[l.j] + HALF, b = Z[l.j + 1] - HALF; return isFlight((z - a) / (b - a)) ? 'stairs' : 'pave'; }
    if (k === 'serpentine') return Math.abs(x - serpX(z)) <= serpHalf(z) ? 'road' : Math.abs(l.d) > 11.5 ? 'stairs' : 'grass';
    return Math.abs(l.d) > ROAD ? 'pave' : 'road';
  }
  const q = zoneAt(l.b, x, z);
  if (q) return q.surf;
  return l.b.park ? 'grass' : 'court';
}
