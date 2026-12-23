// Interiors as data: rooms, floors, walls with openings, doors, furniture, work spots, shelves, lifts.
// Everything is written in house coordinates (lx right, lz inwards, y above ground floor) and stored in world coordinates.
import { toWorld, rectWorld, FACE, yawTo, rng } from './plan.js';

export const D = { rooms: [], floors: [], solids: [], walls: [], doors: [], items: [], spots: [], shelves: [], lifts: [], bays: [], chains: [] };
const DIR = { out: [0, -1], in: [0, 1], r: [1, 0], l: [-1, 0] };

export function solidRect(q, y0, y1, extra) { D.solids.push({ x: (q.x0 + q.x1) / 2, z: (q.z0 + q.z1) / 2, hx: (q.x1 - q.x0) / 2, hz: (q.z1 - q.z0) / 2, rot: 0, y0, y1, ...extra }); }
export function floorRect(q, y0, y1, axis, extra) { // axis 'x'|'z' = world axis along which y rises from y0 (min side) to y1
  const x = (q.x0 + q.x1) / 2, z = (q.z0 + q.z1) / 2, hx = (q.x1 - q.x0) / 2, hz = (q.z1 - q.z0) / 2;
  const f = { ...q, axis, y0, y1, x, z, hx: axis === 'x' ? hz : hx, hz: axis === 'x' ? hx : hz, rot: axis === 'x' ? Math.PI / 2 : 0, ...extra };
  D.floors.push(f); return f;
}

function house(b) {
  const n = FACE[b.face], T = (x, z) => toWorld(b, x, z), R = (...a) => rectWorld(b, ...a), Y = b.y;
  const dirW = d => { const [a, c] = DIR[d]; return [n[1] * a - n[0] * c, -n[0] * a - n[1] * c]; };
  const yaw = d => typeof d === 'number' ? b.rot + d : yawTo(...dirW(d));
  let room = b.id, seq = 0;
  const h = {
    b, y: 0,
    room(id, name, x0, z0, x1, z1, y = 0, ht = 3, o = {}) { room = id; h.y = y; D.rooms.push({ id, b: b.id, name, place: o.place || b.id, ...R(x0, z0, x1, z1), y: Y + y, h: ht, y0: Y + y, y1: Y + y + ht, floorMat: o.mat || 'wood', wallCol: o.wall || 'cream', open: !!o.open }); if (!o.nofloor) h.floor(x0, z0, x1, z1, y); return h; },
    in(id, y) { room = id; if (y !== undefined) h.y = y; return h; },
    floor(x0, z0, x1, z1, y = h.y, y1 = y, axis = 'z', o = {}) { // axis in house coordinates; y at low side, y1 at high side
      const q = R(x0, z0, x1, z1); let wa = null, a = Y + y, c = Y + y1;
      if (y !== y1) { const d = axis === 'z' ? dirW('in') : dirW('r'); wa = Math.abs(d[0]) > 0.5 ? 'x' : 'z'; if (d[0] + d[1] < 0) [a, c] = [c, a]; }
      return floorRect(q, a, c, wa, { b: b.id, room, ...o });
    },
    // wall from a to b with openings [[distance from start to centre, width, height, sill]]
    wall(x0, z0, x1, z1, ht = 3, open = [], o = {}) {
      const y = o.y ?? h.y, th = (o.th ?? 0.2) / 2, len = Math.hypot(x1 - x0, z1 - z0), ux = (x1 - x0) / len, uz = (z1 - z0) / len;
      const seg = (s, e, a, c) => { if (e - s < 0.02 || c - a < 0.02) return; const p = [x0 + ux * s, z0 + uz * s], q = [x0 + ux * e, z0 + uz * e]; solidRect(R(Math.min(p[0], q[0]) - Math.abs(uz) * th, Math.min(p[1], q[1]) - Math.abs(ux) * th, Math.max(p[0], q[0]) + Math.abs(uz) * th, Math.max(p[1], q[1]) + Math.abs(ux) * th), Y + a, Y + c, { b: b.id, wall: D.walls.length, ext: !!o.ext }); };
      // cut the wall into columns at every opening edge, fill only what no opening covers
      const X = [0, len]; for (const [c, w] of open) X.push(Math.max(0, c - w / 2), Math.min(len, c + w / 2)); X.sort((p, q) => p - q);
      let run = null; const close = () => { if (run) for (const [p, q] of run.gaps) seg(run.s, run.e, p, q); run = null; };
      for (let k = 1; k < X.length; k++) {
        const s0 = X[k - 1], e = X[k], m = (s0 + e) / 2; if (e - s0 < 0.01) continue;
        let gaps = [[y, y + ht]]; for (const [c, w, top = 2.2, sill = 0] of open) if (Math.abs(m - c) < w / 2) gaps = gaps.flatMap(([p, q]) => y + top <= p || y + sill >= q ? [[p, q]] : [[p, y + sill], [y + top, q]].filter(g => g[1] - g[0] > 0.02));
        if (run && JSON.stringify(run.gaps) === JSON.stringify(gaps)) run.e = e; else { close(); run = { s: s0, e, gaps }; }
      }
      close();
      const a = T(x0, z0), c = T(x1, z1);
      D.walls.push({ b: b.id, room: o.room || room, x0: a[0], z0: a[1], x1: c[0], z1: c[1], y0: Y + y, y1: Y + y + ht, th: th * 2, open: open.map(([d, w, t = 2.2, sl = 0, glass]) => ({ d, w, top: t, sill: sl, glass: glass ?? sl > 0 })), ext: !!o.ext, col: o.col, kind: o.kind });
      return h;
    },
    door(id, kind, x, z, d, w = 1, ht = 2.2, o = {}) {
      const p = T(x, z), e = { id, b: b.id, building: b.id, room, kind, x: p[0], y: Y + (o.y ?? h.y), z: p[1], rot: yaw(d), yaw: yaw(d), w, h: ht, ...o };
      if (o.y !== undefined) e.y = Y + o.y;
      D.doors.push(e); if (o.main || o.service) b.doors.push({ id, x: p[0], y: e.y, z: p[1], rot: e.rot, yaw: e.rot, kind: o.service ? 'service' : 'main' });
      return e;
    },
    item(kind, x, z, w, d, ht, dir = 'out', o = {}) {
      const p = T(x, z), side = dir === 'l' || dir === 'r', e = { id: o.id || `${b.id}.i${seq++}`, kind, b: b.id, room, x: p[0], y: Y + (o.y ?? h.y), z: p[1], yaw: yaw(dir), w, d, h: ht };
      const { solid, y, ...rest } = o; Object.assign(e, rest, { id: e.id }); e.solid = solid !== false; D.items.push(e);
      if (e.solid) { const a = side ? d : w, c = side ? w : d; solidRect(R(x - a / 2, z - c / 2, x + a / 2, z + c / 2), e.y, e.y + ht, { b: b.id, item: e.id }); }
      return e;
    },
    spot(kind, x, z, dir = 'out', o = {}) {
      const p = T(x, z), k = o.id || `${b.id}.${kind}${h.cnt[kind] = (h.cnt[kind] ?? -1) + 1}`, e = { kind, b: b.id, room, x: p[0], y: Y + (o.y ?? h.y), z: p[1], ...o };
      e.id = k; e.y = Y + (o.y ?? h.y); e.yaw = e.rot = yaw(dir); D.spots.push(e); return e;
    },
    shelf(cat, item, x, z, dir, cap, o = {}) { // stock container with a standing place in front (toward dir)
      const s = h.spot(o.sk || 'shelf', x, z, dir, o.sid ? { id: o.sid } : {}); const k = `${b.id}.s${h.cnt.sh = (h.cnt.sh ?? -1) + 1}`;
      const e = { id: k, b: b.id, room, item: item.id, cat, cap, x: item.x, y: item.y, z: item.z, yaw: item.yaw, w: item.w, d: item.d, h: item.h, spot: s.id, side: o.side || 0, ...(o.extra || {}) }; s.shelf = k; D.shelves.push(e); return e;
    },
    seat(x, z, dir, o = {}) { return h.spot('seat', x, z, dir, { seat: 0.46, ...o }); },
    lift(id, x, z, w, d, dir, stops) {
      const p = T(x, z), v = DIR[dir], e = { id, b: b.id, building: b.id, x: p[0], z: p[1], yaw: yaw(dir), rot: yaw(dir), w, d, hx: w / 2, hz: d / 2, stops: [] };
      stops.forEach((s, k) => { const door = h.door(`${id}.d${k}`, 'lift', x + v[0] * (d / 2 + 0.1), z + v[1] * (d / 2 + 0.1), dir, 1.2, 2.2, { y: s.y, lift: id }); const sp = h.spot('lift', x + v[0] * (d / 2 + 1.1), z + v[1] * (d / 2 + 1.1), dir === 'out' ? 'in' : 'out', { id: s.spot || `${id}.${k}`, y: s.y }); e.stops.push({ floor: s.floor, y: Y + s.y, label: s.name, name: s.name, door: door.id, doorId: door.id, spot: sp.id, hidden: s.hidden }); });
      // shaft walls: back and sides
      const top = Math.max(...stops.map(s => s.y)) + 3; const X0 = x - w / 2, X1 = x + w / 2, Z0 = z - d / 2, Z1 = z + d / 2;
      for (const [a, c, e1, f] of [[X0 - 0.15, Z0, X0, Z1], [X1, Z0, X1 + 0.15, Z1], v[1] < 0 ? [X0, Z1, X1, Z1 + 0.15] : [X0, Z0 - 0.15, X1, Z0]]) solidRect(R(a, c, e1, f), Y - 0.5, Y + top, { b: b.id });
      D.lifts.push(e); return e;
    },
    rail(x0, z0, x1, z1, y0, y1 = y0, ht = 1.0, o = {}) { // railing along a (sloping) edge
      const len = Math.hypot(x1 - x0, z1 - z0), n = y0 === y1 ? 1 : Math.max(1, Math.ceil(len / 1)); const a = T(x0, z0), c = T(x1, z1);
      if (!o.novis) D.items.push({ id: `${b.id}.i${seq++}`, kind: o.kind || 'rail', b: b.id, room, x: a[0], y: Y + y0, z: a[1], x1: c[0], y1: Y + y1, z1: c[1], h: ht, yaw: 0, w: len, d: 0.08, line: true });
      for (let k = 0; k < n; k++) { const t0 = k / n, t1 = (k + 1) / n, px = x0 + (x1 - x0) * t0, qx = x0 + (x1 - x0) * t1, pz = z0 + (z1 - z0) * t0, qz = z0 + (z1 - z0) * t1, yy = Math.min(y0 + (y1 - y0) * t0, y0 + (y1 - y0) * t1); solidRect(R(Math.min(px, qx) - 0.05, Math.min(pz, qz) - 0.05, Math.max(px, qx) + 0.05, Math.max(pz, qz) + 0.05), Y + yy - (o.fill ? 5 : 0), Y + yy + ht, { b: b.id, rail: true }); }
      return h;
    },
    // walk chain: explicit nodes joined in order, the ends joined to the room lattice
    chain(pts, kind = 'inside', o = {}) { D.chains.push({ b: b.id, kind, pts: pts.map(([x, z, y = h.y]) => { const p = T(x, z); return [p[0], Y + y, p[1]]; }), ...o }); return h; },
    cnt: {}, T, R, yaw,
    // outer walls with openings per side: S(front) N(back) W(left) E(right)
    shell(ht, open = {}, o = {}) { const w = b.w / 2, d = b.d, q = { ext: true, th: 0.3, y: 0, ...o }, i = 0.15; h.wall(-w, i, w, i, ht, open.S, q); h.wall(-w, d - i, w, d - i, ht, open.N, q); h.wall(-w + i, 0, -w + i, d, ht, open.W, q); h.wall(w - i, 0, w - i, d, ht, open.E, q); return h; },
  };
  return h;
}
const win = (from, to, n, w, top = 2.6, sill = 0.5) => Array.from({ length: n }, (_, k) => [from + (to - from) * (k + 0.5) / n, w, top, sill]);

function apartment(b) {
  const h = house(b), F = 10, fy = 5.4 + 3.3 * (F - 1), roof = 5.4 + 3.3 * 13; // flat on the 11th storey
  h.room('apartment', 'Lobby', -12, 0, 12, 14.4, 0, 5.2, { mat: 'marble', wall: 'green' });
  h.shell(5.2, { S: [[12, 3, 2.9, 0], [3.5, 5, 4, 0.5], [20.5, 5, 4, 0.5]], E: win(1, 13, 3, 2.6, 4, 0.8), W: win(1, 5, 1, 2.6, 4, 0.8) });
  h.door('apartment.front', 'slide', 0, 0.15, 'out', 3, 2.9, { main: true });
  h.wall(-12, 14.5, 12, 14.5, 5.2, [[10.4, 1.2, 2.3], [13.6, 1.2, 2.3], [3, 1, 2.2]]);
  h.item('concierge_desk', 7.4, 7.5, 4.2, 0.9, 1.1, 'l', { id: 'lobby.deskitem' });
  h.spot('concierge', 8.9, 7.5, 'l'); h.spot('desk', 6.2, 7.5, 'r', { id: 'lobby.desk' });
  h.item('key_rack', 11.6, 7.5, 3.4, 0.3, 2.6, 'l');
  h.item('mailboxes', -11.6, 8.5, 5, 0.4, 2, 'r', { id: 'lobby.mailitem' }); h.spot('mailbox', -10.6, 8.5, 'l', { id: 'lobby.mail' }); h.spot('mailbox', -10.6, 7, 'l'); h.spot('mailbox', -10.6, 10, 'l');
  h.item('rug', -6.5, 3.6, 5.4, 4, 0.02, 'out', { solid: false, col: 'red' });
  h.item('sofa', -8.8, 3.6, 2.2, 0.9, 0.8, 'r', { col: 'green' }); h.item('armchair', -4.6, 2.6, 0.9, 0.9, 0.8, 'l'); h.item('armchair', -4.6, 4.8, 0.9, 0.9, 0.8, 'l'); h.item('coffee_table', -6.6, 3.6, 1.2, 0.7, 0.42, 'l');
  h.spot('lobbyseat', -8.7, 3.1, 'r', { seat: 0.46 }); h.spot('lobbyseat', -8.7, 4.1, 'r', { seat: 0.46 }); h.spot('lobbyseat', -4.7, 2.6, 'l', { seat: 0.46 }); h.spot('lobbyseat', -4.7, 4.8, 'l', { seat: 0.46 });
  for (const x of [-3.2, 3.2]) { h.item('column', x, 5, 0.6, 0.6, 5.2); h.item('column', x, 10.5, 0.6, 0.6, 5.2); h.item('plant', x * 1.0, 13.6, 0.7, 0.7, 1.9); }
  h.item('chandelier', 0, 6.5, 2.4, 2.4, 1.2, 'out', { solid: false, y: 3.7 }); h.item('rug', 0, 6.5, 2.6, 11, 0.02, 'out', { solid: false, col: 'red', runner: true });
  h.item('board', 4.6, 14.3, 1.6, 0.1, 1.2, 'out', { solid: false, y: 1.2 }); h.item('clock', 0, 14.32, 1, 0.1, 1, 'out', { solid: false, y: 3.4 }); h.item('bench', 10.6, 12.8, 1.8, 0.5, 0.46, 'out');
  // landing and flat
  h.room('apartment.landing', 'Eleventh floor', -6.5, 11.1, 7, 14.4, fy, 2.9, { mat: 'carpet', wall: 'green' });
  h.wall(-6.5, 14.5, 7, 14.5, 2.9, [[4.9, 1.2, 2.3], [8.1, 1.2, 2.3]]); h.wall(-6.6, 11, -6.6, 14.5, 2.9, [[1.8, 1, 2.2]]); h.wall(7.1, 11, 7.1, 14.5, 2.9, [[1.8, 1, 2.2]]);
  h.door('apartment.nb1', 'swing', -6.6, 12.8, 'r', 1); h.door('apartment.nb2', 'swing', 7.1, 12.8, 'l', 1); h.item('plant', -5.8, 11.6, 0.5, 0.5, 1.2); h.item('doormat', 3, 11.6, 1, 0.6, 0.02, 'out', { solid: false });
  h.spot('neighbourdoor', -5.6, 12.8, 'l', { id: 'landing.neighbour' });
  h.lift('apartment.lift', 1.6, 15.7, 2.1, 2.1, 'out', [{ floor: 0, y: 0, name: 'Lobby', spot: 'lobby.lift' }, { floor: F, y: fy, name: '11', spot: 'landing.lift' }, { floor: 14, y: roof, name: 'Roof', spot: 'roof.lift' }]);
  h.lift('apartment.lift2', -1.6, 15.7, 2.1, 2.1, 'out', [{ floor: 0, y: 0, name: 'Lobby' }, { floor: F, y: fy, name: '11' }]);
  h.room('flat', 'Your flat', -0.4, 0.2, 7, 10.9, fy, 2.9, { place: 'flat', mat: 'parquet', wall: 'cream' });
  h.wall(-6.5, 11, 7, 11, 2.9, [[9.5, 1, 2.2]]); h.door('flat.door', 'swing', 3, 11, 'in', 1, 2.2, { main: false });
  h.wall(-6.6, 0.15, 7.1, 0.15, 2.9, [[2.9, 2.6, 2.4, 0.7], [8.6, 2, 2.5, 0.35], [11.4, 2, 2.4, 0]], { ext: true, th: 0.3 }); h.wall(7.1, 0, 7.1, 11, 2.9, [[3.2, 2.8, 2.5, 0.6], [7.8, 1.4, 2.3, 1.1]], { ext: true, th: 0.3 }); h.wall(-6.6, 0, -6.6, 11, 2.9);
  h.door('flat.balcony', 'slide', 4.8, 0.15, 'out', 2, 2.4);
  h.item('tv', 6.75, 2.2, 1.6, 0.4, 1.3, 'l', { slot: 'tv' });
  h.item('sofa', 3.4, 2.7, 2.1, 0.9, 0.8, 'r', { slot: 'sofa', col: 'orange' }); h.spot('sofa', 3.5, 2.3, 'r', { id: 'flat.sofa', seat: 0.46 }); h.spot('sofa', 3.5, 3.2, 'r', { id: 'flat.sofa2', seat: 0.46 });
  h.item('rug', 4.9, 2.7, 3, 2.4, 0.02, 'r', { solid: false, slot: 'rug', col: 'blue' }); h.item('coffee_table', 5.1, 2.7, 1.1, 0.6, 0.4, 'r', { slot: 'table' });
  h.spot('window', 1.8, 0.9, 'out', { id: 'flat.window' }); h.item('plant', 0.2, 0.8, 0.5, 0.5, 1.4); h.item('bookcase', -0.15, 6.4, 1.8, 0.35, 2, 'r', { slot: 'bookcase' }); h.item('lamp', 2.6, 1.2, 0.35, 0.35, 1.6);
  h.item('kitchen', 6.7, 6.6, 1.2, 0.65, 0.92, 'l', { part: 'sink' }); h.item('stove', 6.7, 7.8, 0.9, 0.65, 0.92, 'l'); h.item('kitchen', 6.7, 8.8, 1.1, 0.65, 0.92, 'l', { part: 'drawers' }); h.item('fridge', 6.7, 9.9, 0.8, 0.7, 1.9, 'l', { id: 'flat.fridgeitem' });
  h.spot('stove', 5.8, 7.8, 'r', { id: 'flat.stove' }); h.spot('sink', 5.8, 6.6, 'r', { id: 'flat.sink' }); h.spot('fridge', 5.7, 9.9, 'r', { id: 'flat.fridge' });
  h.item('dining_table', 2.6, 7, 1.5, 0.9, 0.74, 'out', { slot: 'dining' }); for (const [x, z, d, i] of [[2.2, 6.1, 'in', 0], [3, 6.1, 'in', 1], [2.2, 7.9, 'out', 2], [3, 7.9, 'out', 3]]) { h.item('chair', x, z, 0.44, 0.44, 0.9, d, { solid: false }); h.spot('table', x, z, d, { id: 'flat.table' + (i || ''), seat: 0.46 }); }
  h.item('coatrack', 1.1, 10.6, 0.8, 0.3, 1.8, 'out'); h.spot('wardrobe', 1.1, 9.6, 'in', { id: 'flat.coats' });
  h.room('flat.bedroom', 'Bedroom', -6.5, 0.2, -0.6, 6, fy, 2.9, { place: 'flat', mat: 'parquet', wall: 'blue' });
  h.wall(-0.5, 0.15, -0.5, 11, 2.9, [[4.0, 0.95, 2.2]], { th: 0.18 }); h.wall(-6.5, 6.1, -0.5, 6.1, 2.9, [[4.9, 0.9, 2.2]], { th: 0.18 });
  h.floor(-0.6, 3.6, -0.4, 4.7);
  h.door('flat.bedroomdoor', 'swing', -0.5, 4.15, 'r', 0.95); h.door('flat.bathdoor', 'swing', -1.6, 6.1, 'in', 0.9);
  h.item('bed', -5.3, 3, 1.6, 2.1, 0.55, 'r', { slot: 'bed' }); h.spot('bed', -5.2, 3, 'r', { id: 'flat.bed', bed: true, seat: 0.55 }); h.item('nightstand', -6.2, 1.6, 0.45, 0.45, 0.5, 'r'); h.item('nightstand', -6.2, 4.4, 0.45, 0.45, 0.5, 'r');
  h.item('wardrobe', -4.4, 5.7, 2, 0.6, 2.2, 'out', { slot: 'wardrobe' }); h.spot('wardrobe', -4.4, 4.9, 'in', { id: 'flat.wardrobe' }); h.item('desk', -1.4, 0.8, 1.3, 0.6, 0.75, 'out', { slot: 'desk' }); h.item('chair', -1.4, 1.5, 0.44, 0.44, 0.9, 'out', { solid: false }); h.spot('desk', -1.4, 1.5, 'out', { id: 'flat.desk', seat: 0.46 });
  h.room('flat.bath', 'Bathroom', -6.5, 6.2, -0.6, 10.9, fy, 2.9, { place: 'flat', mat: 'tile', wall: 'mint' });
  h.floor(-2.1, 5.9, -1.1, 6.3); h.item('shower', -5.8, 10.1, 1.2, 1.2, 2.2, 'out', { solid: false }); h.spot('shower', -5.8, 10.1, 'out', { id: 'flat.shower' }); h.item('toilet', -3.4, 10.4, 0.5, 0.7, 0.8, 'out'); h.item('washbasin', -1.0, 8.6, 1, 0.5, 0.9, 'l'); h.item('washer', -5.9, 7, 0.65, 0.65, 0.9, 'r'); h.spot('basin', -1.8, 8.6, 'r', { id: 'flat.basin' });
  h.room('flat.balcony', 'Balcony', 0.6, -1.9, 7, 0.0, fy, 2.6, { place: 'flat', mat: 'deck', open: true }); h.floor(3.8, -0.1, 5.8, 0.4);
  h.rail(0.6, -1.85, 7, -1.85, fy); h.rail(0.65, -1.9, 0.65, 0, fy); h.rail(6.95, -1.9, 6.95, 0, fy); h.item('chair', 1.8, -1, 0.44, 0.44, 0.9, 'out', { solid: false }); h.spot('seat', 1.8, -1, 'out', { id: 'flat.balconyseat', seat: 0.46 }); h.item('planter', 3.4, -1.55, 1.2, 0.35, 0.5);
  // roof terrace
  h.room('roof', 'Roof terrace', -12, 0, 12, 14.4, roof, 3, { place: 'roof', mat: 'deck', open: true });
  h.rail(-11.8, 0.2, 11.8, 0.2, roof, roof, 1.1); h.rail(-11.8, 0.2, -11.8, 14.4, roof, roof, 1.1); h.rail(11.8, 0.2, 11.8, 14.4, roof, roof, 1.1); h.wall(-12, 14.5, 12, 14.5, 3, [[13.6, 1.2, 2.3]], { y: roof });
  h.item('long_table', -5, 6, 3.4, 1, 0.74, 'out', { y: roof }); for (let k = 0; k < 6; k++) { const x = -6.2 + (k % 3) * 1.2, z = k < 3 ? 5.1 : 6.9; h.item('chair', x, z, 0.44, 0.44, 0.9, k < 3 ? 'in' : 'out', { solid: false }); h.spot('seat', x, z, k < 3 ? 'in' : 'out', { id: 'roof.seat' + k, seat: 0.46 }); }
  h.item('barbecue', 6, 11, 1.2, 0.6, 1.1, 'out'); h.spot('grill', 6, 10, 'in', { id: 'roof.grill' }); for (const x of [-10, -3, 3, 10]) h.item('planter', x, 1, 2.4, 0.6, 0.6); h.item('string_lights', 0, 6, 20, 8, 2.6, 'out', { solid: false }); h.spot('view', 0, 1.2, 'out', { id: 'roof.view' });
}

function grocery(b) {
  const h = house(b), GO = ['fruit', 'veg', 'bread', 'dairy', 'pasta', 'tins', 'rice', 'sauce', 'cereal', 'snacks', 'drinks', 'coffee', 'frozen', 'soap', 'paper', 'pet'];
  h.room('grocery', 'Shop floor', -14, 0, 14, 20, 0, 4.6, { mat: 'checker', wall: 'cream' });
  h.shell(6, { S: [[7, 2.6, 2.7, 0], [21, 2.6, 2.7, 0], [2.8, 4, 3.1, 0.6], [14, 9, 3.1, 0.6], [25.2, 4, 3.1, 0.6]], E: [...win(1, 19, 3, 3, 3.4, 1.8), [24, 3.4, 3.2]], N: [], W: [] });
  h.door('grocery.in', 'slide', -7, 0.15, 'out', 2.6, 2.7, { main: true }); h.door('grocery.out', 'slide', 7, 0.15, 'out', 2.6, 2.7, { main: true });
  h.wall(-14, 20, 14, 20, 4.6, [[6, 1.8, 2.4]]); h.door('grocery.stockdoor', 'double', -8, 20, 'in', 1.8, 2.4);
  h.item('basket_stack', -4.6, 1.4, 0.6, 0.5, 0.9, 'l'); h.spot('basket', -5.6, 1.6, 'r', { id: 'grocery.basket' }); h.item('trolley_row', -10.6, 1.3, 2.4, 0.9, 1, 'r');
  for (let k = 0; k < 3; k++) { // tills: customer lane on the left of each counter
    const x = 3.4 + k * 3.4; h.item('till', x + 0.6, 4.6, 0.8, 2.6, 0.92, 'out', { n: k }); h.spot('till', x + 1.5, 4.8, 'l', { id: k ? 'grocery.tillstaff' + k : 'grocery.till0', n: k }); h.spot('tillq', x - 0.45, 5.0, 'out', { id: k ? 'grocery.tillq' + k : 'grocery.till', n: k });
  }
  // produce tables, gondolas, wall shelves
  let c = 0;
  for (const x of [-11, -7.4]) { const i = h.item('produce', x, 5.6, 2.2, 1.4, 0.95, 'out'); h.shelf(GO[c], i, x, 4.45, 'in', 40); c++; }
  const br = h.item('bread_shelf', -13.6, 10, 3.6, 0.6, 1.9, 'r'); h.shelf('bread', br, -12.6, 10, 'l', 30); const dy = h.item('fridge_wall', -3, 19.6, 8, 0.8, 2.1, 'out'); h.shelf('dairy', dy, -4.6, 18.6, 'in', 40); h.shelf('drinks', dy, -1.2, 18.6, 'in', 40, { side: 1 });
  const fz = h.item('fridge_wall', 7, 19.6, 6, 0.8, 2.1, 'out'); h.shelf('frozen', fz, 7, 18.6, 'in', 40);
  const cats = ['pasta', 'tins', 'rice', 'sauce', 'cereal', 'snacks', 'coffee', 'soap', 'paper', 'pet'];
  [-8.6, -4.2, 0.2, 4.6, 9].forEach((x, k) => { const g = h.item('gondola', x, 12.6, 7.4, 1, 1.7, 'l', { cats: [cats[2 * k], cats[2 * k + 1]] }); h.shelf(cats[2 * k], g, x - 1.1, 12, 'r', 48, { side: 0 }); h.shelf(cats[2 * k + 1], g, x + 1.1, 13, 'l', 48, { side: 1 }); });
  h.item('counter', 12.4, 10, 3.6, 0.9, 1.1, 'l', { col: 'deli' }); h.spot('deli', 13.5, 10, 'l'); h.item('plant', 13.4, 1, 0.5, 0.5, 1.2); h.item('flower_stand', -13, 1.3, 1, 0.8, 1, 'r');
  h.room('grocery.stock', 'Stockroom', -14, 20.2, 14, 30, 0, 4.6, { mat: 'concrete', wall: 'grey' }); h.floor(-9, 19.8, -7, 20.4);
  h.door('grocery.dock', 'roller', 13.85, 24, 'r', 3.4, 3.2, { service: true });
  for (let k = 0; k < 6; k++) { const x = 9.6 - (k % 3) * 2.1, z = k < 3 ? 21.6 : 27.6; const i = h.item('pallet', x, z, 1.2, 1, 0.15, 'out', { solid: false }); h.shelf('pallet', i, x, z + (k < 3 ? 1.3 : -1.3), k < 3 ? 'out' : 'in', 40, { sk: 'pallet' }); }
  for (let k = 0; k < 8; k++) { const x = -12.6 + (k % 4) * 3.4, z = k < 4 ? 29.3 : 25; const i = h.item('rack', x, z, 3, 0.9, 2.6, 'out'); h.shelf('back', i, x, z - 1.05, 'in', 80, { sk: 'stock', extra: { goods: k } }); }
  h.item('desk', 3, 29.2, 1.4, 0.7, 0.75, 'in'); h.spot('office', 3, 28.4, 'in', { seat: 0.46 }); h.item('chair', 3, 28.4, 0.44, 0.44, 0.9, 'in', { solid: false }); h.item('trolley_row', 4, 21.2, 1.6, 0.8, 1, 'r');
  h.spot('dockin', 12.4, 24, 'r'); const t = h.T(17.6, 24); D.bays.push({ id: 'grocery.bay', b: b.id, x: t[0], z: t[1], yaw: 0, rot: 0, door: 'grocery.dock', spot: 'grocery.dockin0', kerb: true });
}

function depot(b) {
  const h = house(b);
  h.room('depot', 'Sorting hall', -25, 0, 14.9, 28, 0, 7, { mat: 'concrete', wall: 'grey' });
  const vans = [-20.5, -15, -9.5, -4, 1.5, 7];
  h.shell(8.5, { S: [...vans.map(x => [x + 25, 3, 3.2]), [36.6, 1.4, 2.4], [43, 3, 2.8, 0.9], [48, 2, 2.8, 0.9]], W: [...win(1.5, 11.5, 3, 2.2, 6.4, 3.4), [14, 3.6, 3.6], ...win(16.5, 27, 3, 2.2, 6.4, 3.4)], N: win(3, 47, 8, 3, 6.6, 4.4), E: win(1, 27, 4, 2.6, 2.7, 1) });
  h.door('depot.front', 'swing', 11.6, 0.15, 'out', 1.4, 2.4, { main: true }); h.door('depot.dock', 'roller', -24.85, 14, 'l', 3.6, 3.6, { service: true });
  // main belt: in from the truck dock, along the hall, chutes to the vans
  const Y = 0.95, belt = [[-21.5, 14], [-21.5, 11], [9.5, 11]]; h.item('belt', -21.5, 13.2, 1, 3.4, Y, 'out', { run: [[-21.5, 14.9], [-21.5, 11]] }); h.item('belt', -5.5, 11, 1, 31, Y, 'r', { run: [[-21.5, 11], [10, 11]] });
  h.spot('unload', -20.4, 14.2, 'l', {}); h.spot('unload', -22.6, 14.8, 'r'); const run = [[-21.5, 14.9], ...belt.slice(1)]; h.spot('belt', -21.5, 16.6, 'out', { pts: run.map(([x, z]) => { const p = h.T(x, z); return [p[0], b.y + Y, p[1]]; }) });
  vans.forEach((x, k) => {
    h.door('depot.gate' + k, 'roller', x, 0.15, 'out', 3, 3.2, { van: k }); const i = h.item('chute', x, 8.2, 1.2, 4.2, 1.0, 'out', { n: k }); h.shelf('chute', i, x + 1.3, 6.2, 'l', 14, { sk: 'chute', extra: { van: k } }); const p = h.T(x, -3.6); const s = h.spot('vanbay', x, -3.6, 'out', { van: k }); D.bays.push({ id: 'depot.van' + k, b: b.id, x: p[0], z: p[1], y: b.y - 0.05, yaw: s.yaw, rot: s.yaw, door: 'depot.gate' + k, spot: 'depot.load' + k, van: k }); h.spot('load', x, 1.1, 'out', { van: k });
    h.item('cage', x - 1.6, 3, 0.9, 1.2, 1.7, 'out', { n: k });
  });
  for (let k = 0; k < 6; k++) h.spot('sort', -18 + k * 5, 12.4, 'out');
  for (let k = 0; k < 7; k++) { const x = -20 + k * 4.6, i = h.item('rack', x, 27, 4, 1.2, 3.4, 'out'); h.shelf('oversize', i, x, 25.6, 'in', 30, { sk: 'rack' }); }
  for (let k = 0; k < 4; k++) { const x = -14 + k * 6, i = h.item('pallet', x, 20, 1.2, 1, 0.15, 'out', { solid: false }); h.shelf('pallet', i, x, 18.6, 'in', 40, { sk: 'pallet' }); }
  h.item('scanner_arch', -14.6, 11, 1.4, 1.6, 2.4, 'r', { solid: false }); h.item('workbench', 12, 16, 2.4, 0.9, 0.95, 'l'); h.spot('scan', 10.9, 16, 'r'); h.item('forklift', 6, 23.2, 1.2, 2.4, 2.1, 'r');
  h.item('board', 14.75, 5, 3, 0.12, 1.8, 'l', { solid: false, y: 0.9, routes: true }); h.spot('board', 13.4, 5, 'r', { id: 'depot.board' }); h.spot('van', -4, -1.0, 'out', { id: 'depot.van' });
  h.wall(15, 0, 15, 28, 4, [[2, 1.2, 2.3], [12, 1.2, 2.3]]); h.wall(15, 9, 25, 9, 4); h.wall(15, 18, 25, 18, 4);
  h.room('depot.office', 'Counter', 15.1, 0, 25, 8.9, 0, 4, { mat: 'wood', wall: 'blue' }); h.floor(14.8, 1.4, 15.2, 2.6); h.door('depot.officedoor', 'swing', 15, 2, 'l', 1.2);
  h.item('counter', 19, 4.8, 5, 0.8, 1.1, 'out'); h.spot('counter', 18, 5.9, 'out'); h.spot('counter', 20, 5.9, 'out'); h.spot('customer', 18, 3.6, 'in'); h.spot('customer', 20, 3.6, 'in'); h.item('rack', 20, 8.4, 5, 0.7, 2.2, 'out'); h.item('plant', 24.3, 0.8, 0.6, 0.6, 1.5);
  h.room('depot.break', 'Break room', 15.1, 9.1, 25, 17.9, 0, 4, { mat: 'checker', wall: 'cream' }); h.floor(14.8, 11.4, 15.2, 12.6); h.item('dining_table', 20, 13.4, 2.6, 1, 0.74, 'out'); for (let k = 0; k < 6; k++) { const x = 19.1 + (k % 3) * 0.9, z = k < 3 ? 12.4 : 14.4; h.item('chair', x, z, 0.44, 0.44, 0.9, k < 3 ? 'in' : 'out', { solid: false }); h.spot('break', x, z, k < 3 ? 'in' : 'out', { seat: 0.46 }); }
  h.item('kitchen', 24.6, 13, 2.4, 0.65, 0.92, 'l', { part: 'sink' }); h.item('lockers', 19, 17.6, 5, 0.5, 2, 'out'); h.spot('locker', 18, 16.8, 'in'); h.spot('locker', 20, 16.8, 'in'); h.item('fridge', 24.6, 16.6, 0.8, 0.7, 1.9, 'l');
  h.in('depot'); const p = h.T(-28.6, 14); h.spot('dock_in', -28.6, 14, 'out', { y: -0.05 }); D.bays.push({ id: 'depot.truck', b: b.id, x: p[0], z: p[1], y: b.y - 0.05, yaw: b.rot, rot: b.rot, door: 'depot.dock', spot: 'depot.unload0', truck: true });
}

function clothes(b) {
  const h = house(b);
  h.room('clothes', 'Shop', -8, 0, 8, 11.4, 0, 4, { mat: 'parquet', wall: 'rose' }); h.shell(4.2, { S: [[8, 1.8, 2.6, 0], [3.4, 5, 3, 0.45], [12.6, 5, 3, 0.45]] }); h.door('clothes.front', 'double', 0, 0.15, 'out', 1.8, 2.6, { main: true });
  for (const x of [-6, -4.4, 4.4, 6]) h.item('mannequin', x, 1.1, 0.6, 0.6, 1.8, 'out', { seed: x });
  const R = [[-7.6, 5, 'r', 1], [-7.6, 8.4, 'r', 1], [7.6, 5, 'l', 1], [7.6, 8.4, 'l', 1], [-3.6, 4.4, 'out', 0], [3.6, 4.4, 'out', 0], [-3.6, 7.6, 'out', 0], [3.6, 7.6, 'out', 0], [0, 6, 'out', 2]];
  R.forEach(([x, z, d, wl], k) => { const i = wl === 2 ? h.item('display_table', x, z, 1.6, 1.1, 0.8, d) : h.item(wl ? 'clothes_wall' : 'clothes_rail', x, z, wl ? 3 : 2, wl ? 0.6 : 0.6, wl ? 2.3 : 1.45, d, { seed: k }); const v = d === 'r' ? 1 : d === 'l' ? -1 : 0; h.shelf('clothes', i, x + v * 1, z + (v ? 0 : wl === 2 ? -1.2 : -0.95), d === 'r' ? 'l' : d === 'l' ? 'r' : 'in', 16, { sk: 'rack' }); });
  h.item('counter', 4.6, 10.2, 2.6, 0.7, 1, 'out', { till: true }); h.spot('till', 4.6, 11, 'out'); h.spot('tillq', 4.6, 9.1, 'in'); h.item('rug', 0, 2.8, 3, 2, 0.02, 'out', { solid: false, col: 'red' });
  h.wall(-8, 11.5, 8, 11.5, 4, [[1.6, 1, 2.2], [3.6, 1, 2.2], [5.6, 1, 2.2], [8.6, 1, 2.2]]);
  h.room('clothes.fitting', 'Fitting rooms', -7.8, 11.6, -1.2, 13.4, 0, 3, { mat: 'carpet', wall: 'rose' }); for (let k = 0; k < 3; k++) { const x = -6.4 + k * 2; h.floor(x - 0.5, 11.3, x + 0.5, 11.7); h.item('curtain', x, 11.5, 1, 0.1, 2.1, 'out', { solid: false }); h.spot('fitting', x, 12.6, 'out'); h.item('mirror', x, 13.35, 0.8, 0.05, 1.8, 'out', { solid: false }); } h.wall(-5.4, 11.5, -5.4, 13.5, 3); h.wall(-3.4, 11.5, -3.4, 13.5, 3); h.wall(-8, 13.5, -1, 13.5, 3); h.wall(-1, 11.5, -1, 16, 3);
  h.room('clothes.stock', 'Back room', -0.9, 11.6, 7.8, 15.8, 0, 3, { mat: 'wood', wall: 'cream' }); h.floor(0.1, 11.3, 1.1, 11.7); h.door('clothes.back', 'swing', 0.6, 11.5, 'in', 1); const i = h.item('rack', 4.6, 15.4, 5, 0.7, 2.2, 'out'); h.shelf('back', i, 4.6, 14.3, 'in', 60, { sk: 'stock' });
}
function furniture(b) {
  const h = house(b);
  h.room('furniture', 'Showroom', -13, 0, 13, 16, 0, 4.8, { mat: 'wood', wall: 'cream' }); h.shell(5, { S: [[13, 2, 2.6, 0], [5.5, 8, 3.4, 0.4], [20.5, 8, 3.4, 0.4]], N: [[21, 3, 3]], E: win(2, 14, 2, 3, 3.4, 1) }); h.door('furniture.front', 'double', 0, 0.15, 'out', 2, 2.6, { main: true });
  const set = [['sofa', -9, 4, 2.1, 0.9, 0.8, 'out', 'orange'], ['sofa', -4.5, 4, 2.1, 0.9, 0.8, 'out', 'blue'], ['bed', 9.5, 4.2, 1.6, 2.1, 0.55, 'out'], ['bed', 5.5, 4.2, 1.6, 2.1, 0.55, 'out'], ['dining_table', -9, 9, 1.6, 0.9, 0.74, 'out'], ['desk', -4.5, 9, 1.4, 0.7, 0.75, 'out'], ['bookcase', -12.6, 12.6, 1.8, 0.4, 2, 'r'], ['armchair', 4.5, 9, 0.9, 0.9, 0.85, 'out'], ['lamp', 7, 9, 0.4, 0.4, 1.7, 'out'], ['wardrobe', 11, 9.6, 2, 0.6, 2.2, 'out'], ['coffee_table', 0, 6, 1.2, 0.7, 0.42, 'out']];
  for (const [k, x, z, w, d, ht, dir, col] of set) { const i = h.item(k, x, z, w, d, ht, dir, { col, display: k, tag: true }); const s = dir === 'r' ? [x + 1.2, z, 'l'] : [x, z - d / 2 - 0.75, 'in']; h.shelf(k, i, ...s, 1, { sk: 'display' }); }
  for (const [x, z, w, c] of [[-6.8, 4.4, 8, 'blue'], [7.5, 4.6, 7.6, 'rose'], [-6.8, 9.2, 8, 'green']]) h.item('rug', x, z, w, 4, 0.02, 'out', { solid: false, col: c }); for (const [x, z] of [[-9.6, 8.1], [-8.4, 8.1]]) h.item('chair', x, z, 0.44, 0.44, 0.9, 'in', { solid: false });
  h.item('counter', 0, 13.4, 3, 0.8, 1.05, 'out', { till: true }); h.spot('till', 0, 14.5, 'out'); h.spot('tillq', 0, 12.3, 'in'); h.item('plant', 2.2, 1, 0.6, 0.6, 1.6); h.item('plant', -2.2, 1, 0.6, 0.6, 1.6);
  h.wall(-13, 16.1, 13, 16.1, 4.8, [[20, 2, 2.6]]); h.door('furniture.stockdoor', 'double', 7, 16.1, 'in', 2, 2.6);
  h.room('furniture.stock', 'Warehouse', -13, 16.2, 13, 22, 0, 4.8, { mat: 'concrete', wall: 'grey' }); h.floor(6, 15.9, 8, 16.4); h.door('furniture.dock', 'roller', 8, 21.85, 'in', 3, 3); for (let k = 0; k < 4; k++) { const x = -11 + k * 4, i = h.item('rack', x, 21.1, 3.6, 1.1, 3, 'out'); h.shelf('back', i, x, 19.8, 'in', 20, { sk: 'stock' }); } h.spot('dock', 8, 20.4, 'in');
}
function gym(b) {
  const h = house(b);
  h.room('gym', 'Gym floor', -11, 0, 11, 12.4, 0, 4.8, { mat: 'rubber', wall: 'brick' }); h.shell(5, { S: [[11, 1.8, 2.6, 0], [4.8, 7.4, 3.6, 0.5], [17.2, 7.4, 3.6, 0.5]], W: win(3, 12, 2, 2.4, 3.4, 1.4) }); h.door('gym.front', 'double', 0, 0.15, 'out', 1.8, 2.6, { main: true });
  for (let k = 0; k < 5; k++) { const x = -9.8 + k * 1.7; h.item('treadmill', x, 2.1, 0.85, 1.8, 1.35, 'out', { n: k, solid: false }); h.spot('treadmill', x, 2.3, 'out', { y: 0.18 }); }
  for (let k = 0; k < 4; k++) { const x = 3.4 + k * 1.5; h.item('bike', x, 2, 0.6, 1.2, 1.2, 'out', { n: k, solid: false }); h.spot('bike', x, 2.1, 'out', { seat: 0.95 }); }
  for (let k = 0; k < 3; k++) { const x = -9.4 + k * 2.8; h.item('bench_press', x, 7.4, 1.4, 1.6, 1.3, 'out', { n: k, solid: false }); h.spot('bench', x, 7.5, 'out', { bed: true, seat: 0.48 }); }
  h.item('dumbbells', -10.6, 10.8, 2.6, 0.6, 1, 'r'); h.spot('weights', -9.4, 10.8, 'l'); h.item('mirror', -10.8, 7, 5, 0.06, 2.2, 'r', { solid: false }); for (let k = 0; k < 2; k++) { h.item('punchbag', 9.4, 6 + k * 2.6, 0.45, 0.45, 2.6, 'l', { n: k }); h.spot('bag', 8.4, 6 + k * 2.6, 'r'); }
  h.item('mats', 3.6, 7.6, 5.4, 4, 0.05, 'out', { solid: false }); for (let k = 0; k < 4; k++) h.spot('mat', 2.3 + (k % 2) * 2.6, 6.7 + (k >> 1) * 2, 'out'); h.item('counter', 2.6, 11.3, 2.6, 0.7, 1.05, 'out', { till: true }); h.spot('reception', 2.6, 12.0, 'out'); h.spot('tillq', 2.6, 10.3, 'in');
  h.wall(-11, 12.5, 11, 12.5, 4.8, [[4, 1, 2.2], [18, 1, 2.2]]); h.wall(0, 12.5, 0, 18, 3); for (const [s, x0, x1, nm, dx] of [['a', -10.8, -0.1, 'Changing room', -7], ['b', 0.1, 10.8, 'Changing room', 7]]) { h.room('gym.change' + s, nm, x0, 12.6, x1, 17.8, 0, 3, { mat: 'tile', wall: 'mint' }); h.floor(dx - 0.5, 12.3, dx + 0.5, 12.7); h.door('gym.door' + s, 'swing', dx, 12.5, 'in', 1); const m = (x0 + x1) / 2; h.item('lockers', m + (s === 'a' ? 2.6 : -2.6), 17.4, 4, 0.5, 2, 'out'); h.item('bench', m + (s === 'a' ? 2.6 : -2.6), 15.8, 2.4, 0.45, 0.46, 'out'); h.spot('locker', m + (s === 'a' ? 2.6 : -2.6), 16.6, 'in'); for (const q of [0, 1]) { const x = (s === 'a' ? -10 : 10) + (s === 'a' ? 1 : -1) * q * 1.6; h.item('shower', x, 16.9, 1.2, 1.2, 2.2, 'out', { solid: false }); h.spot('shower', x, 16.9, 'out'); } }
}
function cafe(b) {
  const h = house(b);
  h.room('cafe', 'Copper Kettle', -8, 0, 8, 10, 0, 4, { mat: 'checker', wall: 'teal' }); h.shell(4.2, { S: [[4, 1.3, 2.5, 0], [10.8, 9, 3, 0.7]], E: win(1, 9, 2, 3, 3, 0.9) }); h.door('cafe.front', 'swing', -4, 0.15, 'out', 1.3, 2.5, { main: true });
  h.item('cafe_counter', -1.4, 7.6, 7, 0.8, 1.1, 'out'); h.spot('counter', -3.4, 8.6, 'out', {}); h.spot('counter', -1, 8.6, 'out'); h.spot('order', -3.4, 6.5, 'in'); h.spot('collect', -1, 6.5, 'in'); h.item('back_bar', -1.4, 9.7, 7, 0.5, 2.3, 'out'); h.spot('machine', 0.6, 8.7, 'in'); h.item('espresso', 1.2, 7.6, 0.8, 0.5, 0.5, 'in', { solid: false, y: 1.1 });
  const st = (x, z, d) => { h.item('chair', x, z, 0.44, 0.44, 0.9, d, { solid: false, col: 'copper' }); h.seat(x, z, d); };
  for (const [x, z] of [[-0.6, 2], [3, 1.9], [6.2, 1.9], [3.6, 4.4], [0, 4.7]]) { h.item('cafe_table', x, z, 0.75, 0.75, 0.74, 'out', { round: true }); st(x - 0.8, z, 'r'); st(x + 0.8, z, 'l'); }
  for (const z of [5, 7.4]) { h.item('booth', 7.3, z - 0.9, 1.3, 0.6, 1.1, 'in', { solid: false }); h.item('booth', 7.3, z + 0.9, 1.3, 0.6, 1.1, 'out', { solid: false }); h.item('cafe_table', 7.3, z, 1.1, 0.7, 0.74, 'out'); h.seat(7, z - 0.8, 'in'); h.seat(7.55, z - 0.8, 'in', { solo: 1 }); h.seat(7, z + 0.8, 'out'); h.seat(7.55, z + 0.8, 'out', { solo: 1 }); }
  for (let k = 0; k < 4; k++) { h.item('stool', -7.2, 2.2 + k * 1, 0.36, 0.36, 0.7, 'l', { solid: false }); h.seat(-7.1, 2.2 + k * 1, 'l', { seat: 0.7 }); } h.item('wall_bar', -7.8, 3.7, 4.4, 0.3, 1.0, 'r', { solid: false });
  h.wall(-8, 10, 8, 10, 4, [[11.4, 1, 2.2], [14.6, 0.9, 2.2]]); h.room('cafe.kitchen', 'Kitchen', -8, 10.1, 5, 14, 0, 3.4, { mat: 'tile', wall: 'cream' }); h.floor(2.9, 9.8, 3.9, 10.2); h.door('cafe.kitchendoor', 'swing', 3.4, 10, 'in', 1); h.item('stove', -2, 13.5, 1.4, 0.7, 0.92, 'out'); h.item('kitchen', -0.4, 13.5, 1.4, 0.7, 0.92, 'out', { part: 'sink' }); h.item('kitchen', 1.2, 13.5, 1.4, 0.7, 0.92, 'out', { part: 'drawers' }); h.item('fridge', -4, 13.4, 0.9, 0.75, 1.9, 'out'); const i = h.item('rack', -7.4, 12, 2.4, 0.6, 2, 'r'); h.shelf('back', i, -6.4, 12, 'l', 40, { sk: 'stock' }); h.spot('kitchen', -2, 12.5, 'in'); h.spot('wash', -0.4, 12.5, 'in');
  h.wall(5.1, 10, 5.1, 14, 3.4); h.room('cafe.wc', 'Washroom', 5.2, 10.1, 7.8, 13.8, 0, 3, { mat: 'tile', wall: 'mint' }); h.floor(6.2, 9.8, 7, 10.2); h.door('cafe.wcdoor', 'swing', 6.6, 10, 'in', 0.9); h.item('toilet', 6.6, 13.3, 0.5, 0.7, 0.8, 'out');
}
function home(b, v) {
  const h = house(b), w = b.w / 2, P = ['teal', 'rose', 'green'][v];
  h.room(b.id, b.name, -w + 0.2, 0.2, w - 0.2, b.d - 0.2, 0, 2.8, { mat: 'parquet', wall: P }); h.shell(3, { S: [[2, 1, 2.2, 0], [b.w - 2.8, 2.4, 2.3, 0.8]], E: [[7.6, 1.6, 2.2, 0.9]], W: [[2.6, 1.6, 2.2, 0.9]] }); h.door(b.id + '.front', 'swing', -w + 2, 0.15, 'out', 1, 2.2, { main: true });
  const pre = b.id + '.'; h.item('rug', 1.4, 2.8, 2.8, 2.2, 0.02, 'out', { solid: false, col: ['red', 'blue', 'rose'][v] }); h.item('sofa', 0.4, 2.8, 2, 0.9, 0.8, 'r', { col: ['green', 'rose', 'blue'][v] }); h.spot('sofa', 0.5, 2.4, 'r', { id: pre + 'sofa', seat: 0.46 }); h.spot('sofa', 0.5, 3.3, 'r', { id: pre + 'sofa2', seat: 0.46 }); h.item('tv', w - 0.5, 2.8, 1.4, 0.4, 1.2, 'l'); h.item('coffee_table', 2, 2.8, 0.9, 0.5, 0.4, 'r');
  h.item('dining_table', -1.6, 5.6, 1.3, 0.85, 0.74, 'out'); for (const [x, z, d, k] of [[-2, 4.75, 'in', ''], [-1.2, 4.75, 'in', 2], [-2, 6.45, 'out', 3], [-1.2, 6.45, 'out', 4]]) { h.item('chair', x, z, 0.44, 0.44, 0.9, d, { solid: false }); h.spot('table', x, z, d, { id: pre + 'table' + k, seat: 0.46 }); }
  h.item('stove', w - 0.55, 6.6, 0.9, 0.65, 0.92, 'l'); h.item('kitchen', w - 0.55, 5.5, 1.2, 0.65, 0.92, 'l', { part: 'sink' }); h.item('fridge', w - 0.6, 4.4, 0.75, 0.7, 1.8, 'l'); h.spot('stove', w - 1.5, 6.6, 'r', { id: pre + 'stove' });
  h.wall(-w + 0.2, 7.5, w - 0.2, 7.5, 2.8, [[2.6, 0.95, 2.2], [b.w - 2, 0.9, 2.2]], { th: 0.16 }); h.wall(1.6, 7.5, 1.6, b.d - 0.2, 2.8, [], { th: 0.16 }); h.door(pre + 'bedroom', 'swing', -w + 2.8, 7.5, 'in', 0.95);
  h.item('bed', -0.4, b.d - 1.35, 1.6, 2.1, 0.55, 'out', { solid: true }); h.spot('bed', -0.4, b.d - 1.4, 'out', { id: pre + 'bed', bed: true, seat: 0.55 }); h.item('wardrobe', -w + 0.6, b.d - 1.2, 1.6, 0.6, 2.1, 'r'); h.item('washbasin', w - 0.5, 9.2, 0.7, 0.45, 0.9, 'l'); h.item('shower', 2.3, b.d - 0.9, 1, 1.1, 2.1, 'out', { solid: false }); h.spot('shower', 2.3, b.d - 0.9, 'out', { id: pre + 'shower' }); h.item('bookcase', -w + 0.4, 4.6, 1.4, 0.35, 2, 'r'); h.item('plant', w - 0.6, 0.7, 0.5, 0.5, 1.3);
}

function theatre(b) {
  const h = house(b), G = 5.2; // gallery level
  h.shell(15, { S: [[17, 1.8, 3.2], [22, 2.2, 3.6], [27, 1.8, 3.2], [3, 2.2, 3, 1], [6.6, 2.2, 3, 1], [37.4, 2.2, 3, 1], [41, 2.2, 3, 1], ...win(9, 35, 7, 2.1, 9.4, 5.9).map(q => q)], E: [[37, 4, 4.4], [50, 1.2, 2.3]], W: [[50, 1.6, 2.3, 1], ...win(32, 43, 3, 2, 4.2, 2)], N: win(3, 41, 8, 1.6, 2.6, 1.2) });
  // front of house
  h.room('theatre', 'Foyer', -14, 0.3, 14, 13.4, 0, 9.6, { mat: 'marble', wall: 'crimson' });
  h.door('theatre.front', 'double', 0, 0.15, 'out', 2.2, 3.2, { main: true }); h.door('theatre.frontL', 'double', -5, 0.15, 'out', 1.8, 3, { main: true }); h.door('theatre.frontR', 'double', 5, 0.15, 'out', 1.8, 3, { main: true });
  h.wall(-14, 0.3, -14, 13.5, 9.6, [[3.4, 3.4, 2.4, 0], [10, 3.6, 2.4, 0]]); h.wall(14, 0.3, 14, 13.5, 9.6, [[6.5, 6, 3, 0]]);
  h.item('chandelier', 0, 5, 4.4, 4.4, 3, 'out', { solid: false, y: 6, grand: true }); h.item('rug', 0, 3.4, 3.4, 6.2, 0.02, 'out', { solid: false, col: 'red', runner: true });
  // grand staircase: centre flight, landing, two wings
  h.floor(-2, 6, 2, 10.6, 0, 2.6, 'z', { stair: true }); h.floor(-2.2, 10.6, 2.2, 13.2, 2.6); h.floor(2.2, 10.8, 7.6, 13.2, 2.6, G, 'x', { stair: true }); h.floor(-7.6, 10.8, -2.2, 13.2, G, 2.6, 'x', { stair: true });
  for (const s of [-1, 1]) { h.rail(s * 2.05, 6, s * 2.05, 10.6, 0, 2.6, 1, { fill: true }); h.rail(s * 2.2, 10.75, s * 7.6, 10.75, 2.6, G, 1); h.floor(s < 0 ? -14 : 7.6, 0.4, s < 0 ? -7.6 : 14, 13.4, G); h.rail(s * 7.6, 0.4, s * 7.6, 10.75, G); }
  h.wall(-14, 13.5, 14, 13.5, 9.6, [[9.7, 1.8, 2.5], [18.3, 1.8, 2.5]]); // stalls doors; gallery doors are cut by the upper wall below
  // the wall above is solid from 2.5: carve gallery doors by replacing its upper part
  D.solids = D.solids.filter(s => !(s.b === b.id && s.wall === D.walls.length - 1)); D.walls.pop();
  h.wall(-14, 13.5, 14, 13.5, G, [[9.7, 1.8, 2.5], [18.3, 1.8, 2.5]]); h.wall(-14, 13.5, 14, 13.5, 9.8 - G, [[4.8, 1.6, 2.4], [23.2, 1.6, 2.4]], { y: G });
  h.wall(-14, 13.5, 14, 13.5, 5, [], { y: 9.8 }); for (const [k, x] of [[0, -4.3], [1, 4.3]]) h.door('theatre.stalls' + k, 'double', x, 13.5, 'out', 1.8, 2.5); for (const [k, x] of [[0, -9.2], [1, 9.2]]) h.door('theatre.circle' + k, 'double', x, 13.5, 'out', 1.6, 2.4, { y: G });
  h.item('statue', -4.6, 9.4, 0.9, 0.9, 2.6); h.item('statue', 4.6, 9.4, 0.9, 0.9, 2.6); for (const x of [-12.6, 12.6]) for (const z of [1.4, 12.6]) h.item('column', x, z, 0.7, 0.7, 9.6); for (const x of [-9.8, 9.8]) { h.item('bench', x, 7, 2.4, 0.6, 0.46, x < 0 ? 'r' : 'l', { velvet: true }); h.item('plant', x, 1, 0.8, 0.8, 2); }
  for (let k = 0; k < 24; k++) { const a = k * 2.4, rr = 2 + (k % 4) * 1.5; let x = (k % 2 ? 1 : -1) * (4 + (k * 3 % 7)), z = 1.6 + (k * 5 % 8) * 0.9; if (z > 5.6 && Math.abs(x) > 8.4 && Math.abs(x) < 11) z = 5.2; h.spot('foyer', x, z, a, k ? {} : { id: 'theatre.foyer' }); }
  h.spot('usher', -3, 12.6, 'out'); h.spot('usher', 3, 12.6, 'out'); h.spot('usher', -8, 12.6, 'out', { y: G }); h.spot('usher', 8, 12.6, 'out', { y: G }); for (let k = 0; k < 6; k++) h.spot('foyer', (k % 2 ? 1 : -1) * (9 + k % 3), 2 + k * 1.2, k % 2 ? 'l' : 'r', { y: G });
  h.room('theatre.box', 'Box office', -21.8, 0.3, -14.1, 6.4, 0, 4, { mat: 'wood', wall: 'green' }); h.floor(-14.3, 2, -13.9, 5.4); h.item('counter', -15.2, 3.7, 3.2, 0.7, 1.1, 'r', { till: true, ticket: true }); h.spot('ticket', -16.2, 2.9, 'r'); h.spot('ticket', -16.2, 4.5, 'r'); h.spot('ticketq', -13.6, 2.9, 'l'); h.spot('ticketq', -13.6, 4.5, 'l'); h.wall(-22, 6.5, -14, 6.5, 4, [[1.6, 1, 2.2]]); h.item('bookcase', -21.4, 3.4, 2, 0.4, 2, 'r');
  h.room('theatre.cloak', 'Cloakroom', -21.8, 6.6, -14.1, 13.4, 0, 4, { mat: 'wood', wall: 'crimson' }); h.floor(-20.9, 6.3, -19.9, 6.7); h.floor(-14.3, 8.5, -13.9, 12.1); h.item('counter', -15.2, 10.3, 3.4, 0.7, 1.05, 'r', { cloak: true }); h.spot('cloak', -16.2, 9.4, 'r'); h.spot('cloak', -16.2, 11.2, 'r'); h.spot('cloakq', -13.6, 9.4, 'l'); h.spot('cloakq', -13.6, 11.2, 'l'); for (let k = 0; k < 3; k++) { const i = h.item('coat_rail', -17.8 - k * 1.5, 10.3, 5, 0.5, 1.8, 'r', { n: k }); h.shelf('coat', i, -17.1 - k * 1.5, 10.3, 'l', 60, { sk: 'coats' }); }
  h.room('theatre.bar', 'Foyer bar', 14.1, 0.3, 21.8, 13.4, 0, 4, { mat: 'parquet', wall: 'green' }); h.floor(13.9, 3.8, 14.3, 9.8); h.item('cafe_counter', 19.6, 6.8, 6, 0.8, 1.1, 'l', { bar: true }); h.item('back_bar', 21.5, 6.8, 6, 0.4, 2.4, 'l'); h.spot('bar', 20.6, 5.6, 'l'); h.spot('bar', 20.6, 8, 'l'); h.spot('barq', 18.5, 5.6, 'r'); h.spot('barq', 18.5, 8, 'r'); for (const [x, z] of [[16.2, 1.8], [16.2, 11.8], [19, 11.8]]) { h.item('cafe_table', x, z, 0.7, 0.7, 1.05, 'out', { round: true }); h.spot('foyer', x - 0.8, z, 'r'); h.spot('foyer', x + 0.8, z, 'l'); }
  // auditorium
  h.room('theatre.hall', 'Auditorium', -11, 13.6, 11, 29.9, -1.1, 15, { mat: 'carpet', wall: 'crimson', nofloor: true }); h.wall(-11.1, 13.5, -11.1, 30, 15, [[1.4, 1.2, 2.3]], { y: 0 }); h.wall(11.1, 13.5, 11.1, 30, 15, [[1.4, 1.2, 2.3]], { y: 0 });
  const y = z => z < 15.6 ? 0 : -1.1 * Math.min(1, (z - 15.6) / 10.4);
  h.floor(-11, 13.3, 11, 15.6, 0); h.floor(-11, 15.6, 11, 26, 0, -1.1, 'z', { nogrid: true }); // rake: low in front of the stage
  for (const [a, c] of [[-10.95, -9.9], [-4.9, -3.7], [3.7, 4.9], [9.9, 10.95]]) h.floor(a, 15.6, c, 26, 0, -1.1, 'z', { aisle: true });
  h.floor(-11, 26, 11, 27, -1.1); h.rail(-8, 26.95, 8, 26.95, -1.1, -1.1, 0.95, { kind: 'pit_rail' }); h.floor(-11, 27, -8, 30, -1.1); h.floor(8, 27, 11, 30, -1.1); h.rail(-8, 27, -8, 30, -1.1, -1.1, 0.95, { kind: 'pit_rail' }); h.rail(8, 27, 8, 30, -1.1, -1.1, 0.95, { kind: 'pit_rail' });
  let sn = 0; const rowSeats = (z, yy, lvl, r) => { for (const [x0, n, ends] of [[-9.6, 8, [-10.4, -4.3]], [-3.45, 12, [-4.3, 4.3]], [5.2, 8, [4.3, 10.4]]]) { const pts = [[ends[0], z - 0.42, yy(z - 0.42)]]; for (let k = 0; k < n; k++) { const x = x0 + k * 0.627; h.spot('seat', x, z, 'in', { id: sn === 84 ? 'theatre.seat' : `theatre.seat${sn}`, y: yy(z), seat: 0.46, row: r, col: k, level: lvl }); h.item('theatre_seat', x, z, 0.58, 0.6, 0.95, 'in', { solid: false, y: yy(z), n: sn }); pts.push([x, z, yy(z)]); sn++; } pts.push([ends[1], z - 0.42, yy(z - 0.42)]); h.chain(pts, 'inside', { seats: true }); } };
  for (let r = 0; r < 9; r++) rowSeats(16.5 + r * 1.08, y, 0, r);
  h.in('theatre.hall', -1.1); h.floor(-8, 27, 8, 29.8, -3); h.spot('conductor', 0, 27.6, 'in', { y: -2.6 }); h.item('podium', 0, 27.6, 1, 0.8, 0.4, 'in', { solid: false, y: -3 }); for (let k = 0; k < 12; k++) { const x = -6.6 + (k % 6) * 2.64, z = k < 6 ? 28.4 : 29.3; h.spot('pit', x + (k < 6 ? 0.4 : -0.2), z, 'out', { y: -3, seat: 0.46, inst: ['violin', 'violin', 'cello', 'flute', 'violin', 'violin', 'drum', 'trumpet', 'horn', 'bass', 'cello', 'piano'][k] }); h.item('music_stand', x + (k < 6 ? 0.4 : -0.2), z - 0.5, 0.4, 0.3, 1.1, 'in', { solid: false, y: -3 }); h.item('chair', x + (k < 6 ? 0.4 : -0.2), z, 0.44, 0.44, 0.9, 'out', { solid: false, y: -3 }); }
  // dress circle
  h.in('theatre.hall', G); const cy = z => G - (z - 15) * 0.22; h.floor(-11, 13.3, 11, 15, G); h.floor(-11, 15, 11, 20.6, G, cy(20.6), 'z', { nogrid: true }); for (const [a, c] of [[-10.95, -9.9], [-4.9, -3.7], [3.7, 4.9], [9.9, 10.95]]) h.floor(a, 15, c, 20.4, G, cy(20.4), 'z', { aisle: true }); h.rail(-11, 20.6, 11, 20.6, cy(20.6), cy(20.6), 0.85, { kind: 'circle_front' });
  for (let r = 0; r < 4; r++) rowSeats(16 + r * 1.2, z => cy(z), 1, r);
  h.item('spotlight', -7.4, 14.6, 0.8, 1, 1.6, 'in', { solid: false, y: G, n: 0 }); h.item('spotlight', 7.4, 14.6, 0.8, 1, 1.6, 'in', { solid: false, y: G, n: 1 }); h.spot('spotlight', -7.4, 14.0, 'in', { id: 'theatre.spot', y: G }); h.spot('spotlight', 7.4, 14.0, 'in', { y: G }); h.item('chandelier', 0, 20, 5, 5, 3, 'out', { solid: false, y: 10, grand: true });
  // side corridors
  h.room('theatre.passL', 'West passage', -13.9, 13.6, -11.2, 29.9, 0, 4, { mat: 'carpet', wall: 'crimson' }); h.floor(-11.3, 14.3, -10.9, 15.5, 0); h.wall(-14, 13.5, -14, 30, 4); h.wall(-22, 13.5, -14, 13.5, 4);
  h.room('theatre.passR', 'East passage', 11.2, 13.6, 13.9, 29.9, 0, 4, { mat: 'carpet', wall: 'crimson' }); h.floor(10.9, 14.3, 11.3, 15.5, 0); h.wall(14, 13.5, 14, 30, 14.7, [[2.2, 1, 2.2]]); h.wall(14, 13.5, 22, 13.5, 15);
  // proscenium line, stage
  h.wall(-22, 30, 22, 30, 15, [[9.5, 1, 2.3], [22, 15, 8.4], [34.5, 1, 2.3]], { y: 0, th: 0.4 }); h.wall(-8, 30, 8, 30, 1.1, [], { y: -1.1, th: 0.3 }); h.wall(-8, 29.9, 8, 29.9, 1.9, [[15, 0.9, 1.85]], { y: -3, th: 0.2 });
  h.room('theatre.stage', 'Stage', -12, 30.1, 12, 44, 0, 15, { mat: 'boards', wall: 'black', nofloor: true }); const S = [[-12, 29.8, 9, 44], [9, 29.8, 12, 36], [10.4, 36, 12, 42], [9, 42, 12, 44]]; for (const s of S) h.floor(...s, 0);
  h.floor(-13.2, 29.6, -11.8, 30.5, 0); h.floor(11.8, 29.6, 13.2, 30.5, 0); h.floor(9, 36, 10.4, 42, -3, 0, 'z', { stair: true }); h.rail(8.95, 36, 8.95, 42, 0); h.rail(9, 35.95, 10.4, 35.95, 0); h.rail(10.45, 36, 10.45, 42, 0);
  h.item('fly_rail', -11.4, 37, 8, 0.5, 1.4, 'r', { id: 'theatre.flyrail', solid: true }); for (let k = 0; k < 6; k++) h.spot('fly', -10.5, 33.8 + k * 1.3, 'l', k === 2 ? { id: 'theatre.fly', n: k } : { n: k }); for (let k = 0; k < 6; k++) { h.item('flown', 0, 32.2 + k * 1.8, 15, 0.12, 7.5, 'out', { solid: false, y: 8.8, n: k }); }
  for (let k = 0; k < 2; k++) { h.item('trapdoor', -3 + k * 6, 36, 1.4, 1.4, 0.05, 'out', { solid: false, n: k }); h.spot('trap', -3 + k * 6, 37.4, 'out', { y: -3, n: k }); }
  for (let k = 0; k < 16; k++) h.spot('stage', -5.6 + (k % 4) * 3.7, 32.2 + (k >> 2) * 2.6, 'out', { n: k }); for (let k = 0; k < 8; k++) h.spot('wing', (k < 4 ? -1 : 1) * 8.7, 31.4 + (k % 4) * (k < 4 ? 2.6 : 1.1), k < 4 ? 'r' : 'l'); for (const s of [-1, 1]) for (const lz of s < 0 ? [31.5, 42.4] : [32.4, 35.8, 39.2]) h.item('wing_flat', s * 8.2, lz, 0.12, 1.5, 7, 'out', { solid: false }); h.item('prompt_desk', 8.4, 31.2, 0.9, 0.6, 1.2, 'l', { solid: false });
  h.room('theatre.under', 'Understage', -8, 30.2, 8, 40, -3, 2.8, { mat: 'concrete', wall: 'brick' }); h.floor(6.5, 29.6, 7.5, 30.4, -3); h.floor(8, 33, 10.4, 36, -3); h.wall(-8, 30.2, -8, 40, 2.8); h.wall(8, 36, 8, 40, 2.8); h.wall(-8, 40, 8, 40, 2.8); h.item('crate_pile', -6, 38.6, 2, 1.4, 1.3); h.item('trap_engine', 0, 38.4, 2.2, 1.6, 1.6); h.spot('pitdoor', 7, 31, 'in', { y: -3 });
  // scene dock
  h.wall(12.1, 30, 12.1, 44, 15, [[7.5, 6.4, 6.2], [12.8, 1.1, 2.3]], { y: 0 }); h.room('theatre.dock', 'Scene dock', 12.2, 30.2, 21.8, 44, 0, 7, { mat: 'boards', wall: 'brick' }); h.floor(11.9, 34.4, 12.4, 40.6, 0); h.floor(11.9, 42.3, 12.4, 43.3, 0); h.door('theatre.dockdoor', 'roller', 21.85, 37, 'r', 4, 4.4, { service: true }); h.spot('dock_scene', 20, 37, 'r');
  [[14, 32], [17.6, 32], [16, 42.6], [19.6, 42.6]].forEach(([x, z], k) => { h.item('workbench', x, z, 2.4, 1, 0.95, 'out', { n: k }); h.spot('workbench', x, z + (k < 2 ? 1 : -1), k < 2 ? 'out' : 'in', { n: k }); }); h.item('timber', 21.2, 31.8, 3, 0.8, 2.4, 'l'); h.item('scenery', 16.5, 36, 3.4, 0.4, 3.6, 'out', { n: 1 }); h.item('paint_rack', 21.4, 42, 2, 0.5, 1.8, 'l'); const tk = h.T(26, 37); D.bays.push({ id: 'theatre.bay', b: b.id, x: tk[0], z: tk[1], y: 8, yaw: 0, rot: 0, door: 'theatre.dockdoor', spot: 'theatre.dock_scene0' });
  // rehearsal room west
  h.wall(-12.1, 30, -12.1, 44, 15, [[12.8, 1.1, 2.3]], { y: 0 }); h.room('theatre.studio', 'Rehearsal room', -21.8, 30.2, -12.2, 44, 0, 4.6, { mat: 'parquet', wall: 'cream' }); h.floor(-12.4, 42.3, -11.9, 43.3, 0); h.item('mirror', -12.35, 36, 9, 0.06, 2.4, 'l', { solid: false }); h.item('barre', -21.4, 36, 9, 0.2, 1.1, 'r'); for (let k = 0; k < 8; k++) h.spot('rehearse', -19.4 + (k % 4) * 1.8, 33.6 + (k >> 2) * 3.4, 'r'); h.item('piano', -20.6, 42.2, 1.5, 0.8, 1.2, 'r'); h.spot('pianist', -19.6, 42.2, 'l', { seat: 0.5 });
  // backstage corridor and rooms
  h.wall(-22, 44, 22, 44, 15, [[7.6, 1.2, 2.3], [14, 1.6, 2.4], [30, 1.6, 2.4], [40, 1.2, 2.3]], { y: 0 }); h.room('theatre.back', 'Backstage corridor', -21.8, 44.1, 21.8, 46.6, 0, 3.4, { mat: 'wood', wall: 'cream' }); for (const x of [-14.4, -8, 8, 18]) h.floor(x - 0.6, 43.8, x + 0.6, 44.3, 0);
  h.wall(-22, 46.7, 22, 46.7, 3.4, [[4, 1, 2.2], [11, 1, 2.2], [22, 1.6, 2.3], [34, 1, 2.2]]); h.floor(-18.5, 46.4, -17.5, 47, 0); h.floor(-11.5, 46.4, -10.5, 47, 0); h.floor(-0.8, 46.4, 0.8, 47, 0); h.floor(11.5, 46.4, 12.5, 47, 0);
  h.wall(-14.6, 46.7, -14.6, 54, 3.4); h.wall(-7.2, 46.7, -7.2, 54, 3.4); h.wall(7.2, 46.7, 7.2, 54, 3.4); h.wall(18.5, 46.7, 18.5, 54, 3.4, [[3.3, 1, 2.2]]);
  for (const [i, x0, x1, nm] of [['1', -21.8, -14.7, 'Dressing room 1'], ['2', -14.5, -7.3, 'Dressing room 2']]) { h.room('theatre.dress' + i, nm, x0, 46.8, x1, 53.7, 0, 3.2, { mat: 'carpet', wall: 'rose' }); for (let k = 0; k < 4; k++) { const x = x0 + 1 + k * 1.7; h.item('vanity', x, 53.4, 1.3, 0.5, 1.9, 'out'); h.item('stool', x, 52.6, 0.36, 0.36, 0.46, 'in', { solid: false }); h.spot('dressing', x, 52.6, 'in', { seat: 0.46 }); } h.item('clothes_rail', x0 + 1.3, 48.6, 1.8, 0.6, 1.5, 'r', { seed: 5 }); }
  h.room('theatre.green', 'Green room', -7.1, 46.8, 7.1, 53.7, 0, 3.2, { mat: 'wood', wall: 'green' }); h.item('sofa', -4, 53, 2.1, 0.9, 0.8, 'out', { col: 'green' }); h.item('sofa', 1, 53, 2.1, 0.9, 0.8, 'out', { col: 'red' }); h.spot('green', -4.4, 52.9, 'out', { seat: 0.46 }); h.spot('green', -3.5, 52.9, 'out', { seat: 0.46 }); h.spot('green', 0.6, 52.9, 'out', { seat: 0.46 }); h.spot('green', 1.4, 52.9, 'out', { seat: 0.46 }); h.item('kitchen', 6.7, 51, 1.8, 0.65, 0.92, 'l', { part: 'sink' });
  h.room('theatre.wardrobe', 'Wardrobe', 7.3, 46.8, 18.4, 53.7, 0, 3.2, { mat: 'wood', wall: 'cream' }); for (let k = 0; k < 4; k++) { const x = 8.6 + k * 2.2; h.item('sewing_table', x, 53.1, 1.4, 0.7, 0.75, 'out'); h.item('stool', x, 52.3, 0.36, 0.36, 0.46, 'in', { solid: false }); h.spot('sew', x, 52.3, 'in', { seat: 0.46, n: k }); } h.item('clothes_rail', 9.6, 48.6, 2.4, 0.6, 1.5, 'out', { seed: 9 }); h.item('mannequin', 13.6, 48.4, 0.6, 0.6, 1.8, 'out', { seed: 3, costume: true }); h.item('mannequin', 15, 48.4, 0.6, 0.6, 1.8, 'out', { seed: 7, costume: true }); h.item('clothes_rail', 17.4, 51.4, 2.4, 0.6, 1.5, 'l', { seed: 11 });
  h.room('theatre.lodge', 'Stage door lodge', 18.6, 46.8, 21.8, 53.7, 0, 3.2, { mat: 'checker', wall: 'cream' }); h.floor(18.3, 49.5, 18.7, 50.5, 0); h.door('theatre.stagedoor', 'swing', 21.85, 50, 'r', 1.2, 2.3, { service: true }); h.item('desk', 20.2, 52.6, 1.4, 0.7, 0.75, 'out'); h.spot('lodge', 20.2, 53.3, 'out'); h.item('key_rack', 20.2, 53.6, 1.4, 0.1, 1.4, 'out', { solid: false, y: 1 }); h.floor(19, 46.4, 20, 47, 0);
  // stairs to the roof, east tower
  h.room('theatre.stairs', 'Roof stairs', 14.2, 13.7, 21.8, 29.8, 0, 14.6, { mat: 'concrete', wall: 'cream' }); h.floor(13.8, 15.2, 14.3, 16.2, 0); h.door('theatre.stairdoor', 'swing', 14, 15.7, 'l', 1); const f = 14.8 / 3; let lz = [16.4, 27];
  for (let k = 0; k < 3; k++) { const x0 = 15 + (k % 2) * 2.4, up = k % 2 === 0; h.floor(x0, lz[0], x0 + 2, lz[1], up ? k * f : (k + 1) * f, up ? (k + 1) * f : k * f, 'z', { stair: true }); if (k < 2) h.floor(15, up ? 27 : 14.2, 19.4, up ? 29.4 : 16.4, (k + 1) * f); else h.floor(15, 27, 19.4, 29.8, 14.8); for (const xx of [x0, x0 + 2]) h.rail(xx, lz[0], xx, lz[1], up ? k * f : (k + 1) * f, up ? (k + 1) * f : k * f, 0.9); }
  h.room('theatre.roof', 'Theatre roof', -21.8, 0.4, 13.8, 29.8, 14.8, 3, { mat: 'deck', wall: 'cream', open: true, place: 'theatre.roof' }); h.floor(13.8, 27, 15.1, 29.6, 14.8); for (const q of [[-21.8, 0.5, 13.8, 0.5], [-21.7, 0.5, -21.7, 29.8], [13.8, 0.5, 13.8, 27]]) h.rail(...q, 14.8, 14.8, 1.1); h.spot('roof', 0, 1.6, 'out', { id: 'theatre.roofview' }); h.spot('roof', -10, 1.6, 'out'); h.item('bench', -8, 6, 2, 0.5, 0.46, 'out'); h.spot('roof', -8, 6, 'out', { seat: 0.46 });
  for (let k = 0; k < 10; k++) { const c = [[-9, 3], [9, 3], [0, 4], [-10, 14.4], [10, 14.4], [-4.3, 14.5], [4.3, 14.5], [-10, 45.4], [2, 45.4], [15, 45.4]][k]; h.spot('clean', c[0], c[1], 'in', { y: 0 }); }
}

function station(b) { // platforms above Viaduct Street, stairs on both sides
  const h = house(b), P = b.deck - b.y; // b is centred on x, facade line at z = 111 (south edge of the square)
  const s0 = P / (13.6);
  h.room(b.id, b.name, -26, 0, 26, 0.01, 0, 3, { nofloor: true, open: true });
  for (const [k, zP, zS, yb] of [['n', [-5.3, -2], [0.6, 3.4], b.yN], ['s', [-15.9, -12.6], [-21.2, -18.4], b.yS]]) {
    const base = yb - b.y, side = k === 'n' ? 1 : -1; h.in(b.id, P);
    h.floor(-26, zP[0], 26, zP[1], P); const land = k === 'n' ? [-2, 3.4] : [-21.2, -15.9]; h.floor(20.6, land[0], 23.6, land[1], P); h.floor(6.6, zS[0], 20.6, zS[1], base, P, 'x', { stair: true });
    const outer = k === 'n' ? zP[1] : zP[0], inner = k === 'n' ? zP[0] : zP[1]; h.rail(-26, outer, 20.6, outer, P); h.rail(23.6, outer, 26, outer, P); h.rail(-26, zP[0], -26, zP[1], P); h.rail(26, zP[0], 26, zP[1], P); h.rail(23.6, land[0], 23.6, land[1], P); h.rail(20.6, k === 'n' ? -2 : -18.4, 20.6, k === 'n' ? 0.6 : -15.9, P); h.rail(20.6, k === 'n' ? 3.4 : -21.2, 23.6, k === 'n' ? 3.4 : -21.2, P);
    h.rail(6.6, zS[0], 20.6, zS[0], base, P); h.rail(6.6, zS[1], 20.6, zS[1], base, P);
    for (let i = 0; i < 12; i++) { const x = -20 + i * 3.4, z = inner + side * 1.5 * (k === 'n' ? 1 : 1); h.spot('platform', x, k === 'n' ? zP[0] + 1.1 : zP[1] - 1.1, k === 'n' ? 'out' : 'in', { id: `${b.id}.${k}${i}`, track: k }); }
    for (const x of [-14, -4, 4]) h.item('platform_bench', x, k === 'n' ? zP[1] - 0.5 : zP[0] + 0.5, 2.2, 0.6, 0.46, k === 'n' ? 'out' : 'in'); h.item('platform_roof', -3, (zP[0] + zP[1]) / 2, 36, 3.6, 3.2, k === 'n' ? 'out' : 'in', { solid: false }); h.item('station_clock', 12, (zP[0] + zP[1]) / 2, 0.6, 0.3, 3, 'r', { solid: false }); h.item('ticket_machine', 5, k === 'n' ? 2 : -19.8, 0.7, 0.6, 1.7, 'l', { y: base }); h.spot('gate', 5.6 + 0.4, k === 'n' ? 2 : -19.8, 'r', { id: `${b.id}.gate${k}`, y: base });
  }
  for (let x = -24; x <= 24; x += 8) for (const z of [-3.1, -14.9]) h.item('column', x, z, 0.4, 0.4, P - 0.3, 'out', { y: Math.min(b.yN, b.yS) - b.y - 0.5, iron: true, h: P + 0.2 });
}
export function buildInteriors(list) { const F = { apartment, grocery, depot, clothes, furniture, gym, cafe, theatre }; for (const b of list) if (F[b.id]) F[b.id](b); else if (b.kind === 'house') home(b, +b.id.slice(4) - 1); else if (b.kind === 'station') station(b); }
