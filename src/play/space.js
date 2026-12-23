// Physical space for the player and the car: floors, walls, ledges. Pure maths, no three.js.
// solids {x,z,hx,hz,rot,y0,y1}; floors {x,z,hx,hz,rot,y0,y1,room}; both rotated by rot around y.
import { clamp } from './util.js';
const CELL = 6, key = (i, j) => i * 4096 + j;

class Grid {
  constructor(list) { this.m = new Map(); this.stamp = 0; this.out = []; for (const b of list) this.add(b); }
  add(b) {
    b._c = Math.cos(b.rot || 0); b._s = Math.sin(b.rot || 0); b._q = 0;
    const rx = Math.abs(b._c) * b.hx + Math.abs(b._s) * b.hz, rz = Math.abs(b._s) * b.hx + Math.abs(b._c) * b.hz; b._cells = [];
    for (let i = Math.floor((b.x - rx) / CELL); i <= Math.floor((b.x + rx) / CELL); i++) for (let j = Math.floor((b.z - rz) / CELL); j <= Math.floor((b.z + rz) / CELL); j++) {
      const k = key(i + 2048, j + 2048); if (!this.m.has(k)) this.m.set(k, []); this.m.get(k).push(b); b._cells.push(k);
    }
  }
  remove(b) { for (const k of b._cells || []) { const a = this.m.get(k), i = a.indexOf(b); if (i >= 0) a.splice(i, 1); } b._cells = []; }
  near(x, z, r) {
    const o = this.out; o.length = 0; const q = ++this.stamp;
    for (let i = Math.floor((x - r) / CELL); i <= Math.floor((x + r) / CELL); i++) for (let j = Math.floor((z - r) / CELL); j <= Math.floor((z + r) / CELL); j++) {
      const a = this.m.get(key(i + 2048, j + 2048)); if (a) for (const b of a) if (b._q !== q) { b._q = q; o.push(b); }
    }
    return o;
  }
}
/** world -> box local (rotation.y convention of three.js) */
const lx = (b, x, z) => (x - b.x) * b._c - (z - b.z) * b._s, lz = (b, x, z) => (x - b.x) * b._s + (z - b.z) * b._c;

export function createSpace(map) {
  const solids = new Grid(map.solids || []), floors = new Grid(map.floors || []);
  const groundY = map.groundY || (() => 0);
  const hit = { y: 0, room: null, floor: null };
  /** what is under the feet: the highest floor within reach, else the terrain. */
  function scan(x, z, y, step, tol) {
    let best = -1e9, f = null;
    for (const b of floors.near(x, z, tol)) {
      if (b.off) continue; const u = lx(b, x, z), v = lz(b, x, z); if (Math.abs(u) > b.hx + tol || Math.abs(v) > b.hz + tol) continue;
      const h = b.y0 + (b.y1 - b.y0) * clamp((v + b.hz) / (2 * b.hz)); if (h <= y + step && h > best) { best = h; f = b; }
    }
    hit.y = best; hit.floor = f; return f;
  }
  function under(x, z, y, step = 0.45) {
    let f = scan(x, z, y, step, 0.02), best = hit.y; const g = groundY(x, z);
    // terrain ends at the walls: the strip under a threshold belongs to the floor behind it
    if ((!f || best < y - 1.2) && (g > y + step || g < y - 0.3) && scan(x, z, y, step, 0.42) && hit.y > y - 1.2) { f = hit.floor; best = hit.y; }
    if (f && best > y - 1.2 && (f.room != null || best >= g - 0.05)) { hit.y = best; hit.floor = f; hit.room = f.room ?? null; return hit; }
    if (g <= y + step || !f) { hit.y = g; hit.floor = null; hit.room = null; return hit; }
    hit.y = best; hit.floor = f; hit.room = f.room ?? null; return hit;
  }
  /** push a circle out of every wall it touches. returns [x,z,nx,nz,touched,solid] in a shared array */
  const R = [0, 0, 0, 0, 0, null];
  function push(x, z, r, y0, y1, step = 0, skip = null) {
    let nx = 0, nz = 0, n = 0, who = null;
    for (let it = 0; it < 4; it++) {
      let deep = 0, px = 0, pz = 0, w = null;
      for (const b of solids.near(x, z, r)) {
        if (b.off || b === skip || b.y1 <= y0 + step || b.y0 >= y1) continue;
        const u = lx(b, x, z), v = lz(b, x, z), cu = clamp(u, -b.hx, b.hx), cv = clamp(v, -b.hz, b.hz); let du = u - cu, dv = v - cv, d = Math.hypot(du, dv), p;
        if (d >= r) continue;
        if (d > 1e-5) { p = r - d; du /= d; dv /= d; } else { const ex = b.hx - Math.abs(u), ez = b.hz - Math.abs(v); if (ex < ez) { p = r + ex; du = Math.sign(u) || 1; dv = 0; } else { p = r + ez; du = 0; dv = Math.sign(v) || 1; } }
        if (p > deep) { deep = p; w = b; px = du * b._c + dv * b._s; pz = -du * b._s + dv * b._c; }
      }
      if (!w) break; x += px * (deep + 1e-4); z += pz * (deep + 1e-4); nx += px * deep; nz += pz * deep; n++; who = w;
    }
    const l = Math.hypot(nx, nz) || 1; R[0] = x; R[1] = z; R[2] = nx / l; R[3] = nz / l; R[4] = n; R[5] = who; return R;
  }
  /** one walking step with walls, ledges and stairs. b = {x,y,z,r,h}; returns true if it moved as asked */
  const DEFL = [0, 0.45, -0.45, 0.9, -0.9, 1.3, -1.3];
  function walk(b, dx, dz, opt = {}) {
    const len = Math.hypot(dx, dz), n = Math.max(1, Math.ceil(len / 0.12)), step = opt.step ?? 0.45, drop = opt.drop ?? 1.6; let free = true; b.hitN = null;
    for (let i = 0; i < n; i++) {
      const sx = dx / n, sz = dz / n; let ok = false;
      for (const a of DEFL) {
        const c = Math.cos(a), s = Math.sin(a), k = a ? c : 1; const tx = b.x + (sx * c - sz * s) * k, tz = b.z + (sx * s + sz * c) * k;
        const p = push(tx, tz, b.r, b.y, b.y + b.h, step); const qx = p[0], qz = p[1], hitN = p[4] ? [p[2], p[3], p[5]] : null;
        const g = under(qx, qz, b.y, step); if (g.y > b.y + step || (!b.air && g.y < b.y - drop)) { free = false; continue; }
        if (hitN) { free = false; b.hitN = hitN; }
        b.x = qx; b.z = qz; if (!b.air) { b.g = g.y; b.room = g.room; b.floor = g.floor; } ok = true; break;
      }
      if (!ok) { free = false; break; }
      if (!b.air && b.g > b.y) b.y = b.g;
    }
    return free;
  }
  /** nearest hit of a segment with walls (0..1) or 1 */
  function ray(ax, ay, az, bx, by, bz, pad = 0) {
    let best = 1; const mx = (ax + bx) / 2, mz = (az + bz) / 2, r = Math.hypot(bx - ax, bz - az) / 2 + pad;
    for (const b of solids.near(mx, mz, r)) {
      if (b.off || b.thin || b.see) continue; const u0 = lx(b, ax, az), v0 = lz(b, ax, az), u1 = lx(b, bx, bz), v1 = lz(b, bx, bz); let t0 = 0, t1 = best;
      const slab = (o, d, lo, hi) => { if (Math.abs(d) < 1e-7) return o > lo && o < hi; let p = (lo - o) / d, q = (hi - o) / d; if (p > q) [p, q] = [q, p]; if (p > t0) t0 = p; if (q < t1) t1 = q; return t0 < t1; };
      if (slab(u0, u1 - u0, -b.hx - pad, b.hx + pad) && slab(v0, v1 - v0, -b.hz - pad, b.hz + pad) && slab(ay, by - ay, b.y0 - pad, b.y1 + pad) && t0 > 0) best = t0;
    }
    return best;
  }
  /** where a view ray meets the walkable world */
  function pick(o, d, max = 260, refY = null, room = null) {
    if (room != null) { // inside: the storey the player stands on
      const s = (refY - o.y) / d.y; if (s <= 0) return null; const x = o.x + d.x * s, z = o.z + d.z * s, s2 = (under(x, z, refY + 0.6, 0.6).y - o.y) / d.y; return { x: o.x + d.x * s2, y: o.y + d.y * s2, z: o.z + d.z * s2 };
    }
    const at = s => { const y = o.y + d.y * s; return y - under(o.x + d.x * s, o.z + d.z * s, y + 0.2, 0.3).y; }; let last = 0;
    for (let t = 1; t < max; t += 0.9) { if (at(t) <= 0) { let a = last, b = t; for (let i = 0; i < 12; i++) { const m = (a + b) / 2; if (at(m) <= 0) b = m; else a = m; } const x = o.x + d.x * b, z = o.z + d.z * b; return { x, y: under(x, z, o.y + d.y * b + 0.4).y, z }; } last = t; }
    return null;
  }
  return { solids, floors, groundY, under, push, walk, ray, pick, lx, lz, addSolid: b => (solids.add(b), b), removeSolid: b => solids.remove(b), addFloor: b => (floors.add(b), b), removeFloor: b => floors.remove(b) };
}
