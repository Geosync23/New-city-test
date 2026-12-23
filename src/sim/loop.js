// Runs the city at 10 steps a second (faster while the player sleeps) and sends what changed. Used by the worker and by the main-thread fallback.
import { MAP } from '../shared/map.js';
import { Sim } from './sim.js';
import { DT } from './const.js';
export class Loop {
  constructor(send, now = () => performance.now()) { this.send = send; this.now = now; this.rate = 1; this.acc = 0; this.last = now(); this.k = 0; }
  msg(m) {
    if (m.t === 'init') { try { this.sim = new Sim(MAP, { save: m.save, seed: m.seed }); if (!m.save || this.sim.migrated) this.boot = m.until ?? 480; } catch (e) { if (!m.save) throw e; console.warn('save not usable, starting fresh', e); this.sim = new Sim(MAP, {}); this.boot = 480; } if (!this.boot) this.ready(); return; }
    const s = this.sim; if (!s) return; if (m.t === 'pose') s.player.pose(m); else if (m.t === 'rate') this.rate = m.v; else if (m.t === 'cmd') { let r; try { r = m.name === 'rate' ? (this.rate = m.a.v, { ok: true }) : m.name === 'save' ? { ok: true, data: s.save() } : m.q ? s.player.ask(m.name, m.a) : s.player.cmd(m.name, m.a); } catch (e) { console.error(e); r = m.q ? null : { ok: false, why: 'Something went wrong' }; } if (m.id) this.send({ t: 'r', id: m.id, r }); if (!m.q) this.fresh = 1; }
  }
  ready() { if (this.boot && !this.sim.migrated) this.sim.S.player.needs = { food: .62, energy: .92, hygiene: .75, fun: .62, social: .5, fitness: .55 }; this.boot = 0; this.last = this.now(); this.send({ t: 'ready', info: this.sim.info() }); this.push(1); }
  tick() {
    const s = this.sim; if (!s) return; const t0 = this.now(); if (this.boot) { while (s.min < this.boot && this.now() - t0 < 40) s.tick(); s.events.length = 0; this.send({ t: 'boot', p: Math.min(1, (s.min - 200) / (this.boot - 200 || 1)) }); if (s.min >= this.boot) this.ready(); return; }
    const r = s.S.player.sleeping && this.rate ? 160 : this.rate; this.acc += Math.min(.25, (t0 - this.last) / 1000) * r; this.last = t0; let n = 0; while (this.acc >= DT && (n === 0 || this.now() - t0 < 24)) { s.tick(); this.acc -= DT; n++; if (r > 1 && !s.S.player.sleeping && this.rate) { this.acc = Math.min(this.acc, this.rate * .2); } if (r === 160 && !s.S.player.sleeping) { this.acc = 0; break; } } if (this.acc > DT * 3) this.acc = DT; if (n || this.fresh) this.push(); this.ms = this.now() - t0;
  }
  push(first) { const s = this.sim, slow = first || this.fresh || this.k++ % 3 === 0; this.fresh = 0; const { P, V, K } = s.rows(), D = s.doors(), m = { t: 's', P, V, K, D, L: s.lifts(), pets: s.town.rows(), clock: s.S.t, min: s.min, day: s.S.day, ms: this.ms, th: s.S.th && [s.S.th.curtain, ...s.S.th.flies, s.S.th.trap, s.S.th.power ? s.S.th.house : .04, s.S.th.applause, s.S.th.spot.x, s.S.th.spot.z, s.S.th.power ? s.S.th.spot.on : 0], ev: s.events.splice(0) }; if (slow) m.slow = s.slow(); this.send(m, [P.buffer, V.buffer, K.buffer, D.buffer]); }
}
