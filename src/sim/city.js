// Turns the shared map into what the simulation needs: a walking graph with route tables, spots by kind, driving lanes with junction curves.
export const wrapA = a => { a = (a + Math.PI) % (Math.PI * 2); return a < 0 ? a + Math.PI : a - Math.PI; };
export const yawOf = (dx, dz) => Math.atan2(-dx, -dz);
class Heap { constructor() { this.k = []; this.v = []; } get size() { return this.k.length; }
  push(k, v) { const K = this.k, V = this.v; let i = K.length; K.push(k); V.push(v); while (i) { const p = (i - 1) >> 1; if (K[p] <= k) break; K[i] = K[p]; V[i] = V[p]; i = p; } K[i] = k; V[i] = v; }
  pop() { const K = this.k, V = this.v, r = V[0], k = K.pop(), v = V.pop(), n = K.length; if (n) { let i = 0; for (; ;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; } K[i] = k; V[i] = v; } return r; } }
export const EK = { pave: 0, cross: 1, stairs: 2, path: 3, bridge: 4, door: 5, lift: 6, inside: 7 };
const MULTI = new Set(['dock_in', 'dockin', 'dock', 'chute', 'load', 'stock', 'basket', 'gate', 'barq']);
const COST = [1, 1.25, 1.5, 1.05, 1, 1, 1, 1];

/** polyline with arc length */
export class Curve {
  constructor(pts) { this.p = pts; this.l = [0]; for (let i = 1; i < pts.length; i++) this.l.push(this.l[i - 1] + Math.max(1e-4, Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][2] - pts[i - 1][2]))); this.len = this.l[pts.length - 1]; }
  at(s, o = {}) { const L = this.l, P = this.p; let i = 1; if (L.length > 12) { let a = 1, b = L.length - 1; while (a < b) { const m = (a + b) >> 1; if (L[m] < s) a = m + 1; else b = m; } i = a; } else while (i < L.length - 1 && L[i] < s) i++; const a = P[i - 1], b = P[i], d = L[i] - L[i - 1], t = (s - L[i - 1]) / d; o.x = a[0] + (b[0] - a[0]) * t; o.y = a[1] + (b[1] - a[1]) * t; o.z = a[2] + (b[2] - a[2]) * t; o.yaw = yawOf(b[0] - a[0], b[2] - a[2]); o.pitch = Math.atan2(b[1] - a[1], d); return o; }
  near(x, z) { let bd = 1e9, bs = 0; const P = this.p; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], dx = b[0] - a[0], dz = b[2] - a[2], q = dx * dx + dz * dz || 1e-6, t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[2]) * dz) / q)), d = Math.hypot(a[0] + dx * t - x, a[2] + dz * t - z); if (d < bd) { bd = d; bs = this.l[i - 1] + t * (this.l[i] - this.l[i - 1]); } } return { d: bd, s: bs }; }
}
const slice = (c, a, b) => { const o = [], e = c.at(a); o.push([e.x, e.y, e.z]); for (let i = 0; i < c.p.length; i++) if (c.l[i] > a + .3 && c.l[i] < b - .3) o.push(c.p[i]); const f = c.at(b); o.push([f.x, f.y, f.z]); return o; };
const offset = (pts, o) => pts.map((p, i) => { const a = pts[Math.max(0, i - 1)], b = pts[Math.min(pts.length - 1, i + 1)], dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz) || 1; return [p[0] - dz / l * o, p[1], p[2] + dx / l * o]; });
export function bezier(A, ya, B, yb, n = 9, k = .42) { const d = Math.hypot(A[0] - B[0], A[2] - B[2]) * k, a = [A[0] - Math.sin(ya) * d, A[2] - Math.cos(ya) * d], b = [B[0] + Math.sin(yb) * d, B[2] + Math.cos(yb) * d], o = []; for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t, c0 = u * u * u, c1 = 3 * u * u * t, c2 = 3 * u * t * t, c3 = t * t * t; o.push([c0 * A[0] + c1 * a[0] + c2 * b[0] + c3 * B[0], A[1] + (B[1] - A[1]) * t, c0 * A[2] + c1 * a[1] + c2 * b[1] + c3 * B[2]]); } return o; }
const segHit = (a, b, c, d) => { const r = [b[0] - a[0], b[2] - a[2]], s = [d[0] - c[0], d[2] - c[2]], k = r[0] * s[1] - r[1] * s[0]; if (Math.abs(k) < 1e-6) return null; const q = [c[0] - a[0], c[2] - a[2]], t = (q[0] * s[1] - q[1] * s[0]) / k, u = (q[0] * r[1] - q[1] * r[0]) / k; return t >= 0 && t <= 1 && u >= -.05 && u <= 1.05 ? t : null; };
const hits = (curve, a, b) => { const P = curve.p; for (let i = 1; i < P.length; i++) { const t = segHit(P[i - 1], P[i], a, b); if (t != null) return curve.l[i - 1] + t * (curve.l[i] - curve.l[i - 1]); } return -1; };

export class City {
  constructor(map) {
    this.map = map; const nv = this.floors(map), N = this.N = nv.nodes.length; this.nodes = nv.nodes; this.place = nv.place || new Array(N).fill(0);
    const deg = new Int32Array(N + 1); for (const [a, b] of nv.edges) { deg[a]++; deg[b]++; } this.off = new Int32Array(N + 1); for (let i = 0; i < N; i++) this.off[i + 1] = this.off[i] + deg[i];
    const M = this.off[N], fill = this.off.slice(); this.adj = new Int32Array(M); this.cost = new Float32Array(M); this.kind = new Uint8Array(M); this.ref = new Int32Array(M).fill(-1); this.dist2 = new Float32Array(M); this.crossings = [];
    for (const [a, b, k0, ref] of nv.edges) {
      const k = EK[k0] ?? 0, A = nv.nodes[a], B = nv.nodes[b], d = Math.max(.05, Math.hypot(A[0] - B[0], A[2] - B[2])); let r = -1; if (k === EK.cross) { r = this.crossings.length; this.crossings.push({ a: A, b: B, node: ref ?? -1, n: 0, lanes: [], conns: [], axis: 0, wait: 0 }); } else if (k === EK.door) r = ref ?? -1; else if (k === EK.lift) r = typeof ref === 'string' ? map.lifts.findIndex(l => l.id === ref) : ref ?? 0;
      const c = k === EK.lift ? 14 + Math.abs(A[1] - B[1]) * .5 : k === EK.door ? d + 22 : (d + (k === EK.stairs ? Math.abs(A[1] - B[1]) * .6 : 0)) * COST[k];
      for (const [u, v] of [[a, b], [b, a]]) { const i = fill[u]++; this.adj[i] = v; this.cost[i] = c; this.kind[i] = k; this.ref[i] = r; this.dist2[i] = d; }
    }
    this.tables = new Map();
    this.b = map.buildings; this.bIndex = new Map(this.b.map((b, i) => [b.id, i])); this.spots = []; this.byB = this.b.map(() => ({})); this.spotIx = new Map(); this.loose = {};
    for (const s of map.spots || []) this.addSpot({ ...s });
    this.sights = (map.sights || []).map(s => this.addSpot({ ...s, b: -1, sight: true }));
    this.grid(); this.lanesInit();
  }
  /** lifts also stop at the floors nobody has modelled: residents get out there and are home */
  floors(map) {
    const nav = { nodes: map.nav.nodes.slice(), edges: map.nav.edges.slice(), place: Array.from(map.nav.place || map.nav.nodes.map(() => 0)) }, ref = new Map((map.spots || []).map(s => [s.id, s])); this.liftStops = [];
    (map.lifts || []).forEach((l, li) => { const b = map.buildings.find(b => b.id === l.b), st = l.stops.map(s => ({ y: s.y, node: ref.get(s.spot).node, floor: s.floor, door: s.door, open: 1 })), base = nav.nodes[st[0].node]; for (let f = 1; b && f < b.floors; f++) { const y = b.y + (b.groundH || b.floorH) + (f - 1) * b.floorH; if (st.some(s => Math.abs(s.y - y) < 1)) continue; const n = nav.nodes.push([base[0], y, base[2]]) - 1; nav.place.push(map.buildings.indexOf(b) + 1); for (const s of st) nav.edges.push([s.node, n, 'lift', li]); st.push({ y, node: n, floor: f, door: null, open: 0 }); } this.liftStops.push(st); }); return nav;
  }
  addSpot(s) { s.i = this.spots.length; if (typeof s.b === 'string') s.b = this.bIndex.get(s.b); if (s.b == null) s.b = -1; if (s.node == null) s.node = this.nearest(s.x, s.z, s.y); s.p = s.b < 0 ? 0 : (this.place[s.node] || 0); s.yaw = s.yaw ?? s.rot ?? 0; s.y ??= this.nodes[s.node][1]; if (MULTI.has(s.kind) || s.kind === 'rack' && s.b >= 0 && this.b[s.b].kind === 'depot') s.multi = 1; this.spots.push(s); this.spotIx.set(s.id, s.i); const t = s.b >= 0 ? this.byB[s.b] : this.loose; (t[s.kind] ||= []).push(s); return s; }
  spot(id) { return this.spots[typeof id === 'number' ? id : this.spotIx.get(id)]; }
  of(b, kind) { return (b >= 0 ? this.byB[b][kind] : this.loose[kind]) || []; }
  buildings(kind) { const o = []; this.b.forEach((b, i) => { if (b.kind === kind) o.push(i); }); return o; }
  door(b, kind = 'main') { const d = this.b[b].doors; return d.find(q => q.kind === kind) || d[0]; }
  grid() { this.cell = new Map(); for (let i = 0; i < this.N; i++) { const n = this.nodes[i], k = Math.floor(n[0] / 16) * 4096 + Math.floor(n[2] / 16); let c = this.cell.get(k); if (!c) this.cell.set(k, c = []); c.push(i); } }
  nearest(x, z, y, place = -1) { if (!this.cell) this.grid(); let b = -1, bd = 1e9; const cx = Math.floor(x / 16), cz = Math.floor(z / 16); for (let r = 0; r < 9; r++) { for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) { if (Math.max(Math.abs(i), Math.abs(j)) !== r) continue; for (const k of this.cell.get((cx + i) * 4096 + cz + j) || []) { const n = this.nodes[k]; if (place >= 0 && this.place[k] !== place) continue; const d = Math.hypot(n[0] - x, n[2] - z) + (y == null ? 0 : Math.abs(n[1] - y) * 3); if (d < bd) { bd = d; b = k; } } } if (b >= 0 && bd < r * 16) break; } return b; }
  /** route table towards a node: hop[i] = which of i's neighbours to take (255 = none), d[i] = length */
  to(dest) {
    let t = this.tables.get(dest); this.use = (this.use || 0) + 1; if (t) { t.u = this.use; return t; } if (this.tables.size > 640) { const old = [...this.tables].sort((a, b) => a[1].u - b[1].u); for (let i = 0; i < 80; i++) this.tables.delete(old[i][0]); }
    // Dijkstra with a flat binary heap in shared arrays: this runs often, so no garbage
    const N = this.N, hop = new Uint8Array(N).fill(255), d = new Float32Array(N).fill(1e9), off = this.off, adj = this.adj, cost = this.cost, back = this.back ||= this.backs(), M = adj.length + 16, K = this.hk ||= new Float32Array(M), V = this.hv ||= new Int32Array(M); let n = 1; d[dest] = 0; K[0] = 0; V[0] = dest;
    while (n) {
      const u = V[0], ku = K[0], k = K[--n], v0 = V[n]; let i = 0; for (; ;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && K[c + 1] < K[c]) c++; if (K[c] >= k) break; K[i] = K[c]; V[i] = V[c]; i = c; } K[i] = k; V[i] = v0; if (ku > d[u]) continue;
      for (let e = off[u], z = off[u + 1]; e < z; e++) { const v = adj[e], f = Math.fround(ku + cost[e]); if (f < d[v]) { d[v] = f; hop[v] = back[e]; let j = n++; while (j) { const p = (j - 1) >> 1; if (K[p] <= f) break; K[j] = K[p]; V[j] = V[p]; j = p; } K[j] = f; V[j] = v; } }
    }
    this.built = (this.built || 0) + 1; t = { hop, d, u: this.use }; this.tables.set(dest, t); return t;
  }
  /** for every directed edge u->v: which of v's neighbours leads back to u */
  backs() { const o = this.off, A = this.adj, b = new Uint8Array(A.length); for (let u = 0; u < this.N; u++) for (let e = o[u]; e < o[u + 1]; e++) { const v = A[e]; for (let j = o[v]; j < o[v + 1]; j++) if (A[j] === u && this.kind[j] === this.kind[e]) b[e] = j - o[v]; } return b; }
  len(a, b) { return this.to(b).d[a]; }

  // ---- driving -------------------------------------------------------------------------------------------------
  lanesInit() {
    const R = this.map.roads, nodes = this.rn = R.nodes.map(n => ({ ...n, out: [], in: [], r: 3, res: [] })), ix = new Map(nodes.map((n, i) => [n.id, i])); this.rix = ix; this.lanes = []; this.conns = [];
    const arms = nodes.map(() => []); for (const e of R.edges) { arms[ix.get(e.a)].push(e); arms[ix.get(e.b)].push(e); }
    nodes.forEach((n, i) => { n.deg = arms[i].length; n.r = n.trim ?? (n.deg >= 2 && R.trim !== 0 ? 9.6 : n.deg < 2 ? 0 : n.deg === 2 && !n.lights ? 1.5 : Math.max(...arms[i].map(e => e.width)) / 2 + 3.4); });
    this.laneOf = new Map();
    for (const e of R.edges) {
      const a = ix.get(e.a), b = ix.get(e.b), c = new Curve(e.pts), ra = Math.min(nodes[a].r, c.len * .4), rb = Math.min(nodes[b].r, c.len * .4), mid = slice(c, ra, c.len - rb), o = e.lane ?? 1.75;
      const mk = (pts, f, t, dir) => { const L = { i: this.lanes.length, edge: e.id, dir, from: f, to: t, c: new Curve(offset(pts, o)), next: [], cross: [], vmax: e.speed ?? 9.5 }; L.len = L.c.len; L.axis = Math.abs(Math.sin(L.c.at(L.len).yaw)) > .7 ? 0 : 1; this.lanes.push(L); nodes[f].out.push(L.i); nodes[t].in.push(L.i); this.laneOf.set(e.id + ':' + dir, L.i); return L; };
      const A = mk(mid, a, b, 0), B = mk([...mid].reverse(), b, a, 1); A.opp = B.i; B.opp = A.i;
    }
    nodes.forEach((n, ni) => { for (const i of n.in) for (const j of n.out) {
      const A = this.lanes[i], B = this.lanes[j]; if (A.opp === j && n.deg > 1) continue; const p = A.c.at(A.len), q = B.c.at(0), t = wrapA(q.yaw - p.yaw), c = new Curve(A.opp === j ? [[p.x, p.y, p.z], [p.x - Math.sin(p.yaw) * 2, p.y, p.z - Math.cos(p.yaw) * 2], [q.x - Math.sin(p.yaw) * 2, q.y, q.z - Math.cos(p.yaw) * 2], [q.x, q.y, q.z]] : bezier([p.x, p.y, p.z], p.yaw, [q.x, q.y, q.z], q.yaw));
      const k = { i: this.conns.length, from: i, to: j, node: ni, c, len: c.len, turn: Math.abs(t) < .5 ? 0 : t > 0 ? 1 : -1, hit: [], cross: [], vmax: Math.abs(t) < .5 ? 8 : 4.2 }; this.conns.push(k); A.next.push(k.i);
    } });
    nodes.forEach((n, ni) => { const cs = this.conns.filter(c => c.node === ni); for (const a of cs) for (const b of cs) { if (a === b || a.from === b.from) continue; if (a.to === b.to) { a.hit.push(b.i); continue; } let m = 1e9; for (const p of a.c.p) for (const q of b.c.p) m = Math.min(m, Math.hypot(p[0] - q[0], p[2] - q[2])); for (let i = 1; i < a.c.p.length && m > 0; i++) if (hits(b.c, a.c.p[i - 1], a.c.p[i]) >= 0) m = 0; if (m < 2.1) a.hit.push(b.i); } });
    // zebra crossings against lanes and junction curves
    this.crossings.forEach((x, i) => { for (const L of this.lanes) { const s = hits(L.c, x.a, x.b); if (s >= 0) { L.cross.push({ x: i, s }); x.lanes.push([L.i, s]); x.axis = L.axis; } } for (const c of this.conns) { const s = hits(c.c, x.a, x.b); if (s >= 0) { c.cross.push({ x: i, s }); x.conns.push([c.i, s]); if (!x.lanes.length) x.axis = this.lanes[s < c.len / 2 ? c.from : c.to].axis; } } x.rn = this.rix.get(x.node) ?? -1; });
    for (const L of this.lanes) L.cross.sort((a, b) => a.s - b.s);
    this.lt = new Map(); this.bays = (this.map.parking || []).map((p, i) => this.mkBay(p, i, 'kerb'));
    this.exits = nodes.map((n, i) => n.exit || (n.deg === 1 && n.exit !== false) ? i : -1).filter(i => i >= 0 && nodes[i].out.length);
  }
  mkBay(p, i, kind) {
    const ls = this.lanes.filter(l => p.edge == null || l.edge === p.edge); let best = null; for (const L of ls) { const n = L.c.near(p.x, p.z); if (!best || n.d < best.d) best = { ...n, L }; } const { L } = best, s = Math.max(3, Math.min(L.len - 3, best.s)), at = L.c.at(s);
    const yaw = kind === 'kerb' ? at.yaw : p.yaw ?? p.rot ?? 0; // a kerb bay always points along its lane
    return { i, id: p.id, kind, par: kind === 'kerb', x: p.x, y: p.y ?? at.y, z: p.z, yaw, lane: L.i, s, node: p.node ?? this.nearest(p.x + (p.x - at.x) * .4, p.z + (p.z - at.z) * .4, p.y ?? at.y, 0), pitch: kind === 'kerb' ? at.pitch : 0 };
  }
  /** connector to take from each lane to reach lane dest */
  laneTo(dest) {
    let t = this.lt.get(dest); if (t) return t; const n = this.lanes.length, d = new Float32Array(n).fill(1e9), nx = new Int32Array(n).fill(-1), h = new Heap(), rev = this.rev ||= (() => { const r = this.lanes.map(() => []); for (const c of this.conns) r[c.to].push(c); return r; })(); d[dest] = 0; h.push(0, dest);
    while (h.size) { const u = h.pop(); for (const c of rev[u]) { const w = d[u] + this.lanes[u].len + c.len + (c.turn > 0 ? 14 : c.turn < 0 ? 5 : 0) + 8; if (w < d[c.from]) { d[c.from] = w; nx[c.from] = c.i; h.push(w, c.from); } } }
    t = { d, nx }; this.lt.set(dest, t); return t;
  }
  nearLane(x, z, y, room = 0) { let b = null; for (const L of this.lanes) { const n = L.c.near(x, z); n.s = Math.max(Math.min(room ? 16 : 5, L.len / 2), Math.min(L.len - Math.max(5, Math.min(room, L.len * .4)), n.s)); const at = L.c.at(n.s), d = Math.hypot(at.x - x, at.z - z) + (y == null ? 0 : Math.abs(at.y - y) * 2); if (!b || d < b.d) b = { d, s: n.s, lane: L.i }; } return b; }
}
