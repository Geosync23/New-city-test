// What a working hour looks like, job by job. Each function pushes a short piece of real work; the brain asks again when it is done.
import { ANIM as A, PROP as O } from '../people/anims.js';
import { FN, WAIT, say, pickFree, firstIn, serve } from './body.js';
import { travel, add, sum, clock, pay } from './life.js';
import { PROD } from './const.js';
import { payer, shoppingList, low } from './plan.js';
const until = p => `${p.jobName[0].toUpperCase() + p.jobName.slice(1)} until ${clock(p.shift[1])}`;
/** go to a workplace spot, clocking in on arrival */
export function wgo(sim, p, s, doing, why) { const w = why ?? until(p), first = p.at !== 'work'; if (first) { travel(sim, p, s.node); say(p, 'On the way to work', `The shift as ${p.jobName} starts at ${clock(p.shift[0])}`); } else say(p, doing, w); p.q.push(['go', s.i]); if (first) p.q.push(['fn', 'clockIn'], ['say', doing, w]); return p.q; }
const some = (sim, p, b, kinds) => { for (const k of kinds) { const s = pickFree(sim, b, k, p); if (s) return s; } return null; };
export const WORK = {
  // ---- shops ----
  cashier(sim, p) {
    const b = p.work, tills = sim.city.of(b, 'till'), qs = sim.city.of(b, 'tillq'); if (p.on && p.job === 'cashier' && !queued(sim, b) && tillers(sim, b) > 1 && sim.S.biz[b].shelves.some(id => sum(sim.S.stock[id].items) < sim.S.stock[id].cap * .6)) return WORK.packer(sim, p); let best = null, bl = -1; tills.forEach((t, k) => { const by = sim.S.spotBy[t.i]; if (by !== -1 && by !== p.id) return; const l = (sim.S.queues[qs[k]?.i] || []).length; if (l > bl) { bl = l; best = k; } });
    if (best == null) return WORK.packer(sim, p); const s = tills[best]; if (p.hold !== s.i || p.at !== 'work') wgo(sim, p, s, 'Working at the till'); else say(p, 'Working at the till', until(p)); p.q.push(['wait', 'cashier', b, best]);
  },
  grocer(sim, p) { const b = p.work, n = tillers(sim, b); if (n < 1 || queued(sim, b) > n * 3) return WORK.cashier(sim, p); if (sim.R.chance(.8)) return WORK.packer(sim, p); const s = pickFree(sim, b, sim.R.chance(.4) ? 'office' : 'shelf', p); if (!s) return; wgo(sim, p, s, s.kind === 'office' ? 'Checking the order book' : 'Straightening the shelves').push(['do', s.kind === 'office' ? A.type : A.pick, 12]); },
  packer(sim, p) {
    const S = sim.S, b = p.work, B = S.biz[b]; if (queued(sim, b) > 3 && p.job !== 'cashier' && sim.city.of(b, 'till').some(t => S.spotBy[t.i] === -1 || S.spotBy[t.i] === p.id)) return WORK.cashier(sim, p); let low = null, lv = .86; const F = B.sold, avg = F ? Object.values(F).reduce((a, x) => a + x, 0) / Math.max(1, Object.keys(F).length) : 1;
    for (const id of B.shelves) { const s = S.stock[id]; if (S.spotBy[s.spot] !== -1 && S.spotBy[s.spot] !== p.id) continue; for (const it of s.kinds) { const g = (s.items[it] || 0) / (s.cap / s.kinds.length), f = g > .86 ? 1 : g / (F ? Math.max(.5, Math.min(2, (F[it] || 0) / (avg || 1))) : 1); if (f < lv && (B.back[it] || 0) > 0 && !S.people.some(o => o.work === b && o.fill === it)) { lv = f; low = [s, it]; } } }
    if (low) { const [s, it] = low, r = rackFor(sim, b, it), nm = PROD[it].name.toLowerCase(); p.fill = it; wgo(sim, p, r, `Fetching ${nm} from the stockroom`, 'The shelf is running low').push(['do', A.pick, 1.6], ['fn', 'crateOut', it, Math.min(40, Math.ceil(s.cap / s.kinds.length) - (s.items[it] || 0))], ['say', `Filling up ${nm}`], ['go', s.spot], ['do', A.stack, 3.5, O.box], ['fn', 'crateIn', s.id]); return; }
    const pal = B.pallets.find(id => sum(S.stock[id].items) > 0 && S.spotBy[S.stock[id].spot] === -1); if (pal && !p.again) return WORK.stockman(sim, p); const s = some(sim, p, b, ['shelf', 'basket', 'stock', 'rack']); if (s) wgo(sim, p, s, 'Sweeping the floor').push(['do', A.sweep, 11, O.broom], ['do', A.idle, 1, 0]);
  },
  /** packs what somebody has phoned in - from the same shelves - and carries it to their door */
  runner(sim, p) {
    const S = sim.S, b = p.work; if (p.at !== 'work') { wgo(sim, p, some(sim, p, b, ['basket', 'office', 'stock']), 'Getting ready for the errands'); return; } const c = (S.calls || []).shift(); if (!c) return WORK.packer(sim, p); const h = S.homes[c.hh], r = payer(sim, h); if (low(sim, h) > .8 || S.t - (h.shop || -999) < 300) { h.call = 0; return WORK.runner(sim, p); } p.order = c; p.list = shoppingList(sim, h, r.seed, Math.min(120, r.money * .8)); p.sub = 0; p.basket = {}; if (!p.list.length) { h.call = 0; p.order = null; return WORK.packer(sim, p); }
    const s = sim.city.of(b, 'basket')[0]; say(p, `Packing an order for ${r.name}`, 'They rang up because they cannot come themselves'); p.q.push(['node', s.node, s.x + .4, s.z], ['do', A.pick, .8, O.basket], ['fn', 'nextItem', b]);
  },
  stockman(sim, p) {
    const S = sim.S, b = p.work, B = S.biz[b], T = S.trucks.find(t => t.at === b && t.cargo.length);
    if (sim.isOpen(b) && p.at === 'work' && B.shelves.filter(id => S.stock[id].kinds.some(it => !S.stock[id].items[it] && B.back[it] > 0)).length > 3 && !p.again) { p.again = 1; return WORK.packer(sim, p); } p.again = 0;
    if (T) { const pal = B.pallets.find(id => !sum(S.stock[id].items) && S.spotBy[S.stock[id].spot] === -1), d = sim.dockSpot(b); wgo(sim, p, d, 'Unloading the lorry', 'The delivery has to get into the stockroom').push(['do', A.lift, 1.2], ['fn', 'fromTruck', T.v]); if (pal) p.q.push(['go', S.stock[pal].spot], ['do', A.stack, 1.2], ['fn', 'crateIn', pal]); else p.q.push(['fn', 'toRack', b]); return; }
    const pal = B.pallets.find(id => sum(S.stock[id].items) > 0 && S.spotBy[S.stock[id].spot] === -1); if (pal) { wgo(sim, p, sim.city.spots[S.stock[pal].spot], 'Moving goods from the pallets to the racks').push(['do', A.pick, 1.2], ['fn', 'fromPallet', pal], ['fn', 'toRack', b]); return; }
    if (p.job !== 'stockman') return; if (sim.R.chance(.6)) return WORK.packer(sim, p); const s = some(sim, p, b, ['stock', 'pallet']); if (s) wgo(sim, p, s, 'Counting stock').push(['do', A.sign, 12]);
  },
  barista(sim, p) { const s = sim.city.of(p.work, 'counter').find(x => sim.S.spotBy[x.i] === -1 || sim.S.spotBy[x.i] === p.id); if (!s) return WORK.waiter(sim, p); if (p.hold !== s.i || p.at !== 'work') wgo(sim, p, s, 'Making coffee', 'Behind the counter of the café'); p.q.push(['wait', 'barista', p.work]); },
  cook(sim, p) { const B = sim.S.biz[p.work], s = pickFree(sim, p.work, 'kitchen', p); if (!s) return WORK.waiter(sim, p); let low = null, lv = 14; for (const it of ['soup', 'sandwich', 'pie', 'espresso']) { const n = (B.ready[it] || 0) * (it === 'espresso' ? .6 : 1); if (n < lv && B.back[it] > 0) { lv = n; low = it; } } if (p.hold !== s.i || p.at !== 'work') wgo(sim, p, s, 'Cooking in the café kitchen'); if (low) p.q.push(['say', low === 'espresso' ? 'Grinding coffee' : `Preparing ${PROD[low].name.toLowerCase()}`, 'The counter is running low'], ['do', A.cook, 9, O.pan], ['fn', 'cooked', low]); else p.q.push(['say', 'Cleaning the kitchen'], ['do', A.wipe, 12, O.cloth]); },
  waiter(sim, p) { const B = sim.S.biz[p.work], seats = sim.city.of(p.work, 'seat'); if (B.dishes > 0) { const s = seats[sim.R.i(seats.length)], w = pickFree(sim, p.work, 'wash', p); if (w && s) { if (p.at !== 'work') { wgo(sim, p, w, 'Washing up').push(['do', A.wash, 4]); return; } say(p, 'Clearing tables', 'Dishes are piling up'); p.q.push(['node', s.node], ['do', A.pick, 1.5], ['fn', 'dish', 1], ['go', w.i], ['do', A.wash, 5], ['fn', 'dish', 0]); return; } } const s = some(sim, p, p.work, ['wash', 'machine', 'kitchen', 'stock']); if (s) wgo(sim, p, s, 'Polishing glasses', 'A quiet moment in the café').push(['do', A.polish, 9, O.cloth]); },
  tailor(sim, p) { const b = p.work, t = sim.city.of(b, 'till')[0]; if (t && (sim.S.spotBy[t.i] === -1 || sim.S.spotBy[t.i] === p.id)) { if (p.hold !== t.i || p.at !== 'work') wgo(sim, p, t, 'Serving customers'); p.q.push(['wait', 'cashier', b, 0]); return; } WORK.packer(sim, p); },
  seller(sim, p) { WORK.tailor(sim, p); },
  trainer(sim, p) { const s = sim.city.of(p.work, 'reception')[0]; if (s && (p.hold === s.i || sim.S.spotBy[s.i] === -1)) { if (p.hold !== s.i || p.at !== 'work') wgo(sim, p, s, 'At the gym reception'); p.q.push(['wait', 'cashier', p.work, 0]); } else { const m = pickFree(sim, p.work, 'mat', p); if (m) wgo(sim, p, m, 'Showing a stretch').push(['do', A.stretch, 14]); } },
  // ---- parcel depot ----
  loader(sim, p) { sim.depot.loader(p); }, sorter(sim, p) { sim.depot.sorter(p); }, courier(sim, p) { sim.depot.courier(p); },
  boss(sim, p) { const s = pickFree(sim, p.work, sim.R.pick(['counter', 'scan', 'board', 'counter']), p); if (s) wgo(sim, p, s, s.kind === 'board' ? 'Studying the route board' : 'Answering customers at the counter', 'Runs the depot and knows every parcel').push(['do', s.kind === 'counter' ? A.phone : A.sign, 14, s.kind === 'counter' ? O.phone : 0], ['do', A.idle, 1, 0]); },
  // ---- the house ----
  concierge(sim, p) { const s = pickFree(sim, p.work, 'concierge', p); if (!s) return; if (p.hold !== s.i || p.at !== 'work') wgo(sim, p, s, 'At the desk of the Meridian', 'Knows everybody who comes in'); p.q.push(['do', sim.R.pick([A.idle, A.sign, A.phone, A.polish]), 9]); },
  nightporter(sim, p) { const s = pickFree(sim, p.work, 'concierge', p) || pickFree(sim, p.work, 'lobbyseat', p); if (s) { if (p.hold !== s.i || p.at !== 'work') wgo(sim, p, s, 'Night watch in the lobby', 'Somebody has to be awake'); p.q.push(['do', A.read, 15, O.book]); } },
  // ---- streets ----
  gardener(sim, p) { const s = near(sim, p, sim.city.sights.filter(s => sim.S.spotBy[s.i] === -1 && s.kind !== 'busker')); if (s) wgo(sim, p, s, sim.R.pick(['Raking leaves', 'Trimming the hedges', 'Planting bulbs']), 'Keeps the parks in shape').push(['do', A.sweep, 22, O.broom], ['do', A.idle, 1, 0]); },
  sweeper(sim, p) { const n = sim.paveNode(p); if (p.at !== 'work') { travel(sim, p, n); p.q.push(['node', n], ['fn', 'clockIn']); return; } release_(sim, p); say(p, 'Sweeping the pavement', 'Autumn never stops'); p.q.push(['node', n], ['do', A.sweep, 14, O.broom], ['do', A.idle, .5, 0]); },
  vendor(sim, p) {
    const C = sim.city, k = p.jobN, s = k < 5 ? C.of(-1, 'stallkeeper')[k] : C.of(-1, k === 5 ? 'icecream' : 'newsstand')[0]; if (!s) return; const goods = [['apples', 'greens'], ['cheese', 'eggs'], ['flowers'], ['cake', 'bread'], ['book', 'vinyl', 'teapot'], ['icecream'], ['paper']][k], word = ['the fruit stall', 'the cheese stall', 'the flower stall', 'the cake stall', 'the curiosity stall', 'the ice cream cart', 'the newsstand'][k];
    if (p.at !== 'work') { const f = k < 5 ? 0 : 1.9, x = s.x - Math.sin(s.yaw) * f, z = s.z - Math.cos(s.yaw) * f; travel(sim, p, s.node); say(p, 'On the way to work', `Opens ${word} at half past eight`); if (f) p.q.push(['pt', s.node, x, s.y, z, s.yaw + Math.PI]); else p.q.push(['go', s.i]); p.q.push(['fn', 'clockIn'], ['fn', 'setUp', goods]); return; }
    if (sim.rain > .35) { say(p, `Keeping ${word} dry`, 'A tarpaulin, two clothes pegs and patience'); p.q.push(['do', sim.R.pick([A.wipe, A.idle, A.stack]), 9]); return; }
    say(p, `Selling at ${word}`, `${sum(p.wares || {})} pieces left today`); p.q.push(['do', sim.R.pick([A.idle, A.wave, A.stack, A.talk]), 8]);
  },
  busker(sim, p) { if (sim.rain > .3 && sim.transit.stations.length) { const s = sim.transit.stations[p.jobN % sim.transit.stations.length], g = sim.city.of(sim.city.bIndex.get(s.id), 'gate')[0], N = sim.city.nodes[s.gate]; if (g) { if (p.at !== 'work') { travel(sim, p, s.gate); p.q.push(['node', s.gate], ['fn', 'clockIn']); return; } release_(sim, p); say(p, 'Playing under the station roof', 'The acoustics are better anyway'); p.q.push(['pt', s.gate, N[0] + .8, N[1], N[2] + .5, g.yaw + Math.PI], ['do', A.play, 40, O.violin, 0], ['fn', 'tips']); return; } } const sq = p.jobN % 2 ? sim.city.sights.filter(s => s.kind === 'fountain').sort((a, b) => Math.hypot(a.x, a.z - 50) - Math.hypot(b.x, b.z - 50)) : sim.city.sights.filter(s => s.kind === 'busker'), s = sq.find(s => sim.S.spotBy[s.i] === -1 || sim.S.spotBy[s.i] === p.id) || near(sim, p, sim.city.sights.filter(s => s.kind === 'bench' && sim.S.spotBy[s.i] === -1)); if (!s) return; wgo(sim, p, s, 'Playing music in the street', 'Lives from what people throw into the hat').push(['do', A.play, 60, O.violin, 0], ['fn', 'tips'], ['do', A.bow, 2, 0, 0]); },
  busdriver(sim, p) { sim.transit.driver(p); }, cabbie(sim, p) { sim.transit.cabbie(p); }, commuter(sim, p) { sim.transit.commute(p); },
};
FN.setUp = (sim, p, l) => { p.wares ||= {}; for (const it of l) { const n = Math.ceil(24 / l.length) - (p.wares[it] || 0); if (n > 0) { sim.make(p.wares, it, n); pay(sim, p, sim.S.world, PROD[it].cost * n); } } };
const release_ = (sim, p) => { if (p.hold >= 0) { sim.S.spotBy[p.hold] = -1; p.hold = -1; } };
const near = (sim, p, l) => { let b = null, bd = 1e9; for (const s of l) { const d = Math.hypot(s.x - p.x, s.z - p.z) + sim.R.r(0, 70); if (d < bd) { bd = d; b = s; } } return b; };
export const tillers = (sim, b) => sim.city.of(b, 'till').filter(t => { const i = sim.S.spotBy[t.i]; return i >= 0 && sim.S.people[i].on; }).length;
const queued = (sim, b) => { let n = 0; for (const s of sim.city.of(b, 'tillq')) n += (sim.S.queues[s.i] || []).length; return n; };
export function rackFor(sim, b, it) { const l = sim.city.of(b, 'stock'); return l.length ? l[PROD[it].i % l.length] : sim.city.of(b, 'bar')[0] || sim.city.of(b, 'till')[0]; }
FN.packed = (sim, p, b) => { const S = sim.S, c = p.order, h = S.homes[c.hh], r = payer(sim, h); let due = 0; for (const k in p.basket) due += PROD[k].price * p.basket[k]; release_(sim, p); if (!due || r.money < due) { for (const k in p.basket) add(S.biz[b].back, k, p.basket[k]); p.basket = {}; p.prop = 0; h.call = 0; p.order = null; return; } pay(sim, r, S.biz[b], due); S.biz[b].sales++; S.stat.sales++; p.load = p.basket; p.basket = {}; p.prop = O.bigbox; const n = sim.doorNode(h.b); say(p, `Bringing groceries to ${r.name}`, sim.city.b[h.b].address || sim.city.b[h.b].name); const at = p.at; travel(sim, p, n); p.at = at; p.q.push(['node', n], ['do', A.knock, 1.4], ['fn', 'ring', h.b, h.id], ['wait', 'answered', h.b], ['fn', 'foodIn']); };
FN.foodIn = (sim, p) => { const S = sim.S, h = S.homes[p.order.hh]; for (const k in p.load) add(h.pantry, k, p.load[k]); p.load = null; p.order = null; p.prop = 0; h.call = 0; S.stat.errands = (S.stat.errands || 0) + 1; const s = some(sim, p, p.work, ['basket', 'stock']); say(p, 'Back to the shop', 'Another door, another customer'); const at = p.at; travel(sim, p, s.node); p.at = at; };
FN.crateOut = (sim, p, it, n) => { const B = sim.S.biz[p.work]; n = Math.min(n, B.back[it] || 0); if (n <= 0) { p.q.length = 0; p.fill = null; return; } add(B.back, it, -n); p.crate = { item: it, n }; p.prop = O.box; };
FN.crateIn = (sim, p, id) => { p.fill = null; if (!p.crate) return; add(sim.S.stock[id].items, p.crate.item, p.crate.n); p.crate = null; p.prop = 0; };
FN.fromTruck = (sim, p, v) => { const T = sim.S.trucks.find(t => t.v === v), c = T.at >= 0 && T.cargo.length ? T.cargo.pop() : null; if (!c) { p.q.length = 0; return; } p.crate = c; p.prop = O.box; };
FN.fromPallet = (sim, p, id) => { const s = sim.S.stock[id], it = Object.keys(s.items)[0]; if (!it) { p.q.length = 0; return; } const n = Math.min(24, s.items[it]); p.crate = { item: it, n }; add(s.items, it, -n); p.prop = O.box; };
FN.toRack = (sim, p, b) => { if (!p.crate) return; const r = rackFor(sim, b, p.crate.item); p.q.unshift(['go', r.i], ['do', A.stack, 1.8], ['fn', 'rackIn', b]); };
FN.rackIn = (sim, p, b) => { if (!p.crate) return; add(sim.S.biz[b].back, p.crate.item, p.crate.n); p.crate = null; p.prop = 0; };
FN.cooked = (sim, p, it) => { const B = sim.S.biz[p.work], n = Math.min(it === 'espresso' ? 20 : 8, B.back[it] || 0); if (n) { add(B.back, it, -n); add(B.ready, it, n); } };
FN.dish = (sim, p, up) => { const B = sim.S.biz[p.work]; if (up) { p.dish = Math.min(4, B.dishes); B.dishes -= p.dish; p.prop = O.tray; } else { p.dish = 0; p.prop = 0; } };
FN.tips = (sim, p) => { for (const o of sim.S.people) if (o.vis && o.id !== p.id && Math.hypot(o.x - p.x, o.z - p.z) < 9 && o.money > 20 && sim.R.chance(.3)) pay(sim, o, p, 1); };

// ---- serving at a till: the customer in front is really served, item by item ------------------------------------------
WAIT.cashier = (sim, p, [b, k], st, dt) => {
  const S = sim.S, B = S.biz[b], qs = sim.city.of(b, 'tillq')[k]; if (!qs) return true;
  const co = S.player.co; if (co && co.b === b && (co.k === k || co.k < 0)) { p.anim = A.scan; co.t -= dt; if (co.t < 0) S.player.co = null; return false; }
  const c = st.c != null ? S.people[st.c] : firstIn(sim, qs); if (!c || c.qs !== qs.i) { st.c = null; p.anim = A.idle; st.idle = (st.idle || 0) + dt; return st.idle > (B.kind === 'grocery' ? 14 : 30); }
  if (st.c == null) { st.c = c.id; st.k = 0; st.due = c.fee || 0; st.idle = 0; } p.anim = A.scan; st.k += dt; const it = c.fee ? null : Object.keys(c.basket || {})[0];
  if (it) { if (st.k > .6) { st.k = 0; add(c.basket, it, -1); add(c.bag, it, 1); st.due += PROD[it].price; } return false; }
  if (st.k < 1.4) return false; if (st.due) { pay(sim, c, B, st.due); B.sales++; S.stat.sales++; } c.paid = 1; c.fee = 0; c.prop = O.bag; serve(sim, c); st.c = null; return false;
};
WAIT.barista = (sim, p, [b], st, dt) => {
  const S = sim.S, B = S.biz[b], o = sim.city.of(b, 'order')[0]; if (!o) return true; const c = st.c != null ? S.people[st.c] : firstIn(sim, o); const busy = st.c == null && c && S.people.some(q => q.work === b && q.id !== p.id && q.served2 === c.id);
  if (!c || c.qs !== o.i || busy) { st.c = null; st.it = null; p.served2 = -1; p.anim = A.polish; st.idle = (st.idle || 0) + dt; return st.idle > 30; }
  if (st.c == null) { st.c = c.id; st.k = 0; st.it = null; p.served2 = c.id; p.prop = 0; } st.k += dt; if (st.k < 1) { p.anim = A.listen; return false; }
  if (!st.it) { const w = c.want || 'espresso'; st.it = B.ready[w] > 0 ? w : ['espresso', 'sandwich', 'pie', 'soup'].find(i => B.ready[i] > 0) || 'none'; } p.anim = A.cook; if (st.k < 3.2) return false;
  if (B.ready[st.it] > 0) { add(B.ready, st.it, -1); c.meal = st.it; pay(sim, c, B, PROD[st.it].price); B.sales++; S.stat.sales++; c.prop = st.it === 'espresso' ? O.cup : O.tray; } else { c.meal = null; c.gave = 1; S.stat.soldOut++; } serve(sim, c); st.c = null; st.it = null; p.served2 = -1; return false;
};
