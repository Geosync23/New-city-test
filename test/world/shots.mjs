// node test/world/shots.mjs name=ex,ey,ez,lx,ly,lz,hour[,fov][,room][,mode] ... [size=WxH]  -> shots/w_<name>.png  (renderer only, no game)
import { createRequire } from 'module'; import { spawn } from 'child_process';
const { chromium } = createRequire(import.meta.url)('/opt/node22/lib/node_modules/playwright'), port = 8100 + Math.floor(Math.random() * 800), srv = spawn('node', ['serve.mjs', port]);
const args = process.argv.slice(2), size = (args.find(a => a.startsWith('size='))?.slice(5) || '915x412').split('x').map(Number), q = args.find(a => a.startsWith('q='))?.slice(2) || 2;
const br = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }), pg = await br.newPage({ viewport: { width: size[0], height: size[1] } }), log = new Set();
pg.on('console', m => { if (m.type() !== 'log' && !/GPU stall|swiftshader/i.test(m.text())) log.add(m.type() + ': ' + m.text().slice(0, 1500)); }); pg.on('pageerror', e => log.add('ERR ' + (e.stack || e.message)));
try {
  await new Promise(r => setTimeout(r, 300)); await pg.goto(`http://localhost:${port}/test/world/view.html?q=${q}`); await pg.waitForFunction('window.ready', null, { timeout: 80000 }); console.log('load', await pg.evaluate(() => window.loadMs));
  for (const a of args) { if (/^(size|q)=/.test(a)) continue; const [n, v] = a.split('='); console.log(n, await pg.evaluate(v => window.shot(v), v)); await pg.screenshot({ path: `shots/w_${n}.png`, timeout: 60000 }); }
} catch (e) { log.add(String(e).slice(0, 400)); } if (log.size) console.log([...log].join('\n')); await br.close(); srv.kill(); process.exit(0);
