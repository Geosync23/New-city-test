// What people do with their day: work, sleep, eat, shop, meet, wander - and how they get there.
import { ANIM as A, PROP as O } from '../people/anims.js';
import { FN, WAIT, say, claim, release, pickFree, queueAt, firstIn, serve, placeAt, interrupt } from './body.js';
import { PROD, PRODUCTS } from './const.js';
import { kid } from './roster.js';
import { WORK } from './work.js';
import { tell, remember } from './memory.js';
import { lead, minutesLeft, setOff, arrived, onDuty, shoppingList, low } from './plan.js';
export const add = (o, item, n) => { const v = (o[item] || 0) + n; if (v) o[item] = v; else delete o[item]; return v; };
export const sum = o => { let n = 0; for (const k in o) n += o[k]; return n; };
const hour = sim => sim.min / 60;
export const foodIn = o => { let f = 0; for (const k in o) f += (PROD[k].food || 0) * o[k]; return f; };

// ---- getting around -------------------------------------------------------------------------------------------------
export const homeNode = (sim, p) => { if (p.home < 0) return -1; const li = sim.liftOf[p.home]; if (li < 0 || !p.floor) return sim.doorNode(p.home); const s = sim.city.liftStops[li + (p.flat % 2 && sim.liftOf2[p.home] ? 1 : 0)]; return (s.find(q => q.floor === p.floor) || s[0]).node; };
export function estimate(sim, p, node) { if (node < 0) return 60; if (p.at === 'out') return 90; if (p.job === 'busdriver' && p.work < 0) node = sim.transit.hub?.node ?? node; const d = sim.city.to(node).d[p.node]; return d > 1e8 ? 30 : d / p.pace * 1.2 + 26 + (p.home >= 0 && p.at === 'home' && sim.liftOf[p.home] >= 0 ? 22 : 0); }
export function bayNear(sim, node, max = 110) { const c = sim.city, n = c.nodes[node], D = c.to(node).d; let b = -1, bd = max; for (const B of c.bays) { if (B.kind !== 'kerb' || sim.S.bayBy[B.i] >= 0) continue; if (Math.hypot(B.x - n[0], B.z - n[2]) > bd) continue; const d = D[B.node]; if (d < bd) { bd = d; b = B.i; } } return b; }
/** pushes the steps that bring p close to `node`; the final 'go' or 'node' step follows from the caller */
export function travel(sim, p, node, o = {}) {
  const c = sim.city, S = sim.S, q = p.q; if (p.at === 'home' && p.vis === 0) { q.push(['fn', 'leaveHome']); } p.at = 'way';
  const D = c.to(node).d, d = D[p.node]; if (d < 150 || d > 1e8) return 'walk'; const tw = d / p.pace; let best = 'walk', bt = tw * 1.4, how = null; const R = sim.R;
  if (p.age > 18 && p.car >= 0 && !p.guest) { const v = S.veh[p.car]; if (v.mode === 'bay' && v.driver < 0) { const cn = c.bays[v.bay].node, dc = c.to(cn).d[p.node]; if (dc < 120) { const b = bayNear(sim, node); if (b >= 0) { const t = dc / p.pace + 25 + (d - dc * .5) / 6 + D[c.bays[b].node] / p.pace; if (t < bt * .95) { best = 'car'; bt = t; how = b; } } } } }
  if (sim.transit) { const r = sim.transit.plan(p.node, node, p.pace, p.job === 'busdriver'); if (r && r.t < bt * ((r.kind === 'bus' ? 1.12 : .95) + sim.rain * .35)) { best = r.kind; bt = r.t; how = r; } }
  if (best === 'walk' && d > 260 && p.money > 120 && !kid(p) && R.chance((o.rush ? .5 : .1) + sim.rain * .35)) best = 'cab';
  if (best === 'car') { q.push(['say', 'Walking to the car'], ['node', c.bays[S.veh[p.car].bay].node], ['fn', 'getIn', p.car], ['fn', 'driveBay', p.car, how, node], ['wait', 'arrived', p.car], ['fn', 'getOut'], ['say', 'Walking from the car']); }
  else if (best === 'bus') q.push(['say', 'Taking the bus'], ['fn', 'toStop', how.a], ['wait', 'busStop', how.a, how.b], ['wait', 'busRide', how.b]); else if (best === 'train') q.push(['say', 'Taking the train'], ['fn', 'toPlatform', how.a, how.b], ['wait', 'platform', how.a, how.b], ['wait', 'trainRide', how.b]);
  else if (best === 'cab') { const N = c.nodes[p.node], l = c.nearLane(N[0], N[2], N[1], 24), at = c.lanes[l.lane].c.at(l.s); q.push(['say', 'Ringing for a cab'], ['fn', 'callCab', at.x, at.y, at.z, node], ['node', c.nearest(at.x + Math.cos(at.yaw) * 4.5, at.z - Math.sin(at.yaw) * 4.5, at.y, 0)], ['wait', 'cab', node], ['wait', 'cabRide', node]); } sim.S.stat['trip_' + best] = (sim.S.stat['trip_' + best] || 0) + 1; return best;
}
FN.leaveHome = (sim, p) => { p.vis = 1; p.asleep = 0; p.anim = A.idle; const n = homeNode(sim, p); if (n >= 0 && !(p.home >= 0 && sim.city.of(p.home, 'bed').length && sim.city.b[p.home].kind === 'house')) { const N = sim.city.nodes[n]; placeAt(sim, p, N[0], N[1], N[2], null, n, sim.city.place[n]); } };
FN.getIn = (sim, p, v) => { const V = sim.S.veh[v]; if (V.driver >= 0 && V.driver !== p.id) { p.q.length = 0; return; } V.driver = p.id; p.veh = v; p.seatNo = 0; release(sim, p); p.anim = A.drive; p.speed = 0; V.wait = 1; sim.emit({ type: 'carDoor', veh: v, x: p.x, y: p.y, z: p.z }); };
FN.driveBay = (sim, p, v, bay, node) => { const V = sim.S.veh[v]; if (sim.S.bayBy[bay] >= 0) bay = bayNear(sim, node, 250); if (bay < 0 || !sim.traffic.go(V, { bay })) { V.there = true; } V.wait = 0; say(p, 'Driving'); };
WAIT.arrived = (sim, p, [v]) => { p.anim = A.drive; const V = sim.S.veh[v]; if (!V.there) return false; V.wait = 1; return true; };
export function outOf(sim, p, V) { const c = sim.city, B = V.bay >= 0 ? c.bays[V.bay] : null, s = V.kind === 0 || V.kind === 2 ? 1.5 : 1.8, x = V.x + Math.cos(V.yaw) * s, z = V.z - Math.sin(V.yaw) * s, n = B && B.par ? B.node : c.nearest(x, z, V.y, 0); p.veh = -1; placeAt(sim, p, x, V.y, z, null, n, 0); p.vis = 1; p.anim = A.idle; }
FN.getOut = (sim, p) => { const V = sim.S.veh[p.veh]; if (!V) return; V.driver = -1; V.wait = 0; outOf(sim, p, V); sim.emit({ type: 'carDoor', veh: V.id, x: p.x, y: p.y, z: p.z }); };

/** go to a building's door and vanish inside (places that are not modelled) or to a spot */
export function goInside(sim, p, b) { const n = sim.doorNode(b); travel(sim, p, n); p.q.push(['node', n], ['hide', b]); }
export function goSpot(sim, p, s) { travel(sim, p, s.node); p.q.push(['go', s.i]); }

// ---- money ------------------------------------------------------------------------------------------------------------
export function pay(sim, a, b, x) { x = Math.round(x * 100) / 100; a.money = Math.round((a.money - x) * 100) / 100; b.money = Math.round((b.money + x) * 100) / 100; return x; }

// ---- the day ------------------------------------------------------------------------------------------------------------
export function shiftNow(sim, p, early = 0) { if (!p.shift || sim.S.t < (p.offUntil || 0)) return 0; const t = hour(sim), [a, b] = p.shift, wd = (sim.S.day - 1) % 7; const on = d => onDuty(p, d); if (t >= a - early / 60 && t < b && on(wd)) return 1; if (b > 24 && t + 24 < b && on((wd + 6) % 7)) return 1; return 0; }
const bedtime = (sim, p) => { const t = hour(sim); return t >= p.bed || t < Math.min(p.wake, 10) && t + 24 >= p.bed || t < p.wake && t < 11; };
const CLOSED = 1e9;

export function brain(sim, p) {
  const S = sim.S, m = sim.min, R = sim.R, q = p.q, n = p.needs; if (p.guest) { return story(sim, p); }
  if (p.dog != null) { if (p.at === 'home') sim.town.dogIn(p); else return FN.dogHome(sim, p); } if (p.home < 0) return outsider(sim, p); if (p.job === 'traindriver') return;
  const early = !p.shift ? 0 : p.on ? 200 : p.comm ? 400 : sim.min / 60 > p.shift[0] - 7 && sim.min / 60 < p.shift[0] ? lead(sim, p) : 0;
  p.free = 0; if (shiftNow(sim, p, early)) {
    if (p.at === 'home' && !p.packed) { setOff(sim, p); const h = S.homes[p.hh]; p.packed = 1; if (n.food < .75 && foodIn(h.pantry) > .1 && (n.food < .3 || minutesLeft(sim, p) > -25)) { say(p, 'Having a quick breakfast', 'Work starts soon'); hdo(sim, p, 'table', A.sitEat, 7); q.push(['fn', 'eatHome'], ['fn', 'packLunch']); return; } FN.packLunch(sim, p); }
    if (p.on && n.food < .42 && foodIn(p.bag) > 0 && p.job !== 'traindriver') { say(p, 'Lunch break', 'Brought something from home'); const s = p.vis && p.work >= 0 ? pickFree(sim, p.work, 'break', p) || pickFree(sim, p.work, 'green', p) : null; if (s) q.push(['go', s.i]); q.push(['do', A.sitEat, 7, 0], ['fn', 'lunch']); return; }
    if (p.on && n.food < .4 && p.work === sim.kinds.theatre && (m < 1130 || m > 1180) && !(p.barT > S.t - 90)) { p.barT = S.t; const s = pickFree(sim, p.work, 'barq', p); if (s) { say(p, 'Fetching something from the bar', 'No dinner yet'); q.push(['go', s.i], ['fn', 'barBuy']); return; } }
    if (p.at !== 'work') { setOff(sim, p); p.at = 'way'; p.job === 'pupil' ? say(p, 'On the way to school', `Lessons start at ${clock(p.shift[0])}`) : say(p, 'On the way to work', `The shift as ${p.jobName} starts at ${clock(p.shift[0])}`); p.rush = m / 60 + 24 * (m / 60 < p.shift[0] - 12) > p.shift[0] - early / 150 ? 1 : 0; }
    const f = WORK[p.job]; if (f) { f(sim, p); if (q.length) return; } if (p.at !== 'work' || p.vis) { goInside(sim, p, p.work >= 0 ? p.work : p.home); q.push(['fn', 'clockIn']); } else { say(p, p.job === 'pupil' ? 'In class' : p.job === 'teacher' ? 'Teaching' : 'At the desk', `${cap(p.jobName)} until ${clock(p.shift[1])}`); q.push(['do', A.type, 25]); } return;
  }
  p.comm = null; if (p.on) return clockOut(sim, p); if (p.far) return sim.transit.back(p); p.rush = 0; if (p.at === 'work') p.at = 'way';
  if (p.ticket === S.day && m > 1000 && m < 1230 && m > 1095 - estimate(sim, p, sim.doorNode(sim.kinds.theatre))) { p.going = 1; return sim.theatre.attend(p); }
  if ((p.expect > S.t || p.slot > S.t) && p.at !== 'home' && !p.far) return goHome(sim, p, 'Going home', 'A parcel is coming today'); if ((p.expect > S.t || p.slot > S.t) && p.at === 'home') { if (S.homes[p.hh].parcels.length || n.food < .4 || n.hygiene < .2) return atHome(sim, p); say(p, 'Waiting for the parcel', 'The courier is on the way'); hdo(sim, p, 'sofa', A.read, 9, O.book); return; }
  if (bedtime(sim, p)) { if (p.at !== 'home') return goHome(sim, p, 'Going home to bed', 'It is late'); return atHome(sim, p, 1); }
  if (n.food < .4 && p.at !== 'home' && foodIn(p.bag) > 0) { say(p, 'Eating a sandwich on the way', 'Packed at home this morning'); q.push(['do', A.sitEat, 5, 0, 0], ['fn', 'lunch']); return; }
  p.free = 1; return leisure(sim, p);
}
export const cap = s => s ? s[0].toUpperCase() + s.slice(1) : s;
export const clock = h => { h = (h + 24) % 24; const m = Math.floor((h % 1) * 60 / 5) * 5; return `${Math.floor(h)}:${String(m).padStart(2, '0')}`; };
FN.clockIn = (sim, p) => { p.at = 'work'; if (!p.on) { if (p.shift) { const l = sim.min - p.shift[0] * 60; if (Math.abs(l) < 700 && p.job !== 'cabbie') { const t = sim.S.stat; t.clockins = (t.clockins || 0) + 1; if (l > 12) { t.late = (t.late || 0) + 1; sim.note(p, 'late', Math.round(l / 20) * 20); } } } if (p.shift) arrived(sim, p, sim.min - p.shift[0] * 60 < 300 ? Math.max(0, sim.min - p.shift[0] * 60) : 0); p.on = 1; p.t0 = sim.S.t; p.rush = 0; } };
export function clockOut(sim, p) { const h = Math.min(12, (sim.S.t - p.t0) / 60), b = p.work >= 0 ? sim.S.biz[p.work] : null, w = Math.round(h * p.wage); if (w > 0) { pay(sim, b || sim.S.world, p, w); p.earned += w; if (b) b.wages += w; } p.on = 0; p.at = 'way'; p.prop = 0; release(sim, p); say(p, 'Finished work', ''); p.q.push(['do', A.stretch, 1.5, 0]); }

export function goHome(sim, p, doing = 'Walking home', why = '') { say(p, doing, why); release(sim, p); const h = sim.S.homes[p.hh], beds = sim.city.b[p.home].kind === 'house' && sim.city.of(p.home, 'bed').length; const n = beds ? (pickFree(sim, p.home, 'sofa', p) || sim.city.of(p.home, 'bed')[0]).node : homeNode(sim, p); travel(sim, p, n); p.q.push(['node', n]); if (!beds) p.q.push(['hide', p.home]); p.q.push(['fn', 'homeIn']); }
FN.homeIn = (sim, p) => { p.at = 'home'; p.packed = 0; const h = sim.S.homes[p.hh]; for (const k in p.bag) { add(h.pantry, k, p.bag[k]); delete p.bag[k]; } p.prop = 0; for (const i of h.who) { const o = sim.S.people[i]; if (o !== p && o.at === 'home' && !o.asleep) { tell(sim, p, o); tell(sim, o, p); } } for (const id of h.parcels.splice(0)) sim.depot.unpack(id, h); };
const homeSpot = (sim, p, kind) => p.vis || sim.city.b[p.home].kind === 'house' ? pickFree(sim, p.home, kind, p, 1) : null;
function hdo(sim, p, kind, anim, secs, prop) { const s = homeSpot(sim, p, kind); if (s) { p.vis = 1; p.q.push(['go', s.i]); } p.q.push(['do', anim, secs, prop || 0]); }
export function eatFrom(sim, o, want, S = sim.S) { let got = 0; const ks = Object.keys(o).filter(k => PROD[k].food).sort((a, b) => PROD[b].food - PROD[a].food); const v = ks.length > 3 ? sim.R.i(3) : 0; for (let i = 0; i < ks.length && got < want; i++) { const k = ks[(i + v) % ks.length]; while (o[k] > 0 && got < want) { add(o, k, -1); add(S.used, k, 1); got += PROD[k].food; } } return got; }
function atHome(sim, p, night) {
  const S = sim.S, h = S.homes[p.hh], n = p.needs, m = sim.min, q = p.q; if (h.parcels.length) for (const id of h.parcels.splice(0)) sim.depot.unpack(id, h);
  if (n.food < .42 && foodIn(h.pantry) < .15 && (night || !sim.isOpen(sim.kinds.grocery)) && !(p.asked === S.day)) { p.asked = S.day; say(p, 'Asking next door for a bite', 'The cupboard is empty and the shop is shut'); q.push(['do', A.talk, 6], ['fn', 'borrow']); return; }
  if (night) { if (n.food < .66 && foodIn(h.pantry) > .1) { say(p, 'Having a late supper', 'Hungry before bed'); hdo(sim, p, 'table', A.sitEat, 12); q.push(['fn', 'eatHome']); return; } say(p, 'Sleeping', `Up again at ${clock(p.wake)}`); const s = homeSpot(sim, p, 'bed'); if (s) { p.vis = 1; q.push(['go', s.i]); } q.push(['wait', 'sleep']); return; }
  const spare = minutesLeft(sim, p); if (n.hygiene < .6 && spare > 12 && (n.food > .4 || foodIn(h.pantry) < .15)) { say(p, 'In the shower', 'Freshening up'); hdo(sim, p, 'shower', A.wash, 9); q.push(['fn', 'washed']); return; }
  if (n.food < .62 && foodIn(h.pantry) > .15 && spare > 34) { say(p, 'Cooking', 'Cooking at home with what is in the pantry'); hdo(sim, p, 'stove', A.cook, 14, O.pan); q.push(['say', 'Eating at home']); hdo(sim, p, 'table', A.sitEat, 14); q.push(['fn', 'eatHome']); return; }
  say(p, sim.R.pick(['Reading on the sofa', 'Listening to records', 'Tidying the flat', 'Watering the plants', 'On the phone with a friend']), 'A quiet hour at home'); hdo(sim, p, 'sofa', A.read, Math.min(sim.R.r(18, 40), Math.max(2, spare - 1)), O.book); q.push(['fn', 'rested']);
}
FN.eatHome = (sim, p) => { const got = eatFrom(sim, sim.S.homes[p.hh].pantry, (.97 - p.needs.food) / 2.4); p.needs.food = Math.min(1, p.needs.food + got * 2.4); };
FN.packLunch = (sim, p) => { const y = sim.S.homes[p.hh].pantry, l = Object.keys(y).filter(k => PROD[k].food >= .2); for (let i = 0; i < 2 && l.length && sum(y) > 1; i++) { const k = sim.R.pick(l); if (!(y[k] > 0)) continue; add(y, k, -1); add(p.bag, k, 1); } };
FN.lunch = (sim, p) => { p.needs.food = Math.min(1, p.needs.food + eatFrom(sim, p.bag, .3) * 2.2); };
FN.washed = (sim, p) => { p.needs.hygiene = 1; }; FN.rested = (sim, p) => { p.needs.energy = Math.min(1, p.needs.energy + .08); p.needs.fun = Math.min(1, p.needs.fun + .05); p.idle = (p.idle || 0) + 1; };
WAIT.sleep = (sim, p, a, st, dt) => { p.anim = A.sleep; p.seat = .55; p.asleep = 1; p.needs.energy = Math.min(1, p.needs.energy + dt * .0024); if (st.lead == null) st.lead = p.shift ? lead(sim, p) + 26 : 0; if (bedtime(sim, p) && !shiftNow(sim, p, st.lead)) return false; p.asleep = 0; p.seat = 0; p.packed = 0; return true; };

// ---- free time ------------------------------------------------------------------------------------------------------------
const openFor = (sim, b, mins) => b >= 0 && sim.isOpen(b) && sim.min + mins < sim.S.biz[b].hours[1] * 60;
const inShop = sim => { const S = sim.S; if (S.inShopT === (S.t | 0)) return S.inShopN; let n = 0; for (const p of S.people) if (p.list && !p.order) n++; S.inShopT = S.t | 0; return S.inShopN = n; };
const crowd = sim => { let n = 0; for (const p of sim.S.people) if (p.q.length && p.q[p.q.length - 1][1] === 'sitDown') n++; return n; };
function leisure(sim, p) {
  const S = sim.S, R = sim.R, n = p.needs, h = S.homes[p.hh], C = sim.city, m = sim.min, grown = p.age > 14, q = p.q; const K = sim.kinds, idle = p.at === 'home' ? 1 : 0, opts = []; const opt = (s, f) => { if (s > 0) opts.push([s * (.75 + R.f() * .5), f]); };
  const soon = p.shift && shiftNow(sim, p, 290), left = soon ? .03 : p.ticket === S.day && m > 860 ? .2 : 1; // no long outings shortly before work
  const larder = foodIn(h.pantry), folk = h.who.length;
  if (n.food < .6) { if (larder > .2) opt((.7 - n.food) * (n.food < .3 ? 9 : 3.2), () => p.at === 'home' ? atHome(sim, p) : goHome(sim, p, 'Going home to eat', 'Hungry, and there is food at home')); if (openFor(sim, K.cafe, estimate(sim, p, sim.doorNode(K.cafe)) + 20) && p.money > 25 && !(p.skip > S.t) && crowd(sim) < 12) opt((.75 - n.food) * (larder > .2 ? 2 : 4) * (n.food < .3 ? 2.5 : 1) * left, () => sim.shops.cafeVisit(p, 'Hungry')); }
  if (p.age > 12 && !(h.call && S.t - h.call < 420) && !(h.shop && S.t - h.shop < 420) && larder < folk * .95 && !soon && (larder < folk * .3 || inShop(sim) < 13) && p.money > 20 && openFor(sim, K.grocery, estimate(sim, p, sim.doorNode(K.grocery)) + 30)) opt((1.6 - larder / folk) * 2.8 * (soon ? 0 : 1), () => sim.shops.groceryVisit(p));
  if (n.food < .48 && opts.length) { opts.sort((a, b) => b[0] - a[0]); return opts[0][1](); } // first things first
  if (p.at === 'home') { if (n.hygiene < .5 || n.food < .5 && larder > .2) opt(1.6, () => atHome(sim, p)); opt(.35 + (1 - n.energy) * .9 - (p.idle || 0) * .12, () => atHome(sim, p)); } else opt(.3 + (1 - n.energy) * 1.6 + (m > 1230 ? .8 : 0), () => goHome(sim, p));
  if (m > 420 && m < 1230 && !soon) {
    if (p.age > 15 && n.fitness < .55 && p.money > 40 && openFor(sim, K.gym, 60)) opt((.75 - n.fitness) * 1.3 * left, () => sim.shops.gymVisit(p));
    if (openFor(sim, K.cafe, 60) && p.money > 45 && grown && !(p.skip > S.t) && crowd(sim) < 9) opt((1 - n.social) * .8 * (1 + sim.rain) * left, () => sim.shops.cafeVisit(p, 'Meeting people over coffee'));
    if (n.social < .6 && !soon) opt((.9 - n.social) * .9, () => visit(sim, p) || outing(sim, p));
    if (p.age > 17 && p.money > 260) { if (openFor(sim, K.clothes, 70)) opt(.22 * left * (1.2 - n.fun), () => sim.shops.shopVisit(p, K.clothes)); if (p.money > 420 && openFor(sim, K.furniture, 70)) opt(.16 * left * (1.2 - n.fun), () => sim.shops.shopVisit(p, K.furniture)); }
    if (sim.theatre?.b >= 0 && p.age > 9 && p.money > 40 && p.ticket !== S.day && !(p.work === sim.kinds.theatre) && sim.theatre.canSell(p) && R.chance(.5)) opt((1.2 - n.fun) * 1.7 * left, () => sim.theatre.buyVisit(p));
    opt((1.1 - n.fun) * 1.05 * left * (sim.rain > .25 ? .12 : 1), () => outing(sim, p));
  }
  if (grown && p.at === 'home' && p.money > 90 && !h.ordered && R.chance(.05)) { const it = R.pick(sim.mail); sim.depot.order(p, it.id, 1); }
  opts.sort((a, b) => b[0] - a[0]); if (opts.length) opts[0][1](); else p.at === 'home' ? atHome(sim, p) : goHome(sim, p);
}
const VIEW = { swing: [A.cheer, 'On the swings'], chess: [A.sitTalk, 'Playing chess in the open'], garden: [A.pick, 'Smelling the flowers'], ducks: [A.pick, 'Feeding the ducks'], fishing: [A.lean, 'Fishing in the canal'], kite: [A.wave, 'Flying a kite'], dogs: [A.idle, 'Watching the dogs'], listen: [A.listen, 'Listening to the street music'], sketch: [A.sit, 'Sketching the canal'], palms: [A.idle, 'Among the palms'], yoga: [A.yoga, 'Yoga on the lawn'], stargaze: [A.lean, 'Looking at the sky'], terrace: [A.drink, 'Sitting on the terrace'], stall: [A.pick, 'Browsing the market stall'], icecream: [A.queue, 'Getting an ice cream'], newsstand: [A.read, 'Reading the headlines'], bench: [A.sit, 'Resting on a bench'], lookout: [A.lean, 'Looking over the town'], fountain: [A.idle, 'Watching the fountain'], busker: [A.listen, 'Listening to the music'], picnic: [A.sit, 'Having a picnic'], playground: [A.cheer, 'Playing'], pond: [A.idle, 'Feeding the ducks'], market: [A.pick, 'Browsing the stall'], stretch: [A.stretch, 'Stretching in the park'], read: [A.read, 'Reading in the park'], cat: [A.wave, 'Talking to a cat'] };
export function outing(sim, p) {
  const pl = sim.town.players; if (pl?.length && sim.rain < .15 && sim.R.chance(.3)) { const b = sim.R.pick(pl); if (sim.city.to(b.node).d[p.node] < 330) { say(p, 'Going to hear the street music', `${b.short || b.name} is playing ${sim.town.where(b.x, b.z)}`); p.idle = 0; travel(sim, p, b.node); p.q.push(['node', b.node], ['wait', 'fan', b.id, -1], ['fn', 'enjoyed']); return; } }
  const C = sim.city, R = sim.R, l = C.sights; if (!l.length) return goHome(sim, p); let best = null, bs = -1e9; for (let k = 0; k < 9; k++) { const s = l[R.i(l.length)]; if (sim.S.spotBy[s.i] !== -1 || s.kind === 'busker' || s.kind === 'stallkeeper' || s.kind === 'stargaze' && sim.min < 1080 || s.kind === 'kite' && (sim.S.wx.wind < .5 || sim.rain > .05)) continue; const d = C.to(s.node).d[p.node], w = R.r(0, 90) - d * (p.shift && minutesLeft(sim, p) < 400 ? .8 : .35) + (kid(p) && (s.kind === 'swing' || s.kind === 'icecream') ? 90 : 0) + (s.kind === 'lookout' ? 25 : 0) + (s.kind === 'kite' ? 70 : 0); if (d < 1e8 && w > bs) { bs = w; best = s; } } if (!best) { p.q.push(['do', A.idle, 5]); return; }
  const v = VIEW[best.act || best.kind] || [A.idle, 'Taking a break']; say(p, 'Out for a stroll', `Wants some fresh air, likes ${p.taste[0]}`); p.idle = 0; goSpot(sim, p, best); p.q.push(['say', best.say || v[1]], ['do', v[0], best.kind === 'stall' || best.kind === 'icecream' || best.kind === 'newsstand' ? R.r(4, 9) : R.r(22, 55)], ['fn', 'streetBuy', best.i], ['fn', 'enjoyed']);
}
FN.enjoyed = (sim, p, f = .4) => { const n = p.needs; n.fun = Math.min(1, n.fun + f); n.fitness = Math.min(1, n.fitness + .08); n.social = Math.min(1, n.social + .1); p.idle = 0; };
/** market stalls, the ice cream cart and the newsstand: a trader with real wares has to be there */
export const vendorAt = (sim, x, z) => sim.S.people.find(o => o.job === 'vendor' && o.on && o.wares && o.lift < 0 && Math.hypot(o.x - x, o.z - z) < 5);
FN.streetBuy = (sim, p, i) => { const s = sim.city.spots[i]; if (s.kind !== 'stall' && s.kind !== 'icecream' && s.kind !== 'newsstand') return; const o = vendorAt(sim, s.x, s.z), l = o ? Object.keys(o.wares).filter(k => PROD[k].price < p.money - 10) : []; if (!l.length) return; const it = sim.R.pick(l); add(o.wares, it, -1); pay(sim, p, o, PROD[it].price); sim.S.stat.sales++; if (it === 'icecream') { add(sim.S.used, it, 1); p.needs.food = Math.min(1, p.needs.food + .12); say(p, 'Eating an ice cream', 'The good one from the cart'); p.q.unshift(['do', A.drink, 7]); } else { add(p.bag, it, 1); if (PROD[it].food) p.prop = O.bag; } };
/** calling on a friend who is at home */
export function visit(sim, p) { const S = sim.S, l = p.ties.map(t => S.people[t[0]]).filter(o => o.at === 'home' && !o.asleep && o.home !== p.home && o.home >= 0); if (!l.length) return false; const o = sim.R.pick(l), n = homeNode(sim, o); say(p, `Visiting ${o.short || o.name}`, 'Old friends'); p.idle = 0; travel(sim, p, n); p.q.push(['node', n], ['hide', o.home], ['do', A.sitTalk, sim.R.r(30, 60)], ['show'], ['fn', 'visited', o.id]); return true; }
FN.visited = (sim, p, i) => { const o = sim.S.people[i]; for (const q of [p, o]) { q.needs.social = Math.min(1, q.needs.social + .5); q.needs.fun = Math.min(1, q.needs.fun + .15); } tell(sim, p, o); tell(sim, o, p); sim.S.stat.visits = (sim.S.stat.visits || 0) + 1; };
// people from the coast: ride in, spend the day, ride home
function outsider(sim, p) {
  const S = sim.S, m = sim.min, q = p.q; if (p.job === 'traindriver' || p.job === 'trucker') { q.push(['do', A.idle, 20]); return; }
  if (p.at === 'out') {
    p.vis = 0; p.needs.food = Math.max(p.needs.food, .7); p.needs.energy = 1; const go = p.shift ? shiftNow(sim, p, 250) : m > p.wake * 60 + 60 + (p.id % 7) * 40 && m < 960 && (p.id + S.day) % 3 !== 0 && S.lastOut?.[p.id] !== S.day; if (!go || !sim.transit?.stations.length) { say(p, 'Out of town', 'Lives on the coast'); q.push(['do', A.idle, 10]); return; }
    (S.lastOut ||= {})[p.id] = S.day; p.back = p.shift ? p.shift[1] * 60 : sim.R.chance(.5) ? 1365 : sim.R.r(960, 1140); say(p, 'Taking the train into town', p.shift ? `Works as ${p.jobName}` : 'A day out in the city'); p.at = 'way'; const b = sim.transit.stopFor(p.work >= 0 ? sim.doorNode(p.work) : -1, sim.R); q.push(['wait', 'outTrain', b], ['wait', 'trainRide', b]); return;
  }
  if (p.shift && shiftNow(sim, p, 260)) { if (p.at !== 'work') { say(p, 'On the way to work', cap(p.jobName)); goInside(sim, p, p.work); q.push(['fn', 'clockIn']); } else q.push(['do', A.type, 25]); return; }
  if (p.on) return clockOut(sim, p); if (p.at === 'work') p.at = 'way'; if (p.ticket === S.day && m > 1020 && m < 1230 && m > 1095 - estimate(sim, p, sim.doorNode(sim.kinds.theatre))) return sim.theatre.attend(p);
  if (m > p.back || m < 240) { const a = sim.transit.nearStation(p.node); say(p, 'Taking the train home', 'Lives on the coast'); q.push(['fn', 'toPlatform', a, p.side ? 'E' : 'W'], ['wait', 'platform', a, p.side ? 'E' : 'W'], ['wait', 'trainRide', 'X'], ['fn', 'gone']); return; }
  if (p.ticket !== S.day && sim.theatre?.b >= 0 && p.back > 1300 && sim.theatre.canSell(p) && sim.R.chance(.6)) return sim.theatre.buyVisit(p); if (p.needs.food < .6 && openFor(sim, sim.kinds.cafe, 60) && sim.R.chance(.7)) return sim.shops.cafeVisit(p, 'A bite to eat'); if (openFor(sim, sim.kinds.clothes, 60) && sim.R.chance(.2) && p.money > 150) return sim.shops.shopVisit(p, sim.kinds.clothes); outing(sim, p);
}
FN.gone = (sim, p) => { p.at = 'out'; p.vis = 0; p.place = -1; p.y = -50; p.nx = -1; if (p.money < 200) pay(sim, sim.S.world, p, 150); };
// ---- the story or the player borrows somebody ---------------------------------------------------------------------------
function story(sim, p) { const g = p.guest, S = sim.S; if (g.until && sim.S.t > g.until) { p.guest = null; p.q.push(['do', A.wave, 1.5]); return; } if (!g.there) { say(p, g.doing || 'On the way to meet you', g.why || 'You are expected'); if (g.t0 && S.t < g.t0 - estimate(sim, p, g.node)) { p.guest = null; const keep = g; brainFree(sim, p); p.guest = keep; return; } if (g.fast) { p.rush = 1; p.dash = S.t + 25; } travel(sim, p, g.node); if (g.spot != null) p.q.push(['go', g.spot]); else p.q.push(['pt', g.node, g.x, g.y, g.z, g.yaw]); p.q.push(['fn', 'guestThere']); return; } if (g.fast) { p.rush = 0; g.fast = 0; } say(p, g.wait || 'Waiting for you', g.why || 'You are expected'); p.q.push(['do', g.act ?? (p.hold >= 0 && sim.city.spots[p.hold].seat ? A.sit : A.idle), 6, p.key === 'neighbour' ? O.cat : 0]); }
function brainFree(sim, p) { p.at === 'home' && p.vis === 0 ? p.q.push(['do', A.idle, 6]) : brain(sim, p); }
FN.guestThere = (sim, p) => { if (p.guest) { p.guest.there = 1; sim.emit({ type: 'arrived', id: p.id, key: p.key }); } };
