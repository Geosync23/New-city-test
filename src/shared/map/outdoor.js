// Streets as graphs, parking, stops, railway, parks, trees and street furniture.
import { ZEBRAS, X, Z, HALF, ROAD, KERB, SERP, CANAL, PEAK, BLOCK, BLOCKS, NS, EW, nsKind, ewHeight, nsHeight, lineEW, lineNS, serpX, serpHalf, groundAt, surfaceAt, armKind, drivable, locate } from './terrain.js';
import { rng, yawTo, buildings, courts } from './plan.js';

export const O = { junctions: [], streets: [], lanes: [], parking: [], busStops: [], busLoop: [], sights: [], parks: [], poi: [], trees: [], props: [], paths: [], rail: null, courts, yard: [], roads: { nodes: [], edges: [] } };
const LANE = 1.75, STOP = 9.6;
const jid = (i, j) => `j${i}${j}`;
const pt = (x, z) => ({ x, y: groundAt(x, z), z });
function lenOf(l) { l.cum = [0]; for (let k = 1; k < l.pts.length; k++) { const a = l.pts[k - 1], b = l.pts[k]; l.cum.push(l.cum[k - 1] + Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z)); } l.len = l.cum[l.cum.length - 1]; }

export function planOutdoor() {
  for (let j = 0; j < 6; j++) for (let i = 0; i < 6; i++) { const lights = i > 0 && i < 5 && j > 0 && j < 5; O.junctions.push({ id: jid(i, j), i, j, x: X[i], y: groundAt(X[i], Z[j]), z: Z[j], lights: lights && !(i === 1 && j < 3) && !(i === 2 && j === 1) }); }
  const street = (id, name, a, b, axis, kind, i, j) => O.streets.push({ id, name, a, b, axis, kind, i, j });
  for (let j = 0; j < 6; j++) for (let i = 0; i < 5; i++) street(`e${i}${j}`, EW[j], jid(i, j), jid(i + 1, j), 'x', 'road', i, j);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 5; j++) { const k = nsKind(i, j); if (k) street(`n${i}${j}`, NS[i], jid(i, j), jid(i, j + 1), 'z', k, i, j); }
  // lanes
  const lane = (s, from, to, pts) => { const l = { id: `${s.id}${from === s.a ? '+' : '-'}`, from, to, street: s.id, pts, next: [], conn: false }; lenOf(l); O.lanes.push(l); };
  for (const s of O.streets) {
    if (s.kind === 'steps') { s.len = Z[s.j + 1] - Z[s.j]; continue; }
    for (const dir of [1, -1]) {
      const pts = [], ax = s.axis === 'x', a = (ax ? X[s.i] : Z[s.j]) + STOP, b = (ax ? X[s.i + 1] : Z[s.j + 1]) - STOP, step = s.kind === 'serpentine' ? 1.5 : 4, n = Math.ceil((b - a) / step);
      for (let k = 0; k <= n; k++) {
        const t = dir > 0 ? a + (b - a) * k / n : b - (b - a) * k / n;
        if (ax) pts.push(pt(t, Z[s.j] + dir * LANE));
        else if (s.kind === 'serpentine') { const c = serpX(t), sl = (serpX(t + .2) - serpX(t - .2)) / .4, nn = Math.hypot(1, sl); pts.push(pt(c - dir * LANE / nn, t + dir * LANE * sl / nn)); }
        else pts.push(pt(X[s.i] - dir * LANE, t));
      }
      lane(s, dir > 0 ? s.a : s.b, dir > 0 ? s.b : s.a, pts); if (dir > 0) s.len = O.lanes[O.lanes.length - 1].len;
    }
  }
  // way out of town: Viaduct Street runs on to the east below the railway
  const X1 = 330, xs = { id: 'x54', name: 'Harbour Road', a: 'j54', b: 'exit', axis: 'x', kind: 'exit', i: 5, j: 4, len: X1 - X[5] }; O.junctions.push({ id: 'exit', i: 6, j: 4, x: X1, y: groundAt(X1, Z[4]), z: Z[4], lights: false, exit: true });
  for (const dir of [1, -1]) { const pts = []; for (let k = 0; k <= 20; k++) { const t = X[5] + STOP + (X1 - X[5] - STOP) * (dir > 0 ? k : 20 - k) / 20; pts.push(pt(t, Z[4] + dir * LANE)); } lane(xs, dir > 0 ? 'j54' : 'exit', dir > 0 ? 'exit' : 'j54', pts); }
  O.roads.nodes = O.junctions; O.roads.edges = O.streets.filter(s => s.kind !== 'steps').map(s => { const p = [], ax = s.axis === 'x'; const a = ax ? X[s.i] : Z[s.j], b = ax ? X[s.i + 1] : Z[s.j + 1]; for (let k = 0; k <= 24; k++) { const t = a + (b - a) * k / 24; const x = ax ? t : s.kind === 'serpentine' ? serpX(t) : X[s.i], z = ax ? Z[s.j] : t; p.push([x, groundAt(x, z), z]); } return { id: s.id, a: s.a, b: s.b, name: s.name, width: ROAD * 2, pts: p, bridge: s.kind === 'bridge', kind: s.kind, len: s.len }; });
  O.roads.edges.push({ id: 'x54', a: 'j54', b: 'exit', name: xs.name, width: ROAD * 2, pts: Array.from({ length: 13 }, (_, k) => pt(X[5] + (X1 - X[5]) * k / 12, Z[4])).map(p => [p.x, p.y, p.z]), kind: 'exit', len: xs.len });
  // connectors
  const base = [...O.lanes];
  for (const a of base) for (const b of base) {
    if (a.to !== b.from || a.street === b.street) continue;
    const p = a.pts[a.pts.length - 1], p0 = a.pts[a.pts.length - 2], q = b.pts[0], q1 = b.pts[1];
    let ax = p.x - p0.x, az = p.z - p0.z, bx = q1.x - q.x, bz = q1.z - q.z; const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz); ax /= la; az /= la; bx /= lb; bz /= lb;
    if (Math.abs(ax) > Math.abs(az)) { ax = Math.sign(ax); az = 0; } else { az = Math.sign(az); ax = 0; } if (Math.abs(bx) > Math.abs(bz)) { bx = Math.sign(bx); bz = 0; } else { bz = Math.sign(bz); bx = 0; }
    const cr = ax * bz - az * bx, turn = Math.abs(cr) < 0.3 ? 's' : cr > 0 ? 'r' : 'l', pts = [], n = turn === 's' ? 4 : 9;
    const d = turn === 's' ? 0 : Math.abs((q.x - p.x) * ax + (q.z - p.z) * az), e = turn === 's' ? 0 : Math.abs((q.x - p.x) * bx + (q.z - p.z) * bz), k1 = 0.56;
    for (let k = 0; k <= n; k++) { const t = k / n, u = 1 - t; let x, z; if (turn === 's') { x = p.x * u + q.x * t; z = p.z * u + q.z * t; } else { const c1x = p.x + ax * d * k1, c1z = p.z + az * d * k1, c2x = q.x - bx * e * k1, c2z = q.z - bz * e * k1; x = u * u * u * p.x + 3 * u * u * t * c1x + 3 * u * t * t * c2x + t * t * t * q.x; z = u * u * u * p.z + 3 * u * u * t * c1z + 3 * u * t * t * c2z + t * t * t * q.z; } pts.push(pt(x, z)); }
    const l = { id: a.id + '>' + b.id, from: a.to, to: a.to, junction: a.to, street: null, pts, next: [b.id], conn: true, turn, a: a.id, b: b.id }; lenOf(l); O.lanes.push(l); a.next.push(l.id);
  }
  const L = new Map(O.lanes.map(l => [l.id, l]));
  { const a = L.get('x54+'), b = L.get('x54-'), p = a.pts[a.pts.length - 1], l = { id: 'x54+>x54-', from: 'exit', to: 'exit', junction: 'exit', street: null, conn: true, turn: 'l', a: a.id, b: b.id, next: [b.id], pts: Array.from({ length: 9 }, (_, k) => { const t = k / 8 * Math.PI; return { x: p.x + Math.sin(t) * LANE * 2, y: p.y, z: Z[4] + Math.cos(t) * LANE }; }) }; lenOf(l); O.lanes.push(l); L.set(l.id, l); a.next.push(l.id); }
  // bus loop and stops
  const loop = ['e01+', 'e11+', 'e21+', 'n31+', 'n32+', 'e33+', 'n43+', 'e34-', 'e24-', 'e14-', 'e04-', 'n03-', 'n02-', 'n01-'];
  loop.forEach((id, k) => O.busLoop.push(id, id + '>' + loop[(k + 1) % loop.length]));
  const stop = (id, name, laneId, f) => { const l = L.get(laneId), s = l.len * f, p = at(l, s), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw); const x = p.x + rx * 5.1, z = p.z + rz * 5.1; O.busStops.push({ id, name, lane: laneId, s, x, z, y: groundAt(x, z), yaw: p.yaw + Math.PI / 2, rot: p.yaw + Math.PI / 2, bus: { x: p.x + rx * 1.7, y: p.y, z: p.z + rz * 1.7, yaw: p.yaw } }); };
  stop('bus.ridge', 'Ridge Park', 'e01+', 0.6); stop('bus.steps', "Cooper's Steps", 'e11+', 0.7); stop('bus.observatory', 'Observatory Street', 'e21+', 0.5); stop('bus.meridian', 'The Meridian', 'n31+', 0.6); stop('bus.theatre', 'Aurelia Theatre', 'n32+', 0.45); stop('bus.market', 'Market Street', 'e33+', 0.55); stop('bus.pigeon', 'Pigeon Parcel', 'n43+', 0.4); stop('bus.square', 'Lantern Square', 'e24-', 0.33); stop('bus.quay', 'Quayside', 'e14-', 0.5); stop('bus.lane', 'Ridge Lane', 'n02-', 0.4);
  // kerb parking
  const r = rng(4242); let pn = 0;
  for (const l of base) {
    const st = O.streets.find(s => s.id === l.street); if (st?.kind !== 'road') continue;
    for (let s = 9; s < l.len - 9; s += 6.4) {
      const p = at(l, s), rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw), x = p.x + rx * 2.6, z = p.z + rz * 2.6;
      if (O.busStops.some(b => b.lane === l.id && Math.abs(b.s - s) < 13)) continue;
      const bay = x > 113 && x < 122 && Math.abs(z - 7) < 8 || x > 29 && x < 38 && Math.abs(z + 15) < 7 || x > 122 && x < 131 && Math.abs(z - 98) < 9 || x > 122 && x < 131 && Math.abs(z - 62) < 6;
      if (bay || r() < 0.42 || ZEBRAS.some(q => Math.abs(q.x - x) < 6.5 && Math.abs(Z[q.j] - z) < 6)) continue;
      O.parking.push({ id: 'p' + pn++, x, y: groundAt(x, z), z, yaw: p.yaw, rot: p.yaw, lane: l.id, s, edge: l.street, kind: 'kerb' });
    }
  }
  const home = { x: -13, z: -48.3 }; let best = O.parking.filter(p => p.edge === 'e22').sort((a, b) => Math.abs(a.x - 4) - Math.abs(b.x - 4))[0]; if (best) best.kind = 'home';
  // railway on the viaduct
  const plat = (st, k) => ({ id: `${st}.${k}`, track: k, z: k === 'n' ? 114.6 : 125.4, y: 12, x0: 0, x1: 0, spots: [] });
  O.rail = { y: 11, z: 120, x0: -330, x1: 330, carLen: 16, cars: 3, tracks: [{ id: 'n', z: 118.1, dir: -1 }, { id: 's', z: 121.9, dir: 1 }], path: [[-330, 11, 120], [330, 11, 120]], stations: ['st.square', 'st.east'].map(id => { const b = buildings.find(b => b.id === id), st = { id, name: b.name, x: b.ox, s: b.ox + 330, platforms: ['n', 's'].map(k => plat(id, k)) }; for (const p of st.platforms) { p.x0 = b.ox - 26; p.x1 = b.ox + 26; } return st; }) };

  parks(); streetFurniture(r);
}
export function at(l, s) { // point on a lane
  const c = l.cum, n = c.length; s = Math.max(0, Math.min(l.len, s)); let a = 0, b = n - 1; while (b - a > 1) { const m = (a + b) >> 1; if (c[m] <= s) a = m; else b = m; }
  const p = l.pts[a], q = l.pts[b], t = (s - c[a]) / (c[b] - c[a] || 1), dx = q.x - p.x, dy = q.y - p.y, dz = q.z - p.z;
  return { x: p.x + dx * t, y: p.y + dy * t, z: p.z + dz * t, yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
}
const sight = (kind, x, z, yaw = 0, o = {}) => { const e = { id: o.id || `${kind}.${O.sights.filter(s => s.kind === kind).length}`, kind, x, y: o.y ?? groundAt(x, z), z, yaw, rot: yaw, ...o }; O.sights.push(e); return e; };
const prop = (kind, x, z, yaw = 0, o = {}) => { const e = { kind, x, y: o.y ?? groundAt(x, z), z, yaw, ...o }; O.props.push(e); return e; };
const tree = (x, z, o = {}) => O.trees.push({ x, y: groundAt(x, z), z, s: 1, ...o });
const bench = (x, z, yaw, o = {}) => { prop('bench', x, z, yaw); const f = [-Math.sin(yaw), -Math.cos(yaw)]; sight('bench', x + f[0] * 0.05, z + f[1] * 0.05, yaw, { seat: 0.46, ...o }); };
const path = (...p) => O.paths.push(p);

function parks() {
  const P = (id, name, x0, z0, x1, z1) => O.parks.push({ id, name, x0, z0, x1, z1, spots: [] }), S = Math.PI, W = Math.PI / 2, E = -W, N = 0;
  P('ridge', 'Ridge Park', -196, -196, -49, -116); P('terrace', 'Terrace Gardens', -114, -98, -72, -54); P('square', 'Lantern Square', -31, 49, 29, 111); P('canal', 'Canal Bank', -196, 143, 196, 196);
  const K = PEAK;
  // ridge
  path([-118, -117.75], [-118, -128], [-118, -140], [-118, -152], [-118, -160], [-118, -166]); path([-118, -140], [-134, -146], [-146, -156], [-150, -160.5], [-140, -160], [-128, -164], [-118, -166]);
  path([-196, -160], [-184, -158], [-172, -154], [-160, -152], [-146, -156]); path([-118, -166], [-108, -170], [-98, -180], [-90, -188], [-84, -197.5]); path([-49, -160], [-60, -162], [-74, -160], [-88, -154], [-100, -148], [-118, -140]); path([-90, -188], [-76, -176], [-74, -160]); path([-172, -154], [-176, -170], [-172, -184], [-166, -197.5]); path([-49, -132], [-62, -136], [-80, -140], [-100, -148]);
  for (let k = 0; k < 6; k++) { const a = S * (0.25 + k * 0.3); bench(K.x + Math.cos(a) * 7, K.z + Math.sin(a) * 6.4, yawTo(Math.cos(a), Math.sin(a)), k === 1 ? { id: 'lookout.bench' } : {}); }
  sight('lookout', K.x, K.z + 6.4, S, { id: 'lookout' }); sight('lookout', K.x + 5, K.z + 5.4, S); sight('lookout', K.x - 5, K.z + 5.4, S); prop('pavilion', K.x, K.z, 0, { solid: 'pavilion' }); prop('telescope', K.x + 3, K.z + 6.6, S); prop('telescope', K.x - 3, K.z + 6.6, S);
  sight('stargaze', -158, -161.5, 0); bench(-88, -152, S); bench(-62, -134, E); bench(-172, -152.4, S); bench(-174, -186, N); sight('picnic', -74, -166, 0); sight('picnic', -80, -170, 1); sight('picnic', -98, -138, 2); prop('blanket', -74, -166, 0.3); prop('blanket', -80, -170, 1); sight('swing', -180, -145, 0); prop('playground', -181, -144, 0, { solid: 'box' }); sight('dogs', -66, -150, 1); sight('kite', -95, -164, 1.2);
  // terraces
  path([-81.5, -98.6], [-81.5, -91], [-92.5, -89], [-92.5, -79], [-92.5, -74], [-92.5, -65], [-92.5, -52.2]); path([-92.5, -89], [-108, -91]); path([-92.5, -78], [-108, -78], [-108, -75]); path([-92.5, -78], [-76, -78]); path([-81.5, -98.6], [-72.6, -99.5], [-64, -99]); path([-92.5, -62], [-110, -60]); path([-92.5, -62], [-76, -60]);
  prop('fountain', -102, -79, 0, { solid: 'round', r: 2.6 }); sight('fountain', -102, -75.6, N); bench(-107, -83, S); bench(-98, -84.6, S); bench(-78, -84.6, S); bench(-111, -90, E); bench(-100, -96, S); sight('garden', -86, -83.5, S); sight('garden', -76, -94, S); prop('pergola', -104, -92, 0); sight('chess', -84, -76, 0); prop('chess_table', -84, -75.2, 0, { solid: 'box' }); sight('chess', -84, -74.4, S);
  // square
  const sq = [[-1, 49], [-1, 53], [-9, 58], [-10, 64], [-9, 70], [-1, 75], [-1, 78]]; path(...sq); path([-1, 53], [7, 58], [8, 64], [7, 70], [-1, 75]); path([-1, 49], [-1, 47.5]); path([-1, 78], [-9, 80], [-10, 85], [-6, 92], [-1, 94], [-1, 104], [-1, 110], [-1, 112.75]); path([-1, 78], [7, 80], [8, 85], [4, 92], [-1, 94]); path([-31, 80.5], [-20, 80.5], [-9, 80]); path([29, 80.5], [18, 80.5], [7, 80]); path([-20, 80.5], [-20, 66], [-20, 54], [-9, 54], [-1, 53]); path([18, 80.5], [18, 66], [18, 54], [7, 54], [-1, 53]); path([-1, 104], [-20, 104], [-20, 92], [-20, 80.5]); path([-1, 104], [4.6, 105.5], [4.6, 109]);
  path([-29, 80.5], [-33.6, 80.5]); path([29, 80.5], [31.2, 80.5]);
  prop('fountain', -1, 64, 0, { solid: 'round', r: 5.2, big: true }); for (const a of [0.4, 1.2, 2, 2.8, 3.6, 4.4, 5.2, 6]) bench(-1 + Math.cos(a) * 11.6, 64 + Math.sin(a) * 9, yawTo(-Math.cos(a), -Math.sin(a))); sight('fountain', -1, 57, S); sight('fountain', -8, 64, E);
  prop('bandstand', -1, 86.5, 0, { solid: 'round', r: 4 }); sight('busker', -1, 79, N, { id: 'busker.0' }); sight('listen', -5, 77.4, S); sight('listen', 3, 77.4, S); sight('listen', -1, 76, S); prop('playground', -24, 92, 0, { solid: 'box' }); sight('swing', -20.8, 92, W); sight('swing', -22, 87.6, S);
  for (let k = 0; k < 5; k++) { const z = 56 + k * 5; prop('market_stall', 24.2, z, W, { n: k, solid: 'stall' }); sight('stallkeeper', 25.6, z, W, { n: k }); sight('stall', 22.2, z, E, { n: k }); } path([18, 54], [21.6, 55], [21.6, 66], [21.6, 77], [18, 80.5]);
  sight('chess', -26, 60.2, 0); prop('chess_table', -26, 61, 0, { solid: 'box' }); sight('chess', -26, 61.8, 0); prop('newsstand', -26, 107, S, { solid: 'stall' }); sight('newsstand', -26, 105, S); sight('icecream', 11, 93, W); prop('icecream_cart', 12.6, 93, W, { solid: 'box' }); path([4, 92], [10, 93]);
  // canal: promenades
  for (let c = 0; c < 5; c++) {
    const b = BLOCK('r4c' + c), m = (b.x0 + b.x1) / 2, yn = 148.8, ys = 166.2;
    path([b.x0 - 1.75, 145.5], [b.x0 + 0.5, 145.5], [b.x0 + 7.8, 145.5], [b.x0 + 9, yn], [m - 10, yn], [m, yn], [m + 10, yn], [b.x1 - 9, yn], [b.x1 - 7.8, 145.5], [b.x1 - 0.5, 145.5], [b.x1 + 1.75, 145.5]);
    path([b.x0 - 1.75, 169], [b.x0 + 0.5, 169], [b.x0 + 7.8, 169], [b.x0 + 9, ys], [m - 10, ys], [m, ys], [m + 10, ys], [b.x1 - 9, ys], [b.x1 - 7.8, 169], [b.x1 - 0.5, 169], [b.x1 + 1.75, 169]);
    path([m, ys], [m, 170.4], [m, 177]); path([m, 177], [m, 187 + (c === 2 ? 2 : 0)], [m, 197.75]); path([b.x0 - 1.75, 190], [b.x0 + 8, 190], [m, 190], [b.x1 - 8, 190], [b.x1 + 1.75, 190]);
    for (const x of [b.x0 + 16, m + 6, b.x1 - 16]) { bench(x, 150, S); bench(x - 4, 165, N); } sight('fishing', m - 14, 150.4, S); sight('ducks', m + 14, 164.6, N); prop('boat', b.x0 + 14 + c * 5, 153, E, { y: CANAL.y, n: c, moor: true }); prop('boat', b.x1 - 18, 162, W, { y: CANAL.y, n: c + 5, moor: true });
  }
  path([-1, 127.25], [-1, 134], [-1, 139], [-1, 143.5], [-1, 148.8]); path([3, 130.8], [-1, 134]); bench(-14, 133, S); bench(12, 133, S); path([151, 127.25], [151, 136], [151, 143.5], [151, 148.8]); 
  const zs = BLOCK('r4c4').zones; // steps down from the east station square
  sight('sketch', -20, 149.4, S); sight('picnic', -170, 180, 0); sight('picnic', -150, 184, 1); prop('blanket', -170, 180, 0.4); prop('blanket', -150, 184, 1); sight('dogs', -182, 178, 2); sight('palms', -1, 189, N); sight('garden', 150, 182, 0); sight('garden', 178, 186, 0); sight('yoga', -160, 176, 0); sight('yoga', -156, 176, 0); prop('allotment', 150, 184, 0); prop('allotment', 176, 184, 0);
  // depot yard
  O.yard.push({ x: 188.6, z: 104.6, yaw: 0, up: 0, col: 0x2f7f8a, dark: 0x276a74 }, { x: 188.6, z: 107.4, yaw: 0, up: 0, col: 0xc4562f, dark: 0xa84626 }, { x: 188.2, z: 106.2, yaw: 0.06, up: 1, col: 0xe0a83a, dark: 0xc08e2c }, { x: 135.6, z: 107.6, yaw: 0, up: 0, col: 0x35577a, dark: 0x2a4866 });
  for (const [k, x, z, y] of [['pallet_stack', 134, 104, 0], ['pallet_stack', 136.6, 104.4, 0.3], ['crates', 134.4, 100.8, 0.2], ['crates', 193.6, 86, 0], ['pallet_stack', 193.4, 90, 0.1], ['crates', 193.6, 93.4, 0.6], ['skip', 193, 100, 0], ['planter_tree', 189, 80.4, 0], ['planter_tree', 180.6, 80.4, 0], ['bikes', 186, 80.6, S]]) prop(k, x, z, y, k === 'bikes' || k === 'planter_tree' ? {} : { solid: 'box' }); tree(189, 80.4, { s: 0.6, tub: true }); tree(180.6, 80.4, { s: 0.6, tub: true }); for (const x of [150, 162, 174, 186]) tree(x, 109.3, { s: 0.7 });
  // Cooper's Steps: cafe tables on the landings
  for (let k = 1; k < 4; k++) { const z = -116 + 62 * k / 4 + 2.2; prop('planter_tree', -40, z, 0); tree(-40, z, { s: 0.8, tub: true }); if (k > 1) for (const s of [-1, 1]) { prop('cafe_set', -40 + s * 3, z, 0); sight('terrace', -40 + s * 3 - 0.8, z, E, { seat: 0.46 }); sight('terrace', -40 + s * 3 + 0.8, z, W, { seat: 0.46 }); } else { bench(-37, z, S); bench(-43, z, S); } }
  // yards behind the houses
  const YARD = { // [kind, x, z, yaw, options], models are drawn by src/render/decor.js
    chess: { s: [['chess', -1.2, -0.75, S], ['chess', -1.2, 0.75, N], ['chess', 1.2, -0.75, S], ['chess', 1.2, 0.75, N]], p: [['chess_table', -1.2, 0, 0, { solid: 'box' }], ['chess_table', 1.2, 0, 0, { solid: 'box' }]], b: [[0, -3.6, S], [-4.6, 0.6, E], [4.6, 0.6, W]] },
    garden: { s: [['garden', -3, -1.4, N], ['garden', 1.4, -1.4, N], ['garden', 3, 1.7, N], ['garden', -3, 1.7, N]], p: [], b: [[-0.6, 4, N]] },
    workshop: { s: [['garden', -1.2, -1.6, N, { say: 'Mending a chair' }], ['garden', 2.4, 1.9, N, { say: 'Sawing a plank' }]], p: [], b: [[-4.4, 3.2, E]] },
    children: { s: [['swing', 1.6, 2.6, N], ['swing', -4.8, 0.4, E], ['listen', -1, 2.2, N]], p: [], b: [[5.4, 2.8, W], [-0.2, -4, S]] },
    washing: { s: [['garden', 1.6, 1.5, N, { say: 'Hanging out the washing' }], ['garden', 3.6, 3.2, N, { say: 'Scrubbing shirts' }]], p: [], b: [[-5, 0, E]] },
  };
  for (const c of O.courts) { const Y = YARD[c.kind], [ax, az, dx, dz] = c.alley, at3 = (x, z) => [c.x + x, c.z + z];
    c.y = groundAt(c.x, c.z); path([ax - dx * 1.6, az - dz * 1.6], [ax + dx * 2, az + dz * 2], [ax + dx * 17, az + dz * 17], [c.x - dx * 7.4, c.z - dz * 7.4 + (dx ? 4.4 : 0)], [c.x, c.z + 4.6], [c.x + dx * 6.4, c.z + 4.6]);
    for (const [k, x, z, y, o] of Y.p) prop(k, ...at3(x, z), y, o); for (const [x, z, y] of Y.b) bench(...at3(x, z), y); for (const [k, x, z, y, o] of Y.s) sight(k, ...at3(x, z), y, { court: c.id, ...o });
    prop('lamp', ...at3(-dx * 6.6, dx ? -4.4 : 5.6), 0, { old: true, park: true }); O.poi.push({ id: c.id, name: c.name[0] + c.name.slice(1).toLowerCase().replace(/ ./, m => m.toUpperCase()), x: c.x, y: c.y, z: c.z }); }
  O.poi.push({ id: 'lookout', name: 'Ridge Lookout', x: K.x, y: K.y, z: K.z + 5 }, { id: 'square', name: 'Lantern Square', x: -1, y: groundAt(-1, 78), z: 78 }, { id: 'steps', name: "Cooper's Steps", x: -40, y: groundAt(-40, -80), z: -80 }, { id: 'quay', name: 'Quayside', x: -84, y: CANAL.quay, z: 148 }, { id: 'terrace', name: 'Terrace Gardens', x: -92, y: 22, z: -78 }, { id: 'observatory', name: 'Old Observatory', x: -158, y: groundAt(-158, -160), z: -160 }, { id: 'palmhouse', name: 'Palm House', x: -1, y: groundAt(-1, 189), z: 189 }, { id: 'market', name: 'Square Market', x: 21.6, y: groundAt(21.6, 66), z: 66 });
  for (const b of buildings) if (b.enter) O.poi.push({ id: b.id, name: b.name, x: b.ox, y: b.y, z: b.oz });
}
function clearOf(x, z, d) { return !buildings.some(b => !b.open && x > b.x0 - d && x < b.x1 + d && z > b.z0 - d && z < b.z1 + d) && !O.paths.some(p => p.some((q, k) => k && segD(x, z, p[k - 1], q) < d)) && !O.props.some(p => Math.hypot(p.x - x, p.z - z) < (p.r || (p.kind === 'playground' || p.kind === 'pergola' || p.kind === 'pavilion' || p.kind === 'allotment' ? 5 : 1.2)) + d * 0.6); }
function segD(x, z, a, b) { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); }
function streetFurniture(r) {
  // lamps, street trees, bins along the kerb; nothing in front of doors, stops and bays
  const doorNear = (x, z) => ZEBRAS.some(q => Math.abs(q.x - x) < 2.6 && Math.abs(Z[q.j] - z) < 10) || buildings.some(b => b.enter && !b.open && b.doors.some(d => { const s = Math.abs(Math.sin(d.yaw)) > 0.5, a = Math.abs(s ? d.z - z : d.x - x), c = Math.abs(s ? d.x - x : d.z - z); return a < 3.6 && c < 9.5; })) || buildings.some(b => Math.hypot(b.ox - x, b.oz - z) < 3 || b.doors.some(d => Math.hypot(d.x - x, d.z - z) < 3.2)) || O.busStops.some(s => Math.hypot(s.x - x, s.z - z) < 5);
  const bayNear = (x, z) => x > 111 && x < 122 && Math.abs(z - 7) < 7 || x > 27 && x < 38 && Math.abs(z + 15) < 7 || x > 122 && x < 133 && Math.abs(z - 98) < 8;
  for (const s of O.streets) {
    const ax = s.axis === 'x', a = (ax ? X[s.i] : Z[s.j]) + 12, b = (ax ? X[s.i + 1] : Z[s.j + 1]) - 12, off = s.kind === 'serpentine' ? 11.2 : 6.05;
    for (const side of [-1, 1]) {
      if (s.kind === 'steps') { for (let k = 0; k <= 3; k++) { const z = -114.5 + k * 15.5; prop('lamp', X[2] + side * 5.2, z, side > 0 ? Math.PI / 2 : -Math.PI / 2, { old: true }); } continue; }
      const n = Math.max(2, Math.round((b - a) / 8.2));
      for (let k = 0; k <= n; k++) {
        const t = a + (b - a) * k / n + (side > 0 ? 0 : 1.5), x = ax ? t : X[s.i] + side * off, z = ax ? Z[s.j] + side * off : t; if (t > b + 1) continue;
        if (k % 3 === (side > 0 ? 0 : 1)) { const off = buildings.some(b => b.enter && !b.open && b.doors.some(d => Math.abs(ax ? d.x - x : d.z - z) < 2.4 && Math.abs(ax ? d.z - z : d.x - x) < 9)) ? 3.4 : 0; if (!bayNear(x, z)) prop('lamp', ax ? x + off : x, ax ? z : z + off, yawTo(ax ? 0 : -side, ax ? -side : 0), { old: s.kind === 'bridge' || s.kind === 'serpentine' }); }
        else if (s.kind === 'road' && !doorNear(x, z) && !bayNear(x, z) && !buildings.some(b => b.id === 'apartment' && Math.abs(b.ox - x) < 4 && Math.abs(b.oz - z) < 9) && !(ax && s.j === 4)) { if (r() < 0.8) tree(x, z, { s: 0.75 + r() * 0.35, pit: true }); }
        else if (s.kind === 'road' && !doorNear(x, z) && !bayNear(x, z) && r() < 0.4) prop(['bin', 'hydrant', 'postbox', 'bikes', 'bin'][Math.floor(r() * 5)], x, z, yawTo(ax ? 0 : -side, ax ? -side : 0));
      }
    }
  }
  // life in front of the shops: every trade puts something out
  const OUT = { Bakery: ['bread_cart', 'aboard'], Books: ['book_cart', 'book_cart'], Flowers: ['flower_buckets', 'flower_buckets'], Barber: ['barber_pole', 'aboard'], Records: ['record_crates', 'aboard'], Pharmacy: ['planter_box', 'aboard'], Noodles: ['noodle_stand', 'cafe_set'], Bicycles: ['bikes', 'bikes'], Clocks: ['clock_post', 'aboard'], 'Tea House': ['cafe_set', 'cafe_set'] };
  for (const b of buildings) {
    if (b.open || b.kind === 'landmark' || b.kind === 'depot' || b.kind === 'theatre') continue; const n = [-Math.sin(b.rot), -Math.cos(b.rot)], rt = [n[1], -n[0]], at2 = (l, o) => [b.ox + rt[0] * l + n[0] * o, b.oz + rt[1] * l + n[1] * o], set = (k, l, o, yaw = b.rot, q = {}) => { const [x, z] = at2(l, o); if (surfaceAt(x, z) !== 'pave' && b.block?.[1] !== '4') return; if (Math.abs(l) > b.w / 2 - 0.5 || O.props.some(p => Math.hypot(p.x - x, p.z - z) < 1.1) || bayNear(x, z)) return; prop(k, x, z, yaw, { n: b.index, front: true, ...q }); };
    if (b.shopName) { const [u, v] = OUT[b.shopName]; set(u, -b.w * 0.27, 0.62); set(v, b.w * 0.27, 0.62); if (b.w > 13 && r() < 0.6) set(r() < 0.5 ? 'planter_box' : 'crates_small', b.w * 0.42, 0.5); }
    else if (b.kind === 'rowhouse' || b.kind === 'flats') { if (r() < 0.75) set('planter_box', -b.w * 0.3, 0.42); if (r() < 0.55) set(['pots', 'cat_sit', 'pots', 'bikes', 'milk'][Math.floor(r() * 5)], b.w * 0.3, 0.45); }
    else if (b.id === 'cafe') { for (const l of [-0.6, 2.6, 5.8]) set('cafe_set', l, 1.0); set('aboard', -6.6, 0.7); } else if (b.id === 'grocery') { set('trolley_bay', -11.4, 0.7); set('aboard', 10.4, 0.7); } else if (b.id === 'clothes') { set('planter_box', -6.6, 0.5); set('aboard', 2.2, 0.8); } else if (b.id === 'furniture') { set('f_armchair', -11, 0.8); set('planter_box', 11.6, 0.5); } else if (b.id === 'gym') { set('aboard', 2.4, 0.8); set('bikes', -8, 0.6); }
  }
  for (const s of O.streets) if (s.kind === 'road') { const ax = s.axis === 'x', L0 = (ax ? X[s.i] : Z[s.j]) + 13, L1 = (ax ? X[s.i + 1] : Z[s.j + 1]) - 13; for (const side of [-1, 1]) for (let t = L0; t < L1; t += 13) { const u = t + r() * 7, k = ['poster_column', 'newsbox', 'bench', 'newsbox', 'crates_small', 'phonebox', 'planter_box'][Math.floor(r() * 7)], x = ax ? u : X[s.i] + side * 6.1, z = ax ? Z[s.j] + side * 6.1 : u; if (r() < 0.45 || doorNear(x, z) || bayNear(x, z) || O.props.some(p => Math.hypot(p.x - x, p.z - z) < 2.2) || O.trees.some(p => Math.hypot(p.x - x, p.z - z) < 1.8)) continue; prop(k, x, z, yawTo(ax ? 0 : side, ax ? side : 0), { n: Math.floor(r() * 9) }); } }
  for (const [x, z, y, a] of [[-31.4, 106, 0, 1], [-5, 143, 0, 2], [131.4, 80, 0, 3], [-88, 149.6, 0, 0.6], [44, 149.8, 0, 2.2], [-46, -88, 0, 1.2], [21, 50.5, 0, 2.6]]) prop('cat_sit', x, z, a, { n: Math.floor(r() * 9) });
  for (const [x, z] of [[-14, 78], [6, 99], [-70, 146.5], [30.8, -100]]) prop('hopscotch', x, z, 0);
  for (const s of O.busStops) prop('bus_shelter', s.x + Math.sin(s.yaw) * 1.3, s.z + Math.cos(s.yaw) * 1.3, s.yaw, { stop: s.id, y: s.y });
  // lamps along the park paths and quays
  for (const p of O.paths) { let run = 5; for (let k = 1; k < p.length; k++) { const [x0, z0] = p[k - 1], [x1, z1] = p[k], L = Math.hypot(x1 - x0, z1 - z0); if (L < 0.5) continue; const ux = (x1 - x0) / L, uz = (z1 - z0) / L; for (let s = 0; s < L; s += 1) if (++run > 17) { const quay = Math.abs(z0 - 148.8) < 1 || Math.abs(z0 - 166.2) < 1, sd = quay ? (z0 < 157 ? 1.7 : -1.7) * Math.sign(ux || 1) : 1.75, x = x0 + ux * s - uz * sd, z = z0 + uz * s + ux * sd; if (!clearOf(x, z, 0.5) || O.props.some(q => q.kind === 'lamp' && Math.hypot(q.x - x, q.z - z) < 11) || ['road', 'cross', 'water', 'pave'].includes(surfaceAt(x, z))) continue; run = 0; prop('lamp', x, z, 0, { old: true, park: true }); } } }
  // trees of the parks
  const wood = (x0, z0, x1, z1, n, d, o) => { for (let k = 0; k < n; k++) { const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0); if (!['grass', o?.court ? 'court' : 'grass'].includes(surfaceAt(x, z)) || !clearOf(x, z, d)) continue; if (O.trees.some(t => Math.hypot(t.x - x, t.z - z) < 4.2)) continue; if (o?.not?.(x, z)) continue; tree(x, z, { s: 0.9 + r() * 0.7, pine: o?.pine ? r() < o.pine : false }); } };
  wood(-194, -194, -51, -118, 260, 1.9, { pine: 0.35, not: (x, z) => Math.hypot(x - PEAK.x, z - PEAK.z) < 14 || Math.abs(x - PEAK.x) < 12 && z > PEAK.z && z < -150 });
  wood(-113, -97, -73, -56, 40, 1.8); wood(-30, 50, 28, 110, 70, 2.6); wood(-195, 172, 195, 195, 170, 2); 
  for (const b of BLOCKS) if (!b.park && b.id !== 'r3c4' && b.id !== 'r2c2') { wood(b.x0 + 8, b.z0 + 8, b.x1 - 8, b.z1 - 8, 26, 2.6, { court: true });
    let n = 0; for (let k = 0; k < 40 && n < 5; k++) { const x = b.x0 + 12 + r() * (b.x1 - b.x0 - 24), z = b.z0 + 12 + r() * (b.z1 - b.z0 - 24); if (surfaceAt(x, z) !== 'court' || !clearOf(x, z, 2.2) || O.trees.some(t => Math.hypot(t.x - x, t.z - z) < 2.5)) continue; prop(['shed', 'laundry', 'swings', 'veg', 'laundry'][n], x, z, Math.floor(r() * 4) * Math.PI / 2, n === 0 ? { solid: 'box' } : {}); n++; } }
  for (const x of [-124, -132]) for (const z of [-108, -84.5, -62]) if (Math.abs(x - serpX(z)) > serpHalf(z) + 1.6) tree(x, z, { s: 0.7 });
}
