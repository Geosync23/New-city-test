// Whoever the goal sends the player to waits, for hours if need be, comes over when asked, and is free again afterwards. node test/sim/await.test.mjs
import M from '../../src/shared/map.js'; import { Sim } from '../../src/sim/sim.js';
let bad = 0; const ok = (c, t) => { console.log(`${c ? 'ok  ' : 'FAIL'} ${t}`); if (!c) bad++; };
for (const seed of [7, 21]) {
  const s = new Sim(M, { seed }); s.warm(488); const P = s.player, S = s.S, run = (sec, f) => { for (let i = 0; i < sec * 10; i++) { s.tick(); s.events.length = 0; f?.(i); } }, teo = S.people.find(p => p.key === 'dancer'), sp = M.SPOT('st.square.s6'), far = (p, q) => Math.hypot(p.x - q.x, p.z - q.z);
  const pose = (x, y, z) => P.pose({ x, y, z, yaw: 0 }); const r = P.cmd('arrive', { who: 'dancer', spot: 'st.square.s6', dist: 150 }); ok(r.ok, 'the train comes'); P.cmd('await', { key: 'dancer', to: 'st.square.s6' });
  let out = 0; run(20); const q = P.cmd('exitVeh', {}); ok(q.ok, 'you get off'); pose(sp.x - 9, sp.y, sp.z); let worst = 0; run(12 * 60, () => { worst = Math.max(worst, far(teo, sp)); if (!teo.vis) out++; }); ok(worst < 1.5 && !out, `Teo waits for 12 hours (at most ${worst.toFixed(1)} m away, now ${s.min / 60 | 0} o'clock)`);
  const yaw = Math.atan2(teo.x - P.p.x, teo.z - P.p.z); ok(Math.abs(Math.sin((teo.yaw - yaw) / 2)) < 0.1, 'and looks at you'); const save = s.save(), s2 = new Sim(M, { save }), t2 = s2.S.people.find(p => p.key === 'dancer'); for (let i = 0; i < 3000; i++) { s2.tick(); s2.events.length = 0; } ok(far(t2, sp) < 1.5, 'also after loading a save');
  P.cmd('await', { key: 'dancer', to: 'st.square.s6', come: 1 }); run(12); ok(far(teo, P.p) < 2.2, `comes over when you stand about (${far(teo, P.p).toFixed(1)} m)`); P.cmd('await', { key: 'dancer', to: 'st.square.s6' }); run(20); P.cmd('await', {}); run(240); ok(!teo.guest && far(teo, sp) > 3, 'and has a life of his own afterwards');
  // somebody at work stays at work, and stays on when the shift ends
  const boss = S.people.find(p => p.key === 'concierge'), desk = M.SPOT('lobby.desk'); P.cmd('await', { key: 'concierge', to: 'lobby.desk' }); run(300); let w = 0; run(16 * 60, () => { w = Math.max(w, far(boss, desk)); }); ok(w < 7.5, `Barnaby is at the desk at any hour (${w.toFixed(1)} m)`);
}
process.exit(bad ? 1 : 0);
