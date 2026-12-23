// Trains on the viaduct, buses on the loop, cabs on call. All of them carry real people, driven by real people.
import { ANIM as A } from '../people/anims.js';
import { FN, WAIT, say, placeAt, release } from './body.js';
import { travel, pay, outOf, clock, bayNear } from './life.js';
import { VEH, VF } from './const.js';
const VT = 15, ACC = 1.5, END = 330;
export class Transit {
  constructor(sim) {
    this.sim = sim; const c = sim.city, m = c.map; this.stations = (m.rail?.stations || []).map((s, i) => ({ ...s, i, n: s.platforms.map(p => p.spots.map(id => c.spot(id))) })); for (const s of this.stations) s.gate = c.of(c.bIndex.get(s.id), 'gate')[0]?.node ?? s.n[0][5].node;
    const lid = l => c.laneOf.get(l.slice(0, -1) + ':' + (l.endsWith('+') ? 0 : 1)); this.stops = (m.bus?.stops || []).map(s => { const li = lid(s.lane); return { ...s, li, at: Math.min(c.lanes[li].len - 2, s.s + 2.8) }; }); this.route = (m.bus?.loop || []).filter(l => !l.includes('>')).map(lid);
    let L = 0; const pos = new Map(); this.route.forEach((l, k) => { const n = this.route[(k + 1) % this.route.length], q = c.conns.find(x => x.from === l && x.to === n); pos.set(l, L); L += c.lanes[l].len + (q?.len || 0); }); this.loopLen = L; for (const s of this.stops) s.pos = pos.get(s.li) + s.at; this.stops.sort((a, b) => a.pos - b.pos).forEach((s, i) => s.k = i); this.lap = Math.ceil(L / 5.2 + this.stops.length * 11); this.hub = this.stops.find(s => s.id === 'bus.square') || this.stops[0];
    this.period = 240; this.nT = 4;
  }
  setup() {
    const S = this.sim.S, tr = this.sim.traffic, c = this.sim.city; S.buses = []; S.trains = []; S.cabs = [];
    if (this.stops.length) for (let i = 0; i < 3; i++) { const v = tr.add(VEH.bus, { colour: 40 + i, route: this.route, ri: this.route.indexOf(this.hub.li) }); Object.assign(v, { mode: 'lane', lane: this.hub.li, s: Math.max(9.5, this.hub.at - i * 11), there: true, hold: 1e7 }); const p = c.lanes[v.lane].c.at(v.s); v.yaw = p.yaw; v.rx = p.x + Math.sin(p.yaw) * 5.6; v.rz = p.z + Math.cos(p.yaw) * 5.6; tr.pose(v, 0); S.buses.push({ v: v.id, k: this.hub.k, st: i ? 'queue' : 'stop', dwell: 5, driver: -1, n: i, cool: 0 }); }
    if (this.stations.length) { const dr = S.people.filter(p => p.job === 'traindriver'); for (let i = 0; i < this.nT; i++) { const cars = [0, 1, 2].map(() => tr.add(VEH.train, { colour: 90 + i }).id), t = { cars, x: END + 60, v: 0, dir: 1, st: 'off', side: i % 2 ? 'E' : 'W', stn: -1, dwell: 6 + i * 30, driver: -1, since: i * 90, y: c.map.rail.y }; S.trains.push(t); if (dr[i]) this.crew(t, dr[i]); } }
    for (let i = 0; i < 5; i++) { const v = tr.add(VEH.cab, { colour: 10 + i }), b = bayNear(this.sim, this.rank(i), 200); if (b >= 0) tr.putBay(v, b); S.cabs.push({ v: v.id, driver: -1, call: null, st: 'free' }); }
  }
  /** every cab has its own waiting place in another part of town */
  rank(i) { const K = this.sim.kinds, l = [this.stations[0]?.gate, this.sim.doorNode(K.tower >= 0 ? K.tower : 0), this.sim.doorNode(K.grocery >= 0 ? K.grocery : 0), this.sim.doorNode(K.cafe >= 0 ? K.cafe : 0), this.stations[1]?.gate].filter(n => n != null); return l[i % l.length]; }
  crew(t, p) { const S = this.sim.S, o = S.people[t.driver]; if (o) { Object.assign(o, { veh: -1, vis: 0, at: 'out', place: -1, y: -50 }); say(o, 'Resting', 'Off shift, lives on the coast'); } Object.assign(p, { veh: t.cars[0], seatNo: 0, vis: 1, at: 'work', anim: A.drive, place: 0 }); t.driver = p.id; S.veh[t.cars[0]].driver = p.id; say(p, 'Driving the train', 'Four trains, always on time'); }
  // ---- journey planner: is a bus or a train quicker than walking? ----
  plan(from, to, pace, noBus) {
    const c = this.sim.city, D = c.to(to).d, m = this.sim.min; let best = null; if (this.stops.length && !noBus && m > 320 && m < 1385) { const a_ = [], b_ = []; for (const s of this.stops) { a_.push(c.to(s.node).d[from] / pace * 1.3); b_.push(D[s.node] / pace * 1.3); } for (const a of this.stops) if (a_[a.k] < 110) for (const b of this.stops) if (a !== b && b_[b.k] < 110) { let r = b.pos - a.pos; if (r < 0) r += this.loopLen; const t = a_[a.k] + b_[b.k] + this.lap / 6 + r / this.loopLen * this.lap; if (!best || t < best.t) best = { kind: 'bus', a: a.k, b: b.k, t }; } }
    for (const a of this.stations) for (const b of this.stations) { if (a === b) continue; const t = c.to(a.gate).d[from] / pace + D[b.gate] / pace + this.period / this.nT + 25 + Math.abs(a.x - b.x) / 11; if (!best || t < best.t) best = { kind: 'train', a: a.i, b: b.i, t }; } return best;
  }
  stopFor(node, R) { if (node < 0) return R.i(this.stations.length); const D = this.sim.city.to(node).d; let b = 0, bd = 1e9; for (const s of this.stations) if (D[s.gate] < bd) { bd = D[s.gate]; b = s.i; } return b; }
  nearStation(node) { return this.stopFor(node, this.sim.R); }
  tick(dt) { for (const t of this.sim.S.trains) this.train(t, dt); for (const b of this.sim.S.buses) this.bus(b, dt); for (const c of this.sim.S.cabs) this.cab(c, dt); }
  // ---- trains ----
  train(t, dt) {
    const S = this.sim.S, m = this.sim.min; if (t.st === 'off') {
      t.dwell -= dt; if (S.t - t.since > 500) { const sp = S.people.find(o => o.job === 'traindriver' && o.veh < 0); if (sp) this.crew(t, sp); t.since = S.t; }
      const step = this.period / this.nT * 2, ph = (S.t - (t.side === 'W' ? 0 : step / 2)) % step, dir = t.side === 'W' ? 1 : -1; if (t.dwell <= 0 && !(m > 100 && m < 280) && ph >= 0 && ph < 3 && !S.trains.some(o => o !== t && o.st !== 'off' && o.dir === dir && Math.abs(o.x + dir * END) < 90)) { t.dir = dir; t.x = -dir * (END + 30); t.v = VT; t.st = 'run'; t.stn = this.next(t); }
    } else if (t.st === 'run') {
      const goal = t.stn >= 0 ? this.stations[t.stn].x : t.dir * (END + 60), d = (goal - t.x) * t.dir, vm = t.stn >= 0 ? Math.sqrt(2 * ACC * Math.max(0, d)) + .12 : VT; t.v = Math.min(VT, vm, t.v + ACC * dt); for (const o of S.trains) if (o !== t && o.st !== 'off' && o.dir === t.dir) { const g = (o.x - t.x) * t.dir; if (g > 0 && g < 95) t.v = Math.min(t.v, Math.max(0, (g - 58) * .4)); } t.x += t.dir * Math.min(t.v * dt, t.stn >= 0 ? Math.max(0, d) : 99);
      if (t.stn >= 0 && d < .06) { t.x = goal; t.v = 0; t.st = 'stop'; t.dwell = 12; this.sim.emit({ type: 'trainArrive', station: t.stn, dir: t.dir }); } else if (t.stn < 0 && d < 1) { t.st = 'off'; t.side = t.dir > 0 ? 'E' : 'W'; t.dwell = 14; t.v = 0; }
    } else { t.dwell -= dt; if (t.dwell <= 0) { this.sim.emit({ type: 'trainLeave', station: t.stn, dir: t.dir }); t.stn = this.next(t); t.st = 'run'; t.v = .1; } }
    const z = this.sim.city.map.rail.tracks.find(q => q.dir === t.dir).z; t.cars.forEach((id, k) => { const v = S.veh[id]; v.mode = t.st === 'off' ? 'off' : 'rail'; v.x = t.x - t.dir * (k - 1) * 16.4; v.y = t.st === 'off' ? -50 : t.y; v.z = z; v.yaw = -t.dir * Math.PI / 2; v.v = t.v; v.flags = VF.LIGHTS | (this.open(t) ? VF.DOORS : 0); });
  }
  next(t) { let b = -1, bd = 1e9; for (const s of this.stations) { const d = (s.x - t.x) * t.dir; if (d > 5 && d < bd) { bd = d; b = s.i; } } return b; }
  open(t) { return t.st === 'stop' && t.dwell > 1.2 && t.dwell < 11.4; }
  // ---- buses ----
  bus(b, dt) {
    const S = this.sim.S, v = S.veh[b.v], tr = this.sim.traffic, m = this.sim.min; b.cool -= dt; const p = S.people[b.driver], stop = this.stops[b.k];
    if (b.st === 'queue') { if (S.buses.some(o => o !== b && S.veh[o.v].lane === v.lane && S.veh[o.v].mode === 'lane' && S.veh[o.v].s > v.s)) return; v.hold = 0; tr.go(v, { lane: stop.li, s: stop.at }); b.st = 'run'; return; }
    if (b.st === 'run') { if (v.there) { b.st = 'stop'; b.dwell = 5; v.hold = 1e7; this.sim.emit({ type: 'busArrive', stop: b.k, veh: b.v }); } return; }
    v.flags = b.driver >= 0 || v.riders.length ? v.flags | VF.DOORS : v.flags & ~VF.DOORS; b.dwell -= dt;
    if (b.k === this.hub.k) { // crew change at the square
      const wait = S.people.find(o => o.job === 'busdriver' && o.busWait && o.on && o.veh < 0); if (p && !this.onShift(p, 4) && (wait || m < 60 || m > 1395)) { b.driver = -1; v.driver = -1; outOf(this.sim, p, v); p.relieved = 1; } else if (b.driver < 0 && wait && this.onShift(wait, 30)) { b.driver = wait.id; v.driver = wait.id; wait.busWait = 0; wait.veh = b.v; wait.seatNo = 0; wait.anim = A.drive; b.dwell = Math.max(b.dwell, 3); say(wait, 'Driving the bus', `The loop has ${this.stops.length} stops`); }
      if (b.driver < 0) return; if (b.dwell < .5 && S.t < (S.busDep || 0) + this.lap / S.buses.length * .8) return; if (b.dwell <= 0) S.busDep = S.t;
    }
    if (b.dwell <= 0) { v.flags &= ~VF.DOORS; b.k = (b.k + 1) % this.stops.length; v.hold = 0; v.ri = this.route.indexOf(v.lane); tr.go(v, { lane: this.stops[b.k].li, s: this.stops[b.k].at }); b.st = 'run'; }
  }
  onShift(p, lead) { const t = this.sim.min / 60, [a, z] = p.shift; return t >= a - lead / 60 && t < z || z > 24 && t < z - 24; }
  driver(p) { const s = this.hub, off = (p.id % 4) * .9; if (p.at !== 'work') { say(p, 'On the way to work', `Bus shift from ${clock(p.shift[0])}`); travel(this.sim, p, s.node); p.q.push(['pt', s.node, s.x + Math.cos(s.yaw) * (1 + off), s.y, s.z - Math.sin(s.yaw) * (1 + off), s.yaw], ['fn', 'clockIn']); return; } p.busWait = 1; p.relieved = 0; say(p, 'Waiting for the bus to take over', 'Crew change at the square'); p.q.push(['wait', 'driveBus']); }
  // ---- cabs ----
  cab(c, dt) {
    const S = this.sim.S, v = S.veh[c.v], tr = this.sim.traffic; if (c.driver < 0) return; const k = c.call;
    if (c.st === 'fetch') { if (v.there) { v.hold = 1e7; v.flags |= VF.DOORS; c.st = 'load'; c.t = 0; if (k.p < 0) this.sim.emit({ type: 'cabHere', veh: v.id }); } } else if (c.st === 'load') { c.t += dt; if (k.in && k.to) { v.hold = 0; v.flags &= ~VF.DOORS; tr.go(v, { lane: k.to.lane, s: k.to.s, kerb: 1 }); c.st = 'ride'; } else if (c.t > (k.p < 0 ? 120 : 30) && !k.in) this.freeCab(c); }
    else if (c.st === 'ride') { if (v.there) { v.hold = 1e7; v.flags |= VF.DOORS; c.st = 'drop'; c.t = 0; } } else if (c.st === 'drop') { c.t += dt; if (k.out) this.freeCab(c); } else if (c.st === 'roam') { if (v.there && v.mode === 'bay') c.st = 'free'; } else if (v.mode !== 'bay') { c.t = (c.t || 0) + dt; if (c.t > 5) { c.t = 0; this.freeCab(c); } }
  }
  freeCab(c) { const v = this.sim.S.veh[c.v]; c.call = null; v.hold = 0; v.pace = 1; v.flags &= ~VF.DOORS; const b = bayNear(this.sim, this.rank(this.sim.S.cabs.indexOf(c)), 260); c.st = b >= 0 && this.sim.traffic.go(v, { bay: b }) ? 'roam' : 'free'; }
  /** the cab and the kerb within a short walk that get you moving soonest */
  hail(pid, x, z, y, to) {
    const S = this.sim.S, C = this.sim.city, tr = this.sim.traffic; let best = null, bt = 1e9; const sites = []; for (const L of C.lanes) { const n = L.c.near(x, z), s = Math.max(Math.min(16, L.len * .4), Math.min(L.len - Math.min(24, L.len * .4), n.s)), p = L.c.at(s), d = Math.hypot(p.x - x, p.z - z) + Math.abs(p.y - y) * 2; if (d < 45) sites.push([L.i, s, d]); } if (!sites.length) { const l = C.nearLane(x, z, y, 24); sites.push([l.lane, l.s, l.d]); }
    for (const c of S.cabs) { if (c.driver < 0 || c.call || c.end) continue; const v = S.veh[c.v]; if (v.mode === 'man' || v.mode === 'off') continue; for (const [l, s, d] of sites) { const t = tr.driveLen(v, l, s) / 7 + Math.max(0, d - 6) / (pid < 0 ? 3 : 2) + (v.mode === 'bay' ? 4 : 0); if (t < bt) { bt = t; best = { c, l, s }; } } } if (!best) return null;
    const { c, l, s } = best, v = S.veh[c.v]; c.call = { p: pid, to, in: 0, out: 0 }; c.st = 'fetch'; c.eta = Math.round(bt * 1.25) + 3; v.hold = 0; v.pace = pid < 0 ? 1.35 : 1; tr.go(v, { lane: l, s, kerb: 1 }); return c;
  }
  laneAt(node) { const N = this.sim.city.nodes[node], l = this.sim.city.nearLane(N[0], N[2], N[1], 24); return { lane: l.lane, s: l.s }; }
  cabbie(p) { const S = this.sim.S, k = p.jobN % S.cabs.length, c = S.cabs[k], v = S.veh[c.v]; if (p.at === 'work' || c.driver >= 0 || v.mode !== 'bay') { say(p, 'Waiting for the cab', 'The other shift is still out'); p.q.push(['do', A.idle, 8]); return; } const n = this.sim.city.bays[v.bay].node; say(p, 'On the way to the cab', `Cab shift from ${clock(p.shift[0])}`); travel(this.sim, p, n); p.q.push(['node', n], ['fn', 'cabIn', k]); }
  // ---- people who work out of town ----
  commute(p) { const sim = this.sim; if (p.far) { p.q.push(['do', A.type, 20]); return; } if (!this.stations.length) return; const a = this.nearStation(p.at === 'home' ? sim.doorNode(p.home) : p.node), e = p.side ? 'E' : 'W'; say(p, 'On the way to work', `${p.jobName[0].toUpperCase() + p.jobName.slice(1)}, takes the train`); travel(sim, p, this.stations[a].gate); p.q.push(['fn', 'toPlatform', a, e], ['wait', 'platform', a, e], ['wait', 'trainRide', 'X'], ['fn', 'farAway']); }
  back(p) { const b = this.stopFor(this.sim.doorNode(p.home), this.sim.R); say(p, 'Riding the train home', 'Work on the coast is done'); p.q.push(['wait', 'outTrain', b], ['wait', 'trainRide', b]); }
}
FN.farAway = (sim, p) => { p.far = 1; p.vis = 0; p.place = -1; p.y = -50; p.nx = -1; FN.clockIn(sim, p); say(p, 'At work out of town', p.jobName); };
FN.toStop = (sim, p, a) => { const s = sim.transit.stops[a], l = s.spots?.length || 1, n = sim.S.people.filter(o => o.id !== p.id && o.waitStop === a).length, q = s.spots?.[n % l], r = (n / l | 0) * .7; p.waitStop = a; p.q.unshift(['pt', s.node, (q ? q[0] : s.x) + Math.sin(s.yaw) * r, s.y, (q ? q[2] : s.z) + Math.cos(s.yaw) * r, s.yaw]); };
export function board(sim, p, v) { p.veh = v.id; let n = 1; const used = new Set(v.riders.map(i => sim.S.people[i]?.seatNo)); while (used.has(n)) n++; p.seatNo = n; v.riders.push(p.id); p.anim = A.sit; p.speed = 0; p.nx = -1; p.xing = -1; release(sim, p); }
export function unboard(sim, p) { const v = sim.S.veh[p.veh]; if (v) { const i = v.riders.indexOf(p.id); if (i >= 0) v.riders.splice(i, 1); } return v; }
WAIT.busStop = (sim, p, [a], st) => { p.anim = st.t % 23 > 17 ? A.phone : A.queue; const S = sim.S; for (const b of S.buses) { const v = S.veh[b.v]; if (b.st !== 'stop' || b.k !== a || b.driver < 0 || v.riders.length >= 22 || b.cool > 0) continue; b.cool = .55; b.dwell = Math.max(b.dwell, 1.4); board(sim, p, v); pay(sim, p, S.world, 2); p.waitStop = -1; S.stat.busRides++; return true; } if (st.t > 260) { p.waitStop = -1; S.stat.missedBus++; return true; } return false; };
WAIT.busRide = (sim, p, [d]) => { if (p.veh < 0) return true; p.anim = A.sit; const S = sim.S, b = S.buses.find(b => b.v === p.veh); if (!b) return true; if (b.st === 'stop' && b.k === d && b.cool <= 0) { b.cool = .4; b.dwell = Math.max(b.dwell, 1); const v = unboard(sim, p), s = sim.transit.stops[d]; outOf(sim, p, v); p.node = s.node; p.x = s.x + (sim.R.f() - .5) * 2; p.z = s.z + (sim.R.f() - .5) * .8; return true; } return false; };
FN.toPlatform = (sim, p, a, b) => { const S = sim.S, s = sim.transit.stations[a], dir = b === 'W' ? -1 : b === 'E' ? 1 : Math.sign(sim.transit.stations[b].x - s.x), tr = sim.city.map.rail.tracks.find(t => t.dir === dir).id, pi = s.platforms.findIndex(q => q.track === tr), l = s.n[pi], n = S.people.filter(o => o.plat === a * 2 + pi).length, q = l[(n * 5 + p.id) % l.length], r = (n / l.length | 0) * .7; p.plat = a * 2 + pi; p.q.unshift(['pt', q.node, q.x + (p.id % 3 - 1) * .5, q.y, q.z + Math.cos(q.yaw) * r, q.yaw]); };
WAIT.platform = (sim, p, [a, b], st, dt) => {
  const S = sim.S, tn = sim.transit, dir = b === 'W' ? -1 : b === 'E' ? 1 : Math.sign(tn.stations[b].x - tn.stations[a].x); p.anim = st.t % 31 > 20 ? A.phone : A.idle; if (st.t > 400) { p.plat = -1; S.stat.missedTrain++; return true; }
  for (const t of S.trains) if (t.stn === a && t.dir === dir && tn.open(t)) { let bx = 1e9, bk = 0; for (let k = 0; k < 3; k++) for (const o of [-4, 4]) { const x = S.veh[t.cars[k]].x + o; if (Math.abs(x - p.x) < Math.abs(bx - p.x)) { bx = x; bk = k; } } const v = S.veh[t.cars[bk]], zz = v.z + (p.z > v.z ? 1.5 : -1.5), dx = bx - p.x, dz = zz - p.z, d = Math.hypot(dx, dz); p.anim = A.walk; p.speed = 2.2; if (d > .3) { const k = Math.min(1, 2.6 * dt / d); p.x += dx * k; p.z += dz * k; p.yaw = Math.atan2(-dx, -dz); t.dwell = Math.max(t.dwell, Math.min(1.6, d / 2.6 + .3)); return false; } board(sim, p, v); pay(sim, p, S.world, 2); p.plat = -1; S.stat.trainRides++; return true; } return false;
};
WAIT.outTrain = (sim, p) => { p.vis = 0; if (sim.min > 85 && sim.min < 278) return false; for (const t of sim.S.trains) if (t.st === 'off' && t.side === (p.side ? 'E' : 'W') && t.dwell < 8) { p.vis = 1; p.far = 0; p.at = 'way'; p.place = 0; board(sim, p, sim.S.veh[t.cars[p.id % 3]]); pay(sim, p, sim.S.world, 2); return true; } return false; };
WAIT.trainRide = (sim, p, [b], st) => { if (p.veh < 0) return true; p.anim = p.seatNo > 16 ? A.idle : A.sit; const S = sim.S, tn = sim.transit, t = S.trains.find(t => t.cars.includes(p.veh)); if (!t) return true; if (b === 'X') { if (t.st !== 'off' || st.t < 10) return false; unboard(sim, p); p.veh = -1; return true; } if (t.stn === b && tn.open(t)) { const v = unboard(sim, p), s = tn.stations[b], pi = s.platforms.findIndex(q => (q.z > 120) === (t.dir > 0)), z = v.z + (s.platforms[pi].z > v.z ? 1 : -1) * 2.1, x = v.x + (p.id % 2 ? 4 : -4); p.veh = -1; const n = s.n[pi].reduce((m, q) => Math.abs(q.x - x) < Math.abs(m.x - x) ? q : m); placeAt(sim, p, x, s.platforms[pi].y, z, null, n.node, sim.city.place[n.node]); p.vis = 1; return true; } return false; };
WAIT.driveBus = (sim, p, a, st) => { p.anim = p.veh >= 0 ? A.drive : A.idle; if (p.relieved) { p.relieved = 0; p.busWait = 0; return true; } if (p.veh < 0 && st.t > 60 && !sim.transit.onShift(p, 0)) { p.busWait = 0; return true; } return false; };
FN.cabIn = (sim, p, k) => { const c = sim.S.cabs[k], v = sim.S.veh[c.v]; if (c.driver >= 0 || v.mode !== 'bay') return; c.driver = p.id; c.end = 0; FN.getIn(sim, p, c.v); v.wait = 0; FN.clockIn(sim, p); say(p, 'Driving the cab', 'Waiting for a fare'); p.q.push(['wait', 'cabDuty', k]); };
WAIT.cabDuty = (sim, p, [k]) => { const c = sim.S.cabs[k], v = sim.S.veh[c.v]; p.anim = A.drive; if (!sim.transit.onShift(p, 0)) c.end = 1; p.doing = c.st === 'ride' ? 'Driving a passenger' : c.st === 'fetch' ? 'Driving to a fare' : 'Waiting for a fare'; if (c.end && !c.call && v.mode === 'bay' && c.st === 'free') { c.driver = -1; FN.getOut(sim, p); return true; } return false; };
WAIT.cab = (sim, p, [node], st, dt) => {
  p.anim = st.t < 3 ? A.wave : A.idle; const S = sim.S; if (st.c == null) { if (st.t > 12) return true; const c = sim.transit.hail(p.id, p.x, p.z, p.y, sim.transit.laneAt(node)); if (!c) return false; st.c = S.cabs.indexOf(c); }
  const c = S.cabs[st.c], v = S.veh[c.v]; if (c.call?.p !== p.id) return true; if (c.st === 'load') { const x = v.x + Math.cos(v.yaw) * 1.4, z = v.z - Math.sin(v.yaw) * 1.4, dx = x - p.x, dz = z - p.z, d = Math.hypot(dx, dz); if (d > .4) { p.anim = A.walk; p.speed = 2.4; const k = Math.min(1, 2.6 * dt / d); p.x += dx * k; p.z += dz * k; p.y += (v.y - p.y) * k; p.yaw = Math.atan2(-dx, -dz); return false; } board(sim, p, v); p.seatNo = 3; c.call.in = 1; return true; } if (st.t > 130) { sim.transit.freeCab(c); return true; } return false;
};
WAIT.cabRide = (sim, p) => { if (p.veh < 0) return true; p.anim = A.sit; const c = sim.S.cabs.find(c => c.v === p.veh); if (!c || c.st !== 'drop') return false; const v = unboard(sim, p); outOf(sim, p, v); pay(sim, p, sim.S.people[c.driver] || sim.S.world, 9); c.call.out = 1; sim.S.stat.cabRides++; return true; };
