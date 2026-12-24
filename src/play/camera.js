// Cameras: isometric, third person with spring arm, chase, ride-along, framed shots. Everything glides into everything else.
import { clamp, damp, dampAngle, lerp, spring, wrap } from './util.js';
export function createCam(G) {
  const { THREE, camera } = G, V = THREE.Vector3, focus = new V(), eye = new V(), look = new V(), tmp = new V(), Y = { x: 0, v: 0 };
  const c = {
    mode: 'third', free: 0, yaw: 0, pitch: 0.24, dist: 4.3, isoYaw: Math.PI / 4, isoPitch: 0.78, isoDist: 27, focus, inside: null, lookT: 9, shakeA: 0, view: null, shots: [], orbit: { yaw: 0, pitch: 0.25, t: 9 }, fov: 50, blendT: 1, arm: 4.3, cut: null, bank: 0,
    setMode(m) { if (m === c.mode) return; if (m === 'third') { c.yaw = G.player.yaw; c.pitch = 0.26; } c.mode = m; c.glide(0.85); G.bus.emit('mode', { mode: m }); G.save?.set('cam', m); },
    toggle() { c.setMode(c.mode === 'iso' ? 'third' : 'iso'); },
    /** start a smooth transition from whatever is on screen now */
    glide(T = 0.7) { from.eye.copy(camera.position); from.q.copy(camera.quaternion); from.fov = camera.fov; c.blendT = 0; from.T = T; },
    snap() { c.blendT = 1; first = true; },
    shot(s) { c.glide(s.ease ?? 0.8); const e = { ...s }; c.shots.push(e); return () => { const i = c.shots.indexOf(e); if (i < 0) return; c.shots.splice(i, 1); c.glide(s.easeOut ?? 0.7); }; },
    /** max: seconds of wall clock after which the view ends by itself; alive(): ends as soon as it says no */
    setView(fn, T = 0.8, { max = 0, alive = null } = {}) { c.view = fn; c.viewEnd = max ? performance.now() + max * 1000 : 0; c.viewAlive = alive; viewO.k = null; c.glide(T); return () => { if (c.view === fn) { c.view = null; c.glide(0.7); } }; },
    talk(a, b) { // over-the-shoulder two-shot; picks the side with free sight
      const p = a.pos || a, q = b.pos || b, dx = q.x - p.x, dz = q.z - p.z, l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l; let best = null;
      for (const s of [1, -1]) for (const w of [2.5, 1.9, 1.3]) { const mx = p.x - dx / l * 0.85 + nx * s * w * 0.62, mz = p.z - dz / l * 0.85 + nz * s * w * 0.62, r = G.space ? G.space.ray(q.x, q.y + 1.5, q.z, mx, p.y + 1.75, mz, 0.12) : 1; const rl = G.map?.rail, track = rl && Math.abs(p.y - rl.y - 1) < 2 && rl.tracks.some(t => Math.abs(t.z - mz) < 1.9), v = r + w * 0.05 - (track ? 0.9 : 0); /* trains come through there */ if (!best || v > best.v) best = { v, pos: [mx, p.y + 1.72, mz] }; }
      return c.shot({ pos: best.pos, look: [lerp(p.x, q.x, 0.78), (p.y + q.y) / 2 + 1.3, lerp(p.z, q.z, 0.78)], fov: 38, talk: true });
    },
    shake(a) { c.shakeA = Math.min(1, c.shakeA + a); },
    drag(dx, dy, k = 1) { const s = 0.0052 * k; if (G.player.state === 'drive' || G.player.state === 'ride') { c.orbit.yaw = wrap(c.orbit.yaw - dx * s); c.orbit.pitch = clamp(c.orbit.pitch + dy * s * 0.7, -0.15, 1.1); c.orbit.t = 0; } else if (c.mode === 'third') { c.yaw = wrap(c.yaw - dx * s); c.pitch = clamp(c.pitch + dy * s * 0.8, -0.45, 1.2); c.lookT = 0; } else { c.isoYaw = wrap(c.isoYaw - dx * s); } },
    zoom(d) { if (c.mode === 'iso' && G.player.state !== 'drive') c.isoDist = clamp(c.isoDist * Math.exp(d), 11, 75); else c.dist = clamp(c.dist * Math.exp(d), 1.6, 8); },
    /** forward direction on the ground, for camera-relative steering */
    get moveYaw() { return c.mode === 'iso' && !c.shots.length ? c.isoYaw : c.shots.length || c.view ? Math.atan2(-(look.x - eye.x), -(look.z - eye.z)) : c.yaw; },
    update,
  };
  const from = { eye: new V(), q: new THREE.Quaternion(), fov: 50, T: 0.7 }, q1 = new THREE.Quaternion(), M = new THREE.Matrix4(), up = new V(0, 1, 0); const viewO = { eye, look, fov: 50, focus, k: null }; const clr = { a: null, b: null, r: 0.55 }; let side = 0, dk = null; let first = true, chaseYaw = 0, t = 0;
  const vfov = h => { const a = camera.aspect; return a >= 1 ? h : clamp(2 * Math.atan(Math.tan(h * Math.PI / 360) * Math.min(1.75, 0.95 / a)) * 180 / Math.PI, h, 74); };
  /** share of the way from a to b that is free. Windows are open for people's eyes, not for the camera: indoors it stays in the house */
  let house = null, hx = 1e9, hz = 0; function sight(ax, ay, az, bx, by, bz, pad = 0.16) {
    let r = G.space ? G.space.ray(ax, ay, az, bx, by, bz, pad) : 1; if (c.inside != null && G.map?.buildingAt) { if (Math.abs(ax - hx) + Math.abs(az - hz) > 0.3) { hx = ax; hz = az; house = G.map.buildingAt(ax, az); } const h = house; if (h && !h.open) { const X0 = h.x0 + 0.42, X1 = h.x1 - 0.42, Z0 = h.z0 + 0.42, Z1 = h.z1 - 0.42, dx = bx - ax, dz = bz - az; if (ax > X0 && ax < X1 && az > Z0 && az < Z1) { if (bx > X1) r = Math.min(r, (X1 - ax) / dx); if (bx < X0) r = Math.min(r, (X0 - ax) / dx); if (bz > Z1) r = Math.min(r, (Z1 - az) / dz); if (bz < Z0) r = Math.min(r, (Z0 - az) / dz); } } } return r;
  }
  const clip = (px, py, pz) => sight(focus.x, focus.y, focus.z, px, py, pz);
  function update(dt) {
    t += dt; const p = G.player, car = p.vehicle; let fov = 50, rawF = false; c.through = 0; c.bank = damp(c.bank, 0, 5, dt); c.cut = null;
    const drive = (p.state === 'drive' || p.state === 'act') && !!car, ride = p.state === 'ride'; c.inside = p.room ?? null; c.lookT += dt; c.orbit.t += dt;
    if (first) { focus.set(p.pos.x, p.pos.y + 1.4, p.pos.z); Y.x = p.pos.y; Y.v = 0; }
    if (c.view && ((c.viewEnd && performance.now() > c.viewEnd && !G.manual) || (c.viewAlive && !c.viewAlive()))) { c.view = null; c.viewAlive = null; c.glide(0.7); }
    const shot = c.shots[c.shots.length - 1];
    if (drive) {
      const b = car.body, sp = Math.abs(b.speed), vy = sp > 2 ? Math.atan2(-b.vx, -b.vz) : b.yaw, back = b.speed < -1.5, aim = back ? b.yaw : b.yaw + clamp(wrap(vy - b.yaw), -0.9, 0.9) * 0.66 + clamp(b.yawRate * 0.17, -0.2, 0.2) * clamp(sp / 9);
      if (c.orbit.t > 1.1) { c.orbit.yaw = dampAngle(c.orbit.yaw, 0, 3.2, dt); c.orbit.pitch = damp(c.orbit.pitch, 0.2, 3.2, dt); } if (first) chaseYaw = b.yaw; chaseYaw = dampAngle(chaseYaw, aim, lerp(3.4, 6.2, clamp(sp / 14)), dt);
      const port = camera.aspect < 1, long = b.K.L, D = (port ? 6.4 : 5.6) + long * 0.32 + sp * 0.05 + b.pull.x * 1.5, a = chaseYaw + c.orbit.yaw, pi = c.orbit.pitch + 0.07 - b.gPitch * 0.35, H = b.K.h + 0.25; spring(Y, b.y, 15, 0.85, dt);
      const lead = clamp(sp * 0.10, 0, 1.8); side = damp(side, clamp(b.yawRate * sp * 0.05, -0.9, 0.9), 4, dt); const sx = -Math.cos(b.yaw) * side, sz = Math.sin(b.yaw) * side; focus.set(b.x - Math.sin(b.yaw) * lead + sx, Y.x + H + b.bob.x * 0.35, b.z - Math.cos(b.yaw) * lead + sz); eye.set(focus.x + Math.sin(a) * Math.cos(pi) * D, focus.y + Math.sin(pi) * D + 0.55, focus.z + Math.cos(a) * Math.cos(pi) * D);
      const g = G.space?.under(eye.x, eye.z, eye.y + 3, 3).y ?? -99; if (eye.y < g + 0.9) eye.y = g + 0.9; const k = Math.max(0.22, clip(eye.x, eye.y, eye.z) * 0.98); if (first || dk == null) dk = k; if (k < dk - 0.01) c.through = 1; dk = k < dk ? Math.max(k, dk - clamp((dk - k) * 5, 0.25, 1.8) * dt) : damp(dk, k, 2.2, dt); if (dk < 0.995) eye.lerpVectors(focus, eye, dk);
      look.copy(focus); look.y += (port ? 0.35 : -0.35) + clamp(Math.sin(b.gPitch) * 5, -1.1, 1.4) * clamp(sp / 6); rawF = true; fov = (port ? lerp(60, 79, clamp(sp / 21) ** 0.8) : lerp(52, 71, clamp(sp / 21) ** 0.8)) + (b.kick || 0) * 6 + b.pull.x * 5; if (sp > 7 && !b.air) c.shakeA = Math.max(c.shakeA, 0.05 + clamp((sp - 7) / 30) * 0.08 + b.rough * 0.14); c.bank = damp(c.bank, clamp(b.yawRate * sp * 0.0022, -0.05, 0.05), 6, dt); c.yaw = b.yaw;
    } else if (ride && p.rideView) {
      const v = p.rideView(); if (c.orbit.t > 6 && !v.eye) c.orbit.yaw = dampAngle(c.orbit.yaw, 0, 0.8, dt); const a = (v.yaw || 0) + c.orbit.yaw, pi = c.orbit.pitch, D = v.dist || 11; focus.set(v.x, v.y + (v.h || 2), v.z); eye.set(focus.x + Math.sin(a) * Math.cos(pi) * D, focus.y + Math.sin(pi) * D, focus.z + Math.cos(a) * Math.cos(pi) * D); if (v.eye) { eye.set(v.x, v.y + v.h, v.z); focus.set(eye.x - Math.sin(a) * 4, eye.y - Math.sin(pi - 0.2) * 4, eye.z - Math.cos(a) * 4); } const k = v.eye ? 1 : clip(eye.x, eye.y, eye.z); if (k < 1) eye.lerpVectors(focus, eye, Math.max(0.3, k * 0.95)); look.copy(focus); fov = v.eye ? 62 : 56;
    } else if (c.mode === 'iso') {
      const inside = c.inside != null, pk = camera.aspect < 1 ? 1.38 : 1, D = (inside ? Math.min(c.isoDist, 15) : c.isoDist) * pk, ahead = 0.32; spring(Y, p.pos.y, 9, 1, dt); focus.x = damp(focus.x, p.pos.x + p.vel.x * ahead, 8, dt); focus.z = damp(focus.z, p.pos.z + p.vel.z * ahead, 8, dt); focus.y = Y.x + 1;
      c.arm = damp(c.arm, D, 5, dt); let pi = c.isoPitch + (inside ? 0.12 : 0); const a = c.isoYaw; const at = q => tmp.set(focus.x + Math.sin(a) * Math.cos(q) * c.arm, focus.y + Math.sin(q) * c.arm, focus.z + Math.cos(a) * Math.cos(q) * c.arm);
      if (!inside && G.space) { let want = pi; for (const q of [pi, 0.95, 1.1, 1.25]) { at(q); want = q; if (G.space.ray(focus.x, focus.y + 0.4, focus.z, tmp.x, tmp.y, tmp.z) >= 1) break; } c.isoLift = damp(c.isoLift ?? pi, want, 3, dt); pi = c.isoLift; } else c.isoLift = pi;
      eye.copy(at(pi)); look.copy(focus); fov = 27;
    } else {
      const sp = p.speed || 0; spring(Y, p.pos.y + (p.visY || 0), 17, 0.95, dt); const port = camera.aspect < 1;
      if (c.lookT > 1.4 && sp > 0.8) { const w = wrap(p.yaw - c.yaw), side = Math.abs(w) < 2.3 ? 1 : 0; c.yaw = wrap(c.yaw + w * side * (1 - Math.exp(-dt * (0.55 + sp * 0.22)))); c.pitch = damp(c.pitch, 0.23, 0.8, dt); }
      const inside = c.inside != null, D = Math.min(c.dist, inside ? 3.4 : 9) * (port ? 1.12 : 1) + sp * 0.10; const sh = (inside ? 0.22 : 0.36) * clamp((c.arm - 0.5) / 1.5), rx = Math.cos(c.yaw), rz = -Math.sin(c.yaw); focus.x = damp(focus.x, p.pos.x + rx * sh, 26, dt); focus.z = damp(focus.z, p.pos.z + rz * sh, 26, dt); focus.y = Y.x + 1.52;
      const free = (q, yw = c.yaw, ax = 0, az = 0) => { const h = Math.cos(q), x = focus.x + ax, z = focus.z + az, X = x + Math.sin(yw) * h * D, Z = z + Math.cos(yw) * h * D, y2 = focus.y + Math.sin(q) * D; return sight(x, focus.y, z, X, y2, Z) * D - 0.12; };
      let pi = c.pitch + (c.lift3 || 0), k = free(pi), T = k; const own = c.lookT > 0.6;
      // look ahead: what will be in the way when you are through the door? start closing in now, not when it happens
      if (sp > 0.8) for (const s of [0.14, 0.3, 0.48]) { const ax = p.vel.x * s, az = p.vel.z * s; if (G.space && G.space.ray(focus.x, focus.y, focus.z, focus.x + ax, focus.y, focus.z + az, 0.05) < 1) break; T = Math.min(T, free(pi, c.yaw, ax, az) + s * 1.5); }
      // too close: climb over it, duck under the lintel, or swing round the corner, whichever gives most room
      let lift = 0, swing = 0; if (own && T < 2.1) { let bk = T + 0.35; for (const u of [-0.16, 0.3, 0.55, 0.8]) { const q = free(c.pitch + u) - Math.abs(u) * 0.4; if (q > bk) { bk = q; lift = u; } } if (sp > 0.8) for (const w of [0.3, -0.3, 0.6, -0.6]) { const q = free(pi, c.yaw + w) - Math.abs(w) * 0.9; if (q > bk) { bk = q; swing = w; lift = 0; } } }
      c.lift3 = damp(c.lift3 || 0, lift, lift ? 4 : 1.6, dt); c.swing = damp(c.swing || 0, swing, 5, dt); if (own) c.yaw = wrap(c.yaw + c.swing * dt * 3.2); pi = c.pitch + c.lift3; k = free(pi); T = Math.min(T, k);
      // a wall that slips in between dissolves for the moment it takes to glide past it (W reads cam.through), so doors never make the picture jump
      const over = c.arm - k; c.through = over > 0.02 ? 1 : 0; c.arm = T < c.arm ? Math.max(T, c.arm - clamp((c.arm - T) * 5.5, 2.2, 14) * dt) : damp(c.arm, T, 2.6, dt); c.arm = Math.max(0.3, c.arm); const f = c.arm, h = Math.cos(pi); eye.set(focus.x + Math.sin(c.yaw) * h * f, focus.y + Math.sin(pi) * f, focus.z + Math.cos(c.yaw) * h * f);
      const g = G.space?.under(eye.x, eye.z, eye.y + 0.3, 0.5).y ?? -99; if (eye.y < g + 0.25 && eye.y > g - 3) eye.y = g + 0.25; look.copy(focus); fov = 52 + clamp(sp - 2, 0, 3) * 1.6;
    }
    if (shot) { const P = typeof shot.pos === 'function' ? shot.pos() : shot.pos, L = typeof shot.look === 'function' ? shot.look() : shot.look; if (P) eye.set(P.x ?? P[0], P.y ?? P[1], P.z ?? P[2]); if (L) look.set(L.x ?? L[0], L.y ?? L[1], L.z ?? L[2]); if (shot.fov) fov = shot.fov; if (typeof shot.hold === 'number' && (shot.hold -= dt) <= 0) { c.shots.splice(c.shots.indexOf(shot), 1); c.glide(shot.easeOut ?? 0.7); } }
    if (c.view) { const o = viewO; o.fov = fov; c.view(o, dt); fov = o.fov; }
    M.lookAt(eye, look, up); q1.setFromRotationMatrix(M); fov = (shot?.rawFov || c.view || rawF && !shot) ? fov : c.mode === 'iso' && !drive && !ride && !shot ? (camera.aspect < 1 ? 30 : 27) : vfov(fov);
    if (c.blendT < 1) { c.blendT = Math.min(1, c.blendT + dt / from.T); const s = c.blendT, e = s * s * s * (s * (6 * s - 15) + 10); camera.position.lerpVectors(from.eye, eye, e); camera.quaternion.slerpQuaternions(from.q, q1, e); camera.fov = lerp(from.fov, fov, e); }
    else { camera.position.copy(eye); camera.quaternion.copy(q1); camera.fov = first ? fov : damp(camera.fov, fov, 7, dt); }
    if (c.shakeA > 0.002) { const s = c.shakeA * c.shakeA; camera.position.x += Math.sin(t * 61) * 0.09 * s; camera.position.y += Math.sin(t * 77 + 1) * 0.11 * s; camera.rotateZ(Math.sin(t * 53) * 0.018 * s); c.shakeA = damp(c.shakeA, 0, 5.5, dt); } if (Math.abs(c.bank) > 1e-4) camera.rotateZ(c.bank);
    G.viewClear = c.free ? null : c.view || shot && !shot.crowd ? (clr.a = camera.position, clr.b = look, clr) : null; camera.updateProjectionMatrix(); camera.updateMatrixWorld(); first = false; c.eye = camera.position;
  }
  return c;
}
