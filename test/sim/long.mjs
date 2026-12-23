// Long runs, one line per day. node test/sim/long.mjs <days> [seed] [checkpoint file]
// With a checkpoint file the run continues where the last one stopped, so 14 days can be done in pieces. Used by hold.test.mjs.
import fs from 'fs'; import { fileURLToPath } from 'url';
import { MAP } from '../../src/shared/map.js'; import { Sim, sum } from '../../src/sim/sim.js'; import { goodsDrift, money } from './days.test.mjs';
const q = (a, p) => a.length ? a[Math.min(a.length - 1, a.length * p | 0)] : 0;
export function longRun(days, seed = 7, file = null, print = () => { }) {
  let s, m0; if (file && fs.existsSync(file)) { const o = JSON.parse(fs.readFileSync(file)); m0 = o.m0; s = new Sim(MAP, { save: o.s }); } else { s = new Sim(MAP, { seed }); m0 = money(s); }
  const S = s.S, rows = [], buses = S.buses.map(b => b.v), N = S.people.length; const end = Math.floor((S.t - 200 + 1) / 1440) * 1440 + 200 + days * 1440;
  while (S.t < end - .05) {
    const a = { ...S.stat }, T = []; let hungry = new Set(), jam = 0, bus = 0, busN = 0, stuck = {}, w = S.people.map(() => [0, 0, 0]); const e = Math.min(end, S.t + 1440), notes0 = (s.notes ||= []).length; let peak = 0;
    while (S.t < e - .05) {
      const t0 = performance.now(); s.tick(); T.push(performance.now() - t0); s.events.length = 0;
      if (S.k % 50 === 0) { for (const p of S.people) { if (p.needs.food < .05 && p.home >= 0) hungry.add(p.id); const z = w[p.id], calm = p.asleep || p.at === 'out' || p.far || p.veh >= 0 || p.at === 'home' || p.on || p.q[0]?.[0] === 'do' || p.q[0]?.[1] === 'show'; if (!calm && Math.hypot(p.x - z[0], p.z - z[1]) < .5) { z[2] += 5; if (z[2] === 200) { const k = `${p.doing} [${p.q[0]?.[1]}]`; stuck[k] = (stuck[k] || 0) + 1; } } else { z[0] = p.x; z[1] = p.z; z[2] = 0; } }
        for (const v of S.veh) if ((v.mode === 'lane' || v.mode === 'conn') && v.stuck > 90 && !(v.hold > 0)) { jam++; (s.jams ||= []).push([S.day, Math.floor(s.min / 60), v.kind, v.lane, v.why || '']); } const l = buses.map(i => S.veh[i]); for (let i = 0; i < l.length; i++) for (let j = 0; j < i; j++) if (l[i].mode === 'lane' && l[j].mode === 'lane' && l[i].lane === l[j].lane && Math.abs(l[i].s - l[j].s) < 14) bus++; busN++; if (s.theatre.b >= 0) peak = Math.max(peak, S.th.seated); }
    }
    T.sort((x, y) => x - y); const d = k => (S.stat[k] || 0) - (a[k] || 0), H = S.homes.filter(h => h.b >= 0), pan = H.map(h => sum(h.pantry)).sort((x, y) => x - y), late = {}; for (const n of s.notes.slice(notes0)) if (n[4] === 'late') late[n[3]] = (late[n[3]] || 0) + 1; const wal = S.people.filter(p => p.home >= 0).map(p => p.money).sort((x, y) => x - y);
    const r = { day: S.day, late: d('late') / Math.max(1, d('clockins')), lateBy: late, hungry: hungry.size, soldOut: d('soldOut'), sales: d('sales'), parcels: d('delivered'), old: S.parcels.filter(k => k.st !== 'ordered' && S.t - k.born > 2900).length, boxes: S.parcels.length, busTog: bus / busN, cab: d('cabRides'), cab45: d('cabFast') / Math.max(1, d('cabCalls')), bus: d('busRides'), train: d('trainRides'), seated: peak, gaveUp: d('gaveUp'), forced: d('forced'), jam, stuck, pantry: [q(pan, .1), q(pan, .5), pan[pan.length - 1]], back: sum(S.biz[s.kinds.grocery].back), money: [q(wal, .05), q(wal, .5), wal[wal.length - 1]].map(Math.round), p50: q(T, .5), p99: q(T, .99), max: T[T.length - 1], drift: goodsDrift(s).length, cash: Math.round(money(s) - m0), lost: d('lost'), n: S.people.length === N, kb: s.save().length >> 10, tables: s.city.tables.size };
    rows.push(r); print(`d${r.day} late ${(r.late * 100).toFixed(1)}% hungry ${r.hungry} soldOut ${r.soldOut}/${r.sales} parcels ${r.parcels} old ${r.old} | bus ${r.bus} together ${(r.busTog * 100).toFixed(0)}% train ${r.train} cab ${r.cab} <45s ${(r.cab45 * 100).toFixed(0)}% | show ${r.seated} gaveUp ${r.gaveUp} forced ${r.forced} jam ${r.jam} stuck ${JSON.stringify(stuck)} | pantry ${r.pantry} back ${r.back} money ${r.money} | ms ${r.p50.toFixed(2)}/${r.p99.toFixed(1)}/${r.max.toFixed(0)} drift ${r.drift} cash ${r.cash} ${r.kb}KB late ${Object.entries(late).sort((x, y) => y[1] - x[1]).slice(0, 7).map(x => x.join(' ')).join(', ')}`);
  }
  if (file) fs.writeFileSync(file, JSON.stringify({ m0, s: s.save() })); return rows;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) longRun(+process.argv[2] || 2, +process.argv[3] || 7, process.argv[4], l => console.log(l));
