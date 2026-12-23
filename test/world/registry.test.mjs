// node test/world/registry.test.mjs [--write]   published ids keep their place in every list, so that saves survive when the town grows
import { readFileSync, writeFileSync } from 'fs'; import { MAP } from '../../src/shared/map.js';
const file = new URL('./ids.json', import.meta.url), now = { version: MAP.version, ...MAP.order() }; if (process.argv.includes('--write')) { writeFileSync(file, JSON.stringify(now)); console.log('published version', now.version); process.exit(0); }
const old = JSON.parse(readFileSync(file)); let bad = 0; const no = m => { bad++; console.log('FAIL', m); };
for (const k in old) { if (k === 'version') continue; const a = old[k], b = now[k] || []; for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) { no(`${k}[${i}] was ${a[i]}, is ${b[i]}`); break; } if (b.length > a.length && now.version <= old.version) no(`${k} grew by ${b.length - a.length}: raise VERSION and publish`); }
const m = MAP.remap(['theatre', 'gone', 'apartment'], now.buildings); if (now.buildings[m[0]] !== 'theatre' || m[1] !== -1 || now.buildings[m[2]] !== 'apartment') no('remap');
const [t, h] = MAP.districts; if (t.bounds.x1 > h.bounds.x0) no('districts overlap'); for (const b of MAP.buildings) if (MAP.districtOf(b.x, b.z)?.id !== 'oldtown') no('outside: ' + b.id); if (MAP.limit > h.bounds.x0) no('town reaches the harbour');
console.log(bad ? bad + ' FAILED' : 'ok'); process.exit(bad ? 1 : 0);
