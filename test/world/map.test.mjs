import { MAP, findPath, floorAt, stats, SPOT, roadPath, findNodes, B } from '../../src/shared/map.js';
let bad = 0; const ok = (c, m) => { if (!c) { bad++; console.log('FAIL', m); } };
const n = MAP.nav.nodes.length, comp = new Int32Array(n).fill(-1); let cc = 0; const sizes = [];
for (let i = 0; i < n; i++) { if (comp[i] >= 0) continue; const st = [i]; comp[i] = cc; let k = 0; while (st.length) { const a = st.pop(); k++; for (let q = MAP.nav.start[a]; q < MAP.nav.start[a + 1]; q++) { const m = MAP.nav.to[q]; if (comp[m] < 0) { comp[m] = cc; st.push(m); } } } sizes.push([k, i]); cc++; }
sizes.sort((a, b) => b[0] - a[0]); const main = comp[sizes[0][1]];
console.log('nodes', n, 'edges', MAP.nav.edges.length, 'components', cc, sizes.slice(0, 12).map(s => s[0] + '@' + MAP.nav.nodes[s[1]].map(v => v.toFixed(1))).join(' | '));
console.log('loose', stats.loose.length, stats.loose.slice(0, 60).join(', '));
for (const s of [...MAP.spots, ...MAP.sights]) ok(comp[s.node] === main, 'spot unreachable ' + s.id);
for (const b of MAP.buildings) for (const d of b.doors) ok(comp[d.node] === main, 'door unreachable ' + d.id);
for (const s of MAP.spots) { const f = floorAt(s.x, s.y + 0.1, s.z); if (Math.abs(f.y - s.y) > 0.3) ok(['conductor', 'treadmill', 'vanbay', 'dock_in'].includes(s.kind), `spot floor ${s.id} ${s.y.toFixed(2)} ${f.y.toFixed(2)}`); }
for (const id of 'flat.stove flat.bed flat.fridge flat.window flat.sofa flat.shower lobby.desk lobby.mail lobby.lift depot.board depot.van theatre.fly theatre.spot theatre.seat theatre.foyer grocery.basket grocery.till lookout.bench'.split(' ')) ok(SPOT(id), 'missing spot ' + id);
const ids = new Set(); for (const s of MAP.spots) { ok(!ids.has(s.id), 'dup ' + s.id); ids.add(s.id); }
for (const l of MAP.lanes) { ok(l.next.length, 'dead lane ' + l.id); for (let k = 1; k < l.pts.length; k++) { const a = l.pts[k - 1], b = l.pts[k], d = Math.hypot(b.x - a.x, b.z - a.z); if (d > .1 && Math.abs(b.y - a.y) / d > 0.24) ok(false, 'steep ' + l.id + ' ' + (Math.abs(b.y - a.y) / d).toFixed(2)); } }
for (const id of MAP.busLoop) ok(MAP.LANE(id), 'bus lane ' + id);
let t = performance.now(), c = 0; const sp = MAP.spots; for (let k = 0; k < 300; k++) { const p = findNodes(sp[(k * 7919) % sp.length].id, sp[(k * 104729) % sp.length].id); if (p) c++; } console.log('300 paths', (performance.now() - t).toFixed(0) + 'ms', c);
const p = findPath('flat.bed', 'theatre.seat'); if (!p) { console.log("no path bed-seat"); process.exit(1); } console.log('bed->seat', p.length, p.filter(q => q.kind === 'lift' || q.kind === 'door').map(q => q.lift || q.door).join(' '));
ok(roadPath('e00+', 1, 'e45-', 1), 'road path');
const flats = MAP.buildings.reduce((a, b) => a + b.flats, 0); console.log('buildings', MAP.buildings.length, 'flats', flats, 'spots', sp.length, 'items', MAP.items.length, 'solids', MAP.solids.length, 'trees', MAP.trees.length, 'props', MAP.props.length, 'parking', MAP.parking.length, 'lanes', MAP.lanes.length, 'drops', MAP.drops.length);
console.log(bad ? bad + ' FAILED' : 'ok'); process.exit(bad ? 1 : 0);
