// The first minute by taps only, from the title to the end of the first conversation. Must pass before every commit to main.
// node test/minute.mjs [fast|slow|late ...] [--url=http://...]   default: slow (2 pictures per second) and fast; late = nobody taps "Get off"
import { createRequire } from 'module'; import { spawn } from 'child_process'; import fs from 'fs';
const pw = createRequire(import.meta.url)('/opt/node22/lib/node_modules/playwright'), here = new URL('..', import.meta.url).pathname, args = process.argv.slice(2), url = args.find(a => a.startsWith('--url='))?.slice(6), modes = args.filter(a => !a.startsWith('--')), port = 8700 + Math.random() * 90 | 0;
const srv = url ? null : spawn('node', [here + 'serve.mjs', String(port)], { stdio: 'ignore' }); await new Promise(r => setTimeout(r, 600)); fs.mkdirSync(here + 'shots/minute', { recursive: true });
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); let bad = 0;
for (const mode of modes.length ? modes : ['slow', 'fast']) {
  const cx = await b.newContext({ viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true }), p = await cx.newPage(), errs = new Set(), t0 = Date.now(), log = []; p.on('pageerror', e => errs.add(e.message)); p.on('console', m => m.type() === 'error' && !/404/.test(m.text()) && errs.add(m.text()));
  const say = s => log.push(`${((Date.now() - t0) / 1000).toFixed(0)}s ${s}`), nap = ms => new Promise(r => setTimeout(r, ms));
  // every picture 500 ms after the last one, as on a phone that is far too slow
  if (mode === 'slow') await p.addInitScript(() => { const raf = window.requestAnimationFrame.bind(window); window.requestAnimationFrame = f => setTimeout(() => raf(f), 480); });
  /** something visible with this text: [x, y] of its middle, only if a finger really hits it there */
  const find = (re, css = 'button,.pl-tag') => p.evaluate(([re, css]) => { const R = new RegExp(re, 'i'); for (const e of document.querySelectorAll(css)) { if (!R.test((e.innerText || '') + ' ' + (e.getAttribute('aria-label') || ''))) continue; const r = e.getBoundingClientRect(), s = getComputedStyle(e); if (r.width < 8 || s.visibility === 'hidden' || +s.opacity < 0.3 || s.display === 'none') continue; const x = r.x + r.width / 2, y = r.y + r.height / 2; if (x > 4 && y > 4 && x < innerWidth - 4 && y < innerHeight - 4) return [x, y]; } return null; }, [re, css]).catch(() => null);
  const until = async (what, f, s) => { const e = Date.now() + s * 1000; while (Date.now() < e) { const r = await f(); if (r) return r; await nap(200); } throw new Error(`waited ${s} s for: ${what}`); };
  const st = () => p.evaluate(() => { const G = window.G, P = G.player.pos, c = G.camera.position; return { step: G.story?.state?.step, state: G.player.state, cam: +Math.hypot(c.x - P.x, c.y - P.y - 1.3, c.z - P.z).toFixed(1), view: !!G.cam.view, frozen: !!G.player.frozen, goal: G.goal?.text, far: G.goal?.at ? +Math.hypot(G.goal.at.x - P.x, G.goal.at.z - P.z).toFixed(1) : null, fps: Math.round(G.perf?.fps || 0), x: +P.x.toFixed(1) }; });
  const shot = n => p.screenshot({ path: `${here}shots/minute/${mode}_${n}.png`, timeout: 60000 }).catch(() => { });
  try {
    await p.goto(url || `http://localhost:${port}/`); const go = await until('Move in', () => find('move in|new game|start over'), 90); await nap(1500); await p.touchscreen.tap(...go); say('Move in');
    const yes = await (async () => { await nap(900); return find('^(yes|start|begin)'); })(); if (yes) await p.touchscreen.tap(...yes);
    if (mode === 'late') { await until('stepping out without a tap', async () => { const s = await st(); return s.state === 'walk' && s.step !== 'arrive'; }, 110); say('nobody tapped, you step out by yourself'); }
    else { await nap(3000); await shot('1window'); const off = await until('Get off', () => find('get off'), 60); await p.touchscreen.tap(...off); say('Get off'); await until('standing on the platform', async () => { const q = await find('get off'); const s = await st(); if (s.state === 'walk') return true; if (q) await p.touchscreen.tap(...q); await nap(900); return false; }, 15); }
    await until('camera behind you', async () => { const s = await st(); return !s.view && s.cam < 6.5; }, 6); say('camera at ' + JSON.stringify(await st())); await shot('2platform');
    if (mode !== 'late') await nap(8000); // people look around first
    const first = await until('Teo to talk to', () => find('teo', mode === 'slow' ? '.pl-tag' : '.pl-act,.pl-tag,button'), 12); await p.touchscreen.tap(...first); say('tapped Teo');
    await until('Teo speaks', () => p.evaluate(() => !!document.querySelector('.dlg:not(.gone)')), 6); say('Teo speaks'); await nap(1200); await shot('3teo');
    let taps = 0; await until('the end of the conversation', async () => { const q = await p.evaluate(() => { const d = document.querySelector('.dlg:not(.gone)'); if (!d) return null; const e = d.querySelector('.picks button') || d, r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + Math.min(r.height / 2, 60)]; }); if (q) { await p.touchscreen.tap(...q); taps++; await nap(700); return false; } const s = await st(); return !['arrive', 'sign'].includes(s.step); }, 60);
    await until('free to go on', async () => { const s = await st(); return !s.view && !s.frozen && s.cam < 30 && s.state === 'walk'; }, 8); await shot('4after'); const s = await st(); say(`talked, ${taps} taps, next: "${s.goal}"`); if (errs.size) throw new Error([...errs].slice(0, 3).join(' / ')); console.log(`ok   ${mode}: ${((Date.now() - t0) / 1000).toFixed(0)} s, ${s.fps} pictures/s\n       ` + log.join('\n       '));
  } catch (e) { bad++; await shot('fail'); console.log(`FAIL ${mode}: ${e.message}\n       ` + log.join('\n       ') + `\n       ${JSON.stringify(await st().catch(() => null))} ${[...errs].slice(0, 3).join(' / ')}`); } await cx.close();
}
await b.close(); srv?.kill(); process.exit(bad ? 1 : 0);
