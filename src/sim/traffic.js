// Cars, vans, cabs, buses and trucks on lanes: follow the leader, obey lamps, reserve junctions, give way at zebras, park for real.
import { VEH, VF, VLEN } from './const.js';
import { Curve, bezier, wrapA, yawOf } from './city.js';
const WB = VLEN.map(l => l * .62), T = {}, T2 = {};
const GREEN = 13, AMBER = 2, RED = 2, CYCLE = 2 * (GREEN + AMBER + RED);

export class Traffic {
  constructor(sim) { this.sim = sim; this.city = sim.city; this.v = sim.S.veh; this.obs = []; }
  add(kind, o = {}) { const v = { id: this.v.length, kind, len: VLEN[kind], colour: 0, mode: 'off', lane: -1, conn: -1, s: 0, v: 0, lat: 0, x: 0, y: -50, z: 0, yaw: 0, pitch: 0, steer: 0, rx: 0, rz: 0, flags: 0, load: 0, driver: -1, owner: -1, bay: -1, goal: null, there: true, hold: 0, stuck: 0, res: -1, pass: 0, riders: [], ...o }; this.v.push(v); return v; }
  putBay(v, b) { const B = this.city.bays[b]; this.freeBay(v); this.sim.S.bayBy[b] = v.id; Object.assign(v, { mode: 'bay', bay: b, x: B.x, y: B.y, z: B.z, yaw: B.yaw, pitch: B.pitch, v: 0, lane: -1, conn: -1, res: -1, there: true, goal: null, man: null }); }
  freeBay(v) { if (v.bay >= 0 && this.sim.S.bayBy[v.bay] === v.id) this.sim.S.bayBy[v.bay] = -1; v.bay = -1; }
  /** goal: {bay} | {lane,s} | {exit:node} */
  go(v, goal) { v.there = false; v.stuck = 0; const was = v.goal?.bay; if (was != null && was !== goal.bay && was !== v.bay && this.sim.S.bayBy[was] === v.id) this.sim.S.bayBy[was] = -1; if (goal.bay != null) { const B = this.city.bays[goal.bay], L = this.city.lanes[B.lane]; if (this.sim.S.bayBy[goal.bay] !== v.id) { if (this.sim.S.bayBy[goal.bay] >= 0) return false; this.sim.S.bayBy[goal.bay] = v.id; } const rev = this.backIn(B); v.goal = { bay: goal.bay, lane: B.lane, s: Math.max(4, Math.min(L.len - 1, B.s + (rev ? 9 : -4))) }; if (v.mode === 'bay' && v.bay === goal.bay) { v.there = true; v.goal = null; } }
    else if (goal.exit != null) { const l = this.city.rn[goal.exit].in[0]; v.goal = { lane: l, s: this.city.lanes[l].len - .5, exit: goal.exit }; } else { let s = goal.s; if (goal.kerb) for (const t of this.sim.transit?.stops || []) if (t.li === goal.lane && s > t.at - 14 && s < t.at + v.len + 4) { const n = this.city.lanes[goal.lane].len; s = t.at + v.len + 4.5 < n - 9 ? t.at + v.len + 4.5 : Math.max(v.len, t.at - 14); } /* never on a bus stop */ v.goal = { lane: goal.lane, s, kerb: goal.kerb, near: goal.near }; } return true; }
  backIn(B) { if (B.par) return false; const at = this.city.lanes[B.lane].c.at(B.s, T); return (-Math.sin(B.yaw)) * (B.x - at.x) + (-Math.cos(B.yaw)) * (B.z - at.z) < -1; }
  spawnExit(v, node) { const l = this.city.rn[node].out[0], L = this.city.lanes[l]; if (L.q.some(o => o.s - o.len < v.len + 3)) return false; const p = L.c.at(v.len, T); Object.assign(v, { mode: 'lane', lane: l, s: v.len, v: 6, lat: 0, yaw: p.yaw, rx: p.x + Math.sin(p.yaw) * WB[v.kind], rz: p.z + Math.cos(p.yaw) * WB[v.kind] }); this.pose(v, 0); L.q.push(v); return true; }
  lamp(n, t = this.sim.t) { const c = (t + n * 7) % CYCLE; return c < GREEN ? 0 : c < GREEN + AMBER ? 1 : c < GREEN + AMBER + RED ? 2 : c < 2 * GREEN + AMBER + RED ? 3 : c < 2 * GREEN + 2 * AMBER + RED ? 4 : 2; }
  lampLeft(n) { const c = (this.sim.t + n * 7) % CYCLE; return c < CYCLE / 2 ? GREEN - c : GREEN + CYCLE / 2 - c; }
  /** may a pedestrian step onto crossing x? */
  canCross(x, waited) {
    const X = this.city.crossings[x], n = X.rn >= 0 ? this.city.rn[X.rn] : null; if (n?.lights) { const want = X.axis === 0 ? 3 : 0; if (this.lamp(X.rn) !== want || this.lampLeft(X.rn) < 8) { if (waited < 45) return false; } }
    else if (waited < 7) for (const [c] of X.conns) { const C = this.city.conns[c], v = this.city.lanes[C.from].q[0]; if (v && v.stuck > 4 && !(v.hold > 0) && this.city.lanes[C.from].len - v.s < 3 && this.nextConn(v) === c) return false; } // let a car that has waited long enough go first
    for (const [l, s] of X.lanes) for (const v of this.city.lanes[l].q) { const d = s - v.s - 1; if (d < -v.len - .5) continue; if (d < .5) { if (waited < 25 || v.v > .5) return false; } else if (v.v > .6 && d < v.v * v.v / 5 + 2.5) return false; }
    for (const [c, s] of X.conns) { const C = this.city.conns[c]; for (const v of C.q || []) if (s - v.s - 1 > -v.len - .5 && (v.v > .3 || waited < 25)) return false; for (const v of this.city.lanes[C.to].q) if (v.res === c && v.s - v.len + 1 < s - C.len + .5 && (v.v > .3 || waited < 25)) return false; for (const v of this.city.lanes[C.from].q) if (v.res === c && v.v > 1.5 && this.city.lanes[C.from].len - v.s < v.v * v.v / 5 + 2) return false; }
    const pc = this.obs[0]; if (pc && Math.abs(pc.v) > 1) { const mx = (X.a[0] + X.b[0]) / 2 - pc.x, mz = (X.a[2] + X.b[2]) / 2 - pc.z, f = mx * -Math.sin(pc.yaw) + mz * -Math.cos(pc.yaw), r = Math.abs(mx * Math.cos(pc.yaw) - mz * Math.sin(pc.yaw)); if (f > -4 && f < pc.v * 2.2 + 3 && r < 6) return false; }
    return true;
  }
  mayEnter(v, k) { const r = this.enter(v, k); v.why = r === true ? '' : r; return r === true; }
  enter(v, k) {
    const c = this.city, K = c.conns[k], n = c.rn[K.node], force = v.stuck > 50; if (n.lights && !force) { const l = this.lamp(K.node), ax = c.lanes[K.from].axis; if (!(l === (ax === 0 ? 0 : 3) || (l === (ax === 0 ? 1 : 4) && v.v * v.v / 5 > c.lanes[K.from].len - v.s))) return 'lamp'; }
    for (const x of K.cross) if (c.crossings[x.x].n > 0) return 'peds';
    if (n.deg > 2 || n.lights) for (const o of n.res) if (o !== v && o.res >= 0 && c.conns[o.res].hit.includes(k)) { if (force && o.v < .1 && o.mode === 'lane' && o.s <= c.lanes[o.lane].len) continue; return 'conflict'; }
    const N = c.lanes[K.to]; let room = N.len; for (const o of N.q) room = Math.min(room, o.s - o.len + 1 + (o.v > 2 ? 4 : 0)); for (const o of n.res) if (o !== v && o.res >= 0 && c.conns[o.res].to === K.to && !(o.mode === 'lane' && o.lane === K.to)) room -= o.len + 1.5; if (room < v.len + .8 && !(force && room > v.len * .5)) return 'room';
    if (force) this.sim.S.stat.forced++;
    return true;
  }
  nextConn(v) { const c = this.city, L = c.lanes[v.lane], g = v.goal; if (g && g.lane === v.lane && g.s > v.s - 1) return -1; if (v.route) { const w = v.route[(v.ri + 1) % v.route.length]; return L.next.find(k => c.conns[k].to === w) ?? L.next[0]; } if (!g) return L.next[0]; const t = c.laneTo(g.lane); if (g.lane !== v.lane) return t.nx[v.lane]; let b = -1, bd = 1e9; for (const k of L.next) { const d = t.d[c.conns[k].to] + c.conns[k].len; if (d < bd) { bd = d; b = k; } } return b; }
  update(dt) {
    const c = this.city, S = this.sim.S; for (const L of c.lanes) { if (L.q) L.q.length = 0; else L.q = []; } for (const k of c.conns) if (k.q) k.q.length = 0; else k.q = []; for (const n of c.rn) n.res.length = 0;
    this.passers = [];
    for (const v of this.v) { if (v.mode === 'lane') { c.lanes[v.lane].q.push(v); if (v.pass) this.passers.push(v); } else if (v.mode === 'conn') c.conns[v.conn].q.push(v); else if (v.mode === 'man' && v.man.lane >= 0) { v.s = v.man.s; c.lanes[v.man.lane].q.push(v); } if (v.res >= 0) c.rn[c.conns[v.res].node].res.push(v); }
    for (const L of c.lanes) if (L.q.length > 1) L.q.sort((a, b) => b.s - a.s);
    for (const v of this.v) {
      if (v.mode === 'off' || v.mode === 'rail') continue; if (v.mode === 'bay' || v.mode === 'free') { v.flags = (v.flags & ~(VF.BRAKE | VF.LEFT | VF.RIGHT | VF.LIGHTS)) | VF.PARKED; v.v = 0; if (v.mode === 'bay' && v.goal && !v.there && !v.wait) this.leaveBay(v); continue; } if (v.mode === 'player') continue;
      v.flags &= ~VF.PARKED; if (v.mode === 'man') { this.manStep(v, dt); continue; } this.drive(v, dt);
    }
  }
  leaveBay(v) {
    const B = this.city.bays[v.bay], L = this.city.lanes[B.lane], fwdOut = B.par || this.backIn(B), wb = WB[v.kind], sc = fwdOut ? Math.min(L.len - wb, B.s + 8) : Math.max(wb, B.s - 5); v.stuck += .1; const need = v.stuck > 30 ? 4 : 13;
    for (const o of L.q) { if (o.s - o.len < sc + v.len / 2 + 1 && o.s + 1 + (o.v > .5 || v.stuck < 15 ? need * Math.min(1, .3 + o.v / 6) : .5) > sc - v.len / 2) return; }
    for (const x of L.cross) if (this.city.crossings[x.x].n && Math.abs(x.s - sc) < v.len / 2 + 2) return;
    const p = L.c.at(sc); v.man = { a: [v.x, v.y, v.z], b: [p.x, p.y, p.z], ya: v.yaw, yb: p.yaw, pa: v.pitch, pb: p.pitch, rev: !fwdOut, t: 0, lane: B.lane, s: sc + wb / 2, out: true }; v.mode = 'man'; v.stuck = 0; this.freeBay(v); L.q.push(v); this.manCurve(v);
  }
  manCurve(v) { const m = v.man, f = m.rev ? Math.PI : 0; return m.c = new Curve(bezier(m.a, m.ya + f, m.b, m.yb + f, 12, .5)); }
  manStep(v, dt) {
    const m = v.man, c = m.c?.at ? m.c : this.manCurve(v), blocked = this.obstacle(v, m.rev ? -1 : 1) < 1.2; if (blocked) { v.stuck += dt; const o = this.obsHit; if (v.stuck > 6 && o.id >= 0 && this.v[o.id].mode === 'free') this.v[o.id].inWay = this.sim.S.t; } else v.stuck = 0; v.v = blocked ? 0 : Math.min(c.len > 16 ? 5 : 2.8, v.v + dt * 2, .5 + (c.len - m.t) * 1.2); m.t += v.v * dt; v.flags &= ~VF.BRAKE; if (!m.out && m.t > c.len * .55) m.lane = -1;
    const p = c.at(Math.min(m.t, c.len), T), w = m.t / c.len, y0 = v.yaw; let y = p.yaw + (m.rev ? Math.PI : 0); if (w > .75) y += wrapA(m.yb - y) * (w - .75) * 4; if (w < .15) y += wrapA(m.ya - y) * (1 - w / .15); v.x = p.x; v.y = p.y; v.z = p.z; const d = wrapA(y - y0); v.yaw = wrapA(y0 + Math.max(-1.2 * dt * 2, Math.min(1.2 * dt * 2, d))); v.steer = Math.max(-.6, Math.min(.6, d * 6)) * (m.rev ? -1 : 1); v.pitch = m.pa + (m.pb - m.pa) * Math.min(1, w);
    if (m.t >= c.len - .02) { v.yaw = m.yb; if (m.out) { v.mode = 'lane'; v.lane = m.lane; v.s = m.s; v.lat = 0; const wb = WB[v.kind]; v.rx = v.x + Math.sin(v.yaw) * wb / 2; v.rz = v.z + Math.cos(v.yaw) * wb / 2; v.ri = v.route ? v.route.indexOf(m.lane) : 0; } else { const b = v.goal.bay; v.goal = null; this.putBay(v, b); } v.man = null; }
  }
  /** metres to drive until lane l, position q */
  driveLen(v, l, q) { const c = this.city, B = v.mode === 'bay' ? c.bays[v.bay] : null, from = B ? B.lane : v.mode === 'conn' ? c.conns[v.conn].to : v.lane, s0 = B ? B.s : v.mode === 'conn' ? -c.conns[v.conn].len : v.s; if (from < 0) return 1e9; if (l === from && q > s0 + 8) return q - s0; let d = 1e9; for (const x of c.lanes[from].next) d = Math.min(d, c.conns[x].to === l ? 0 : c.laneTo(l).d[c.conns[x].to]); return d + (c.lanes[from].len - s0) + q + 12; }
  /** cannot get past what stands in the way: take another parking place */
  rethink(v) { const g = v.goal, c = this.city; if (!g || g.bay == null || c.bays[g.bay].kind !== 'kerb') return; const B = c.bays[g.bay]; let b = null, bd = 130; for (const q of c.bays) { if (q.kind !== 'kerb' || q.lane === v.lane || this.sim.S.bayBy[q.i] >= 0) continue; const d = Math.hypot(q.x - B.x, q.z - B.z); if (d < bd) { bd = d; b = q; } } if (b) { this.sim.S.bayBy[g.bay] = -1; this.go(v, { bay: b.i }); v.stuck = 26; } }
  /** puts a standing vehicle into the traffic at a place {lane,s} */
  onLane(v, l) { const L = this.city.lanes[l.lane]; if (L.q.some(o => o.id !== v.id && Math.abs(o.s - l.s) < 11)) return false; const p = L.c.at(l.s), wb = WB[v.kind]; Object.assign(v, { mode: 'lane', lane: l.lane, conn: -1, s: l.s, lat: 0, v: 0, res: -1, pass: 0, stuck: 0, hold: 0, yaw: p.yaw, rx: p.x + Math.sin(p.yaw) * wb, rz: p.z + Math.cos(p.yaw) * wb }); this.pose(v, 0); return true; }
  /** a car left in the road is pushed to the kerb by the warden once somebody has to wait for it */
  tow(v, away) { const c = this.city; let b = null, bd = away ? 1e9 : 26; for (const q of c.bays) { if (q.kind !== 'kerb' && q.kind !== 'keep' || this.sim.S.bayBy[q.i] >= 0) continue; const dx = q.x - v.x, dz = q.z - v.z, f = -dx * Math.sin(v.yaw) - dz * Math.cos(v.yaw), d = Math.hypot(dx, dz); if (!away && (f < 5 || Math.cos(q.yaw - v.yaw) < .7)) continue; if (d < bd) { bd = d; b = q; } } if (!b && !away) { /* no place within reach: the warden gets in and drives it round the corner */
      let L = null; for (const l of c.lanes) { const n = l.c.near(v.x, v.z), at = l.c.at(n.s); if (n.d < 4 && Math.cos(at.yaw - v.yaw) > .5 && n.s > 5 && n.s < l.len - 5 && (!L || n.d < L.d)) L = { ...n, l }; } if (!L) return false; let q = null, qd = 1e9; for (const B of c.bays) { if (B.kind !== 'kerb' || this.sim.S.bayBy[B.i] >= 0) continue; const d = Math.hypot(B.x - v.x, B.z - v.z) + (B.lane === L.l.i && B.s < L.s + 14 ? 200 : 0); if (d < qd) { qd = d; q = B; } } if (!q) return false; const wb = WB[v.kind]; Object.assign(v, { mode: 'lane', lane: L.l.i, conn: -1, s: L.s + wb / 2, lat: 0, v: 0, res: -1, pass: 0, stuck: 0, rx: v.x + Math.sin(v.yaw) * wb / 2, rz: v.z + Math.cos(v.yaw) * wb / 2 }); return this.go(v, { bay: q.i });
    }
    if (!b) return false; if (away) { this.putBay(v, b.i); return true; } this.sim.S.bayBy[b.i] = v.id; v.goal = { bay: b.i }; v.man = { a: [v.x, v.y, v.z], b: [b.x, b.y, b.z], ya: v.yaw, yb: b.yaw, pa: v.pitch || 0, pb: b.pitch, rev: false, t: 0, lane: -1, s: 0 }; v.mode = 'man'; v.v = 0; this.manCurve(v); return true; }
  /** distance to the player (car or on foot) straight ahead */
  obstacle(v, dir = 1) { let best = 99; for (const o of this.obs) { if (o.id === v.id) continue; const dx = o.x - v.x, dz = o.z - v.z; if (dx * dx + dz * dz > 900 || Math.abs(o.y - v.y) > 3) continue; const s = -Math.sin(v.yaw), c = -Math.cos(v.yaw), f = (dx * s + dz * c) * dir, r = Math.abs(dx * -c + dz * s); const ow = o.r + 1.15, d = f - v.len / 2 - o.l; if (f > 0 && r < ow && d < best) { best = d; this.obsHit = o; } } return best; }
  idm(v, v0, gap, vl) { const dv = v.v - vl, q = 1.6 + Math.max(0, v.v * .9 + v.v * dv / 5); const a = 2.4 * (1 - (v.v / v0) ** 4 - (q / Math.max(.15, gap)) ** 2); return Math.max(-9, a); }
  drive(v, dt) {
    const c = this.city, wb = WB[v.kind], onConn = v.mode === 'conn', L = onConn ? c.conns[v.conn] : c.lanes[v.lane]; let v0 = L.vmax * (v.pace || 1) * (1 - .16 * (this.sim.rain || 0)), gap = 99, vl = 0, acc = 99;
    const see = (g, sp) => { const a = this.idm(v, v0, g, sp); if (a < acc) { acc = a; gap = g; vl = sp; } };
    const heavy = v.kind === VEH.bus || v.kind === VEH.truck; if (heavy) v0 *= .88;
    let ind = 0, blockBy = null;
    if (v.hold > 0) { see(.3, 0); v0 = .01; }
    if (!onConn) {
      const q = L.q; let lead = null; for (const o of q) if (o.s > v.s + .01 || (o.s === v.s && o.id < v.id)) { if (v.pass && o.s < v.passS) continue; if (o.pass && !v.pass && o.lat < -2) { lead = lead && lead.s < o.s ? lead : o; continue; } if (!lead || o.s < lead.s) lead = o; }
      if (lead) { const g = lead.s - lead.len - v.s; see(g, lead.v); if (g < 7 && v.v < 2 && (lead.hold > 0 || v.stuck > 14 && lead.v < .1 && q.some(o => o.s > lead.s && o.s < lead.s + 26 && o.hold > 5))) blockBy = lead; }
      if (!v.pass) for (const o of this.passers) if (o.lane === L.opp) { const os = L.len - o.s, g = os - v.s - 3; if (g > -2 && g < 40) see(Math.max(.3, g), 0); }
      for (const x of L.cross) { const d = x.s - 2.4 - (v.s + 1); if (d > -1.6 && d < 30 && c.crossings[x.x].n > 0) see(Math.max(.2, d), 0); }
      const g = v.goal, k = this.nextConn(v); if (k < 0 && g) { const d = g.s - v.s; see(Math.max(.05, d + 1.2), 0); if (d < 3 && (g.kerb || g.near)) v.lat += ((g.near || 1.1) - v.lat) * dt * 2; if (d < .9 && v.v < .7 || d < .15) { if (g.exit != null) { v.mode = 'off'; v.there = true; v.goal = null; v.y = -50; v.res = -1; v.v = 0; return; } if (g.bay != null) { const B = c.bays[g.bay], rev = this.backIn(B); v.man = { a: [v.x, v.y, v.z], b: [B.x, B.y, B.z], ya: v.yaw, yb: B.yaw, pa: v.pitch, pb: B.pitch, rev, t: 0, lane: v.lane, s: v.s }; v.mode = 'man'; v.stuck = 0; this.manCurve(v); return; } v.goal = null; v.there = true; v.v = 0; v.hold = Math.max(v.hold, .5); return; } ind = 1; }
      else if (k >= 0) {
        const K = c.conns[k], d = L.len - v.s; ind = K.turn > 0 ? -1 : K.turn < 0 ? 1 : 0; if (d > 22) ind = 0;
        if (d < 26 && !lead) { if (v.res !== k && (v.res < 0 || c.conns[v.res].to === v.lane || c.conns[v.res].from === v.lane)) { if (d < v.v * v.v / 4.5 + 4 && this.mayEnter(v, k)) { v.res = k; c.rn[K.node].res.push(v); } } }
        if (v.res !== k) see(Math.max(.1, d - .4), 0); else { if (d < 12) v0 = Math.min(v0, K.vmax + d * .35); for (const x of K.cross) if (c.crossings[x.x].n > 0) see(Math.max(.2, d - .4), 0); let bs = 1e9, bv = 0; for (const o of c.lanes[K.to].q) if (o.s - o.len + 1 < bs) { bs = o.s - o.len + 1; bv = o.v; } for (const o of K.q) if (o.s - o.len + 1 - K.len < bs) { bs = o.s - o.len + 1 - K.len; bv = o.v; } if (bs < 1e8) see(d + K.len + bs - 1, bv); }
      }
      if (v.res >= 0 && c.conns[v.res].to === v.lane && v.s > v.len) v.res = -1;
    } else {
      const N = c.lanes[L.to]; for (const o of L.q) if (o !== v && o.s > v.s) see(o.s - o.len - v.s, o.v); for (const o of N.q) see(L.len - v.s + o.s - o.len, o.v); for (const x of L.cross) { const d = x.s - 1.6 - (v.s + 1); if (d > -1.5 && c.crossings[x.x].n > 0) see(Math.max(.2, d), 0); } ind = L.turn > 0 ? -1 : L.turn < 0 ? 1 : 0;
    }
    if (v.pass) { if (onConn || v.s - v.len > v.passS + .5 || v.passT-- < 0) v.pass = 0; ind = -1; v0 = Math.min(v0, 5); }
    const od = this.obstacle(v); if (od < 40) { const o = this.obsHit, sp = Math.max(0, o.v * Math.cos(wrapA(o.yaw - v.yaw))); if (!(v.pass && o.id === v.pass - 1)) { see(Math.max(.15, od), sp); if (od < 5 && v.v < .5) { v.angry = (v.angry || 0) + dt; if (v.angry > 3 && v.angry - dt <= 3) this.sim.emit({ type: 'honk', veh: v.id, x: v.x, y: v.y, z: v.z }); if (v.angry > 3.5 && o.id >= 0) blockBy = this.v[o.id]; } } } else v.angry = 0;
    if (blockBy && !onConn && !v.pass && L.opp != null) { const O = c.lanes[L.opp], os = O.len - v.s; let end = blockBy.s ?? 0; if (blockBy.mode !== 'lane') end = v.s + blockBy.len + 4; for (const o of [...L.q].reverse()) if (o.s > end && o.s - o.len - end < v.len + 4 && (o.hold > 0 || o.v < .1 && o.stuck > 12)) end = o.s; let ok = L.len - end > v.len + (v.stuck > 30 ? 2.5 : 9) && !(v.goal && v.goal.lane === v.lane && v.goal.s > v.s - 1 && v.goal.s < end + v.len + 5); for (const o of O.q) if (o.s < os + 8 && o.s > os - 34 - (end - v.s)) ok = false; for (const o of this.passers) if (o.lane === v.lane || o.lane === L.opp) ok = false; for (const o of L.q) if (o.s > end && o.s - o.len < end + v.len + 3) ok = false; for (const o of c.rn[O.from].res) if (o.res >= 0 && c.conns[o.res].to === L.opp) ok = false; if (ok) { v.pass = blockBy.id + 1; v.passS = end + .5; v.passT = 420; this.passers.push(v); } }
    if (blockBy && !v.pass && v.stuck > 25 && v.stuck - dt <= 25) this.rethink(v); if (blockBy && blockBy.mode === 'free' && v.stuck > 6) blockBy.inWay = this.sim.S.t;
    if (acc === 99) acc = this.idm(v, v0, 99, 9);
    v.v = Math.max(0, v.v + Math.max(-8, Math.min(heavy ? 1.6 : 2.6, acc)) * dt); if (v.v < .04 && acc < 0) v.v = 0; const ds = v.v * dt; v.s += ds;
    if (v.hold > 0) v.hold = v.hold < 1e6 ? Math.max(0, v.hold - dt) : v.hold; if (v.v < .1 && !(v.hold > 0)) v.stuck += dt; else if (v.v > .6) v.stuck = 0; if (v.stuck > S_MAX.v) S_MAX.v = v.stuck;
    const tl = v.pass ? -3.7 : (v.goal?.kerb || v.goal?.near) && !onConn && v.goal.lane === v.lane && v.goal.s - v.s < 14 ? v.goal.near || 1.1 : v.hold > 0 && v.lat > .3 ? v.lat : 0; v.lat += Math.max(-2 * dt, Math.min(2 * dt, tl - v.lat)) * Math.min(1, v.v * .8 + .15);
    if (!onConn) { if (v.s >= L.len) { const k = this.nextConn(v); if (k < 0) v.s = L.len; else { v.conn = k; v.mode = 'conn'; v.s -= L.len; v.res = k; v.pass = 0; } } }
    else if (v.s >= L.len) { v.s -= L.len; v.mode = 'lane'; v.lane = L.to; v.conn = -1; if (v.route) v.ri = (v.ri + 1) % v.route.length; }
    v.flags = (v.flags & ~(VF.BRAKE | VF.LEFT | VF.RIGHT | VF.LIGHTS)) | (acc < -.7 || v.v < .1 ? VF.BRAKE : 0) | (ind < 0 ? VF.LEFT : ind > 0 ? VF.RIGHT : 0) | (this.sim.dark ? VF.LIGHTS : 0);
    if (ds > 0 || v.lat) this.pose(v, dt);
  }
  pose(v, dt) {
    const c = this.city, C = v.mode === 'conn' ? c.conns[v.conn].c : c.lanes[v.lane].c, p = C.at(Math.min(v.s, C.len), T), wb = WB[v.kind], fx = p.x + Math.cos(p.yaw) * v.lat, fz = p.z - Math.sin(p.yaw) * v.lat; let dx = fx - v.rx, dz = fz - v.rz; const d = Math.hypot(dx, dz) || 1; dx /= d; dz /= d; v.rx = fx - dx * wb; v.rz = fz - dz * wb; const y = yawOf(dx, dz); v.steer = Math.max(-.6, Math.min(.6, wrapA(p.yaw - y) * 1.6)); v.x = fx - dx * wb / 2; v.z = fz - dz * wb / 2; v.yaw = y;
    v.pitch += (p.pitch - v.pitch) * Math.min(1, .25 + (dt ? 0 : 1)); const yc = p.y - Math.sin(v.pitch) * wb / 2; v.y = dt ? v.y + (yc - v.y) * .6 : yc;
  }
}
export const S_MAX = { v: 0 };
