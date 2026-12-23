// Lots and buildings: hand-placed places first, then rows of houses along every free street side.
import { X, Z, HALF, KERB, BLOCKS, BLOCK, CANAL, PEAK, lineEW, lineNS, patch, nsHeight, ewHeight, groundAt, EW, NS } from './terrain.js';

export function rng(seed) { let s = seed >>> 0 || 1; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
export const FACE = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] };
export const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
export const buildings = [];
export const reserved = [];
/** passages between two houses of a row into the yard behind: [block, side, where along the street, theme, name on the arch] */
export const ALLEYS = [['r3c3', 'W', 79.5, 'chess', 'LANTERN COURT'], ['r3c1', 'E', 82, 'washing', 'SOAP YARD'], ['r2c1', 'E', 3, 'garden', 'BEAN YARD'], ['r2c3', 'W', -3, 'workshop', 'CHISEL YARD'], ['r3c0', 'E', 80, 'children', 'MARBLE COURT']];
export const courts = [];

// local frame: lx to the right seen from the street, lz depth behind the facade
export function toWorld(b, lx, lz) { const n = FACE[b.face]; return [b.ox + n[1] * lx - n[0] * lz, b.oz - n[0] * lx - n[1] * lz]; }
export function rectWorld(b, x0, z0, x1, z1) { const a = toWorld(b, x0, z0), c = toWorld(b, x1, z1); return { x0: Math.min(a[0], c[0]), z0: Math.min(a[1], c[1]), x1: Math.max(a[0], c[0]), z1: Math.max(a[1], c[1]) }; }

function put(o) {
  Object.assign(o, rectWorld(o, -o.w / 2, 0, o.w / 2, o.d));
  o.x = (o.x0 + o.x1) / 2; o.z = (o.z0 + o.z1) / 2; o.rot = yawTo(...FACE[o.face]);
  o.floorH = o.floorH || 3.2; o.groundH = o.groundH || o.floorH;
  o.h = o.h || o.groundH + (o.floors - 1) * o.floorH;
  o.flats = o.flats || 0; o.jobs = o.jobs || 0; o.doors = []; o.index = buildings.length;
  buildings.push(o);
  return o;
}
const pave = (face, i, j, x, z) => (face === 'N' || face === 'S' ? lineEW(j, x) : lineNS(i, z)) + KERB;

export function planCity() {
  const T = (id, name, kind, ox, oz, face, w, d, y, floors, more) => { const b = put({ id, name, kind, ox, oz, face, w, d, y, floors, enter: true, style: kind, ...more }); reserved.push({ x0: b.x0 - 0.4, x1: b.x1 + 0.4, z0: b.z0 - 0.4, z1: b.z1 + 0.4 }); return b; };
  const res = (x0, z0, x1, z1) => reserved.push({ x0, z0, x1, z1 });
  T('apartment', 'The Meridian', 'tower', 4, -56, 'S', 24, 20, lineEW(2, 4) + KERB, 14, { groundH: 5.4, floorH: 3.3, flats: 40, address: '1 Meridian Street' });
  T('theatre', 'The Aurelia Theatre', 'theatre', -1, 22, 'S', 44, 54, 8.0, 1, { h: 15, jobs: 46, address: '12 Market Street' });
  T('grocery', "Halloran's Grocery", 'grocery', 99, 31, 'S', 28, 30, lineEW(3, 99) + KERB, 1, { h: 6, jobs: 9, address: '31 Market Street' });
  T('clothes', 'Thimble & Thread', 'clothes', 55.5, 31, 'S', 16, 16, lineEW(3, 55.5) + KERB, 3, { groundH: 4.2, flats: 4, jobs: 4, address: '21 Market Street' });
  T('cafe', 'Copper Kettle', 'cafe', -58, 31, 'S', 16, 14, lineEW(3, -58) + KERB, 4, { groundH: 4.2, flats: 6, jobs: 5, address: '9 Market Street' });
  T('gym', 'Ironworks Gym', 'gym', -88, 31, 'S', 22, 18, lineEW(3, -88) + KERB, 2, { groundH: 5, jobs: 3, address: '5 Market Street' });
  T('furniture', 'Nook & Cranny', 'furniture', 144.5, 31, 'S', 26, 22, lineEW(3, 144.5) + KERB, 2, { groundH: 5, jobs: 5, address: '41 Market Street' });
  T('depot', 'Pigeon Parcel', 'depot', 166, 78, 'S', 50, 28, 4.75, 1, { h: 8.5, jobs: 18, address: '2 Pigeon Street' });
  const q = CANAL.quay + 0.05;
  T('home1', 'Castellan House', 'house', -108, 143.5, 'S', 9, 11, q, 2, { floorH: 3, flats: 1, address: '3 Quayside' });
  T('home2', 'Bielak House', 'house', -98, 143.5, 'S', 9, 11, q, 2, { floorH: 3, flats: 1, address: '5 Quayside' });
  T('home3', 'Abara House', 'house', -66, -54, 'S', 10, 11, lineEW(2, -66) + KERB, 2, { floorH: 3, flats: 1, address: '14 Meridian Street' });
  const L = (id, name, kind, x, z, w, d, h, y, more) => { const b = put({ id, name, kind, ox: x, oz: z + d / 2, face: 'S', w, d, y, floors: 1, h, enter: false, style: id, ...more }); res(b.x0 - 0.5, b.z0 - 0.5, b.x1 + 0.5, b.z1 + 0.5); return b; };
  L('clocktower', 'Clock Tower', 'landmark', 53, -61, 9, 9, 46, lineEW(2, 53) + KERB, { jobs: 2 });
  L('observatory', 'Old Observatory', 'landmark', -158, -170, 13, 13, 9, 0, { jobs: 2 });
  L('greenhouse', 'Palm House', 'landmark', -1, 181, 26, 12, 7, 0, { jobs: 2 });
  L('boathouse', 'Boathouse', 'landmark', -86, 180, 18, 9, 6, 0, { jobs: 2 });
  L('markethall', 'Fish & Flower Hall', 'shop', 80, 182, 34, 14, 7, 0, { jobs: 8 });

  for (const [id, name, x] of [['st.square', 'Lantern Square Station', -1], ['st.east', 'Pigeon Street Station', 160]]) {
    const b = put({ id, name, kind: 'station', style: 'station', ox: x, oz: 111, face: 'S', w: 52, d: 0.01, y: lineEW(4, x) + KERB, floors: 1, h: 9, enter: true, open: true, jobs: 1, address: 'Viaduct Street', deck: 12 });
    b.stationZ = 120;
  }
  // open ground
  const z = (b, o) => BLOCK(b).zones.push(o);
  for (const id of ['r0c0', 'r3c2', 'r4c0', 'r4c1', 'r4c2', 'r4c3', 'r4c4']) BLOCK(id).park = true;
  // Terrace Gardens
  res(-114, -98, -72, -54); BLOCK('r1c1').park = true;
  z('r1c1', { x0: -113, x1: -72, z0: -98, z1: -86, y: 25.2, surf: 'grass' });
  z('r1c1', { x0: -113, x1: -72, z0: -86, z1: -72, y: 22, surf: 'grass' });
  z('r1c1', { x0: -95, x1: -90, z0: -86, z1: -80, y: 25.2, y1: 22, axis: 'z', surf: 'stairs' });
  z('r1c1', { x0: -95, x1: -90, z0: -72, z1: -66, y: 22, y1: patch(BLOCK('r1c1'), -92.5, -66), axis: 'z', surf: 'stairs' });
  z('r1c1', { x0: -84, x1: -79, z0: -98, z1: -92, y: patch(BLOCK('r1c1'), -81.5, -98), y1: 25.2, axis: 'z', surf: 'stairs' });
  // theatre forecourt, garden and scene dock lane
  res(-31, -36, 29, 31);
  z('r2c2', { x0: -31, x1: 29, z0: 22, z1: 31, surf: 'path' });
  z('r2c2', { x0: -13, x1: 11, z0: 21.9, z1: 24.4, y: 8, surf: 'path' });
  z('r2c2', { x0: -13, x1: 11, z0: 24.4, z1: 28, y: 8, y1: patch(BLOCK('r2c2'), -1, 28), axis: 'z', surf: 'stairs' });
  z('r2c2', { x0: 21, x1: 29, z0: -24, z1: -8, y: 8, surf: 'yard' });
  // Lantern Square
  res(-31, 49, 29, 111);
  z('r3c2', { x0: -31, x1: 29, z0: 49, z1: 53, surf: 'path' }); z('r3c2', { x0: -5, x1: 3, z0: 49, z1: 111, surf: 'path' });
  z('r3c2', { x0: -31, x1: 29, z0: 77, z1: 84, surf: 'path' }); z('r3c2', { x0: -31, x1: 29, z0: 104, z1: 111, surf: 'path' });
  z('r3c2', { x0: -13, x1: 11, z0: 57, z1: 71, surf: 'path' });
  // depot yard
  res(131, 49, 196, 111);
  z('r3c4', { x0: 131, x1: 196, z0: 49, z1: 111, y: 4.7, surf: 'yard' });
  // canal
  for (let c = 0; c < 5; c++) {
    const b = BLOCK('r4c' + c), id = b.id, C = CANAL, yn = groundAt(b.x0 - 0.1, 147.5), ye = groundAt(b.x1 + 0.1, 147.5), ys = groundAt(b.x0 - 0.1, 168), yf = groundAt(b.x1 + 0.1, 168);
    res(b.x0, 143.4, b.x1, 200); // the south bank stays low and green
    z(id, { x0: b.x0, x1: b.x1, z0: 142.7, z1: C.z0, y: C.quay, surf: 'path' });
    z(id, { x0: b.x0, x1: b.x1, z0: C.z0, z1: C.z1, y: C.y - 1.2, surf: 'water' });
    z(id, { x0: b.x0, x1: b.x1, z0: C.z1, z1: C.s1 + 0.5, y: C.quay, surf: 'path' });
    z(id, { x0: b.x0, x1: b.x0 + 7, z0: 144, z1: 147, y: yn, y1: C.quay, axis: 'x', surf: 'stairs' });
    z(id, { x0: b.x1 - 7, x1: b.x1, z0: 144, z1: 147, y: C.quay, y1: ye, axis: 'x', surf: 'stairs' });
    z(id, { x0: b.x0, x1: b.x0 + 7, z0: 167.5, z1: 170.5, y: ys, y1: C.quay, axis: 'x', surf: 'stairs' });
    z(id, { x0: b.x1 - 7, x1: b.x1, z0: 167.5, z1: 170.5, y: C.quay, y1: yf, axis: 'x', surf: 'stairs' });
    z(id, { x0: (b.x0 + b.x1) / 2 - 3, x1: (b.x0 + b.x1) / 2 + 3, z0: 171, z1: 176, y: C.quay, y1: patch(b, (b.x0 + b.x1) / 2, 176), axis: 'z', surf: 'stairs' });
  }
  res(-31, 129, 29, 144); // Canal Steps below the station
  z('r4c2', { x0: -31, x1: 29, z0: 129, z1: 135, surf: 'path' });
  z('r4c2', { x0: -22, x1: 20, z0: 135, z1: 143.4, y: patch(BLOCK('r4c2'), -1, 135), y1: CANAL.quay, axis: 'z', surf: 'stairs' });
  res(131, 129, 171, 144); z('r4c4', { x0: 131, x1: 171, z0: 129, z1: 143.4, surf: 'path' });
  for (const id of ['observatory', 'greenhouse', 'boathouse', 'markethall']) { const b = buildings.find(q => q.id === id); b.y = groundAt(b.x, b.z1 + 0.3) + 0.1; BLOCKS.find(k => b.x > k.x0 && b.x < k.x1 && b.z > k.z0 && b.z < k.z1).zones.push({ x0: b.x0 - 2, x1: b.x1 + 2, z0: b.z0 - 2, z1: b.z1 + 3, y: b.y - 0.1, surf: 'path' }); }

  for (const b of buildings) if (b.kind === 'station') { b.yN = groundAt(b.ox + 6, 109); b.yS = groundAt(b.ox + 6, 130.8); }

  // rows of ordinary houses. [kind, minFloors, maxFloors, minWidth, maxWidth]
  const R = ['rowhouse', 3, 3, 7, 9], F = ['flats', 4, 6, 12, 17], F2 = ['flats', 6, 9, 14, 20], S = ['flats', 3, 4, 10, 15], O = ['office', 8, 15, 18, 26], Q = ['rowhouse', 3, 4, 7, 9], W = ['warehouse', 3, 4, 12, 18];
  const rows = {
    r0c2: { N: F2, S: F, E: F2, W: F }, r0c3: { N: O, S: F2, E: O, W: F2 }, r0c4: { N: F2, S: O, E: F2, W: O },
    r1c0: { N: R, S: R, E: R, W: F }, r1c1: { N: S, S: R, E: S }, r1c2: { N: F2, S: F, E: F, W: S }, r1c3: { N: O, S: F, E: O, W: F }, r1c4: { N: F2, S: O, E: F, W: O },
    r2c0: { N: R, S: F, E: S, W: R }, r2c1: { N: F, S: S, E: S, W: R }, r2c3: { N: F2, S: S, E: S, W: F }, r2c4: { N: O, S: F, E: F, W: F },
    r3c0: { N: S, S: S, E: R, W: R }, r3c1: { N: S, S: S, E: S, W: R }, r3c3: { N: S, S: S, E: S, W: S },
    r4c0: { N: Q }, r4c1: { N: Q }, r4c3: { N: Q }, r4c4: { N: W },
  };
  const sizeOf = (k) => k === 'rowhouse' ? 11 : k === 'office' ? 20 : k === 'warehouse' ? 13 : 16;
  for (const b of BLOCKS) {
    const rr = rows[b.id]; if (!rr) continue;
    const r = rng(b.r * 97 + b.c * 31 + 7); let n = 0;
    for (const face of ['S', 'N', 'E', 'W']) {
      const cfg = rr[face]; if (!cfg) continue;
      const [kind, f0, f1, w0, w1] = cfg, quay = b.r === 4, d = Math.min(quay ? 12 : 99, sizeOf(kind));
      const ns = face === 'N' || face === 'S';
      const lo = ns ? b.x0 : b.z0, hi = ns ? b.x1 : b.z1;
      const across = quay ? [130.5, 142.8] : face === 'S' ? [b.z1 - d, b.z1] : face === 'N' ? [b.z0, b.z0 + d] : face === 'E' ? [b.x1 - d, b.x1] : [b.x0, b.x0 + d];
      // free intervals
      let free = [[lo + 0.2, hi - 0.2]];
      for (const q of reserved) {
        const a = ns ? [q.x0, q.x1] : [q.z0, q.z1], c = ns ? [q.z0, q.z1] : [q.x0, q.x1];
        if (c[1] <= across[0] + 0.05 || c[0] >= across[1] - 0.05) continue;
        free = free.flatMap(([s, e]) => a[1] <= s || a[0] >= e ? [[s, e]] : [[s, a[0]], [a[1], e]].filter(k => k[1] - k[0] > 0));
      }
      for (const [s, e] of free) {
        const len = e - s; if (len < 6.5) continue;
        let cnt = Math.max(1, Math.round(len / ((w0 + w1) / 2)));
        const ws = Array.from({ length: cnt }, () => 1 + (r() - 0.5) * 0.35), sum = ws.reduce((a, c) => a + c, 0);
        let p = s;
        for (let k = 0; k < cnt; k++) {
          const w = len * ws[k] / sum, m = p + w / 2; p += w;
          const f = quay ? 'S' : face;
          const ox = ns ? m : face === 'E' ? b.x1 : b.x0, oz = quay ? 142.8 : ns ? (face === 'S' ? b.z1 : b.z0) : m;
          const floors = f0 + Math.floor(r() * (f1 - f0 + 0.999));
          const shop = !quay && kind !== 'rowhouse' && r() < (b.r >= 2 ? 0.85 : 0.45);
          let y = quay ? CANAL.quay + 0.05 : pave(face, face === 'E' ? b.i1 : b.i0, face === 'S' ? b.r + 1 : b.r, ox, oz);
          const o = put({ id: `b.${b.id}.${n++}`, block: b.id, kind, style: kind, face: f, ox, oz, w: w - (kind === 'office' ? 1 : 0.02), d, y, floors, floorH: kind === 'office' ? 3.6 : 3.1, groundH: shop || kind === 'office' ? 4.2 : 3.4, enter: false, seed: Math.floor(r() * 1e9), shop: shop ? 1 + Math.floor(r() * 10) : 0 });
          o.flats = kind === 'office' || kind === 'warehouse' ? 0 : kind === 'rowhouse' ? 1 : Math.round((floors - (shop ? 1 : 0)) * w / 9);
          o.jobs = kind === 'office' ? floors * 4 : kind === 'warehouse' ? 6 : shop ? 2 : 0;
          reserved.push({ x0: o.x0, x1: o.x1, z0: o.z0, z1: o.z1 });
          const num = Math.round(Math.abs(m + 214) / 4) * 2 + (face === 'S' || face === 'E' ? 1 : 0);
          o.address = num + ' ' + (quay ? 'Quayside' : ns ? EW[face === 'S' ? b.r + 1 : b.r] : NS[face === 'E' ? b.i1 : b.i0]);
          const SHOPS = ['', 'Bakery', 'Books', 'Flowers', 'Barber', 'Records', 'Pharmacy', 'Noodles', 'Bicycles', 'Clocks', 'Tea House'];
          o.name = shop ? `${o.address}, ${SHOPS[o.shop]}` : o.address; o.shopName = SHOPS[o.shop] || null;
        }
      }
    }
  }
  // passages: two neighbours give up two metres each, so that no id and no order changes
  for (const [id, face, m, kind, name] of ALLEYS) {
    const k = BLOCK(id), row = buildings.filter(b => b.block === id && b.face === face), ns = face === 'N' || face === 'S', s0 = ns ? 'x0' : 'z0', s1 = ns ? 'x1' : 'z1'; let a = null, c = null, bd = 9;
    for (const p of row) for (const q of row) if (p !== q && Math.abs(p[s1] - q[s0]) < 0.6 && Math.abs(p[s1] - m) < bd) { bd = Math.abs(p[s1] - m); a = p; c = q; } if (!a) continue;
    const e = (a[s1] + c[s0]) / 2; a[s1] = e - 1.9; c[s0] = e + 1.9; for (const b of [a, c]) { b.w = b[s1] - b[s0]; b[ns ? 'ox' : 'oz'] = (b[s0] + b[s1]) / 2; b.x = (b.x0 + b.x1) / 2; b.z = (b.z0 + b.z1) / 2; b.y = pave(face, face === 'E' ? k.i1 : k.i0, face === 'S' ? k.r + 1 : k.r, b.ox, b.oz); }
    const n = FACE[face], x = ns ? e : face === 'E' ? k.x1 : k.x0, z = ns ? (face === 'S' ? k.z1 : k.z0) : e, mx = (k.x0 + k.x1) / 2, mz = ns ? (k.z0 + k.z1) / 2 : e, depth = a.d + 2;
    k.zones.push(ns ? { x0: e - 1.9, x1: e + 1.9, z0: Math.min(z, z - n[1] * depth), z1: Math.max(z, z - n[1] * depth), surf: 'path' } : { x0: Math.min(x, x - n[0] * depth), x1: Math.max(x, x - n[0] * depth), z0: e - 1.9, z1: e + 1.9, surf: 'path' }, { x0: mx - 7, x1: mx + 7, z0: mz - 5, z1: mz + 5, surf: 'path' });
    courts.push({ id: 'court.' + kind, block: id, kind, name, x: mx, z: mz, alley: [x, z, -n[0], -n[1]] });
  }
  // ground under enterable houses stays below their floors
  for (const b of buildings) { const k = BLOCKS.find(k => b.x > k.x0 && b.x < k.x1 && b.z > k.z0 && b.z < k.z1); if (b.enter && k && !b.open) k.zones.push({ x0: b.x0 + 0.1, x1: b.x1 - 0.1, z0: b.z0 + 0.1, z1: b.z1 - 0.1, y: b.y - (b.id === 'theatre' ? 4 : 0.3), surf: 'floor' }); }
}
