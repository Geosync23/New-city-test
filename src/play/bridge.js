// Wires the simulation to the renderer: vehicles, trains, doors, lifts, goods, parcels, stage, lit windows.
import { VS, V_, VF, KS, K_ } from '../sim/const.js';
import { clamp, damp } from './util.js';
const KIND = ['car', 'van', 'cab', 'bus', 'truck', 'train'];
export function createBridge(G) {
  const S = () => G.sim, doors = G.map.doors || [], open = new Float32Array(doors.length), last = new Float32Array(doors.length).fill(-1), grid = new Map(), C = 6, k = (x, z) => Math.floor(x / C) * 4096 + Math.floor(z / C), cars = new Map(), pp = new Map(), stock = new Map(); let t = 0, tick = 0;
  doors.forEach((d, i) => { const q = k(d.x, d.z); if (!grid.has(q)) grid.set(q, []); grid.get(q).push(i); }); const want = new Float32Array(doors.length), active = new Set(), lifts = G.map.lifts || [], liftDoor = new Map(); lifts.forEach((l, i) => l.stops.forEach(s => liftDoor.set(s.door, [i, s.y])));
  const near = (x, y, z, r) => { for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) for (const n of grid.get(k(x + i * C, z + j * C)) || []) { const d = doors[n]; if (liftDoor.has(d.id) || Math.abs(d.y - y) > 1.6) continue; const e = Math.hypot(d.x - x, d.z - z); if (e < r + d.w * 0.35) { want[n] = 1; active.add(n); } } };
  const b = { hideVehicle: -1,
    open, isOpen: id => open[doors.findIndex(d => d.id === id)] || 0,
    update(dt) {
      const W = G.world, s = S(), f = G.cam.focus; if (!s || !W) return; t += dt; tick++;
      if (W.vehicles?.set && s.vehicles) for (let i = 0; i < (s.nVehicles || 0); i++) {
        const o = i * VS, a = s.vehicles, kd = KIND[a[o + V_.kind]], fl = a[o + V_.flags]; if (kd === 'train') continue; const hide = i === b.hideVehicle || i === G.car?.id || fl & VF.PLAYER && G.player.vehicle; if (hide) { if (cars.has(i)) { W.vehicles.remove(i); cars.delete(i); } continue; }
        let c = cars.get(i); if (!c) { c = { kind: kd, color: a[o + V_.colour], doors: {}, roll: 0, ly: a[o + 3] }; cars.set(i, c); } const far = (a[o] - f.x) ** 2 + (a[o + 2] - f.z) ** 2 > 22500; if (far && (tick + i) % 3) continue;
        c.x = a[o]; c.y = a[o + 1]; c.z = a[o + 2]; const yr = Math.atan2(Math.sin(a[o + 3] - c.ly), Math.cos(a[o + 3] - c.ly)) / Math.max(dt, 1e-3); c.ly = a[o + 3]; c.roll = damp(c.roll, clamp(-yr * a[o + V_.speed] * 0.008, -0.06, 0.06), 6, dt); c.yaw = a[o + 3]; c.pitch = a[o + 4]; c.speed = a[o + 5]; c.steer = a[o + 6]; c.brake = !!(fl & VF.BRAKE); c.lights = !!(fl & VF.LIGHTS); c.ind = fl & VF.LEFT ? -1 : fl & VF.RIGHT ? 1 : 0; const op = fl & VF.DOORS ? 1 : 0; c.doors.side = c.doors.back = damp(c.doors.side || 0, op, 6, dt); W.vehicles.set(i, c);
      }
      if (W.trains?.set && s.vehicles) { let n = 0, sum = 0, id = -1, z = 0, dr = 0; const flush = () => { if (n) { const tr = G.map.rail?.tracks?.find(q => Math.abs(q.z - z) < 1.5); W.trains.set(id, { track: tr?.id || 'n', x: sum / n, doors: dr, side: 0 }); } n = sum = 0; }; for (let i = 0; i < (s.nVehicles || 0); i++) { const o = i * VS, a = s.vehicles; if (KIND[a[o + V_.kind]] !== 'train') { flush(); continue; } if (n && (Math.abs(a[o + 2] - z) > 1 || n >= (G.map.rail?.cars || 3))) flush(); if (!n) { id = i; z = a[o + 2]; dr = a[o + V_.flags] & VF.DOORS ? 1 : 0; } sum += a[o]; n++; } flush(); }
      // doors open for whoever comes near
      if (tick % 3 === 0) { want.fill(0); const P = G.player; if (P.state !== 'drive') near(P.pos.x, P.pos.y, P.pos.z, 1.7); const D = s.doors; if (D) for (let n = 0; n < doors.length; n++) if (D[n] > 0.25 && !liftDoor.has(doors[n].id)) { want[n] = 1; active.add(n); } }
      for (const n of active) { const d = doors[n], w = want[n]; open[n] = damp(open[n], w, w ? 9 : 4, dt); if (Math.abs(open[n] - last[n]) > 0.004) { if (last[n] < 0.02 && open[n] > 0.02 && Math.hypot(d.x - f.x, d.z - f.z) < 14 && Math.abs(d.y - f.y) < 4) G.audio?.play?.('door.open', { pos: d, vol: 0.25 }); last[n] = open[n]; W.doors?.set?.(d.id, open[n]); } else if (!w && open[n] < 0.01) { open[n] = 0; last[n] = 0; W.doors?.set?.(d.id, 0); active.delete(n); } }
      if (s.lifts) lifts.forEach((l, i) => { const q = s.lifts[i]; if (!q) return; W.lifts?.set?.(l.id, q.y, q.door); for (const st of l.stops) { const v = Math.abs(q.y - st.y) < 0.12 ? q.door : 0; if (st._v !== v) { st._v = v; W.doors?.set?.(st.door, v); const n = doors.findIndex(d => d.id === st.door); if (n >= 0) open[n] = v; } } });
      if (W.props?.set && s.parcels) for (let i = 0; i < (s.nParcels || 0); i++) { const o = i * KS, a = s.parcels, id = a[o + K_.id], far = (a[o] - f.x) ** 2 + (a[o + 2] - f.z) ** 2 > 6400, key = 'p' + i; if (id < 0 || far || b.hideParcels?.has(id)) { if (pp.has(i)) { W.props.remove(key); pp.delete(i); } continue; } let c = pp.get(i); if (!c || c.size !== a[o + K_.size]) { c = { kind: 'parcel' + (a[o + K_.size] | 0), size: a[o + K_.size], fragile: !!a[o + K_.fragile] }; pp.set(i, c); } if (c.x === a[o] && c.z === a[o + 2] && c.y === a[o + 1]) continue; c.x = a[o]; c.y = a[o + 1]; c.z = a[o + 2]; c.yaw = a[o + 3]; W.props.set(key, c); }
      if (t > 0.3) { t = 0; if (W.stock?.set && s.stock) for (const id in s.stock) { const n = s.stock[id]?.n; if (n !== undefined && stock.get(id) !== n) { stock.set(id, n); W.stock.set(id, n); } } if (W.lit && s.lit) (G.map.buildings || []).forEach((q, i) => { const v = s.lit[i]; if (v !== undefined && Math.abs((q._lit ?? -1) - v) > 0.02) { q._lit = v; W.lit(q.id, v); } }); }
      const T = s.theatre; if (W.stage?.set && T) { const sp = T.spot; W.stage.set({ curtain: T.curtain, house: T.house, fly: (T.flies ? Array.from(T.flies) : []).slice(0, 6), trap: Array.isArray(T.trap) ? T.trap : [T.trap || 0, T.trap || 0], scene: T.scene, wash: T.wash, lights: T.lights, spots: sp ? [{ x: sp.x, z: sp.z, on: T.phase === 'show' }] : [] }); }
    },
  };
  return b;
}
