// Streets, pavements, terraces, stairs, quays, retaining walls, railings, road paint.
import { Builder, C } from './builder.js';
import { MAP } from '../shared/map.js';
import * as T from '../shared/map/terrain.js';
Object.assign(C, { BOARDS: 21, CHECKER: 22, MARBLE: 23, CARPET: 24, PAPER: 25, TILES: 26, DRAPE: 27, MIRROR: 28, SCREEN: 29, ROCK: 30, ASHLAR: 31 });
const { X, Z, HALF, ROAD, KERB, SERP, H, CANAL } = T;
export const COL = { road: 0x787067, pave: 0xc9bca6, kerb: 0xb3a895, grass: 0x6c8240, path: 0xcdb894, court: 0xa6977f, yard: 0x8f8a82, wall: 0xa5927a, quay: 0x9d9382, iron: 0x2b3336, yellow: 0xe0b552, white: 0xe9e2d2 };

/** ground quad with a height function, split along both axes */
export function drape(b, x0, z0, x1, z1, h, sx = 2, sz = sx, lift = 0, ao) {
  const nx = Math.max(1, Math.ceil((x1 - x0) / sx - 0.01)), nz = Math.max(1, Math.ceil((z1 - z0) / sz - 0.01));
  for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    const a = x0 + (x1 - x0) * i / nx, c = x0 + (x1 - x0) * (i + 1) / nx, d = z0 + (z1 - z0) * k / nz, e = z0 + (z1 - z0) * (k + 1) / nz;
    b.quad([a, h(a, e) + lift, e], [c, h(c, e) + lift, e], [c, h(c, d) + lift, d], [a, h(a, d) + lift, d], [a, e, c, d], ao && [ao(a, e), ao(c, e), ao(c, d), ao(a, d)]);
  }
}
/** wall between two edges p-q: lower line y0, upper line y1; faces the side given by (nx,nz) */
function wall(b, p, q, y0p, y0q, y1p, y1q, nx, nz) {
  const L = Math.hypot(q[0] - p[0], q[1] - p[1]); if ((q[1] - p[1]) * nx - (q[0] - p[0]) * nz > 0) { [p, q] = [q, p]; [y0p, y0q] = [y0q, y0p]; [y1p, y1q] = [y1q, y1p]; }
  const u = nx ? -p[1] * nx : p[0] * nz; b.quad([p[0], y0p, p[1]], [q[0], y0q, q[1]], [q[0], y1q, q[1]], [p[0], y1p, p[1]], [u, y0p, u + L, y1p], [0.6, 0.6, 1, 1]);
}
/** real steps over a sloping rectangle; axis along which height changes */
export function steps(b, x0, z0, x1, z1, ya, yb, axis, colr = 0xc6b79f, code = C.STONE) {
  const rise = Math.abs(yb - ya), n = Math.max(1, Math.round(rise / 0.165)), len = axis === 'x' ? x1 - x0 : z1 - z0, up = yb > ya; b.col(colr, code);
  for (let k = 0; k < n; k++) {
    const a = len * k / n, c = len * (k + 1) / n, y = ya + (yb - ya) * (k + 0.5) / n + 0.0, r = rise / n;
    if (axis === 'x') { b.quad([x0 + a, y, z1], [x0 + c, y, z1], [x0 + c, y, z0], [x0 + a, y, z0]); const e = up ? x0 + a : x0 + c; b.ao = 0.7; wall(b, [e, z0], [e, z1], y - r, y - r, y, y, up ? -1 : 1, 0); b.ao = 1; }
    else { b.quad([x0, y, z0 + c], [x1, y, z0 + c], [x1, y, z0 + a], [x0, y, z0 + a]); const e = up ? z0 + a : z0 + c; b.ao = 0.7; wall(b, [x0, e], [x1, e], y - r, y - r, y, y, 0, up ? -1 : 1); b.ao = 1; }
  }
}
export function railing(b, p, q, h = 0.95, posts = 1.5) { // p,q = [x,y,z] on the ground line
  const L = Math.hypot(q[0] - p[0], q[2] - p[2]); if (L < 0.05) return; const at = (t, y) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t + y, p[2] + (q[2] - p[2]) * t];
  b.col(COL.iron, C.METAL); b.beam(at(0, h), at(1, h), 0.07, 0.05); b.beam(at(0, h * 0.55), at(1, h * 0.55), 0.03); b.beam(at(0, 0.14), at(1, 0.14), 0.03);
  const n = Math.max(1, Math.round(L / posts)); for (let k = 0; k <= n; k++) { const a = at(k / n, 0); b.box(a[0], a[1], a[2], 0.06, h + 0.04, 0.06, 'xXzZY'); }
}
const surfCol = { grass: [COL.grass, C.GRASS], path: [COL.path, C.PAVER], court: [0x7f8547, C.GRASS], yard: [COL.yard, C.ASPHALT], stairs: [COL.path, C.STONE], water: [0x4a5a48, C.DIRT], floor: [COL.court, C.DIRT] };

export function streets(b, cut = () => {}) { // cut() closes a piece
  const junc = (i, j) => {
    const x = X[i], z = Z[j], y = H[j][i], R = ROAD, h = () => y; b.col(COL.road, C.ASPHALT);
    const arm = { n: T.drivable(T.armKind(i, j, 'n')), s: T.drivable(T.armKind(i, j, 's')), w: !!T.armKind(i, j, 'w'), e: !!T.armKind(i, j, 'e') };
    b.quad([x - R, y, z + R], [x + R, y, z + R], [x + R, y, z - R], [x - R, y, z - R]);
    for (const [k, x0, z0, x1, z1] of [['n', x - R, z - HALF, x + R, z - R], ['s', x - R, z + R, x + R, z + HALF], ['w', x - HALF, z - R, x - R, z + R], ['e', x + R, z - R, x + HALF, z + R]]) {
      if (arm[k]) { b.col(COL.road, C.ASPHALT); b.ground(x0, z0, x1, z1, y); b.col(COL.white, C.PAINT); const ns = k === 'n' || k === 's';
        for (let q = -4.6; q <= 4.7; q += 1.15) ns ? b.ground(x + q - 0.3, k === 'n' ? z - 8.7 : z + 6.3, x + q + 0.3, k === 'n' ? z - 6.3 : z + 8.7, y + 0.018) : b.ground(k === 'w' ? x - 8.7 : x + 6.3, z + q - 0.3, k === 'w' ? x - 6.3 : x + 8.7, z + q + 0.3, y + 0.018); }
      else { b.col(COL.pave, C.PAVER); b.ground(x0, z0, x1, z1, y + KERB); b.col(COL.kerb, C.STONE); const ns = k === 'n' || k === 's'; ns ? wall(b, [x0, k === 'n' ? z - R : z + R], [x1, k === 'n' ? z - R : z + R], y, y, y + KERB, y + KERB, 0, k === 'n' ? 1 : -1) : wall(b, [k === 'w' ? x - R : x + R, z0], [k === 'w' ? x - R : x + R, z1], y, y, y + KERB, y + KERB, k === 'w' ? 1 : -1, 0); }
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const a = Math.min(x + sx * R, x + sx * HALF), c = Math.max(x + sx * R, x + sx * HALF), d = Math.min(z + sz * R, z + sz * HALF), e = Math.max(z + sz * R, z + sz * HALF); b.col(COL.pave, C.PAVER); b.ground(a, d, c, e, y + KERB); b.col(COL.kerb, C.STONE); const eA = sx > 0 ? arm.e : arm.w, nA = sz > 0 ? arm.s : arm.n; if (nA) wall(b, [x + sx * R, d], [x + sx * R, e], y, y, y + KERB, y + KERB, -sx, 0); if (eA) wall(b, [a, z + sz * R], [c, z + sz * R], y, y, y + KERB, y + KERB, 0, -sz); }
    for (const [k, sx, sz] of [['n', -1, -1], ['s', 1, 1]]) if (arm[k]) { b.col(COL.white, C.PAINT); b.ground(Math.min(x, x + sx * 3.3), z + sz * 9.25 - 0.17, Math.max(x, x + sx * 3.3), z + sz * 9.25 + 0.17, y + 0.02); }
  };
  for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) { junc(i, j); cut(); }
  for (const s of MAP.streets) {
    cut(); const ax = s.axis === 'x', a = (ax ? X[s.i] : Z[s.j]) + HALF, e = (ax ? X[s.i + 1] : Z[s.j + 1]) - HALF, c = ax ? Z[s.j] : X[s.i], hh = ax ? t => T.ewHeight(s.j, s.i, t) : t => T.nsHeight(s.i, s.j, t), h = ax ? x => hh(x) : (x, z) => hh(z);
    if (s.kind === 'steps') { cooper(b, c, a, e, hh); continue; } if (s.kind === 'serpentine') { serpentine(b, a, e, hh); continue; }
    const st = 2.6, rect = (o0, o1, lift, ao) => ax ? drape(b, a, c + o0, e, c + o1, h, st, 99, lift, ao) : drape(b, c + o0, a, c + o1, e, h, 99, st, lift, ao), br = s.kind === 'bridge';
    b.col(COL.road, C.ASPHALT); rect(-ROAD, 0, 0, (x, z) => Math.abs((ax ? z : x) - c) > 5 ? 0.72 : 1); rect(0, ROAD, 0, (x, z) => Math.abs((ax ? z : x) - c) > 5 ? 0.72 : 1);
    b.col(br ? 0xbdae95 : COL.pave, C.PAVER); rect(-HALF, -ROAD, KERB); rect(ROAD, HALF, KERB);
    const n = Math.ceil((e - a) / st); b.col(COL.kerb, C.STONE); for (let k = 0; k < n; k++) for (const o of [-1, 1]) { const p = a + (e - a) * k / n, q = a + (e - a) * (k + 1) / n, yp = hh(p), yq = hh(q); ax ? wall(b, [p, c + o * ROAD], [q, c + o * ROAD], yp, yq, yp + KERB, yq + KERB, 0, -o) : wall(b, [c + o * ROAD, p], [c + o * ROAD, q], yp, yq, yp + KERB, yq + KERB, -o, 0); }
    b.col(COL.yellow, C.PAINT); for (let p = a + 3; p < e - 3; p += 4.4) { const q = p + 2.2; ax ? drape(b, p, c - 0.09, q, c + 0.09, h, 3, 9, 0.02) : drape(b, c - 0.09, p, c + 0.09, q, h, 9, 3, 0.02); }
    if (!br) { b.col(0xd8d0c0, C.PAINT); for (const o of [-3.3, 3.3]) for (let p = a + 1; p < e - 2; p += 6.4) ax ? drape(b, p, c + o - 0.05, p + 4.2, c + o + 0.05, h, 5, 9, 0.02) : drape(b, c + o - 0.05, p, c + o + 0.05, p + 4.2, h, 9, 5, 0.02); }
    b.col(0x4a4541, C.METAL); for (const f of [0.22, 0.71]) { const p = a + (e - a) * f, o = f < 0.5 ? -1.6 : 1.9; b.push(ax ? p : c + o, hh(p) + 0.012, ax ? c + o : p); b.pushSlope?.(); b.cyl(0, 0, 0, 0.36, 0.36, 0.01, 12); b.pop(); }
  }
}
function cooper(b, c, a, e, hh) {
  const n = 4, L = (e - a) / n; for (let k = 0; k < n; k++) { const z0 = a + k * L, y0 = hh(z0 + 0.01) + KERB, f0 = z0 + L * 0.36, f1 = z0 + L * 0.70, z1 = z0 + L, y1 = hh(z1 - 0.01) + KERB;
    b.col(0xd2bf9f, C.PAVER); b.ground(c - 9, z0, c + 9, f0, y0); b.ground(c - 9, f1, c + 9, z1, y1); steps(b, c - 9, f0, c + 9, f1, y0, y1, 'z', 0xd4c4a8);
    for (const s of [-1, 1]) { b.col(0xc2ae90, C.STONE); const x = c + s * 4.6; b.quad([x - 0.3, y0 + 0.75, f0 - 0.3], [x - 0.3, y1 + 0.75, f1 + 0.3], [x + 0.3, y1 + 0.75, f1 + 0.3], [x + 0.3, y0 + 0.75, f0 - 0.3]); for (const o of [-1, 1]) { const w = [[x + o * 0.3, f0 - 0.3], [x + o * 0.3, f1 + 0.3]]; wall(b, ...w, y1 - 0.2, y1 - 0.2, y0 + 0.75, y1 + 0.75, o, 0); } wall(b, [x - 0.3, f1 + 0.3], [x + 0.3, f1 + 0.3], y1 - 0.2, y1 - 0.2, y1 + 0.75, y1 + 0.75, 0, 1); wall(b, [x - 0.3, f0 - 0.3], [x + 0.3, f0 - 0.3], y0 - 0.2, y0 - 0.2, y0 + 0.75, y0 + 0.75, 0, -1);
      for (const [z, y] of [[f0 - 0.6, y0], [f1 + 0.6, y1]]) { b.col(0xcab799, C.STONE).rbox(x, y, z, 0.8, 1.1, 0.8, 0.06); b.col(0xa3623f, C.MATTE).cyl(x, y + 1.1, z, 0.26, 0.36, 0.42, 8); b.col([0xb14a35, 0xd9a13b, 0xc06a7c][(k + (s > 0)) % 3], C.LEAF).blob(x, y + 1.72, z, 0.45, 0.36, 0.45, Math.random, 0.2, 1); }
      railing(b, [c + s * 8.7, y0, f0], [c + s * 8.7, y1, f1], 0.95, 2); }
  }
}
function serpentine(b, a, e, hh) {
  const c = X[1], S = 0.9, n = Math.ceil((e - a) / S); let r = 1; const rnd = () => (r = (r * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < n; k++) { const p = a + (e - a) * k / n, q = a + (e - a) * (k + 1) / n, yp = hh(p), yq = hh(q), l0 = T.serpX(p) - T.serpHalf(p), l1 = T.serpX(q) - T.serpHalf(q), r0 = T.serpX(p) + T.serpHalf(p), r1 = T.serpX(q) + T.serpHalf(q);
    b.col(0xb0694c, C.BRICK); b.quad([l1, yq, q], [r1, yq, q], [r0, yp, p], [l0, yp, p], [(l1 + l0) / 2, q, (r0 + r1) / 2, p]); b.col(0x8c9e4a, C.GRASS);
    const K2 = KERB + 0.04; b.quad([c - 11.5, yq + K2, q], [l1, yq + K2, q], [l0, yp + K2, p], [c - 11.5, yp + K2, p]); b.quad([r1, yq + K2, q], [c + 11.5, yq + K2, q], [c + 11.5, yp + K2, p], [r0, yp + K2, p]);
    b.col(0xcfc0a4, C.STONE); wall(b, [l0, p], [l1, q], yp, yq, yp + K2, yq + K2, 1, 0); wall(b, [r0, p], [r1, q], yp, yq, yp + K2, yq + K2, -1, 0);
    if (k > 4 && k < n - 5) for (const [x, s] of [[l0 - 0.7, -1], [r0 + 0.7, 1]]) if (Math.abs(x + s * 0.5 - c) < 11) { const y = yp + K2, f = rnd(); b.col(f < 0.55 ? 0x5f7f3a : [0xc4563f, 0xd99a3c, 0xb8638a, 0xe3cf7a][Math.floor(rnd() * 4)], C.LEAF).blob(x, y + 0.28, p + S / 2, 0.55, 0.42, 0.6, rnd, 0.22, 0); if (Math.abs(x + s * 2.2 - c) < 10.8 && rnd() < 0.5) b.col([0xc4563f, 0xd99a3c, 0x7a9440, 0xb8638a][Math.floor(rnd() * 4)], C.LEAF).blob(x + s * (1.6 + rnd()), y + 0.2, p, 0.7, 0.4, 0.7, rnd, 0.25, 0); }
  }
  for (const s of [-1, 1]) { const x0 = s < 0 ? c - 14 : c + 11.5; let z = a; while (z < e - 0.1) { const z1 = Math.min(e, z + 6.9); steps(b, x0, z, x0 + 2.5, z1, hh(z) + KERB, hh(z1) + KERB, 'z', 0xcbbb9f); z = z1; } railing(b, [c + s * 11.5, hh(a) + KERB, a], [c + s * 11.5, hh((a + e) / 2) + KERB, (a + e) / 2], 0.9, 3); railing(b, [c + s * 11.5, hh((a + e) / 2) + KERB, (a + e) / 2], [c + s * 11.5, hh(e) + KERB, e], 0.9, 3); }
}

export function zebras(b) { b.col(COL.white, C.PAINT); for (const q of T.ZEBRAS) for (let k = -4.6; k <= 4.7; k += 1.15) drape(b, q.x - q.w / 2, Z[q.j] + k - 0.3, q.x + q.w / 2, Z[q.j] + k + 0.3, T.groundAt, 1.5, 9, 0.02); }
export function blockGround(b, bl, rnd) {
  const cut = (lo, hi, zs, a, c) => { const s = new Set([lo, hi]); for (const q of bl.zones) for (const v of [q[a], q[c]]) if (v > lo + 0.01 && v < hi - 0.01) s.add(v); const S = [...s].sort((p, q) => p - q), out = []; for (let k = 1; k < S.length; k++) { const d = S[k] - S[k - 1]; if (d < 0.02) continue; const n = Math.ceil(d / zs); for (let i = 0; i < n; i++) out.push([S[k - 1] + d * i / n, S[k - 1] + d * (i + 1) / n]); } return out; };
  const g = bl.id === 'r0c0' ? 2.0 : 2.8, xs = cut(bl.x0, bl.x1, g, 'x0', 'x1'), zs = cut(bl.z0, bl.z1, g, 'z0', 'z1');
  const closed = MAP.buildings.filter(h => !h.open && h.x1 > bl.x0 && h.x0 < bl.x1 && h.z1 > bl.z0 && h.z0 < bl.z1), within = (x, z) => closed.some(h => x > h.x0 - 0.05 && x < h.x1 + 0.05 && z > h.z0 - 0.05 && z < h.z1 + 0.05), inside = (x0, z0, x1, z1) => within(x0, z0) && within(x1, z0) && within(x0, z1) && within(x1, z1) && within((x0 + x1) / 2, (z0 + z1) / 2);
  const zone = (x, z) => T.zoneAt(bl, x, z), hz = (q, x, z) => q && q.y !== undefined ? T.zoneY(q, x, z) : T.blockHeight({ id: bl.id, r: bl.r, i0: bl.i0, i1: bl.i1, x0: bl.x0, x1: bl.x1, z0: bl.z0, z1: bl.z1, zones: [] }, x, z);
  const Q = xs.map(([a, c]) => zs.map(([d, e]) => { const q = zone((a + c) / 2, (d + e) / 2), skip = q?.surf === 'floor' || inside(a, d, c, e); return { q, skip, h: [hz(q, a, d), hz(q, c, d), hz(q, a, e), hz(q, c, e)] }; }));
  xs.forEach(([a, c], i) => zs.forEach(([d, e], k) => {
    const s = Q[i][k]; if (s.skip) return; const surf = s.q ? s.q.surf : bl.park ? 'grass' : 'court', [cc, code] = surfCol[surf];
    if (surf !== 'stairs' || s.q.y === undefined) { b.col(cc, code); const h = s.h; b.quad([a, h[2], e], [c, h[3], e], [c, h[1], d], [a, h[0], d], [a, e, c, d]); }
    if (surf === 'water') { b.col(0x2b6a63, C.WATER); b.ground(a, d, c, e, CANAL.y); }
    // retaining walls towards lower neighbours
    const nb = (o, p, q, ha, hc, nx, nz, m0, m1) => { let la, lc; if (o) { if (o.skip) { if (o.q?.surf !== 'floor') return; b.col(COL.wall, C.ASHLAR); wall(b, p, q, ha - 7, hc - 7, ha, hc, nx, nz); return; } la = o.h[m0]; lc = o.h[m1]; } else { la = T.groundAt(p[0] + nx * 0.02, p[1] + nz * 0.02); lc = T.groundAt(q[0] + nx * 0.02, q[1] + nz * 0.02); } if (ha - la > 0.02 || hc - lc > 0.02) { const wq = surf === 'water' || o?.q?.surf === 'water', big = Math.max(ha - la, hc - lc) > 0.5; b.col(wq ? COL.quay : big ? COL.wall : 0xbfae92, big ? C.ASHLAR : C.STONE); wall(b, p, q, Math.min(la, ha) - 0.05, Math.min(lc, hc) - 0.05, ha, hc, nx, nz); if (big) { b.col(0xc9b99c, C.STONE); const w = 0.16; wall(b, [p[0] + nx * w * 0.5, p[1] + nz * w * 0.5], [q[0] + nx * w * 0.5, q[1] + nz * w * 0.5], ha - 0.2, hc - 0.2, ha + 0.03, hc + 0.03, nx, nz); } } };
    nb(Q[i - 1]?.[k], [a, d], [a, e], s.h[0], s.h[2], -1, 0, 1, 3); nb(Q[i + 1]?.[k], [c, d], [c, e], s.h[1], s.h[3], 1, 0, 0, 2); nb(Q[i][k - 1], [a, d], [c, d], s.h[0], s.h[1], 0, -1, 2, 3); nb(Q[i][k + 1], [a, e], [c, e], s.h[2], s.h[3], 0, 1, 0, 1);
    // the street side may be higher: its wall belongs to the pavement
    for (const [o, p, q, ha, hc, nx, nz] of [[i === 0, [a, d], [a, e], s.h[0], s.h[2], 1, 0], [i === xs.length - 1, [c, d], [c, e], s.h[1], s.h[3], -1, 0], [k === 0, [a, d], [c, d], s.h[0], s.h[1], 0, 1], [k === zs.length - 1, [a, e], [c, e], s.h[2], s.h[3], 0, -1]]) if (o) { const la = T.groundAt(p[0] - nx * 0.03, p[1] - nz * 0.03), lc = T.groundAt(q[0] - nx * 0.03, q[1] - nz * 0.03); if (la - ha > 0.02 || lc - hc > 0.02) { b.col(surf === 'water' ? COL.quay : COL.wall, C.ASHLAR); wall(b, p, q, ha - 0.05, hc - 0.05, Math.max(la, ha), Math.max(lc, hc), nx, nz); } }
  }));
  for (const q of bl.zones) if (q.surf === 'stairs' && q.y1 !== undefined) steps(b, q.x0, q.z0, q.x1, q.z1, q.y, q.y1, q.axis);
}
/** iron railings along every drop, joined into long pieces */
export function railings(b, cut = () => {}) {
  const by = new Map(); for (const d of MAP.drops) { if (d.hi - d.lo < 0.5) continue; const k = d.axis + d.at.toFixed(2) + d.up; (by.get(k) || by.set(k, []).get(k)).push(d); }
  for (const L of by.values()) { L.sort((p, q) => p.a - q.a); let run = null; const hi = (d, t) => { const o = d.up * -0.2; return d.axis === 'z' ? T.groundAt(d.at + (d.up < 0 ? -0.15 : 0.15), t) : T.groundAt(t, d.at + (d.up < 0 ? -0.15 : 0.15)); };
    const put = () => { if (!run) return; const o = run.d.up < 0 ? -0.08 : 0.08, at = run.d.at + o, y0 = hi(run.d, run.a + 0.05), y1 = hi(run.d, run.c - 0.05); run.d.axis === 'z' ? railing(b, [at, y0, run.a], [at, y1, run.c]) : railing(b, [run.a, y0, at], [run.c, y1, at]); run = null; };
    for (const d of L) { const s = (hi(d, d.c - 0.05) - hi(d, d.a + 0.05)); if (run && Math.abs(run.c - d.a) < 0.05 && Math.abs(run.s - s) < 0.04 && run.c - run.a < 12) { run.c = d.c; } else { put(); if (b.i.length > 1500) cut(); run = { a: d.a, c: d.c, s, d }; } } put(); cut(); }
  // quays: bollards and chain-like rails, bridges: stone parapets
  for (const bl of MAP.blocks) if (bl.r === 4) for (const z of [CANAL.z0 - 0.15, CANAL.z1 + 0.15]) { for (let x = bl.x0; x < bl.x1 - 1; x += 12) { railing(b, [x, CANAL.quay, z], [Math.min(bl.x1, x + 12), CANAL.quay, z], 0.9, 3); cut(); } }
}
export function bridges(b, cut = () => {}) {
  for (let i = 0; i < 6; i++) { cut(); const x = X[i], h = z => T.nsHeight(i, 4, z), z0 = CANAL.z0 - 0.4, z1 = CANAL.z1 + 0.4, mid = (z0 + z1) / 2, n = 12;
    for (const s of [-1, 1]) { const xo = x + s * 9; b.col(0xb09c80, C.ASHLAR);
      for (let k = 0; k < n; k++) { const p = z0 + (z1 - z0) * k / n, q = z0 + (z1 - z0) * (k + 1) / n, arch = z => { const u = (z - mid) / ((z1 - z0) / 2 - 0.5); return Math.abs(u) >= 1 ? 0 : CANAL.y + 3.3 * Math.sqrt(1 - u * u); }; wall(b, [xo, p], [xo, q], Math.max(-0.2, arch(p)), Math.max(-0.2, arch(q)), h(p) + KERB, h(q) + KERB, s, 0); }
      for (let k = 0; k < n + 4; k++) { const p = z0 - 1.6 + (z1 - z0 + 3.2) * k / (n + 4), q = z0 - 1.6 + (z1 - z0 + 3.2) * (k + 1) / (n + 4), a = x + s * 8.68, c = x + s * 9.02, lo = Math.min(a, c), hi = Math.max(a, c), yp = h(p) + KERB, yq = h(q) + KERB; b.col(0xc4b193, C.STONE); wall(b, [lo, p], [lo, q], yp, yq, yp + 0.95, yq + 0.95, -1, 0); wall(b, [hi, p], [hi, q], yp - 0.4, yq - 0.4, yp + 0.95, yq + 0.95, 1, 0); b.col(0xd6c6a8, C.STONE); b.quad([lo - 0.06, yq + 0.97, q], [hi + 0.06, yq + 0.97, q], [hi + 0.06, yp + 0.97, p], [lo - 0.06, yp + 0.97, p]); }
      for (const z of [z0 - 1.6, z1 + 1.6, mid]) { const y = h(z) + KERB; b.col(0xcdb999, C.STONE).rbox(x + s * 8.85, y - 0.3, z, 0.62, 1.6, 0.62, 0.06); b.col(0x2b3336, C.METAL).cyl(x + s * 8.85, y + 1.3, z, 0.07, 0.05, 1.5, 6, false); b.col(0xffdf9e, C.LAMP).cyl(x + s * 8.85, y + 2.75, z, 0.16, 0.2, 0.36, 8, true, true); b.col(0x2b3336, C.METAL).cyl(x + s * 8.85, y + 3.1, z, 0.24, 0.02, 0.22, 8); } }
    // vault below
    b.col(0x8f7f69, C.ASHLAR); const m = 10; for (let k = 0; k < m; k++) { const t0 = Math.PI * k / m, t1 = Math.PI * (k + 1) / m, r = (z1 - z0) / 2 - 0.5, p = [mid - Math.cos(t0) * r, CANAL.y + Math.sin(t0) * 3.3], q = [mid - Math.cos(t1) * r, CANAL.y + Math.sin(t1) * 3.3]; b.quad([x - 9, p[1], p[0]], [x + 9, p[1], p[0]], [x + 9, q[1], q[0]], [x - 9, q[1], q[0]]); }
    b.col(0x2b6a63, C.WATER).ground(x - 9, z0 - 0.5, x + 9, z1 + 0.5, CANAL.y);
  }
}
/** park paths as ribbons over the lawn */
export function paths(b, cut = () => {}) {
  const g = T.groundAt; for (const p of MAP.paths) for (let k = 1; k < p.length; k++) { if (k === 1) cut();
    const [x0, z0] = p[k - 1], [x1, z1] = p[k], L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.3) continue; const n = Math.max(1, Math.ceil(L / 1.1)), ux = (x1 - x0) / L, uz = (z1 - z0) / L, w = 1.15; if (![0.15, 0.5, 0.85].some(t => T.surfaceAt(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t) === 'grass')) continue;
    for (let i = 0; i < n; i++) { const a = [x0 + ux * L * i / n, z0 + uz * L * i / n], c = [x0 + ux * L * (i + 1) / n, z0 + uz * L * (i + 1) / n], m = [(a[0] + c[0]) / 2, (a[1] + c[1]) / 2]; if (T.surfaceAt(...m) !== 'grass') continue; const ya = g(...a), yc = g(...c), steep = Math.abs(yc - ya) / (L / n) > 0.24;
      const q = (pt, s) => [pt[0] - uz * w * s, 0, pt[1] + ux * w * s];
      if (steep) { const up = yc > ya, y = Math.max(ya, yc) + 0.03, A = q(a, 1), B = q(c, 1), Cc = q(c, -1), Dd = q(a, -1); for (const v of [A, B, Cc, Dd]) v[1] = y; b.col(0xc3b295, C.STONE).quad(A, B, Cc, Dd); const e = up ? a : c, E = q(e, 1), F = q(e, -1), lo = Math.min(ya, yc) - 0.05; b.ao = 0.6; if (up) b.quad([F[0], lo, F[2]], [E[0], lo, E[2]], [E[0], y, E[2]], [F[0], y, F[2]]); else b.quad([E[0], lo, E[2]], [F[0], lo, F[2]], [F[0], y, F[2]], [E[0], y, E[2]]); for (const s of [-1, 1]) { const S = q(a, s), R = q(c, s), v = [[S[0], lo - 0.2, S[2]], [R[0], lo - 0.2, R[2]], [R[0], y, R[2]], [S[0], y, S[2]]]; b.quad(...(s > 0 ? v.reverse() : v)); } b.ao = 1; }
      else { const P = [q(a, 1), q(c, 1), q(c, -1), q(a, -1)]; const gm = g(...m); for (const v of P) { const y = g(v[0], v[2]); v[1] = (T.surfaceAt(v[0], v[2]) === 'grass' ? y : Math.max(gm - 0.3, Math.min(y, gm + 0.04))) + 0.05; } b.col(COL.path, C.PAVER).quad(...P); b.col(0xb8a684, C.STONE); const D = P.map(v => [v[0], v[1] - 0.14, v[2]]); b.quad(D[0], P[0], P[1], D[1]); b.quad(D[1], P[1], P[0], D[0]); b.quad(D[2], P[2], P[3], D[3]); b.quad(D[3], P[3], P[2], D[2]); } }
  }
}
