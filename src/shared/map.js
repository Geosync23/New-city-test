// New City map. Pure data and geometry queries: no three.js, runs in node, the page and the worker.
import * as T from './map/terrain.js';
import { buildings, planCity, yawTo, toWorld, FACE } from './map/plan.js';
import { D, buildInteriors, solidRect } from './map/interiors.js';
import { VERSION, DISTRICTS, remap, districtOf } from './map/registry.js';
import { O, planOutdoor, at } from './map/outdoor.js';

planCity(); buildInteriors(buildings); 
for (const b of buildings) { // ordinary houses are closed boxes with a front door
  if (b.enter) continue;
  solidRect(b, b.y - 14, b.y + b.h, { b: b.id, box: true });
  b.doors.push({ id: b.id + '.door', x: b.ox, y: b.y, z: b.oz, yaw: b.rot, rot: b.rot, kind: 'main' });
}
planOutdoor();

const { groundAt, surfaceAt, X, Z, HALF, LIMIT } = T;
export { groundAt, surfaceAt };
export const groundY = groundAt;

// ---- retaining walls and railings where open ground drops
export const drops = []; // {x0,z0,x1,z1,yLow,yHigh,rail}
(function () {
  const seen = new Set(), S = 1;
  for (const b of T.BLOCKS) for (const q of b.zones) {
    if (q.surf === 'floor' || q.y === undefined) continue;
    for (const [side, fx, lo, hi] of [['x', q.x0, q.z0, q.z1], ['x', q.x1, q.z0, q.z1], ['z', q.z0, q.x0, q.x1], ['z', q.z1, q.x0, q.x1]]) {
      const n = Math.max(1, Math.round((hi - lo) / S));
      for (let k = 0; k < n; k++) {
        const a = lo + (hi - lo) * k / n, c = lo + (hi - lo) * (k + 1) / n, m = (a + c) / 2, key = side + fx.toFixed(2) + ':' + m.toFixed(1); if (seen.has(key)) continue; seen.add(key);
        const p = side === 'x' ? [fx - 0.12, m] : [m, fx - 0.12], r = side === 'x' ? [fx + 0.12, m] : [m, fx + 0.12];
        if (buildings.some(h => !h.open && m > (side === 'x' ? h.z0 : h.x0) && m < (side === 'x' ? h.z1 : h.x1) && fx > (side === 'x' ? h.x0 : h.z0) - 0.4 && fx < (side === 'x' ? h.x1 : h.z1) + 0.4)) continue;
        const yp = groundAt(...p), yr = groundAt(...r), d = Math.abs(yp - yr); if (d < 0.32) continue;
        const s = yp > yr ? -1 : 1, off = 0.12, e = { axis: side === 'x' ? 'z' : 'x', at: fx, a, c, lo: Math.min(yp, yr), hi: Math.max(yp, yr), up: s };
        drops.push(e);
        solidRect(side === 'x' ? { x0: fx - off, x1: fx + off, z0: a, z1: c } : { x0: a, x1: c, z0: fx - off, z1: fx + off }, e.lo - 1, e.hi + 0.95, { drop: true });
      }
    }
  }
})();
// bridge parapets
for (let i = 0; i < 6; i++) for (const s of [-1, 1]) for (let z = T.CANAL.z0 - 0.5; z < T.CANAL.z1 + 0.5; z += 2) { const y = T.nsHeight(i, 4, z + 1) + 0.14; solidRect({ x0: X[i] + s * 8.85 - 0.15, x1: X[i] + s * 8.85 + 0.15, z0: z, z1: z + 2 }, y - 4, y + 1, { parapet: true }); }
// cheek walls of Cooper's Steps
for (let k = 0; k < 4; k++) for (const s of [-1, 1]) { const L = 62 / 4, a = -116 + k * L + L * 0.36 - 0.3, b = -116 + k * L + L * 0.70 + 0.3, n = 6; for (let q = 0; q < n; q++) { const z0 = a + (b - a) * q / n, z1 = a + (b - a) * (q + 1) / n, y = groundAt(-40, z1); solidRect({ x0: X[2] + s * 4.6 - 0.3, x1: X[2] + s * 4.6 + 0.3, z0, z1 }, y - 3, groundAt(-40, z0) + 0.7, { cheek: true }); } }
// quay edge: a low coping, open for looking at the water, not for falling in
for (let c = 0; c < 5; c++) { const b = T.BLOCK('r4c' + c); for (const z of [T.CANAL.z0, T.CANAL.z1]) solidRect({ x0: b.x0, x1: b.x1, z0: z - 0.1, z1: z + 0.1 }, 0, T.CANAL.quay + 0.9, { quay: true }); }
for (const [x0, z0, x1, z1] of [[-215, -215, 215, -LIMIT + 0.4], [-215, LIMIT - 0.4, 215, 215], [-215, -215, -LIMIT + 0.4, 215], [LIMIT - 0.4, -215, 215, 215]]) solidRect({ x0, z0, x1, z1 }, -50, 100, { edge: true });
for (const t of O.trees) solidRect({ x0: t.x - 0.18, x1: t.x + 0.18, z0: t.z - 0.18, z1: t.z + 0.18 }, t.y - 1, t.y + 3, { thin: true });
for (const p of O.props) {
  const sq = r => solidRect({ x0: p.x - r, x1: p.x + r, z0: p.z - r, z1: p.z + r }, p.y - 1, p.y + 2.5, { prop: p.kind });
  if (p.kind === 'lamp') solidRect({ x0: p.x - 0.1, x1: p.x + 0.1, z0: p.z - 0.1, z1: p.z + 0.1 }, p.y - 1, p.y + 4, { thin: true });
  else if (p.kind === 'bench') { const s = Math.abs(Math.sin(p.yaw)), c = Math.abs(Math.cos(p.yaw)), hx = 0.9, hz = 0.28; D.solids.push({ x: p.x, z: p.z, hx, hz, rot: p.yaw, y0: p.y - 0.5, y1: p.y + 0.46, prop: 'bench' }); }
  else if (p.solid === 'round') { sq(p.r * 0.72); D.solids.push({ x: p.x, z: p.z, hx: p.r * 0.72, hz: p.r * 0.72, rot: Math.PI / 4, y0: p.y - 1, y1: p.y + 2, prop: p.kind }); }
  else if (p.solid === 'stall') D.solids.push({ x: p.x, z: p.z, hx: 1.5, hz: 0.7, rot: p.yaw, y0: p.y - 1, y1: p.y + 2.4, prop: p.kind });
  else if (p.solid === 'box') sq(p.kind === 'playground' ? 1.6 : 0.45);
  else if (p.solid === 'pavilion') for (const a of [0.785, 2.356, 3.927, 5.498]) solidRect({ x0: p.x + Math.cos(a) * 4 - 0.2, x1: p.x + Math.cos(a) * 4 + 0.2, z0: p.z + Math.sin(a) * 4 - 0.2, z1: p.z + Math.sin(a) * 4 + 0.2 }, p.y - 1, p.y + 4, { prop: 'pavilion' });
  else if (p.front || ['poster_column', 'newsbox', 'phonebox', 'crates_small', 'planter_box'].includes(p.kind)) { if (!['cat_sit', 'hopscotch', 'pots'].includes(p.kind)) sq(p.kind === 'cafe_set' ? 0.34 : 0.3); }
  else if (['bin', 'hydrant', 'postbox', 'telescope', 'planter_tree'].includes(p.kind)) sq(p.kind === 'planter_tree' ? 0.7 : 0.25);
}
// what stands in the yards (centre offsets and half sizes)
const YARDBOX = { chess: [[-2.4, -1.6, 0.1, 0.1], [2.4, -1.6, 0.1, 0.1], [-2.4, 1.6, 0.1, 0.1], [2.4, 1.6, 0.1, 0.1]], garden: [[-3, -2.6, 1.2, 0.65], [0, -2.6, 1.2, 0.65], [3, -2.6, 1.2, 0.65], [-3, 0.4, 1.2, 0.65], [3, 0.4, 1.2, 0.65], [-5, 2.4, 0.35, 0.35], [5.6, -3, 1.1, 0.9]], workshop: [[0, -3.6, 2.7, 0.1], [-2.65, -2.6, 0.1, 1.0], [2.65, -2.6, 0.1, 1.0], [-1.2, -3.1, 1.1, 0.4], [-2.6, 0.6, 0.7, 0.3], [2.4, 1, 0.7, 0.3], [4.6, -0.4, 0.5, 0.5], [-5, -1.4, 0.4, 1]], children: [[-4.3, 0, 0.1, 1.3], [2.4, -0.4, 1.6, 1.6]], washing: [[3.6, 2.4, 0.4, 0.4]] };
for (const c of O.courts) for (const [x, z, a, b] of YARDBOX[c.kind]) solidRect({ x0: c.x + x - a, x1: c.x + x + a, z0: c.z + z - b, z1: c.z + z + b }, c.y - 1.5, c.y + 1, { prop: 'yard' });
for (const q of O.yard) if (!q.up) solidRect({ x0: q.x - 3.05, x1: q.x + 3.05, z0: q.z - 1.25, z1: q.z + 1.25 }, 4, 7.4, { prop: 'container' });
// columns of the elevated railway on the kerbs
export const viaduct = []; for (let x = -210; x <= 210; x += 10) for (const z of [114.15, 125.85]) { if (X.some(c => Math.abs(c - x) < 10)) continue; viaduct.push({ x, z, y: groundAt(x, z) }); solidRect({ x0: x - 0.3, x1: x + 0.3, z0: z - 0.3, z1: z + 0.3 }, -2, 10, { column: true }); }

// ---- spatial index
const CELL = 4, GN = 112, G0 = -GN * CELL / 2, solidGrid = new Map(), floorGrid = new Map();
const cellsOf = (x0, z0, x1, z1, f) => { for (let i = Math.floor((x0 - G0) / CELL); i <= Math.floor((x1 - G0) / CELL); i++) for (let k = Math.floor((z0 - G0) / CELL); k <= Math.floor((z1 - G0) / CELL); k++) f(i * GN + k); };
const addTo = (g, k, v) => { const a = g.get(k); if (a) a.push(v); else g.set(k, [v]); };
D.solids.forEach(s => { if (s.rot) { s.c = Math.cos(s.rot); s.s = Math.sin(s.rot); } else { s.c = 1; s.s = 0; } const ex = Math.abs(s.hx * s.c) + Math.abs(s.hz * s.s) + 0.6, ez = Math.abs(s.hx * s.s) + Math.abs(s.hz * s.c) + 0.6; cellsOf(s.x - ex, s.z - ez, s.x + ex, s.z + ez, k => addTo(solidGrid, k, s)); });
D.floors.forEach((f, i) => { f.i = i; cellsOf(f.x0, f.z0, f.x1, f.z1, k => addTo(floorGrid, k, f)); });
const cellAt = (x, z) => Math.floor((x - G0) / CELL) * GN + Math.floor((z - G0) / CELL);
const enterable = buildings.filter(b => b.enter && !b.open);
const inFoot = (x, z) => { for (const b of enterable) if (x > b.x0 + 0.1 && x < b.x1 - 0.1 && z > b.z0 + 0.1 && z < b.z1 - 0.1) return b; return null; };
export const floorYAt = (f, x, z) => f.axis ? f.y0 + (f.y1 - f.y0) * (f.axis === 'x' ? (x - f.x0) / (f.x1 - f.x0) : (z - f.z0) / (f.z1 - f.z0)) : f.y0;
const STEP = 0.5;
export function floorAt(x, y, z, out = {}) {
  let best = -1e9, bf = null; const L = floorGrid.get(cellAt(x, z));
  if (L) for (const f of L) { if (x < f.x0 || x > f.x1 || z < f.z0 || z > f.z1) continue; const h = floorYAt(f, x, z); if (h <= y + STEP && h > best + 1e-4) { best = h; bf = f; } }
  if (!inFoot(x, z)) { const g = groundAt(x, z); if (g <= y + STEP + 0.2 && g >= best - 0.02 || !bf) { best = g; bf = null; } }
  else if (!bf) best = inFoot(x, z).y;
  out.y = best; out.b = bf ? bf.b : null; out.room = bf ? bf.room : null; return out;
}
export function solidsNear(x, z) { return solidGrid.get(cellAt(x, z)) || []; }
export function collide(x, y, z, r, doorsOpen) {
  let hit = false;
  for (let it = 0; it < 3; it++) {
    let moved = false; const L = solidGrid.get(cellAt(x, z)); if (!L) break;
    for (const s of L) {
      if (y + 0.35 >= s.y1 || y + 1.5 <= s.y0) continue;
      const dx = x - s.x, dz = z - s.z, lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c; // into the box frame
      const ax = Math.abs(lx) - s.hx, az = Math.abs(lz) - s.hz; if (ax >= r || az >= r) continue;
      let nx = 0, nz = 0, p;
      if (ax > 0 && az > 0) { const d = Math.hypot(ax, az); if (d >= r) continue; p = r - d; nx = Math.sign(lx) * ax / d; nz = Math.sign(lz) * az / d; }
      else if (ax > az) { p = r - ax; nx = Math.sign(lx) || 1; } else { p = r - az; nz = Math.sign(lz) || 1; }
      x += (nx * s.c + nz * s.s) * p; z += (-nx * s.s + nz * s.c) * p; hit = moved = true;
    }
    if (doorsOpen) for (const d of D.doors) { if (Math.abs(d.x - x) > 3 || Math.abs(d.z - z) > 3 || Math.abs(d.y - y) > 1.5 || doorsOpen(d.id)) continue; const c = Math.cos(d.yaw), s = Math.sin(d.yaw), dx = x - d.x, dz = z - d.z, lx = dx * c - dz * s, lz = dx * s + dz * c; if (Math.abs(lx) < d.w / 2 + r * 0.5 && Math.abs(lz) < r + 0.05) { const p = (lz < 0 ? -1 : 1) * (r + 0.05) - lz; x += s * p; z += c * p; hit = moved = true; } }
    if (!moved) break;
  }
  return { x, z, hit };
}
export function collideCar(x, z, yaw, hl, hw) { // three circles along the car
  const fx = -Math.sin(yaw), fz = -Math.cos(yaw), o = hl - hw; let px = 0, pz = 0, hit = false; const y = groundAt(x, z);
  for (const k of [o, 0, -o]) { const cx = x + fx * k, cz = z + fz * k, c = collide(cx, y, cz, hw); if (c.hit) { const dx = c.x - cx, dz = c.z - cz; if (Math.abs(dx) > Math.abs(px)) px = dx; if (Math.abs(dz) > Math.abs(pz)) pz = dz; hit = true; } }
  const l = Math.hypot(px, pz) || 1; return { x: x + px, z: z + pz, nx: px / l, nz: pz / l, hit };
}
export function buildingAt(x, z) { for (const b of buildings) if (!b.open && x >= b.x0 && x <= b.x1 && z >= b.z0 && z <= b.z1) return b; return null; }
export function roomAt(x, y, z) { const f = floorAt(x, y, z); return f.room; }

// ---- walk graph
const nav = { nodes: [], edges: [], place: [] }, bIndex = new Map(buildings.map((b, i) => [b.id, i]));
const node = (x, y, z, b = null) => { nav.nodes.push([x, y, z]); nav.place.push(b === null ? 0 : 1 + bIndex.get(b)); return nav.nodes.length - 1; };
const link = (a, b, kind, ref) => { if (a !== b) nav.edges.push(ref === undefined ? [a, b, kind] : [a, b, kind, ref]); };
const gnode = (x, z) => node(x, groundAt(x, z), z);
{
  const C = 7.25, corner = new Map(), lines = [];
  for (let i = 0; i < 6; i++) for (let j = 0; j < 6; j++) for (const sx of [-1, 1]) for (const sz of [-1, 1]) corner.set(`${i},${j},${sx},${sz}`, gnode(X[i] + sx * C, Z[j] + sz * C));
  const cn = (i, j, sx, sz) => corner.get(`${i},${j},${sx},${sz}`);
  for (const s of O.streets) for (const side of [-1, 1]) {
    if (s.axis === 'x') lines.push({ ax: true, at: Z[s.j] + side * C, a: X[s.i] + C, b: X[s.i + 1] - C, n0: cn(s.i, s.j, 1, side), n1: cn(s.i + 1, s.j, -1, side), t: [], kind: 'pave', s });
    else { const serp = s.kind === 'serpentine', off = serp ? 12.75 : C; lines.push({ ax: false, at: X[s.i] + side * off, a: Z[s.j] + C, b: Z[s.j + 1] - C, n0: cn(s.i, s.j, side, 1), n1: cn(s.i, s.j + 1, side, -1), t: serp ? [Z[s.j] + C + 0.01, Z[s.j + 1] - C - 0.01] : [], kind: 'pave', s }); }
  }
  // crossings
  for (const J of O.junctions) { const { i, j } = J; if (J.exit) continue; for (const [d, a, b] of [['n', [-1, -1], [1, -1]], ['s', [-1, 1], [1, 1]], ['w', [-1, -1], [-1, 1]], ['e', [1, -1], [1, 1]]]) link(cn(i, j, ...a), cn(i, j, ...b), T.drivable(T.armKind(i, j, d)) ? 'cross' : 'pave', J.id); }
  // zebras in mid-block
  for (const q of T.ZEBRAS) { const e = [-1, 1].map(s => { const l = lines.find(l => l.ax && Math.abs(l.at - (Z[q.j] + s * C)) < 0.01 && q.x > l.a && q.x < l.b), n = gnode(q.x, l.at); l.t.push([q.x, n]); return n; }); link(e[0], e[1], 'cross'); }
  // doors and stops attach to the pavement line in front
  const attach = (id, x, z) => { let best = null, bd = 8; for (const l of lines) { const t = l.ax ? x : z, d = Math.abs((l.ax ? z : x) - l.at); if (t > l.a - 0.5 && t < l.b + 0.5 && d < bd) { bd = d; best = l; } } if (best) { const t = T.clamp(best.ax ? x : z, best.a + 0.1, best.b - 0.1), n = best.ax ? gnode(t, best.at) : gnode(best.at, t); best.t.push([t, n]); link(id, n, 'pave'); return true; } return false; };
  const quay = []; // doors on the promenade
  const outs = [];
  for (const b of buildings) if (!b.open) for (const d of b.doors) { const f = [-Math.sin(d.yaw), -Math.cos(d.yaw)], x = d.x + f[0] * 0.95, z = d.z + f[1] * 0.95; d.out = d.node = gnode(x, z); outs.push(d); if (b.z1 > 128 && b.z0 > 128 || b.id === 'observatory') quay.push(d); else if (b.id === 'theatre' && d.id === 'theatre.dockdoor') { const m = gnode(25, -15); link(d.out, m, 'path'); attach(m, 29.5, -15); } else if (b.id === 'theatre' && d.id !== 'theatre.stagedoor') quay.push(d); else if (b.id === 'depot' && d.kind === 'service') quay.push(d); else if (b.id === 'depot') quay.push(d); else if (!attach(d.out, x, z)) quay.push(d); }
  for (const s of O.busStops) { s.walk = s.node = gnode(s.x, s.z); attach(s.walk, s.x, s.z); s.spots = []; for (let k = 0; k < 5; k++) { const c = Math.cos(s.yaw), q = -Math.sin(s.yaw), o = (k - 2) * 0.9; s.spots.push([s.x + c * o, s.y, s.z + q * o]); } }
  // park paths, joined where they share points, tied to pavements at the ends
  const pn = new Map(), key = p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`, pnode = p => { if (!pn.has(key(p))) pn.set(key(p), gnode(p[0], p[1])); return pn.get(key(p)); };
  O.paths.push([[144, 97], [133.5, 97], [129.2, 97]], [[144, 97], [177.6, 97], [177.6, 81], [177.6, 79]], [[144, 97], [137, 90], [136.5, 72], [136.6, 64]], [[8, 26], [-1, 29.4], [-1, 32.75]], [[-1, 29.4], [-1, 23.4]], [[-1, 23.4], [-6, 23.4]], [[-1, 23.4], [4, 23.4]], [[-150, -160.5], [-158, -161.5], [-158, -162.4]], [[-1, 187.4], [-1, 189]], [[-86, 185.6], [-84, 187]], [[80, 190], [80, 189.4]], [[165, 109], [165, 104], [160, 97]], [[144, 97], [160, 97], [177.6, 97]], [[26, -4], [25.5, -26], [23, -28.2]]);
  for (const p of O.paths) for (const e of [p[0], p[p.length - 1]]) for (const o of O.paths) if (o !== p && !o.some(q => key(q) === key(e))) for (let k = 1; k < o.length; k++) { // T junctions
    const a = o[k - 1], b = o[k], dx = b[0] - a[0], dz = b[1] - a[1], t = ((e[0] - a[0]) * dx + (e[1] - a[1]) * dz) / (dx * dx + dz * dz || 1);
    if (t > 0 && t < 1 && Math.hypot(a[0] + dx * t - e[0], a[1] + dz * t - e[1]) < 0.8) { o.splice(k, 0, e); break; }
  }
  for (const p of O.paths) for (let k = 1; k < p.length; k++) {
    const a = p[k - 1], b = p[k], n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 6)); let prev = pnode(a);
    for (let q = 1; q <= n; q++) { const c = [a[0] + (b[0] - a[0]) * q / n, a[1] + (b[1] - a[1]) * q / n], m = pnode(c); const st = T.surfaceAt((c[0] + nav.nodes[prev][0]) / 2, (c[1] + nav.nodes[prev][2]) / 2), dy = Math.abs(nav.nodes[m][1] - nav.nodes[prev][1]); link(prev, m, st === 'stairs' || dy > 1.6 ? 'stairs' : 'path'); prev = m; }
  }
  for (const p of O.paths) for (const e of [p[0], p[p.length - 1]]) { const s = T.surfaceAt(...e); if (s === 'pave' && !attach.done?.has(key(e))) attach(pnode(e), e[0], e[1]); }
  for (const l of lines) {
    const n = Math.max(1, Math.round((l.b - l.a) / 7)); for (let k = 1; k < n; k++) { const t = l.a + (l.b - l.a) * k / n; if (!l.t.some(q => Math.abs((q[0] ?? q) - t) < 2)) l.t.push(t); }
    const L = l.t.map(t => typeof t === 'number' ? [t, l.ax ? gnode(t, l.at) : gnode(l.at, t)] : t).sort((a, b) => a[0] - b[0]); let prev = l.n0;
    const kind = l.s.kind === 'serpentine' || l.s.kind === 'steps' ? 'stairs' : l.s.kind === 'bridge' ? 'bridge' : 'pave';
    for (const [, id] of L) { link(prev, id, kind); prev = id; } link(prev, l.n1, kind);
    if (l.s.kind === 'steps') l.nodes = L;
  }
  const nearOut = (x, z, not, r = 14) => { let b = -1, bd = r; for (let k = 0; k < nav.nodes.length; k++) { if (not.has(k) || nav.place[k]) continue; const p = nav.nodes[k], d = Math.hypot(p[0] - x, p[2] - z); if (d < bd) { bd = d; b = k; } } return b; };
  const doorNodes = new Set(outs.map(d => d.out));
  for (const d of quay) { const p = nav.nodes[d.out], n = nearOut(p[0], p[2], doorNodes, 30); if (n >= 0) link(d.out, n, 'path'); }
  for (const s of O.sights) { const m = gnode(s.x, s.z); s.walk = s.node = m; const n = nearOut(s.x, s.z, new Set([m, ...doorNodes, ...O.sights.map(q => q.node).filter(q => q !== undefined)]), 40); if (n >= 0) link(m, n, 'path'); }
}
// indoors: a lattice on every walkable floor, linked where a person fits through
function free(x, y, z, r, skip) { const L = solidGrid.get(cellAt(x, z)); if (L) for (const s of L) { if (y + 0.35 >= s.y1 || y + 1.5 <= s.y0 || skip && skip(s)) continue; const dx = x - s.x, dz = z - s.z, ax = Math.max(0, Math.abs(dx * s.c - dz * s.s) - s.hx), az = Math.max(0, Math.abs(dx * s.s + dz * s.c) - s.hz); if (ax * ax + az * az < r * r) return false; } return true; }
const fo = {};
export function walkable(a, b, skip, r = 0.24) { const d = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.ceil(d / 0.22); let y = a[1]; for (let k = 1; k <= n; k++) { const t = k / n, x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t; floorAt(x, y, z, fo); if (Math.abs(fo.y - y) > 0.42) return false; y = fo.y; if (!free(x, y, z, r, skip)) return false; } return Math.abs(y - b[1]) < 0.4; }
export const stats = { loose: [] };
{
  const near = new Map(), K = 2, hk = (x, z) => Math.floor(x / K) * 4096 + Math.floor(z / K), reg = id => { const p = nav.nodes[id]; addTo(near, hk(p[0], p[2]), id); };
  const around = function* (p, r) { const n = Math.ceil(r / K); for (let i = -n; i <= n; i++) for (let k = -n; k <= n; k++) { const L = near.get(hk(p[0] + i * K, p[2] + k * K)); if (L) yield* L; } };
  const G = 1.15;
  for (const f of D.floors) {
    if (f.nogrid) continue; const w = f.x1 - f.x0, d = f.z1 - f.z0, nx = Math.max(1, Math.round(w / G)), nz = Math.max(1, Math.round(d / G));
    for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) { const x = f.x0 + (i + 0.5) * w / nx, z = f.z0 + (k + 0.5) * d / nz, y = floorYAt(f, x, z); floorAt(x, y + 0.02, z, fo); if (Math.abs(fo.y - y) > 0.03 || !free(x, y, z, 0.28)) continue; let dup = false; for (const o of around([x, y, z], 0.4)) { const q = nav.nodes[o]; if (Math.hypot(q[0] - x, q[2] - z) < 0.35 && Math.abs(q[1] - y) < 0.3) { dup = true; break; } } if (!dup) reg(node(x, y, z, f.b)); }
  }
  const first = nav.nodes.length, lattice = [...near.values()].flat();
  const tie = (id, r, skip, kind = 'inside', max = 8, only) => { const p = nav.nodes[id], c = []; for (const o of around(p, r)) if (o !== id && (!only || only(o))) { const q = nav.nodes[o], d = Math.hypot(q[0] - p[0], q[2] - p[2]); if (d <= r && Math.abs(q[1] - p[1]) < 1.7) c.push([d, o]); } c.sort((a, b) => a[0] - b[0]); let n = 0; for (const [, o] of c) { if (n >= max) break; if (walkable(nav.nodes[o], p, skip) && walkable(p, nav.nodes[o], skip)) { link(id, o, kind); n++; } } return n; };
  for (const id of lattice) tie(id, 1.75, null, 'inside', 9, o => o > id);
  // doors: node in the opening, one each side
  D.doors.forEach((d, di) => {
    if (d.kind === 'lift' || d.id.startsWith('apartment.nb')) return; const f = [-Math.sin(d.yaw), -Math.cos(d.yaw)]; d.nodes = [];
    const floorHere = (x, z) => floorAt(x, d.y + 0.1, z, fo).y; const m = node(d.x, floorHere(d.x, d.z), d.z, d.b); d.nav = m;
    for (const s of [1, -1]) { const x = d.x + f[0] * 0.7 * s, z = d.z + f[1] * 0.7 * s, bd = buildings[bIndex.get(d.b)].doors.find(q => q.id === d.id); if (s > 0 && bd) { link(m, bd.out, 'door', di); d.nodes.push(bd.out); continue; } const q = node(x, floorHere(x, z), z, d.b); link(m, q, 'door', di); d.nodes.push(q); if (!tie(q, 2, null) && !d.van) stats.loose.push('door ' + d.id); }
  });
  const chainNode = new Map();
  for (const c of D.chains) { const ids = c.pts.map(p => { const n = node(...p, c.b); chainNode.set(p.map(v => v.toFixed(2)).join(), n); return n; }); for (let k = 1; k < ids.length; k++) link(ids[k - 1], ids[k], c.kind); for (const e of [ids[0], ids[ids.length - 1]]) if (!tie(e, 1.6, null, 'inside', 3)) stats.loose.push('chain ' + c.b); }
  for (const s of D.spots) {
    const c = chainNode.get([s.x, s.y, s.z].map(v => v.toFixed(2)).join()); if (c !== undefined) { s.node = c; continue; }
    s.node = node(s.x, s.y, s.z, s.b); const over = b => Math.abs((s.x - b.x) * b.c - (s.z - b.z) * b.s) < b.hx + 0.26 && Math.abs((s.x - b.x) * b.s + (s.z - b.z) * b.c) < b.hz + 0.26 && b.item;
    const real = { ...nav.nodes[s.node] }; floorAt(s.x, s.y, s.z, fo); const keep = nav.nodes[s.node][1]; nav.nodes[s.node][1] = fo.y;
    if (!tie(s.node, 2.4, over, 'inside', 3) ) { let b = -1, bd = 3.2; for (const o of around(nav.nodes[s.node], 3.2)) { const q = nav.nodes[o], d = Math.hypot(q[0] - s.x, q[2] - s.z); if (d < bd && Math.abs(q[1] - keep) < 0.9) { bd = d; b = o; } } if (b >= 0) link(s.node, b, 'inside'); else if (!s.id.includes('vanbay') && !s.id.includes('dock_in')) stats.loose.push('spot ' + s.id); if (b >= 0 && !s.seat && !s.bed) stats.loose.push('spot~ ' + s.id); else if (b < 0) { let m = -1, md = 25; for (let k = 0; k < first; k++) if (!nav.place[k]) { const q = nav.nodes[k], d = Math.hypot(q[0] - s.x, q[2] - s.z); if (d < md) { md = d; m = k; } } if (m >= 0) link(s.node, m, 'path'); } }
    nav.nodes[s.node][1] = keep;
  }
  D.lifts.forEach((l, li) => { l.nodes = l.stops.map(s => D.spots.find(q => q.id === s.spot).node); for (let a = 0; a < l.nodes.length; a++) for (let b = a + 1; b < l.nodes.length; b++) link(l.nodes[a], l.nodes[b], 'lift', li); });
  // station stairs start on the street
  for (const b of buildings) if (b.kind === 'station') for (const s of D.spots) if (s.b === b.id && s.kind === 'gate') { let m = -1, md = 12; for (let k = 0; k < first; k++) if (!nav.place[k]) { const q = nav.nodes[k], d = Math.hypot(q[0] - s.x, q[2] - s.z); if (d < md) { md = d; m = k; } } if (m >= 0) link(s.node, m, 'path'); else stats.loose.push('gate ' + s.id); }
}
// compressed adjacency
const N = nav.nodes.length, deg = new Int32Array(N + 1); for (const e of nav.edges) { deg[e[0]]++; deg[e[1]]++; }
const start = new Int32Array(N + 1); for (let i = 0; i < N; i++) start[i + 1] = start[i] + deg[i];
const fill = start.slice(), to = new Int32Array(nav.edges.length * 2), eid = new Int32Array(nav.edges.length * 2), cost = new Float32Array(nav.edges.length);
nav.edges.forEach((e, k) => { const a = nav.nodes[e[0]], b = nav.nodes[e[1]], d = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); cost[k] = e[2] === 'lift' ? 14 + Math.hypot(a[0] - b[0], a[2] - b[2]) : e[2] === 'cross' ? d + 5 : e[2] === 'stairs' ? d * 1.1 : d; to[fill[e[0]]] = e[1]; eid[fill[e[0]]++] = k; to[fill[e[1]]] = e[0]; eid[fill[e[1]]++] = k; });
nav.start = start; nav.to = to; nav.edgeOf = eid; nav.cost = cost;
const near2 = new Map(); nav.nodes.forEach((p, i) => addTo(near2, cellAt(p[0], p[2]), i));
export function nearestNode(x, y, z, max = 60) { const f = floorAt(x, y, z), pl = f.b ? 1 + bIndex.get(f.b) : 0; let b = -1, bd = 1e9; for (let r = 0; r * CELL < max; r++) { for (let i = -r; i <= r; i++) for (let k = -r; k <= r; k++) { if (Math.max(Math.abs(i), Math.abs(k)) !== r) continue; const L = near2.get(cellAt(x + i * CELL, z + k * CELL)); if (L) for (const n of L) { const p = nav.nodes[n], d = Math.hypot(p[0] - x, (p[1] - y) * 4, p[2] - z) + (nav.place[n] !== pl ? 6 : 0); if (d < bd) { bd = d; b = n; } } } if (b >= 0 && bd < (r) * CELL) break; } return b; }
const gs = new Float32Array(N), from = new Int32Array(N), fe = new Int32Array(N), stamp = new Int32Array(N), done = new Int32Array(N); let run = 0; const hn = [], hf = [];
const push = (n, f) => { let i = hn.length; hn.push(n); hf.push(f); while (i) { const p = (i - 1) >> 1; if (hf[p] <= f) break; hn[i] = hn[p]; hf[i] = hf[p]; i = p; } hn[i] = n; hf[i] = f; };
const pop = () => { const r = hn[0], n = hn.pop(), f = hf.pop(), L = hn.length; if (L) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= L) break; if (c + 1 < L && hf[c + 1] < hf[c]) c++; if (hf[c] >= f) break; hn[i] = hn[c]; hf[i] = hf[c]; i = c; } hn[i] = n; hf[i] = f; } return r; };
export const resolveNode = a => typeof a === 'number' ? a : typeof a === 'string' ? (SPOT(a)?.node ?? -1) : nearestNode(a.x, a.y, a.z);
// node path as plain ids; `block(edgeIndex)` true = closed
export function findNodes(a, b, block) {
  a = resolveNode(a); b = resolveNode(b); if (a < 0 || b < 0) return null; run++; hn.length = hf.length = 0; const t = nav.nodes[b], H = n => { const p = nav.nodes[n]; return Math.hypot(p[0] - t[0], p[2] - t[2]); };
  gs[a] = 0; stamp[a] = run; from[a] = -1; push(a, H(a));
  while (hn.length) { const n = pop(); if (done[n] === run) continue; done[n] = run; if (n === b) { const r = []; for (let k = b; k >= 0; k = from[k]) r.push(k); return r.reverse(); } for (let k = start[n]; k < start[n + 1]; k++) { const m = to[k]; if (done[m] === run || block && block(eid[k])) continue; const c = gs[n] + cost[eid[k]]; if (stamp[m] !== run || c < gs[m]) { stamp[m] = run; gs[m] = c; from[m] = n; fe[m] = eid[k]; push(m, c + H(m)); } } }
  return null;
}
export function findPath(a, b, block) {
  const r = findNodes(a, b, block); if (!r) return null;
  return r.map((n, i) => { const p = nav.nodes[n], o = { x: p[0], y: p[1], z: p[2], node: n, kind: 'walk' }; if (i) { const e = nav.edges[fe[n]]; o.kind = e[2]; o.ref = e[3]; if (e[2] === 'lift') { const l = D.lifts[e[3]]; o.lift = l.id; o.from = l.nodes.indexOf(r[i - 1]); o.to = l.nodes.indexOf(n); } if (e[2] === 'door') o.door = D.doors[e[3]].id; } return o; });
}

// ---- lanes
const laneMap = new Map(O.lanes.map(l => [l.id, l]));
export const lanePoint = (l, s) => at(typeof l === 'string' ? laneMap.get(l) : l, s);
export function nearestLane(x, z, yaw) { let best = null; for (const l of O.lanes) { if (l.conn) continue; for (let k = 1; k < l.pts.length; k++) { const a = l.pts[k - 1], b = l.pts[k], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz, t = T.clamp(((x - a.x) * dx + (z - a.z) * dz) / L2, 0, 1); let d = Math.hypot(a.x + dx * t - x, a.z + dz * t - z); if (yaw !== undefined && -Math.sin(yaw) * dx - Math.cos(yaw) * dz < 0) d += 8; if (!best || d < best.dist) best = { lane: l.id, s: l.cum[k - 1] + (l.cum[k] - l.cum[k - 1]) * t, dist: d }; } } return best; }
export function roadPath(la, sa, lb, sb) {
  if (la === lb && sb >= sa) return [la]; const Q = [{ id: la, g: 0, p: null }], best = new Map([[la, 0]]);
  while (Q.length) { Q.sort((a, b) => a.g - b.g); const q = Q.shift(); if (q.p && q.id === lb) { const r = []; for (let k = q; k; k = k.p) r.push(k.id); return r.reverse(); } const l = laneMap.get(q.id); for (const n of l.next) { const m = laneMap.get(n), g = q.g + l.len + (m.turn === 'l' ? 8 : m.turn === 'r' ? 3 : 0); if (n !== lb && best.has(n) && best.get(n) <= g) continue; best.set(n, g); Q.push({ id: n, g, p: q }); } }
  return null;
}

// ---- lookups
const spotMap = new Map(D.spots.map(s => [s.id, s])); for (const s of O.sights) spotMap.set(s.id, s);
const bMap = new Map(buildings.map(b => [b.id, b]));
export const SPOT = id => spotMap.get(id) || null;
export const B = id => bMap.get(id) || null;
export const spotsOf = (b, kind) => D.spots.filter(s => s.b === b && (!kind || s.kind === kind));
export const roomById = id => D.rooms.find(r => r.id === id) || null;
export const LANE = id => laneMap.get(id);
for (const r of D.rooms) { r.x = (r.x0 + r.x1) / 2; r.z = (r.z0 + r.z1) / 2; r.hx = (r.x1 - r.x0) / 2; r.hz = (r.z1 - r.z0) / 2; r.rot = 0; r.building = r.b; }
for (const st of O.rail.stations) { for (const p of st.platforms) p.spots = D.spots.filter(s => s.b === st.id && s.track === p.track).map(s => s.id); st.walk = SPOT(st.id + '.gaten').node; }
for (const s of D.spots) s.bi = bIndex.get(s.b);
for (const p of O.parking) p.node = nearestNode(p.x + Math.cos(p.yaw) * 2.3, p.y, p.z - Math.sin(p.yaw) * 2.3);

export const MAP = {
  version: VERSION, districts: DISTRICTS, districtOf, remap, /** names behind the indices, to be stored with a save */ order: () => ({ buildings: buildings.map(b => b.id), spots: D.spots.map(s => s.id), sights: O.sights.map(s => s.id), lifts: D.lifts.map(l => l.id), doors: D.doors.map(d => d.id), shelves: D.shelves.map(s => s.id), lanes: O.lanes.map(l => l.id), stops: O.busStops.map(s => s.id) }),
  size: 420, limit: LIMIT, X, Z, groundY: groundAt, groundAt, height: groundAt, surfaceAt, floorAt, collide, collideCar, solidsNear, findPath, findNodes, nearestNode, walkable, lanePoint, nearestLane, roadPath, buildingAt, roomAt, SPOT, B, LANE, spotsOf,
  terrain: T, blocks: T.BLOCKS, streets: O.streets, junctions: O.junctions, roads: O.roads, lanes: O.lanes, parking: O.parking, bus: { stops: O.busStops, loop: O.busLoop }, busStops: O.busStops, busLoop: O.busLoop, rail: O.rail,
  buildings, rooms: D.rooms, floors: D.floors, solids: D.solids, walls: D.walls, items: D.items, doors: D.doors, spots: D.spots, shelves: D.shelves, lifts: D.lifts, bays: D.bays,
  nav, sights: O.sights, parks: O.parks, courts: O.courts, yard: O.yard, poi: O.poi, trees: O.trees, props: O.props, paths: O.paths, drops, viaduct, canal: T.CANAL, peak: T.PEAK,
};
export default MAP;
