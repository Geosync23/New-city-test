// The city: owns the state, runs every system in a fixed order, answers questions. No DOM, no three.js, no wall clock.
import { ANIM as A, PROP as O } from '../people/anims.js';
import { DT, DAY, VEH, VF, VLEN, PS, VS, KS, PLACE, PROD, PRODUCTS } from './const.js';
import { City } from './city.js';
import { Rng } from './rng.js';
import { Traffic } from './traffic.js';
import { populate, kid } from './roster.js';
import { NOW, stepBody, stepLifts, interrupt, FN, say } from './body.js';
import { brain, foodIn, add, sum, clock, pay, outOf, homeNode, cap } from './life.js';
import { Shops } from './shops.js';
import { Depot } from './depot.js';
import { Transit, unboard } from './transit.js';
import { Theatre } from './theatre.js';
import { show } from './shows.js';
import { Town } from './town.js';
import { remember, tell } from './memory.js';
import { pack, unpack } from './pack.js';
import { Player } from './player.js';
import { minutesLeft, bills, calls } from './plan.js';
const HOURS = { grocery: [7, 21], cafe: [7, 20], clothes: [10, 20], furniture: [10, 20], gym: [6, 22] };
export const WEEK = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const G = 1.3, HN = 4096;
const SEATS = { [VEH.car]: [[-.37, -.05], [.37, -.05], [-.37, .8], [.37, .8]], [VEH.cab]: [[-.37, -.05], [.37, -.05], [-.37, .85], [.37, .85]], [VEH.van]: [[-.5, -1.35], [.5, -1.35]], [VEH.truck]: [[-.6, -2.7], [.6, -2.7]] };
function seat(kind, n) { const l = SEATS[kind]; if (l) return [...l[n % l.length], kind === VEH.truck ? .9 : kind === VEH.van ? .5 : .12]; if (kind === VEH.bus) { if (!n) return [-.65, -3.5, .55]; n--; return [[-.95, -.45, .45, .95][n % 4], -2.2 + (n / 4 | 0) * .95, .55]; } if (!n) return [0, -6.6, 1]; n--; return n < 16 ? [n % 2 ? 1.05 : -1.05, -5 + (n >> 1) * 1.35, 1] : [(n % 3 - 1) * .55, -4.6 + ((n - 16) / 3 | 0) * 1.3, 1]; }

export class Sim {
  constructor(map, o = {}) {
    this.city = new City(map); this.events = []; this.mail = PRODUCTS.filter(p => p.shop === 'mail'); const c = this.city; for (const b of map.bays || []) c.bays.push(Object.assign(c.mkBay({ ...b, node: undefined }, c.bays.length, 'dock'), { van: b.van, truck: b.truck, b: c.bIndex.get(b.b) }));
    this.kinds = {}; for (const k of ['grocery', 'cafe', 'clothes', 'furniture', 'gym', 'depot', 'theatre', 'tower']) this.kinds[k] = c.buildings(k)[0] ?? -1; { let bd = 1e9; this.school = c.buildings('school')[0] ?? -1; if (this.school < 0) c.b.forEach((b, i) => { if (b.kind !== 'office' && b.id !== 'markethall') return; const d = Math.hypot(b.x + 20, b.z - 40); if (b.kind === 'office' && d < bd) { bd = d; this.school = i; } }); } this.liftOf = c.b.map(b => (map.lifts || []).findIndex(l => l.b === b.id)); this.liftOf2 = c.b.map(b => (map.lifts || []).filter(l => l.b === b.id).length > 1); this.stopIx = c.liftStops.map(s => new Map(s.map((q, i) => [q.node, i])));
    this.doorT = new Float32Array((map.doors || []).length); this.doorIx = new Map((map.doors || []).map((d, i) => [d.id, i])); this.pave = []; for (let i = 0; i < c.N; i++) if (!c.place[i] && c.kind[c.off[i]] === 0) this.pave.push(i);
    { const h = (map.parking || []).findIndex(p => p.kind === 'home'), H = c.bays[h]; if (H) for (const B of c.bays) if (B !== H && B.kind === 'kerb' && Math.hypot(B.x - H.x, B.z - H.z) < 13 && B.lane === H.lane) B.kind = 'keep'; if (H) H.kind = 'home'; }
    // loading bays in front of the shops that have no yard of their own
    for (const k of ['cafe', 'clothes', 'theatre']) { if (this.kinds[k] < 0) continue; const D = c.to(this.doorNode(this.kinds[k])).d; let b = null; for (const B of c.bays) if (B.kind === 'kerb' && (!b || D[B.node] < D[b.node])) b = B; if (!b) continue; for (const B of c.bays) if (B !== b && B.kind === 'kerb' && B.lane === b.lane && Math.abs(B.s - b.s) < 7) B.kind = 'keep'; b.kind = 'load'; b.b = this.kinds[k]; }
    // a stand at the kerb for every bus, not far from the square, where they spend the night
    this.stands = []; { const hub = (map.bus?.stops || []).find(s => s.id === 'bus.square') || map.bus?.stops?.[0]; if (hub) { const D = c.to(hub.node).d; for (const B of [...c.bays].sort((a, b) => D[a.node] - D[b.node])) { if (this.stands.length > 2) break; const L = c.lanes[B.lane]; if (B.kind !== 'kerb' || B.s < 16 || B.s > L.len - 14 || D[B.node] < 45 || this.stands.some(i => Math.hypot(c.bays[i].x - B.x, c.bays[i].z - B.z) < 14)) continue; B.kind = 'stand'; for (const q of c.bays) if (q !== B && q.kind === 'kerb' && q.lane === B.lane && Math.abs(q.s - B.s) < 9.5) q.kind = 'keep'; this.stands.push(B.i); } } }
    this.head = new Int32Array(HN); this.next = new Int32Array(600); this.moving = [];
    this.sig = [c.N, c.spots.length, c.bays.length, c.lanes.length, PRODUCTS.length, 3].join(); let old = o.save ? unpack(o.save) : null; if (old && old.sig !== this.sig) { this.migrated = old; old = null; o = { ...o, save: null }; }
    if (old) { this.S = old; for (const T of old.trucks) if (T.at >= 0 && T.stops[0]) T.stops[0].cargo = T.cargo; // one and the same pile, JSON made two of it
      this.R = new Rng(old.rng); } else this.fresh(o.seed ?? 7);
    if (this.migrated) this.adopt(this.migrated);
    this.traffic = new Traffic(this); this.shops = new Shops(this); this.transit = new Transit(this); this.theatre = new Theatre(this); this.town = new Town(this); if (!o.save) this.people(); if (this.oldFriends) for (const id in this.oldFriends) if (this.S.people[id]) this.S.player.friends[id] = this.oldFriends[id]; this.depot = new Depot(this); if (!o.save) this.stock(); this.player = new Player(this);
    for (const L of c.lanes) L.q = []; for (const k of c.conns) k.q = [];
    if (old) { this.freeBays(); for (const p of this.S.people) if (p.job === 'vendor') p.wage ||= 10; this.player.restore(); }
  }
  /** parking places kept by a cab that is neither there nor on its way */
  lostBays() { const S = this.S, l = []; S.bayBy.forEach((id, i) => { const v = S.veh[id]; if (v && v.kind === VEH.cab && v.bay !== i && v.goal?.bay !== i) l.push(i); }); return l; }
  freeBays() { for (const i of this.lostBays()) this.S.bayBy[i] = -1; }
  fresh(seed) {
    this.R = new Rng(seed); const c = this.city; this.S = { v: 1, rng: seed, t: 200, day: 1, k: 0, people: [], veh: [], homes: [], spotBy: new Array(c.spots.length).fill(-1), bayBy: new Array(c.bays.length).fill(-1), queues: {}, parcels: [], nextParcel: 101, trucks: [], vans: [], world: { money: 0 }, made: {}, used: {}, log: [],
      stat: { forced: 0, lost: 0, taken: 0, gaveUp: 0, soldOut: 0, sales: 0, ordered: 0, delivered: 0, unpacked: 0, busRides: 0, trainRides: 0, cabRides: 0, missedBus: 0, missedTrain: 0, shows: 0, tickets: 0, saw: 0, unstuck: 0 },
      lifts: c.liftStops.map((s, i) => { const l = c.map.lifts[i]; return { id: l.id, x: l.x, z: l.z, hx: l.hx, hz: l.hz, stops: s.map(q => q.y), floors: s.map(q => q.floor), y: s[0].y, v: 0, door: 0, floor: 0, target: -1, hold: 0, dir: 0, calls: s.map(() => 0), cab: [] }; }),
      biz: c.b.map((b, i) => ({ b: i, kind: b.kind, money: 3000, wages: 0, sales: 0, hours: HOURS[b.kind] || null, open: 0, back: {}, ready: {}, shelves: [], displays: [], pallets: [], dishes: 0 })),
      player: { money: 640, needs: { food: .55, energy: .9, hygiene: .7, fun: .5, social: .35, fitness: .5 }, bag: {}, basket: {}, furniture: [], garments: [], goods: {}, waiting: [], carrying: -1, job: { on: 0, van: 3, parcels: [], done: 0, rating: 0, earned: 0 }, friends: {}, ticket: 0, x: 0, y: -50, z: 0, yaw: 0, spd: 0, place: 0, veh: -1, co: null, lift: null } };
  }
  /** the town has been rebuilt since this game was saved: keep what belongs to the player and the date, let everybody else start the day anew */
  adopt(m) { const S = this.S, p = m.player || {}, P = S.player; S.day = m.day || 1; S.t = (S.day - 1) * DAY + 200; for (const k of ['money', 'needs', 'furniture', 'garments']) if (p[k] != null) P[k] = p[k]; for (const k of ['bag', 'goods']) for (const it in p[k] || {}) if (PROD[it]) this.make(P[k], it, p[k][it]); this.oldFriends = p.friends || {}; }
  people() {
    const S = this.S, c = this.city, R = this.R, map = c.map; populate(this); const mina = S.people.find(p => p.key === 'neighbour'); if (mina && this.liftOf[mina.home] >= 0) mina.floor = 10;
    for (const p of S.people) { if (p.home < 0) { p.at = 'out'; p.vis = 0; p.y = -50; continue; } const n = homeNode(this, p), N = c.nodes[n]; p.x = N[0]; p.y = N[1]; p.z = N[2]; p.node = n; p.place = p.home + 1; p.at = 'home'; const h = S.homes[p.hh]; if (!h.stocked) { h.stocked = 1; for (let i = 0; i < 1 + h.who.length * R.r(4, 9); i++) { const f = R.pick(PRODUCTS.filter(q => q.shop === 'grocery' && q.food > .09)); this.make(h.pantry, f.id, 1); } } }
    const tr = this.traffic, own = map.parking?.findIndex(p => p.kind === 'home'); const pc = tr.add(VEH.car, { colour: 200, owner: -2 }); S.playerCar = pc.id; if (own >= 0) tr.putBay(pc, own);
    for (const p of S.people) { if (p.home < 0 || p.age < 22 || p.age > 80 || p.car >= 0 || S.veh.length > 112 || !R.chance(.6)) continue; const n = c.nodes[this.doorNode(p.home)]; let b = -1, bd = 90; for (const B of c.bays) { if (B.kind !== 'kerb' || S.bayBy[B.i] >= 0 || B.i === own) continue; const d = Math.hypot(B.x - n[0], B.z - n[2]) + R.r(0, 25); if (d < bd) { bd = d; b = B.i; } } if (b < 0) continue; const v = tr.add(VEH.car, { colour: R.i(200), owner: p.id }); tr.putBay(v, b); p.car = v.id; }
    c.bays.forEach((B, i) => { if (B.van != null) { const v = tr.add(VEH.van, { colour: B.van }); tr.putBay(v, i); S.vans[B.van] = { v: v.id, bay: i, load: [], route: 0 }; } }); this.transit.setup();
    const td = S.people.filter(p => p.job === 'trucker'); for (let i = 0; i < 2 && td[i]; i++) { const v = tr.add(VEH.truck, { colour: 60 + i }); v.driver = td[i].id; S.trucks.push({ v: v.id, driver: td[i].id, at: -1, cargo: [], parcels: [], st: 'out', stops: [], i, run: -1 }); }
  }
  stock() { this.make(this.S.player.bag, 'coffee', 1); this.shops.setup(); this.theatre.setup(); this.town.setup(); const S = this.S; for (let i = 0; i < 64; i++) { const p = this.R.pick(S.people); if (p.home >= 0 && p.age > 18 && p.money > 60) this.depot.order(p, this.R.pick(this.mail.filter(q => q.price < p.money)).id, 1); } }
  make(o, item, n) { if (n > 0) { add(o, item, n); add(this.S.made, item, n); } }
  weight(b) { if (!this.w) { this.w = new Float32Array(this.city.b.length); for (const p of this.S.people) if (p.home >= 0) this.w[p.home]++; } return this.w[b]; }

  // ---- small services ----
  get min() { return this.S.t % DAY; } get t() { return this.S.t; } get rain() { return this.S.wx ? this.S.wx.rain : 0; } get dark() { return this.min < 400 || this.min > 1080 || this.S.wx && (this.S.wx.rain > .4 || this.S.wx.fog > .5); }
  emit(e) { this.events.push(e); }
  news(text) { const S = this.S; S.log.push({ day: S.day, min: Math.floor(this.min), text }); if (S.log.length > 60) S.log.shift(); this.emit({ type: 'news', text }); }
  note(p, what, x) { (this.notes ||= []).push([this.S.day, Math.round(this.min), p.id, p.job, what, x]); }
  isOpen(b) { const h = this.S.biz[b]?.hours; return !!h && this.min >= h[0] * 60 && this.min < h[1] * 60; }
  doorNode(b) { const d = this.city.b[b].doors.find(q => q.kind === 'main') || this.city.b[b].doors[0]; if (d) return d.node; const g = this.city.of(b, 'gate')[0]; if (g) return g.node; const q = this.city.b[b]; return this.city.nearest(q.x, q.z, q.y, 0); }
  dockSpot(b) { return this.city.of(b, 'dockin')[0] || this.city.of(b, 'dock_in')[0] || this.city.of(b, 'dock')[0] || this.city.of(b, 'stock')[0]; }
  liftStop(li, node) { return this.stopIx[li].get(node) ?? 0; }
  doorPing(i) { this.doorT[i] = 1.1; }
  playerInDoor(L) { const p = this.S.player, a = L.yaw ?? this.city.map.lifts.find(l => l.id === L.id)?.yaw ?? 0, dx = p.x - L.x, dz = p.z - L.z, f = -dx * Math.sin(a) - dz * Math.cos(a), s = Math.abs(dx * Math.cos(a) - dz * Math.sin(a)); return p.veh < 0 && Math.abs(p.y - L.y) < 1.5 && s < L.hx + .2 && f > L.hz - .02 && f < L.hz + .5; }   // only the threshold blocks the door, not the walls of the cab
  paveNode(p) { const c = this.city; let b = this.pave[0], bd = 1e9; for (let i = 0; i < 12; i++) { const n = this.R.pick(this.pave), N = c.nodes[n], d = Math.abs(Math.hypot(N[0] - p.x, N[2] - p.z) - 25); if (d < bd) { bd = d; b = n; } } return b; }
  /** walkers make room for each other and for the player */
  avoid(p, v, dt) {
    const S = this.S; if (p.ek === 5 || p.ek === 2 && p.place) return v; const s = -Math.sin(p.yaw), c = -Math.cos(p.yaw), cx = Math.floor(p.x / G), cz = Math.floor(p.z / G); let side = 0;
    const see = (ox, oz, od, r) => { const dx = ox - p.x, dz = oz - p.z, f = dx * s + dz * c; if (f < -.1 || f > r + .5) return; const l = dx * -c + dz * s, a = Math.abs(l); if (a > r) return; side += (l > .02 ? -1 : 1) * (1 - a / r); if (od > 0 && f < .7 && a < .35) v = Math.min(v, Math.max(.45, od * .95)); };
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (let k = this.head[((cx + i) * 73 + (cz + j) * 1009) & (HN - 1)] - 1; k >= 0; k = this.next[k] - 1) { if (k === p.id) continue; const o = S.people[k]; if (Math.abs(o.y - p.y) > 1.5) continue; see(o.x, o.z, Math.cos(o.yaw - p.yaw) > .3 ? o.speed : 0, .62); }
    const pl = S.player; if (pl.veh < 0 && Math.abs(pl.y - p.y) < 1.5) see(pl.x, pl.z, 0, .8); if (side) { const k = Math.max(-1, Math.min(1, side)) * (p.place ? .5 : .9) * dt; p.x += -c * k; p.z += s * k; } return v;
  }
  // ---- one tenth of a second ----
  tick(dt = DT) {
    const S = this.S, m0 = Math.floor(this.min); S.t += dt; S.k++; if (this.min < m0) { S.day++; this.town.newDay(); this.emit({ type: 'day', day: S.day, weather: S.wx.forecast }); } NOW.t = S.t; const minute = Math.floor(this.min) !== m0;
    const c = this.city; for (const x of c.crossings) x.n = 0; this.head.fill(0); for (const p of S.people) { if (p.xing >= 0) c.crossings[p.xing].n++; if (p.vis && p.veh < 0) { const h = (Math.floor(p.x / G) * 73 + Math.floor(p.z / G) * 1009) & (HN - 1); this.next[p.id] = this.head[h]; this.head[h] = p.id + 1; } }
    c.built = 0; this.obstacles(); this.traffic.update(dt); this.transit.tick(dt); stepLifts(this, dt); this.depot.tick(dt); this.theatre.tick(dt); this.town.tick(dt); for (const T of S.trucks) this.truck(T, dt);
    for (const p of S.people) { if ((S.k + p.id) % 10 === 0) this.needs(p); if (!p.q.length && p.lift < 0 && c.built < 3) brain(this, p); if (p.q.length) stepBody(this, p, dt); }
    this.doorsStep(dt); this.player.tick(dt); if (minute) { this.shops.minute(); this.depot.minute(); this.theatre.minute(); this.player.minute(); if (Math.floor(this.min) === 480) bills(this); calls(this); this.town.minute(); }
  }
  needs(p) {
    const n = p.needs; if (p.at === 'out') return; if (n.food < .35 && p.veh >= 0 && Math.abs(this.S.veh[p.veh].v) < .1 && foodIn(p.bag) > 0) /* a sandwich at the red light */ FN.lunch(this, p); n.food = Math.max(0, n.food - .00062); if (!p.asleep) n.energy = Math.max(0, n.energy - .0009); n.hygiene = Math.max(0, n.hygiene - .0006); n.fun = Math.max(0, n.fun - .0008); n.social = Math.max(0, n.social - .0006); n.fitness = Math.max(0, n.fitness - .00025); if (p.cool > 0) p.cool--; const g = p.guest; if (g && !g.there && !g.go && this.S.t > g.t0 - this.trip(p, g.node)) { if (p.veh < 0 && interrupt(this, p)) { g.go = 1; p.asleep = 0; } }
    if (p.ticket === this.S.day && !p.going && !p.on && !g && p.veh < 0 && p.lift < 0 && this.min > 1000 && this.min < 1200 && this.min > 1098 - this.trip(p, this.doorNode(this.kinds.theatre)) && interrupt(this, p)) { p.going = 1; p.asleep = 0; this.theatre.attend(p); return; }
    if (p.shift && !p.on && !p.comm && !g && !p.asleep && p.home >= 0 && p.veh < 0 && p.lift < 0 && p.q[0]?.[1] !== 'signed' && minutesLeft(this, p) <= 0 && interrupt(this, p)) { p.free = 0; say(p, 'Time to go', 'Work starts soon'); return; }
    if (p.vis && !p.place && p.veh < 0) { if (this.S.wx.rain > .3) this.town.wetPerson(p); else if (this.town.players?.length) this.town.music(p); }
    if (p.vis && p.veh < 0 && !p.rush && !p.comm && p.cool <= 0 && p.st?.leg === 1 && p.xing < 0 && !p.place && p.lift < 0 && !this.S.trucks.some(t => t.driver === p.id)) for (const [o, kind] of p.ties) { const q = this.S.people[o]; if (q.vis && q.veh < 0 && !q.place && q.st?.leg === 1 && q.xing < 0 && q.cool <= 0 && !q.rush && !q.comm && Math.abs(q.x - p.x) < 2.2 && Math.abs(q.z - p.z) < 2.2) { this.chat(p, q, kind); break; } }
  }
  chat(p, q, kind) { const t = this.R.r(5, 9); for (const [a, b] of [[p, q], [q, p]]) { a.cool = 240; const yaw = Math.atan2(-(b.x - a.x), -(b.z - a.z)), d = a.doing, w = a.why; a.st = null; a.q.unshift(['say', `Chatting with ${b.short || b.name}`, kind === 'friend' ? 'Friends met by chance' : `They know each other: ${kind}`], ['do', a === p ? A.talk : A.listen, t, null, 0, yaw], ['do', a === p ? A.laugh : A.talk2, 1.4, null, 0, yaw], ['say', d, w]); a.needs.social = Math.min(1, a.needs.social + .2); } tell(this, p, q); tell(this, q, p); this.S.stat.chats = (this.S.stat.chats || 0) + 1; }
  trip(p, node) { if (p.at === 'out') return 160; const d = this.city.to(node).d[p.node]; return d > 1e8 ? 60 : d / p.pace * 1.15 + 14; }
  obstacles() { const S = this.S, l = this.traffic.obs = [], p = S.player; if (p.veh >= 0 && S.veh[p.veh].mode === 'player') { const v = S.veh[p.veh]; l.push({ id: v.id, x: v.x, y: v.y, z: v.z, yaw: v.yaw, v: p.spd, r: .95, l: v.len / 2 }); } else l.push({ id: -1, x: p.x, y: p.veh >= 0 ? -99 : p.y, z: p.z, yaw: p.yaw, v: p.spd, r: .35, l: .4 }); for (const v of S.veh) if (v.mode === 'free') l.push({ id: v.id, x: v.x, y: v.y, z: v.z, yaw: v.yaw, v: 0, r: .95, l: v.len / 2 });
    const o = l[0]; if (o.id >= 0 && Math.abs(o.v) > 1.5) { const s = -Math.sin(o.yaw), c = -Math.cos(o.yaw), d = Math.sign(o.v); for (const q of S.people) { if (!q.vis || q.veh >= 0 || q.lift >= 0 || Math.abs(q.y - o.y) > 1.6) continue; const dx = q.x - o.x, dz = q.z - o.z; if (dx * dx + dz * dz > 100) continue; const f = (dx * s + dz * c) * d, r = dx * -c + dz * s, w = o.r + .55; if (f > -o.l && f < o.l + Math.abs(o.v) * .55 && Math.abs(r) < w) { const k = (r >= 0 ? 1 : -1) * Math.min(w - Math.abs(r) + .05, .55); q.x += -c * k; q.z += s * k; q.fright = this.S.t; if (o.id === p.veh && Math.abs(r) < o.r + .32 && Math.abs(o.v) > 2.5 && this.S.t - (q.ouch || -999) > 90) { q.ouch = this.S.t; remember(this, q, 'bump'); this.emit({ type: 'bumped', id: q.id, name: q.short || q.name }); } } } } }
  doorsStep(dt) { const T = this.doorT, S = this.S; for (let i = 0; i < T.length; i++) if (T[i] > 0) T[i] -= dt; if (S.k % 3 === 0) { const p = S.player, D = this.city.map.doors || []; if (p.veh < 0) for (let i = 0; i < D.length; i++) { const d = D[i]; if (d.kind !== 'lift' && Math.abs(d.x - p.x) < 2.6 && Math.abs(d.z - p.z) < 2.6 && Math.abs(d.y - p.y) < 2) T[i] = 1; } } }
  // ---- lorries from outside ----
  truck(T, dt) {
    const S = this.S, v = S.veh[T.v], p = S.people[T.driver], m = this.min, c = this.city, tr = this.traffic; if (T.st === 'out') {
      const plan = T.i === 0 ? [285] : [268, 690]; const r = plan.findIndex((t, k) => m >= t && m < t + 240 && T.run < S.day * 10 + k); if (r < 0) return; const node = c.exits[T.i % Math.max(1, c.exits.length)] ?? this.corner(T.i);
      if (!T.loaded) { T.loaded = 1; T.stops = []; const put = (k, list) => { const b = this.kinds[k]; if (b < 0) return; const cg = list || this.shops.reorder(S.biz[b]); for (const q of cg) { add(S.made, q.item, q.n); pay(this, S.biz[b], S.world, PROD[q.item].cost * q.n); } if (cg.length || list) T.stops.push({ b, cargo: cg }); }; if (T.i === 0) { put('grocery'); put('cafe'); put('clothes'); put('theatre'); } else { T.stops.push({ b: this.kinds.depot, cargo: [] }); this.depot.loadTruck(T); if (r === 1 && !T.parcels.length) { T.run = S.day * 10 + r; T.loaded = 0; return; } } }
      if (!tr.spawnExit(v, node)) return; T.run = S.day * 10 + r; T.loaded = 0; Object.assign(p, { veh: v.id, seatNo: 0, vis: 1, at: 'work', place: 0, anim: A.drive }); T.home = node; this.nextStop(T); return;
    }
    p.anim = p.veh >= 0 ? A.drive : p.anim; if (T.st === 'drive') { if (v.there && v.mode !== 'man') { T.at = T.stops[0].b; T.cargo = T.stops[0].cargo; T.st = 'unload'; T.t = 0; this.emit({ type: 'lorry', b: T.at, name: c.b[T.at].name, veh: v.id }); v.hold = 1e7; v.flags |= VF.DOORS; say(p, 'Waiting while the lorry is unloaded', c.b[T.at].name); if (T.kerb) { outOf(this, p, v); v.driver = -1; } } return; }
    if (T.st === 'unload') {
      T.t += dt; if (T.kerb && !p.q.length && !p.crate) { if (T.cargo.length) { const b = T.at, n = c.nearest(v.x + Math.cos(v.yaw) * 2, v.z - Math.sin(v.yaw) * 2, v.y, 0); say(p, 'Delivering goods', `For ${c.b[b].name}`); p.q.push(['node', n], ['do', A.lift, 1], ['fn', 'fromTruck', T.v], ['fn', 'toRack', b]); return; } if (p.veh < 0) { const n = c.nearest(v.x + Math.cos(v.yaw) * 2, v.z - Math.sin(v.yaw) * 2, v.y, 0); if (!T.ret) { T.ret = 1; p.q.push(['node', n]); return; } T.ret = 0; p.veh = v.id; v.driver = p.id; p.seatNo = 0; } }
      const left = T.cargo.length + (T.at === this.kinds.depot ? T.parcels.length : 0); if ((left && T.t < 420) || p.veh < 0 || T.t < 6) return; const b = T.at; if (left) for (const q of T.cargo.splice(0)) add(S.biz[b].back, q.item, q.n); T.at = -1; T.cargo = []; T.stops.shift(); v.hold = 0; v.flags &= ~VF.DOORS; this.nextStop(T); return;
    }
    if (T.st === 'home' && v.mode === 'off') { T.st = 'out'; Object.assign(p, { veh: -1, vis: 0, at: 'out', place: -1, y: -50 }); say(p, 'Resting', 'The lorry is back at the coast'); }
  }
  corner(i) { const l = this.city.rn.map((n, k) => [n.x * (i ? 1 : -1) + n.z, k]).sort((a, b) => b[0] - a[0]); return l[0][1]; }
  nextStop(T) { const S = this.S, v = S.veh[T.v], c = this.city, p = S.people[T.driver]; v.hold = 0; if (!T.stops.length) { T.st = 'home'; this.traffic.go(v, { exit: T.home }); say(p, 'Driving back to the coast', 'Everything is unloaded'); return; } const b = T.stops[0].b; let bay = c.bays.findIndex(B => B.b === b && (B.kind === 'dock' && b !== this.kinds.theatre || B.kind === 'load') && B.van == null); T.kerb = bay >= 0 && c.bays[bay].kind === 'load' ? 1 : 0; if (bay < 0 || !this.traffic.go(v, { bay })) { const N = c.nodes[this.doorNode(b)], l = c.nearLane(N[0], N[2], N[1]); this.traffic.go(v, { lane: l.lane, s: l.s, kerb: 1 }); T.kerb = 1; } T.st = 'drive'; say(p, 'Driving the lorry', `Delivery for ${c.b[b].name}`); }

  // ---- what the others see ----
  seatPose(p, v) { const [lx, lz, ly] = seat(v.kind, p.seatNo), s = Math.sin(v.yaw), c = Math.cos(v.yaw); p.x = v.x + lx * c + lz * s; p.z = v.z - lx * s + lz * c; p.y = v.y + ly - Math.sin(v.pitch) * lz; p.yaw = v.yaw + (v.kind === VEH.train && p.seatNo && p.seatNo < 17 ? (lx > 0 ? Math.PI / 2 : -Math.PI / 2) : 0); }
  rows() {
    const S = this.S, n = S.people.length, P = new Float32Array(n * PS), wet = S.wx.rain > .16; for (let i = 0; i < n; i++) { const p = S.people[i], o = i * PS; if (p.veh >= 0) this.seatPose(p, S.veh[p.veh]); const fr = p.fright && S.t - p.fright < .8, b = this.city.b[p.place - 1]; P[o] = p.x; P[o + 1] = p.y; P[o + 2] = p.z; P[o + 3] = p.yaw; P[o + 4] = p.speed; P[o + 5] = fr ? A.surprise ?? A.wave : p.anim; P[o + 6] = p.prop || !wet || p.place || p.veh >= 0 || !p.brolly || p.lift >= 0 ? p.prop : O.umbrella; P[o + 7] = p.veh >= 0 ? (p.anim === A.idle ? 0 : .46) : p.seat; P[o + 8] = p.vis && !(p.veh >= 0 && S.veh[p.veh].mode === 'off') ? 1 : 0; P[o + 9] = Math.max(0, p.place); P[o + 10] = b ? Math.max(0, Math.round((p.y - b.y) / (b.floorH || 3.2))) : 0; P[o + 11] = p.veh; }
    const m = S.veh.length, V = new Float32Array(m * VS); for (let i = 0; i < m; i++) { const v = S.veh[i], o = i * VS; V[o] = v.x; V[o + 1] = v.y; V[o + 2] = v.z; V[o + 3] = v.yaw; V[o + 4] = v.pitch; V[o + 5] = v.v; V[o + 6] = v.steer; V[o + 7] = v.kind; V[o + 8] = v.flags | (v.mode === 'player' ? VF.PLAYER : 0) | (v.mode === 'off' ? 512 : 0); V[o + 9] = v.colour; V[o + 10] = v.load; V[o + 11] = v.driver; }
    const K = new Float32Array(160 * KS); for (let i = 0; i < 160; i++) K[i * KS + 4] = -1; for (const k of S.parcels) { if (k.slot >= 160 || k.st === 'ordered') continue; const o = k.slot * KS; K[o] = k.x; K[o + 1] = k.y; K[o + 2] = k.z; K[o + 3] = k.yaw; K[o + 4] = k.id; K[o + 5] = k.size; K[o + 6] = { truck: PLACE.TRUCK, chute: PLACE.FLOOR, rack: PLACE.FLOOR, floor: PLACE.FLOOR, belt: PLACE.BELT, van: PLACE.VAN, hand: PLACE.HAND, door: PLACE.DOORSTEP, player: PLACE.PLAYER }[k.st] ?? 0; K[o + 7] = k.fragile; } return { P, V, K };
  }
  doors() { const T = this.doorT, o = new Float32Array(T.length), S = this.S; for (let i = 0; i < T.length; i++) o[i] = T[i] > 0 ? 1 : 0; S.lifts.forEach((L, i) => { this.city.liftStops[i].forEach((s, k) => { if (s.door) { const d = this.doorIx.get(s.door); if (d != null) o[d] = L.floor === k ? L.door : 0; } }); }); return o; }
  lifts() { return this.S.lifts.map(L => ({ id: L.id, y: L.y, door: L.door, floor: L.floor < 0 ? -1 : L.floors[L.floor], target: L.target < 0 ? -1 : L.floors[L.target], n: L.cab.length })); }
  slow() {
    const S = this.S, c = this.city, stock = {}; for (const id in S.stock) { const s = S.stock[id]; stock[id] = { item: Object.keys(s.items)[0] ?? s.kinds[0] ?? null, n: sum(s.items), cap: s.cap, items: { ...s.items }, spot: c.spots[s.spot].id }; }
    for (const s of c.map.shelves || []) { if (stock[s.id]) continue; const b = c.bIndex.get(s.b), B = S.biz[b]; if (s.cat === 'back') { const l = c.of(b, 'stock'), k = l.findIndex(q => q.id === s.spot); let n = 0; for (const it in B.back) if (PROD[it].i % l.length === k) n += B.back[it]; stock[s.id] = { item: null, n, cap: s.cap }; } else if (s.cat === 'coat') { const k = +s.id.replace(/\D/g, ''); stock[s.id] = { item: 'coat', n: Math.max(0, Math.min(s.cap, (S.th?.coats || 0) - k * 20)), cap: s.cap }; } else if (s.cat === 'chute') stock[s.id] = { item: 'parcel', n: S.parcels.filter(k => k.st === 'chute' && (k.lie ?? k.van) === s.van).length, cap: s.cap }; }
    const lit = c.b.map(() => 0), cnt = c.b.map(() => 0); for (const p of S.people) if (p.home >= 0) { cnt[p.home]++; if (p.at === 'home' && !p.asleep) lit[p.home]++; } for (let i = 0; i < lit.length; i++) lit[i] = cnt[i] ? lit[i] / cnt[i] * Math.min(1, cnt[i] / Math.max(1, (c.b[i].flats || 1) * .8)) : 0; for (const p of S.people) if (p.at === 'work' && p.work >= 0 && !p.vis) lit[p.work] = Math.min(1, lit[p.work] + .05);
    const lamps = {}; c.rn.forEach((n, i) => { if (n.lights) lamps[n.id] = this.traffic.lamp(i); }); const t = S.th; return { ...this.town.view(), time: { day: S.day, min: this.min, weekday: (S.day - 1) % 7, text: `${WEEK[(S.day - 1) % 7]} ${clock(this.min / 60)}` }, player: this.player.view(), stock, lit, open: S.biz.map(b => !!b.open), lamps, trains: this.board(), buses: S.buses.map(b => ({ stop: this.transit.stops[b.k]?.name, veh: b.v, running: b.driver >= 0 })), theatre: t ? { phase: t.phase, title: show(t.production).title, show: show(t.production).id, about: show(t.production).about, music: show(t.production).music, step: show(t.production).step, pieces: show(t.production).pieces, form: t.form, power: t.power, gold: t.gold === S.day, next: { show: show(t.production + 1).id, title: show(t.production + 1).title, pieces: show(t.production + 1).pieces, done: Math.floor(t.setWork * 6 + 1e-9), part: t.setWork * 6 % 1, costumes: t.costumes }, act: t.act, scene: t.scene, cue: t.cue, cueT: t.cueT, trap: t.trap, house: t.house, wash: t.power ? t.wash : [.03, .03, .05], applause: t.applause, setWork: t.setWork, costumes: t.costumes, sold: t.sold, seated: t.seated, cap: this.theatre.cap, flyT: t.flyT } : null };
  }
  board() { const o = []; for (const s of this.transit.stations) for (const dir of [-1, 1]) { let b = 999; for (const t of this.S.trains) if (t.st !== 'off' && t.dir === dir) { const d = (s.x - t.x) * dir; if (d > -2) b = Math.min(b, d / 13 + (t.st === 'stop' && t.stn !== s.i ? 14 : 0)); } o.push({ station: s.name, dir: dir > 0 ? 'east' : 'west', min: b < 900 ? Math.round(b) : null }); } return o; }
  info() { const S = this.S, c = this.city, byKey = {}; for (const p of S.people) if (p.key) byKey[p.key] = p.id; return { people: S.people.map(p => ({ id: p.id, key: p.key, name: p.name, short: p.short, age: p.age, sex: p.sex, role: p.role, seed: p.seed, home: p.home, flat: p.flat, job: p.jobName })), vehicles: S.veh.map(v => ({ id: v.id, kind: v.kind, owner: v.owner, colour: v.colour })), byKey, playerCar: S.playerCar, vans: S.vans.map(v => v.v), cabs: S.cabs.map(c => c.v), buses: S.buses.map(b => b.v), trains: S.trains.map(t => t.cars), buildings: c.b.length, resume: this.player.resume || null }; }
  save() { this.S.rng = this.R.s; this.S.sig = this.sig; return pack(this.S); }
  /** bring the town to life before the player arrives */
  warm(until = 480) { const d = this.S.day; while (this.min < until && this.S.day === d) this.tick(); this.events.length = 0; }
}
export { sum, add, cap, kid, unboard, FN };
