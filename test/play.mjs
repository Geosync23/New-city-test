// browser driver: node test/play.mjs "<query>" <out.png> [w h] <<< "async js run in page; may return a value" . G.manual stepping keeps it fast on software GL.
import { createRequire } from 'module'; import http from 'http'; import fs from 'fs'; import path from 'path';
const require = createRequire(import.meta.url); let pw; for (const p of ['playwright', '/opt/node22/lib/node_modules/playwright']) { try { pw = require(p); break; } catch { } }
const root = path.resolve(new URL('..', import.meta.url).pathname), T = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const [q = '', out = 'shots/play.png', w = 412, h = 915] = process.argv.slice(2), code = fs.readFileSync(0, 'utf8');
const s = http.createServer((a, r) => { let u = a.url.split('?')[0]; if (u === '/') u = '/index.html'; fs.readFile(path.join(root, u), (e, b) => { r.writeHead(e ? 404 : 200, { 'content-type': T[path.extname(u)] || 'application/octet-stream' }); r.end(b); }); }).listen(0); await new Promise(r => s.on('listening', r));
const b = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }), c = await b.newContext({ viewport: { width: +w, height: +h }, hasTouch: +w < 1000, isMobile: +w < 1000 }), p = await c.newPage(), log = [];
p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/ReadPixels|GPU stall/.test(m.text())) log.push(m.type() + ' ' + m.text().slice(0, 600)); }); p.on('pageerror', e => log.push('PAGE ' + (e.stack || e.message).slice(0, 900)));
fs.mkdirSync(path.join(root, 'shots'), { recursive: true }); const t0 = Date.now();
try {
  await p.goto(`http://localhost:${s.address().port}/?test&fresh&${q}`); await p.waitForFunction(() => window.G?.ready, null, { timeout: 70000 }); console.log('ready', Date.now() - t0, 'ms');
  await p.evaluate(() => { G.manual = true; window.run = (sec, f, dt = 1 / 30) => { const n = Math.round(sec / dt); for (let i = 0; i < n; i++) { f?.(i * dt); G.step(dt); } }; window.runA = async (sec, f, dt = 1 / 30) => { const n = Math.round(sec / dt); for (let i = 0; i < n; i++) { f?.(i * dt); G.step(dt); if (i % 3 === 0) await new Promise(r => setTimeout(r, 0)); } }; window.real = async (sec, f) => { const t0 = performance.now(); let l = t0; while (performance.now() - t0 < sec * 1000) { await new Promise(r => setTimeout(r, 25)); const n = performance.now(); G.step(Math.min(0.05, (n - l) / 1000)); l = n; if (f?.()) break; } }; window.key = (k, on = true) => dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code: k })); });
  const shot = async n => { await p.evaluate(() => { G.draw(); }); await p.screenshot({ path: path.join(root, n || out), timeout: 60000 }); };
  await p.exposeFunction('__shot', shot); const r = await p.evaluate(`(async()=>{${code}})()`); if (r !== undefined) console.log(typeof r === 'string' ? r : JSON.stringify(r)); await shot(out);
} catch (e) { console.log('FAIL', e.message.slice(0, 600)); }
console.log([...new Set(log)].slice(0, 14).join('\n')); await b.close(); s.close();
