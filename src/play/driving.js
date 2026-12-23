// Getting in, driving, getting out. The car's feel lives in carbody.js; here it meets the world.
import { clamp, damp } from './util.js';
import { createCarBody, CARS } from './carbody.js';
import { VS, V_, VF, VEH, PS, P_ } from '../sim/const.js';
import { createTrails } from './trails.js';
const KIND = ['car', 'van', 'cab', 'bus', 'truck', 'train'];
export function createDrive(G) {
  const { THREE } = G, trails = createTrails(G), near = [], P = G.player; let cur = null, busy = false, nearT = 0, bumpT = 0, hornT = 0; const stuck = { x: 0, z: 0, t: 0 };
  const row = id => { const a = G.sim?.vehicles; if (!a || id == null || id < 0 || id * VS >= a.length) return null; const o = id * VS; return { id, o, x: a[o], y: a[o + 1], z: a[o + 2], yaw: a[o + 3], pitch: a[o + 4], speed: a[o + 5], kind: KIND[a[o + V_.kind]], flags: a[o + V_.flags], colour: a[o + V_.colour], load: a[o + V_.load] }; };
  const mine = () => [G.sim?.info?.playerCar, G.sim?.player?.job?.van].filter(v => v != null && v >= 0);
  const L = r => (CARS[r.kind] || CARS.car).L, W = r => (CARS[r.kind] || CARS.car).W;
  const door = (r, side = -1, out = 0.55) => { const k = Math.cos(r.yaw), s = Math.sin(r.yaw), a = side * (W(r) / 2 + out), f = 0.35; return { x: r.x + k * a - s * f, y: r.y, z: r.z - s * a - k * f }; };
  function closest(max = 4.5) { let b = null, bd = max; for (const id of mine()) { const r = row(id); if (!r) continue; const d = Math.hypot(r.x - P.pos.x, r.z - P.pos.z); if (d < bd && Math.abs(r.y - P.pos.y) < 2) { bd = d; b = r; } } return b; }
  const wait = s => new Promise(r => setTimeout(r, s * 1000));
  async function enter(id) {
    if (busy || cur || P.state !== 'walk') return false; const r = row(id); if (!r) return false; busy = true; P.freeze(true); let res = null;
    try {
      const l = door(r, -1), rr = door(r, 1), d0 = Math.hypot(l.x - P.pos.x, l.z - P.pos.z), d1 = Math.hypot(rr.x - P.pos.x, rr.z - P.pos.z), sd = G.space.push(l.x, l.z, 0.3, r.y + 0.1, r.y + 1.6, 0.4)[4] ? 1 : -1, at = sd < 0 ? l : rr; void d1;
      const w = Promise.resolve(G.sim?.cmd?.('enterVeh', { veh: id, seat: 0 })).catch(() => null); if (d0 > 0.4) await Promise.race([P.go(at, { run: d0 > 5 }), wait(2.6)]); res = await w; if (res && res.ok === false) { G.ui?.toast?.(res.why || 'Not this one.'); return false; }
      const model = G.world?.makeVehicle?.(r.kind, { color: r.id === G.sim.info?.playerCar ? 0xd8452e : r.kind === 'van' ? 0xf0e2c0 : undefined }) || G.standin.vehicle(r.kind, r.colour), body = createCarBody(G.space, r.kind === 'van' ? 'van' : 'car', { blocked: G.map.blocked || G.map.isWater }); body.set(r.x, r.y, r.z, r.yaw); body.load = r.load || 0;
      cur = { id, kind: r.kind, model, body, get speed() { return body.speed; }, get pos() { return model.position; }, get yaw() { return body.yaw; }, get steer() { return body.steer; }, doorT: 1, doorSide: sd }; G.scene.add(model); pose(0.016);
      // door swings, you swing in
      P.state = 'act'; const a = P.avatar?.root, d = door(r, sd, 0.55), seat = seatWorld(sd); G.audio?.play?.('door.open', { pos: P.pos, vol: 0.6 }); await tween(0.42, k => { if (a) { const e = k * k * (3 - 2 * k); P.pos.set(d.x + (seat.x - d.x) * e, d.y + (seat.y - d.y) * e + Math.sin(k * Math.PI) * 0.12, d.z + (seat.z - d.z) * e); P.yaw = r.yaw + sd * -(1 - e) * 1.2; } });
      P.vehicle = cur; G.car = cur; P.state = 'drive'; G.cam.orbit.yaw = 0; G.cam.orbit.pitch = 0.2; G.cam.glide(0.9); G.audio?.play?.('door.close', { vol: 0.7 }); cur.body.bob.v = -0.5; cur.body.roll.v = 0.35 * sd; G.bus.emit('enterCar', { id, kind: r.kind }); return true;
    } catch (e) { console.error('enter', e); if (cur && P.state !== 'drive') drop(); P.state = P.vehicle ? 'drive' : 'walk'; return false; } finally { P.freeze(false); busy = false; }
  }
  const tween = (T, fn) => new Promise(r => { tweens.push({ t: 0, T, fn, r }); }), tweens = [];
  const seatV = new THREE.Vector3(); function seatWorld(sd = -1) { const u = cur.model.userData; seatV.copy(u.seat || { x: 0.38 * -1, y: 0.35, z: 0.1 }); if (!u.seat) seatV.x = -0.4; void sd; cur.model.updateMatrixWorld(); return (u.body || cur.model).localToWorld(seatV).clone(); }
  function drop() { cur?.model.removeFromParent(); cur = null; P.vehicle = null; G.car = null; }
  async function leave(now) {
    if (!cur || (busy && !now)) return false; if (now) { G.sim?.cmd?.('exitVeh', {}); drop(); P.state = 'walk'; G.bus.emit('leaveCar', {}); return true; }
    busy = true; P.freeze(true); const b = cur.body; let t = 0; while (Math.abs(b.speed) > 0.7 && t++ < 60) await wait(0.05);
    const r = { x: b.x, y: b.y, z: b.z, yaw: b.yaw, kind: cur.kind }; let to = null, sd = -1; for (const s of [-1, 1]) for (const o of [0.55, 0.9]) { if (to) break; const d = door(r, s, o), q = G.space.push(d.x, d.z, 0.3, b.y + 0.1, b.y + 1.6, 0.4); if (q[4]) continue; const g = G.space.under(d.x, d.z, b.y + 0.5, 0.6); if (Math.abs(g.y - b.y) > 1) continue; to = { ...d, y: g.y }; sd = s; }
    if (!to) { const s = Math.sin(b.yaw), k = Math.cos(b.yaw); to = { x: b.x + s * (b.K.L / 2 + 0.6), z: b.z + k * (b.K.L / 2 + 0.6), y: b.y }; }
    const from = P.avatar ? seatWorld() : b, id = cur.id; G.audio?.play?.('door.open', { vol: 0.6 }); cur.doorT = 1; cur.doorSide = sd; P.state = 'act'; const y0 = b.yaw; P.body.set(to.x, to.y, to.z, b.yaw + (sd < 0 ? Math.PI / 2 : -Math.PI / 2)); const e1 = P.pos.clone(); G.cam.yaw = b.yaw; G.cam.pitch = 0.24; G.cam.glide(0.8);
    await tween(0.4, k => { const e = k * k * (3 - 2 * k); P.pos.set(from.x + (e1.x - from.x) * e, from.y + (e1.y - from.y) * e + Math.sin(k * Math.PI) * 0.1, from.z + (e1.z - from.z) * e); P.yaw = y0 + sd * -e * 1.57; });
    G.audio?.play?.('door.close', { vol: 0.7 }); P.body.set(to.x, to.y, to.z); P.vehicle = null; P.state = 'walk'; const c = cur; Promise.resolve(G.sim?.cmd?.('exitVeh', { x: b.x, y: b.y, z: b.z, yaw: b.yaw })).catch(() => { }).then(() => setTimeout(() => { c.model.removeFromParent(); }, 180)); const pb = G.sim?.vehicles; if (pb && row(id)) { const o = id * VS; pb[o] = b.x; pb[o + 1] = b.y; pb[o + 2] = b.z; pb[o + 3] = b.yaw; pb[o + 5] = 0; } cur = null; G.car = null; G.bus.emit('leaveCar', { id }); P.freeze(false); busy = false; return true;
  }
  /** other bodies close to the car, for contacts */
  function gather() {
    near.length = 0; const b = cur.body, a = G.sim?.vehicles, q = G.sim?.people; if (a) for (let i = 0; i < (G.sim.nVehicles || 0); i++) { if (i === cur.id) continue; const o = i * VS, dx = a[o] - b.x, dz = a[o + 2] - b.z; if (dx * dx + dz * dz > 900) continue; const kd = KIND[a[o + V_.kind]], l = [4.3, 5.4, 4.5, 9, 7.6, 15][a[o + V_.kind]] || 4.3, r = kd === 'train' ? 1.5 : kd === 'bus' || kd === 'truck' ? 1.25 : 1; const y = a[o + 3], s = Math.sin(y), k = Math.cos(y), n = Math.max(2, Math.round(l / (r * 1.5))), v = a[o + 5]; for (let j = 0; j < n; j++) { const f = (l / 2 - r) * (1 - 2 * j / (n - 1)); near.push({ x: a[o] - s * f, y: a[o + 1], z: a[o + 2] - k * f, r, vx: -s * v, vz: -k * v, kind: 'car', id: i }); } }
    if (q) for (let i = 0; i < (G.sim.nPeople || 0); i++) { const o = i * PS; if (!q[o + P_.visible] || q[o + P_.veh] >= 0) continue; const dx = q[o] - b.x, dz = q[o + 2] - b.z; if (dx * dx + dz * dz < 200) near.push({ x: q[o], y: q[o + 1], z: q[o + 2], r: 0.3, soft: true, kind: 'person', id: i }); }
  }
  function pose(dt) {
    const b = cur.body, m = cur.model, u = m.userData; m.position.set(b.x, b.y, b.z); m.rotation.set(b.gPitch, b.yaw, b.gRoll, 'YXZ'); if (!u.body && !dt) return; const B = u.body; if (B) { if (u.by0 == null) u.by0 = B.position.y; B.rotation.set(b.pitch.x, 0, b.roll.x, 'YXZ'); B.position.y = u.by0 + clamp(b.bob.x, -0.09, 0.13); }
    if (u.wheels) for (let i = 0; i < u.wheels.length; i++) { const w = u.wheels[i]; if (!w) continue; if (w.userData.y0 == null) w.userData.y0 = w.position.y; w.rotation.order = 'YXZ'; w.rotation.x = -b.wheelRot; w.rotation.y = i < 2 ? -b.steer * 0.5 : 0; const f = i < 2 ? 1 : -1, s = i % 2 ? 1 : -1, plane = b.y + Math.tan(b.gPitch) * f * b.K.base / 2 + Math.tan(b.gRoll) * s * b.K.track / 2; w.position.y = w.userData.y0 + clamp(b.air ? -0.08 : b.wh[i] - plane, -0.12, 0.12); }
    cur.doorT = damp(cur.doorT, 0, busy ? 1.2 : 7, dt); const d = u.doors?.[cur.doorSide < 0 ? 'L' : 'R']; if (d) d.rotation.y = cur.doorSide * cur.doorT; u.brake?.(b.braking); u.set?.({ brake: b.braking, lights: G.clock.min < 420 || G.clock.min > 1080 });
  }
  const api = {
    get car() { return cur; }, get busy() { return busy; }, enter, leave, row, mine, trails, enterNearest() { const r = closest(6); if (r) return enter(r.id); G.ui?.toast?.('Your car is not here.'); }, horn() { if (!cur || hornT > 0) return; hornT = 0.35; G.audio?.play?.('horn', { vol: 0.7 }); cur.body.bob.v += 0.25; G.bus.emit('horn', { id: cur.id }); },
    /** where a sensible driver would steer now, along G.route to the goal: {steer, gas, done} */
    hint(at = G.goal?.at) {
      if (!cur || !at) return null; const b = cur.body, v = b.speed, D = Math.hypot(at.x - b.x, at.z - b.z), r = G.route || []; const L = [r[0], ...r.slice(1)].filter(Boolean); let bi = 0, bd = 1e9; for (let i = 1; i < L.length; i++) { const d = Math.hypot(L[i].x - b.x, L[i].z - b.z); if (d < bd) { bd = d; bi = i; } } const look = 4 + Math.abs(v) * 0.55; let i = bi, acc = 0; while (i < L.length - 1 && Math.hypot(L[i].x - b.x, L[i].z - b.z) < look && acc < 40) { acc += Math.hypot(L[i + 1].x - L[i].x, L[i + 1].z - L[i].z); i++; } const q = L[i] || at, w = a => Math.atan2(Math.sin(a), Math.cos(a)), e = w(Math.atan2(-(q.x - b.x), -(q.z - b.z)) - b.yaw), f = L[Math.min(L.length - 1, i + 3)] || q, bend = Math.abs(w(Math.atan2(-(f.x - q.x), -(f.z - q.z)) - b.yaw)), s = -Math.sin(b.yaw), c = -Math.cos(b.yaw); let vt = bend > 0.5 || Math.abs(e) > 0.5 ? 6.5 : 13; const last = L[L.length - 2] || at, end = Math.min(D, Math.hypot(last.x - b.x, last.z - b.z)); if (end < 22) vt = Math.min(vt, Math.max(2.5, end * 0.5)); for (const o of near) { if (o.soft && Math.hypot(o.x - b.x, o.z - b.z) > 9) continue; const dx = o.x - b.x, dz = o.z - b.z, al = dx * s + dz * c, la = Math.abs(dx * -c + dz * s); if (al > 0 && al < 5 + v * 1.1 && la < 1.7) vt = Math.min(vt, Math.max(0, al - 5) * 0.8); } const done = end < 9 && D < 32; return { steer: clamp(-e * 2.2, -1, 1), gas: done ? (v > 0.6 ? -1 : 0) : v < vt - 0.6 ? 0.8 : v > vt + 1.2 ? -1 : 0.1, done: done && Math.abs(v) < 1, v }; },
    /** back on the road if something odd happened */
    rescue() { const b = cur?.body, n = b && G.map.nearestLane?.(b.x, b.z), q = n && G.map.lanePoint(n.lane.id ?? n.lane, n.s); if (!q) return; G.ui?.toast?.('Back on the road.'); G.cam.glide(0.7); b.set(q.x, q.y, q.z, q.yaw); b.bob.v = -1; G.audio?.play?.('whoosh', { vol: 0.4 }); },
    update(dt, ctl) {
      hornT -= dt; for (let i = tweens.length - 1; i >= 0; i--) { const t = tweens[i]; t.t = Math.min(1, t.t + dt / t.T); t.fn(t.t); if (t.t >= 1) { tweens.splice(i, 1); t.r(); } } if (!cur) { trails.update(dt, null); return; }
      if (P.state === 'drive') {
        nearT -= dt; if (nearT <= 0) { nearT = 0.03; gather(); } const b = cur.body; b.step(dt, ctl, near); P.speed = b.speed; bumpT -= dt; if (Math.abs(ctl.throttle) > 0.4 && Math.hypot(b.x - stuck.x, b.z - stuck.z) < 1.1 && !P.frozen) { if ((stuck.t += dt) > 4.5) { stuck.t = 0; api.rescue(); } } else { stuck.t = Math.max(0, stuck.t - dt * 2); if (Math.hypot(b.x - stuck.x, b.z - stuck.z) >= 1.1) { stuck.x = b.x; stuck.z = b.z; stuck.t = 0; } }
        for (const h of b.hits) if (bumpT <= 0 || h.v > 6) { bumpT = 0.25; const s = clamp(h.v / 12); if (h.kind === 'person') { G.audio?.play?.('bump', { vol: 0.25 }); G.bus.emit('bump', { kind: 'person', id: h.what?.id, v: h.v }); continue; } G.cam.shake(0.18 + s * 0.6); G.audio?.play?.('bump', { vol: 0.25 + s * 0.7, rate: 1.15 - s * 0.3 }); try { if (h.v > 3) navigator.vibrate?.(12 + s * 40); } catch { } if (h.v > 2.5) trails.sparks(b.x - h.nx * 1.2, b.y + 0.5, b.z - h.nz * 1.2, s, h); G.bus.emit('bump', { kind: h.kind, id: h.what?.id, v: h.v }); }
        if (b.landed > 1.5) { G.cam.shake(clamp(b.landed / 12)); G.audio?.play?.('bump', { vol: clamp(b.landed / 8), rate: 0.7 }); }
        if (!isFinite(b.x + b.y + b.z)) { const g = P.pos; b.set(g.x, g.y, g.z, 0); }
        if (P.avatar) { const s = seatWorld(); P.avatar.root.position.copy(s); P.avatar.root.rotation.set(0, b.yaw, 0); } P.pos.set(b.x, b.y, b.z); P.yaw = b.yaw; P.vel.set(b.vx, 0, b.vz); P.body.b.x = b.x; P.body.b.y = b.y; P.body.b.z = b.z; P.body.b.room = null; if (P.room) { const f = P.room; P.room = null; G.bus.emit('room', { id: null, from: f }); }
        const sp = Math.abs(b.speed), rev = 0.75 + (sp < 1 ? 0.05 : (sp / b.K.vmax * 3.4) % 1 * 0.55 + sp / b.K.vmax * 0.7) + Math.max(0, b.throttle) * 0.18; cur.rev = damp(cur.rev || 0.8, rev, 9, dt); G.audio?.loop?.('playerEngine', 'engine', { vol: 0.22 + Math.max(0, b.throttle) * 0.16, rate: cur.rev }); G.audio?.loop?.('playerSkid', 'skid', b.skid > 0.15 ? { vol: b.skid * 0.3, rate: 0.9 + b.skid * 0.2 } : null); G.ui?.speedo?.(sp * 3.6);
      }
      pose(dt); trails.update(dt, cur.body);
    },
  };
  G.bus.on('leaveCar', () => { G.audio?.loop?.('playerEngine', 'engine', null); G.audio?.loop?.('playerSkid', 'skid', null); G.ui?.speedo?.(null); });
  G.interact.add({ id: 'car', r: 3.4, prio: -0.8, lift: 1.5, icon: 'car', label: () => closest()?.kind === 'van' ? 'Drive the van' : 'Drive', at: () => { const r = closest(); return r ? { x: r.x, y: r.y + 0.3, z: r.z } : null; }, when: () => P.state === 'walk' && !cur && !P.carry && !P.cart && !!closest(), run: () => { const r = closest(); return r && enter(r.id); } });
  void VF; void VEH; return api;
}
