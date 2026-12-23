// Bodies: walk the graph, wait at crossings, queue, ride lifts, and work through a list of plain-data steps (so everything can be saved).
import { ANIM, PROP } from '../people/anims.js';
import { EK, wrapA, yawOf } from './city.js';
const A = ANIM, SEATED = new Set(['seat', 'sofa', 'bench', 'lobbyseat', 'break', 'table', 'pit', 'desk', 'dressing', 'sew', 'bus', 'picnic']);
export const FN = {};      // named logic, called from ['fn',name,...args]
export const WAIT = {};    // named conditions, polled from ['wait',name,...args]
export const say = (p, doing, why) => { p.doing = doing; if (why !== undefined) p.why = why; };

export function placeAt(sim, p, x, y, z, yaw, node, place) { p.x = x; p.y = y; p.z = z; if (yaw != null) p.yaw = yaw; if (node != null) p.node = node; p.nx = -1; p.xing = -1; if (place != null) p.place = place; }
export function release(sim, p) { if (p.hold >= 0) { if (sim.S.spotBy[p.hold] === p.id) sim.S.spotBy[p.hold] = -1; p.hold = -1; } p.seat = 0; }
export function claim(sim, p, i) { release(sim, p); sim.S.spotBy[i] = p.id; p.hold = i; }
export const free = (sim, s) => sim.S.spotBy[s.i] === -1;
export function pickFree(sim, b, kind, p, near) { const l = sim.city.of(b, kind); if (!l.length) return null; let best = null, bd = 1e9; const o = sim.R.i(l.length); for (let k = 0; k < l.length; k++) { const s = l[(k + o) % l.length]; if (sim.S.spotBy[s.i] !== -1 && sim.S.spotBy[s.i] !== p?.id) continue; if (!near) return s; const d = Math.hypot(s.x - p.x, s.z - p.z) + Math.abs(s.y - p.y) * 2; if (d < bd) { bd = d; best = s; } } return best; }
export const HOOK = { drop: null };
export function interrupt(sim, p) { if (p.lift >= 0 || p.veh >= 0 || p.crate || p.hands || p.order) return false; leaveQueue(sim, p); HOOK.drop?.(sim, p); p.q.length = 0; p.st = null; p.prop = 0; p.anim = A.idle; p.speed = 0; return true; }

function moveTo(sim, p, x, y, z, v, dt) {
  const dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz), ds = v * dt; const w = d > .02 ? yawOf(dx, dz) : p.yaw; p.yaw = wrapA(p.yaw + Math.max(-9 * dt, Math.min(9 * dt, wrapA(w - p.yaw))));
  if (d <= ds) { p.x = x; p.y = y; p.z = z; return true; } p.x += dx / d * ds; p.z += dz / d * ds; p.y += (y - p.y) * ds / d; return false;
}
export const NOW = { t: 0 };   /* the time, for things too small to be handed the whole town */
export const pace = p => p.pace * (p.scoot || p.dash > NOW.t ? 1.7 : p.rush ? 1.25 : 1);
/** walk to a node, then to an exact point */
export function walk(sim, p, dest, x, y, z, dt) {
  const c = sim.city, st = p.st; if (st.leg === undefined) { st.leg = p.nx >= 0 ? 1 : p.node === dest ? 2 : 0; if (st.leg === 2 && Math.hypot(p.x - x, p.z - z) > 14) st.leg = 0; st.w = 0; }
  let v = pace(p); p.speed = v; p.anim = p.prop === PROP.box || p.prop === PROP.bigbox ? A.carryWalk : p.rush && v > 2.3 ? A.jog : A.walk; p.vis = 1; p.seat = 0;
  if (st.leg === 0) { const n = c.nodes[p.node]; if (moveTo(sim, p, n[0], n[1], n[2], v, dt)) { st.leg = 1; p.place = c.place[p.node]; } else return false; }
  if (st.leg === 1) {
    if (p.node === dest) { st.leg = 2; p.nx = -1; return false; }
    if (p.nx < 0) {
      const t = c.to(dest), h0 = t.hop[p.node], h = c.off[p.node] + h0; if (h0 === 255) { sim.S.stat.lost++; sim.note(p, 'lost', dest); const n = c.nodes[dest]; p.node = c.nearest(p.x, p.z, p.y); if (t.hop[p.node] === 255) { placeAt(sim, p, n[0], n[1], n[2], null, dest, c.place[dest]); } return false; }
      const k = c.kind[h]; if (k === EK.lift) { p.lift = c.ref[h]; p.lto = c.adj[h]; st.ls = 0; st.leg = 5; return false; }
      if (k === EK.cross) { if (!sim.traffic.canCross(c.ref[h], st.w)) { if (st.w === 0) st.w0 = sim.t; st.w += dt; p.speed = 0; p.anim = A.idle; const b = c.nodes[c.adj[h]]; p.yaw += Math.max(-.3, Math.min(.3, wrapA(yawOf(b[0] - p.x, b[2] - p.z) - p.yaw))); return false; } st.w = 0; p.xing = c.ref[h]; }
      p.nx = c.adj[h]; p.ek = k; const a = c.nodes[p.node], b = c.nodes[p.nx], L = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, o = k === EK.door || k === EK.inside ? .12 : k === EK.stairs ? .35 : p.off; p.tx = b[0] - (b[2] - a[2]) / L * o; p.tz = b[2] + (b[0] - a[0]) / L * o; p.er = k === EK.door ? c.ref[h] : -1;
    }
    if (p.ek === EK.stairs) { v *= .8; p.speed = v; if (p.prop < 1 || p.prop > 2) p.anim = A.stairs; }
    if (p.ek === EK.cross) v *= 1.15;
    if (p.er >= 0) sim.doorPing(p.er); v = sim.avoid(p, v, dt); const b = c.nodes[p.nx]; if (moveTo(sim, p, p.tx, b[1], p.tz, v, dt)) { p.node = p.nx; p.nx = -1; if (p.xing >= 0) p.scoot = 0; p.xing = -1; p.place = c.place[p.node]; } return false;
  }
  if (st.leg === 5) return ridelift(sim, p, dt), false;
  return moveTo(sim, p, x, y, z, v, dt);
}
function ridelift(sim, p, dt) {
  const c = sim.city, L = sim.S.lifts[p.lift], st = p.st, from = sim.liftStop(p.lift, p.node), to = sim.liftStop(p.lift, p.lto), slot = p.id % 6, cx = L.x + (slot % 3 - 1) * .5 * (L.hx || 1), cz = L.z + ((slot / 3 | 0) - .5) * .7 * (L.hz || 1); p.speed = 0; p.anim = A.idle;
  if (st.ls === 0) { const me = sim.S.player, full = L.cab.length >= 6 || (me.lc?.id === L.id && me.lc.k !== L.floor && Math.abs(me.x - L.x) < L.hx && Math.abs(me.z - L.z) < L.hz && Math.abs(me.y - L.y) < 1.5); /* your button is pressed: they take the next one */ if (L.floor !== from || !full) L.calls[from] = 1; const n = c.nodes[p.node], ox = (p.id % 5 - 2) * .4; if (Math.hypot(p.x - n[0] - ox, p.z - n[2]) > .1) moveTo(sim, p, n[0] + ox, n[1], n[2], 1.2, dt); if (L.floor === from && L.door > .85 && !full) { L.cab.push(p.id); st.ls = 1; L.hold = Math.max(L.hold, .5); } }
  else if (st.ls === 1) { p.speed = 1.5; p.anim = A.walk; L.hold = Math.max(L.hold, .35); if (moveTo(sim, p, cx, L.y, cz, 1.7, dt)) { st.ls = 2; L.calls[to] = 1; } }
  else if (st.ls === 2) { p.y = L.y; const n = c.nodes[p.lto]; p.yaw += wrapA(yawOf(n[0] - p.x, n[2] - p.z) - p.yaw) * .2; if (L.floor === to && L.door > .85) { st.ls = 3; L.cab.splice(L.cab.indexOf(p.id), 1); } else L.calls[to] = 1; }
  else { const n = c.nodes[p.lto]; p.speed = 1.5; p.anim = A.walk; L.hold = Math.max(L.hold, .3); if (moveTo(sim, p, n[0], n[1], n[2], 1.7, dt)) { p.node = p.lto; p.nx = -1; p.lift = -1; st.leg = 1; p.place = c.place[p.node]; } }
}
export function stepLifts(sim, dt) {
  for (const L of sim.S.lifts) {
    const n = L.stops.length; if (L.target >= 0 && L.floor !== L.target) { const ty = L.stops[L.target], d = ty - L.y; if (L.door > 0) { if (sim.playerInDoor(L)) { L.door = Math.min(1, L.door + dt); L.hold = 1; continue; } L.door = Math.max(0, L.door - dt * 2.2); if (L.door === 0) L.floor = -1; continue; } const want = Math.sign(d) * Math.min(6, Math.sqrt(Math.abs(d) * 4) + .15); L.v += Math.max(-3.2 * dt, Math.min(3.2 * dt, want - L.v)); if (Math.sign(L.v) !== Math.sign(d) || Math.abs(L.v) > Math.abs(want)) L.v = want; if (Math.abs(d) < .04) { L.y = ty; L.v = 0; L.floor = L.target; L.hold = sim.S.player.lift === L.id ? 3.4 : 1.3; L.calls[L.floor] = 0; L.target = -1; sim.emit({ type: 'lift', id: L.id, floor: L.floors[L.floor] }); } else L.y += L.v * dt; continue; }
    if (L.floor >= 0 && L.hold > 0) { L.door = Math.min(1, L.door + dt * 2.2); L.hold -= dt; L.calls[L.floor] = 0; continue; }
    if (L.floor >= 0 && L.calls[L.floor]) { L.hold = 1; L.calls[L.floor] = 0; continue; }
    let best = -1, bd = 1e9; const cur = L.floor < 0 ? L.y : L.stops[L.floor], lc = sim.S.player.lc; if (lc?.id === L.id) { if (lc.k !== L.floor && L.calls[lc.k]) best = lc.k; else sim.S.player.lc = null; } /* the button you pressed comes first */ if (best < 0) for (let k = 0; k < n; k++) if (L.calls[k]) { const dd = L.stops[k] - cur, w = Math.abs(dd) + (L.dir && Math.sign(dd) !== L.dir ? 200 : 0); if (w < bd) { bd = w; best = k; } } if (best >= 0) { L.dir = Math.sign(L.stops[best] - cur) || 0; L.target = best; } else L.dir = 0;
  }
}
// ---- queues --------------------------------------------------------------------------------------------------------
export const queueAt = (sim, spot) => sim.S.queues[spot.i] ||= [];
export function leaveQueue(sim, p) { if (p.qs >= 0) { const l = sim.S.queues[p.qs], i = l ? l.indexOf(p.id) : -1; if (i >= 0) l.splice(i, 1); p.qs = -1; } p.served = 0; }
export function firstIn(sim, spot) { const l = sim.S.queues[spot.i]; if (!l || !l.length) return null; const p = sim.S.people[l[0]]; return Math.hypot(p.x - spot.x, p.z - spot.z) < .5 ? p : null; }
/** join the shortest line that somebody is serving */
FN.joinBest = (sim, p, b, kind, staff) => { const qs = sim.city.of(b, kind), st = sim.city.of(b, staff); let best = null, bl = 1e9; qs.forEach((s, k) => { const by = st[k] ? sim.S.spotBy[st[k].i] : 0, l = (sim.S.queues[s.i] || []).length + (by >= 0 && sim.S.people[by]?.on ? 0 : 30) + Math.hypot(s.x - p.x, s.z - p.z) * .02; if (l < bl) { bl = l; best = s; } }); if (best) p.q.unshift(['q', best.i]); };
/** the person at the counter is done: they may go on with their next step */
export function serve(sim, p) { leaveQueue(sim, p); p.served = 1; }
export function qPos(spot, k) { const s = Math.sin(spot.yaw), c = Math.cos(spot.yaw), m = spot.qmax || 7, r = k / m | 0, i = r % 2 ? m - 1 - k % m : k % m; return [spot.x + s * i * .75 + c * r * .8, spot.z + c * i * .75 - s * r * .8]; }

export const OPS = {
  go(sim, p, [, i], dt) {
    const s = sim.city.spots[i]; if (!p.st) { p.st = {}; const by = sim.S.spotBy[i]; if (by !== -1 && by !== p.id && !s.sight) { const o = pickFree(sim, s.b, s.kind, p); if (o) { p.q[0] = ['go', o.i]; p.st = null; return false; } p.st = null; p.st = { wt: 0 }; } else if (!s.multi) claim(sim, p, i); else release(sim, p); }
    if (p.st.wt >= 0) { p.st.wt += dt; p.anim = A.idle; p.speed = 0; if (sim.S.spotBy[i] === -1) { p.st = null; return false; } if (p.st.wt > 12) { sim.S.stat.taken++; sim.note(p, 'taken', s.kind); p.st = {}; } return false; }
    const j = s.multi ? (p.id % 5 - 2) * .28 : 0; if (!walk(sim, p, s.node, s.x + Math.cos(s.yaw) * j, s.y, s.z - Math.sin(s.yaw) * j, dt)) return false; p.yaw = s.yaw; p.speed = 0; p.anim = A.idle; p.place = s.p; p.node = s.node; return true;
  },
  node(sim, p, [, n, x, z], dt) { if (!p.st) p.st = {}; const N = sim.city.nodes[n]; if (!walk(sim, p, n, x ?? N[0], N[1], z ?? N[2], dt)) return false; p.speed = 0; p.anim = A.idle; return true; },
  pt(sim, p, [, n, x, y, z, yaw], dt) { if (!p.st) { p.st = {}; release(sim, p); } if (!walk(sim, p, n, x, y, z, dt)) return false; if (yaw != null) p.yaw = yaw; p.speed = 0; p.anim = A.idle; return true; },
  do(sim, p, [, anim, secs, prop, seat, yaw], dt) { if (!p.st) { p.st = { t: 0 }; if (prop != null) p.prop = prop; const h = p.hold >= 0 ? sim.city.spots[p.hold] : null; p.seat = seat ?? (h && (SEATED.has(h.kind) || h.seat) ? h.seat || .46 : anim === A.sleep ? .55 : 0); if (yaw != null) p.yaw = yaw; } p.anim = anim; p.speed = 0; p.st.t += dt; return p.st.t >= secs; },
  q(sim, p, [, i], dt) {
    const s = sim.city.spots[i], l = queueAt(sim, s); if (!p.st) { p.st = {}; release(sim, p); } const st = p.st;
    if (!st.in) { const k = Math.min(l.length, 14), [x, z] = qPos(s, k); if (!walk(sim, p, s.node, x, s.y, z, dt)) { if (Math.hypot(p.x - s.x, p.z - s.z) > 5 || p.nx >= 0 || p.lift >= 0) return false; } st.in = 1; p.nx = -1; p.xing = -1; p.node = s.node; l.push(p.id); p.qs = i; p.served = 0; st.t = 0; }
    if (p.served) { p.served = 0; return true; } st.t += dt; const k = l.indexOf(p.id); if (k < 0) return true; const [x, z] = qPos(s, k); if (Math.hypot(p.x - x, p.z - z) > .06) { p.anim = A.walk; p.speed = 1; moveTo(sim, p, x, s.y, z, 1.1, dt); } else { p.yaw += wrapA(s.yaw - p.yaw) * .3; p.anim = A.queue; p.speed = 0; }
    if (st.t > 150) { sim.S.stat.gaveUp++; sim.note(p, 'gave up queueing', s.id); leaveQueue(sim, p); p.gave = 1; return true; } return false;
  },
  wait(sim, p, [, name, ...a], dt) { if (!p.st) p.st = { t: 0 }; p.st.t += dt; p.speed = 0; return WAIT[name](sim, p, a, p.st, dt); },
  hide(sim, p, [, b]) { p.vis = 0; p.place = b + 1; p.speed = 0; p.anim = A.idle; return true; },
  show(sim, p) { p.vis = 1; return true; },
};
export function stepBody(sim, p, dt) {
  for (let k = 0; k < 6; k++) {
    const op = p.q[0]; if (!op) return false; if (op[0] === 'fn') { p.q.shift(); p.st = null; const f = FN[op[1]]; if (!f) throw new Error('no fn ' + op[1]); f(sim, p, ...op.slice(2)); continue; }
    if (op[0] === 'say') { p.q.shift(); p.st = null; say(p, op[1], op[2]); continue; }
    if (p.xing >= 0 && p.nx >= 0 && p.veh < 0 && (op[0] === 'do' || op[0] === 'wait')) { /* nobody stops to do something in the middle of a crossing */ const b = sim.city.nodes[p.nx], v = pace(p) * 1.15; p.speed = v; p.anim = A.walk; if (moveTo(sim, p, p.tx, b[1], p.tz, v, dt)) { p.node = p.nx; p.nx = -1; p.xing = -1; p.place = sim.city.place[p.node]; } return true; }
    const f = OPS[op[0]]; if (!f) throw new Error('no op ' + op[0]); if (!f(sim, p, op, dt)) return true; if (p.q[0] === op) p.q.shift(); p.st = null; p.scoot = 0; if (op[0] !== 'hide' && op[0] !== 'show') return true;
  }
  return true;
}
