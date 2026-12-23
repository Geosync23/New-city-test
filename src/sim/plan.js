// Looking ahead: when to leave for work (learned from one's own trips), what the household needs, bills and pocket money.
import { estimate, foodIn, sum, pay, add } from './life.js';
import { FN, say } from './body.js';
import { PROD, PRODUCTS } from './const.js';
const WEEKLY = new Set(['pupil', 'desk', 'commuter', 'teacher']);
export const onDuty = (p, wd) => WEEKLY.has(p.job) ? wd < 5 : p.dayOff !== wd;
/** the node a working day starts at, or -1 for people who work wherever they are needed */
export function workplace(sim, p) {
  if (p.work >= 0) return sim.doorNode(p.work); const C = sim.city, S = sim.S; switch (p.job) {
    case 'vendor': return (p.jobN < 5 ? C.of(-1, 'stallkeeper')[p.jobN] : C.of(-1, p.jobN === 5 ? 'icecream' : 'newsstand')[0])?.node ?? -1;
    case 'busdriver': { const b = S.buses?.[p.jobN % S.buses.length], v = b && S.veh[b.v]; return p.shift[0] < 10 && v?.mode === 'bay' ? C.bays[v.bay].node : sim.transit.hub?.node ?? -1; }
    case 'cabbie': { const v = S.cabs?.length ? S.veh[S.cabs[p.jobN % S.cabs.length].v] : null; return v?.mode === 'bay' ? C.bays[v.bay].node : -1; } case 'commuter': return sim.transit.stations[sim.transit.nearStation(p.at === 'home' ? sim.doorNode(p.home) : p.node)]?.gate ?? -1;
  } return -1;
}
/** minutes to allow for the way to work: the map's guess, corrected by what one's own trips have really taken */
export function wayToWork(sim, p) { const n = workplace(sim, p), g = n < 0 ? 75 : estimate(sim, p, n); return p.job === 'commuter' ? g + 105 : g; }
export const lead = (sim, p, way = wayToWork(sim, p)) => p.at === 'home' ? Math.min(p.job === 'commuter' ? 280 : 245, way * (p.ratio || 1.15) + (p.slack || 0) + 11) : way * Math.max(1.35, p.ratio || 1.15) + (p.slack || 0) + 16;
/** how long until this person has to set off; huge when there is nothing to hurry for */
export function minutesLeft(sim, p) { if (!p.shift || p.on || p.guest || p.far || sim.S.t < (p.offUntil || 0) - 60) return 1e9; const m = sim.min, t = p.shift[0] * 60 - m; if (t < -200 || t > 460 || !onDuty(p, (sim.S.day - 1) % 7)) return 1e9; return t - lead(sim, p); }
export function setOff(sim, p) { if (!p.comm) p.comm = [sim.S.t, Math.max(10, wayToWork(sim, p))]; }
export function arrived(sim, p, lateBy) { const c = p.comm; p.comm = null; if (c) { const r = Math.min(3, Math.max(.6, (sim.S.t - c[0]) / c[1])), o = p.ratio || 1.15; p.ratio = o + (r - o) * (r > o ? .6 : .12); } p.slack = lateBy > 4 ? Math.min(40, (p.slack || 0) + lateBy * .4) : (p.slack || 0) * .93; }

// ---- the household ----
export const DAYFOOD = .37;                               // pantry food one person gets through in a day
export const low = (sim, h) => foodIn(h.pantry) / Math.max(1, h.who.length);
/** a shopping list for about four days, within reason and budget */
export function shoppingList(sim, h, seed, budget) {
  const R = sim.R, L = [], foods = PRODUCTS.filter(x => x.shop === 'grocery' && x.food >= .1); let need = h.who.length * DAYFOOD * 4.5 - foodIn(h.pantry), items = 0; for (let i = 0; i < 60 && need > 0 && items < 24; i++) { const f = R.chance(.45) ? foods[(seed + R.i(6)) % foods.length] : R.pick(foods); if (L.some(l => l[0] === f.id) || budget < f.price) continue; const n = Math.min(4, 1 + R.i(h.who.length > 1 ? 4 : 3), Math.floor(budget / f.price)); L.push([f.id, n]); need -= f.food * n; items += n; budget -= f.price * n; } if (R.chance(.3) && budget > 8) L.push([R.pick(['soap', 'towels', 'coffee', 'catfood']), 1]); return L;
}
export const payer = (sim, h) => h.who.map(i => sim.S.people[i]).reduce((a, b) => b.money > a.money ? b : a);
/** once a day: rent, pensions, commissions for those who work at home, pocket money */
export function bills(sim) {
  const S = sim.S; for (const p of S.people) { if (p.home < 0) continue; if (p.age >= 66) pay(sim, S.world, p, 62); else if (p.freelance) pay(sim, S.world, p, 74); if (p.age > 18 && p.money > 140) pay(sim, p, S.world, 14 + Math.max(0, p.money - 220) * .1); }
  for (const h of S.homes) { if (h.b < 0) continue; for (const i of h.who) { const p = S.people[i], r = payer(sim, h); if (p.money < 45 && r !== p && r.money > 130) pay(sim, r, p, Math.min(40, r.money * .2)); } }
}
/** people who cannot get to the shop ring it up: the errand runners pack and bring it */
export function calls(sim) {
  const S = sim.S, b = sim.kinds.grocery, m = sim.min; S.calls ||= []; if (b < 0 || m < 425 || m > 1020) return; for (const h of S.homes) { if (h.b < 0 || h.call || S.t - (h.shop || -999) < 300) continue; const l = low(sim, h); if (l > .45) continue; const who = h.who.map(i => S.people[i]).filter(p => p.at !== 'out' && !p.asleep && p.age > 12); if (!who.length) continue; const old = who.some(p => p.age > 70), busy = h.who.every(i => { const p = S.people[i]; return p.age < 15 || p.shift && onDuty(p, (S.day - 1) % 7); }); if (!sim.R.chance(l < .12 ? .06 : old && l < .35 ? .05 : busy && l < .3 ? .04 : 0)) continue; const p = who[0]; h.call = S.t; S.calls.push({ hh: h.id, by: p.id, t: S.t }); S.stat.calls = (S.stat.calls || 0) + 1; if (p.q[0]?.[0] === 'do') say(p, 'On the phone with the grocery', 'The cupboard is nearly empty'); }
}
/** nothing in the cupboard and the shops are shut: ask somebody in the house */
FN.borrow = (sim, p) => { const S = sim.S, h = S.homes[p.hh], o = S.homes.filter(q => q.b === h.b && q !== h && sum(q.pantry) > 5 && q.who.some(i => S.people[i].at === 'home')), near = o.length ? o : S.homes.filter(q => q.b >= 0 && q !== h && sum(q.pantry) > 14 && Math.hypot(sim.city.b[q.b].x - sim.city.b[h.b].x, sim.city.b[q.b].z - sim.city.b[h.b].z) < 60); if (!near.length) return; const q = sim.R.pick(near), l = Object.keys(q.pantry).filter(k => PROD[k].food >= .2); for (let i = 0; i < 3 && l.length; i++) { const k = l[i % l.length]; if (!(q.pantry[k] > 0)) continue; add(q.pantry, k, -1); add(h.pantry, k, 1); } const g = S.people[q.who.find(i => S.people[i].at === 'home') ?? q.who[0]]; for (const [a, b] of [[p, g], [g, p]]) if (!a.ties.some(t => t[0] === b.id)) a.ties.push([b.id, 'neighbour', .5]); p.needs.social = Math.min(1, p.needs.social + .1); p.memory = [...p.memory.slice(-5), `${g.short || g.name} next door helped out with ${PROD[l[0]]?.name.toLowerCase() || 'some food'}`]; S.stat.borrowed = (S.stat.borrowed || 0) + 1; };
export { add, sum, PROD, FN };
