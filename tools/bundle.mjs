// Builds vendor/sim-worker.js, the simulation as sandboxed pages run it.
//   node tools/bundle.mjs            from the files as they lie here
//   node tools/bundle.mjs --check    fails when the bundle belongs to neither these files nor the last commit
//   node tools/bundle.mjs --staged   (pre-commit hook) from exactly what is being committed, and adds the result to that commit
//   node tools/bundle.mjs --install  switches the hooks on in this clone
import { execFileSync as run } from 'child_process'; import fs from 'fs'; import os from 'os'; import path from 'path'; import { fileURLToPath } from 'url';
const root = fileURLToPath(new URL('..', import.meta.url)), OUT = 'vendor/sim-worker.js', mode = process.argv[2] || '', git = (a, o = {}) => run('git', a, { cwd: root, maxBuffer: 1 << 28, ...o });
const bin = [process.env.ESBUILD, root + 'node_modules/.bin/esbuild', '/home/user/demolition/node_modules/.bin/esbuild'].find(p => p && fs.existsSync(p));
const die = m => { console.error('BUNDLE: ' + m); process.exit(1); };
const build = dir => run(bin, ['src/sim/worker.js', '--bundle', '--format=iife', '--minify', '--log-level=error'], { cwd: dir, maxBuffer: 1 << 28 });
const temp = f => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bundle-')); try { f(d); return build(d); } finally { fs.rmSync(d, { recursive: true, force: true }); } };
if (mode === '--install') { const dir = path.join(root, git(['rev-parse', '--git-dir']).toString().trim(), 'hooks'); for (const h of ['pre-commit', 'post-commit']) { const to = path.join(dir, h); if (fs.existsSync(to) && !fs.readFileSync(to, 'utf8').includes('bundle')) die(`${to} exists already, not touched`); fs.copyFileSync(path.join(root, 'tools/hooks', h), to); fs.chmodSync(to, 0o755); } console.log('hooks installed'); process.exit(0); }
if (!bin) die('esbuild not found. Install it (npm i esbuild) or set ESBUILD.');
if (mode === '--staged') {
  const f = git(['diff', '--cached', '--name-only']).toString().split('\n'); if (!f.some(n => /^src\/(sim|shared|people|story)\//.test(n) || n === OUT)) process.exit(0);
  let b; try { b = temp(d => { const l = git(['ls-files', '-z', 'src']); git(['checkout-index', '-z', '--stdin', `--prefix=${d}/`], { input: l }); }); } catch (e) { die('the simulation does not build from what you are committing. Is a new file missing from the commit?\n' + (e.stderr || e.message)); }
  const id = git(['hash-object', '-w', '--stdin'], { input: b }).toString().trim(); git(['update-index', '--add', '--cacheinfo', `100644,${id},${OUT}`]); fs.writeFileSync(root + OUT, b); process.exit(0);
}
if (mode === '--check') { const have = fs.readFileSync(root + OUT); if (have.equals(build(root))) { console.log('  ok   the bundled worker matches these files'); process.exit(0); } if (have.equals(temp(d => { run('tar', ['x', '-C', d], { input: git(['archive', 'HEAD', 'src']) }); }))) { console.log('  ok   the bundled worker matches the last commit (there are uncommitted changes)'); process.exit(0); } console.log('  FAIL vendor/sim-worker.js is out of date: npm run worker'); process.exit(1); }
fs.writeFileSync(root + OUT, build(root)); console.log('built ' + OUT);
