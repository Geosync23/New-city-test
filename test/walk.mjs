// headless: can the player's body really walk between the important places? node test/walk.mjs
import M from '../src/shared/map.js'; import { createSpace } from '../src/play/space.js'; import { createNav } from '../src/play/nav.js'; import { createBody, createWalker } from '../src/play/body.js';
const S = createSpace(M), nav = createNav(M, S); let bad = 0;
const pairs = process.argv[2] ? [process.argv.slice(2, 4)] : [['flat.sofa', 'flat.stove'], ['flat.bed', 'flat.shower'], ['flat.bed', 'lobby.desk'], ['lobby.desk', 'grocery.basket'], ['grocery.basket', 'grocery.till'], ['grocery.basket', 'depot.board'], ['depot.board', 'depot.van'], ['depot.board', 'theatre.fly'], ['theatre.fly', 'theatre.spot'], ['theatre.foyer', 'theatre.seat'], ['theatre.foyer', 'theatre.roofview'], ['lobby.desk', 'lookout.bench']];
for (const [a, b] of pairs) {
  const A = M.SPOT(a), B = M.SPOT(b); if (!A || !B) { console.log('missing', a, !!A, b, !!B); continue; }
  const t = performance.now(), p = nav.path(A, B), dt = performance.now() - t, pos = { x: A.x, y: A.y, z: A.z, set() { } }, body = createBody(S, pos), w = createWalker(), out = { x: 0, z: 0 }; body.set(A.x, A.y, A.z, 0); body.careful = true; let done = null, T = 0, tel = 0, len = 0; w.onLift = (n, go) => { body.set(n.x, n.y, n.z); tel++; go(true); }; w.go(p, { run: true, then: o => done = o });
  while (done === null && T < 260) { out.x = out.z = 0; w.step(body.b, 1 / 60, out); const x = body.b.x, z = body.b.z; body.step(1 / 60, out.x, out.z, true); len += Math.hypot(body.b.x - x, body.b.z - z); T += 1 / 60; }
  const miss = Math.hypot(body.b.x - B.x, body.b.z - B.z), dy = body.b.y - B.y, ok = miss < 1.2 && Math.abs(dy) < 1; bad += !ok; console.log(ok ? 'ok  ' : 'FAIL', a, '->', b, `pts ${p.length} plan ${dt.toFixed(1)}ms walk ${T.toFixed(1)}s ${len.toFixed(0)}m lifts ${tel} miss ${miss.toFixed(2)} dy ${dy.toFixed(2)} room ${body.b.room}`, ok ? '' : `at ${body.b.x.toFixed(1)},${body.b.y.toFixed(1)},${body.b.z.toFixed(1)}`);
}
process.exit(bad ? 1 : 0);
