// The walking body: pure logic (tested in node). Speed curves, lean, steps, hops, vaults.
import { clamp, damp, dampAngle, wrap, yawOf, spring } from './util.js';
export const WALK = 1.9, JOG = 4.7;
export function createBody(space, pos) {
  const b = { x: pos.x, y: pos.y, z: pos.z, r: 0.29, h: 1.6, air: false, g: pos.y, room: null, floor: null, hitN: null };
  let slip = 0, slipA = 0, blockT = 0;
  const s = {
    b, pos, vx: 0, vz: 0, vy: 0, yaw: 0, speed: 0, turn: 0, lean: { x: 0, v: 0 }, pitch: { x: 0, v: 0 }, vis: { x: 0, v: 0 }, phase: 0, airT: 0, vault: null, stuck: 0, maxSpeed: 1, landed: 0, careful: false,
    /** wish = world direction (length 0..1), run = jog allowed */
    step(dt, wx, wz, run) {
      const mag = Math.min(1, Math.hypot(wx, wz)); s.landed = 0; if (s.vault) return s.stepVault(dt);
      // pressed flat against a post, a bin, a parked bike: go round it, as feet do without asking. Real walls stay walls
      if (mag < 0.3) slip = blockT = 0; else if (slip > 0) { slip -= dt; const c = Math.cos(slipA), q = Math.sin(slipA), x = wx * c - wz * q; wz = wx * q + wz * c; wx = x; }
      else if (blockT > 0.14 && !b.air) { blockT = 0; const ux = wx / mag, uz = wz / mag, y = b.y + 0.6; for (const a of [0.8, -0.8, 1.25, -1.25, 1.7, -1.7]) { const c = Math.cos(a), q = Math.sin(a), dx = ux * c - uz * q, dz = ux * q + uz * c, x = b.x + dx * 0.95, z = b.z + dz * 0.95; if (space.ray(b.x, y, b.z, x, y, z, b.r * 0.9) > 0.98 && space.ray(x, y, z, x + ux * 1.7, y, z + uz * 1.7, b.r * 0.9) > 0.98) { slipA = a; slip = 0.34; break; } } }
      let top = mag < 0.02 ? 0 : run ? (mag < 0.5 ? WALK * mag * 2 : WALK + (JOG - WALK) * (mag - 0.5) * 2) : WALK * Math.min(1, mag * 1.6); top *= s.maxSpeed;
      if (b.floor && !b.air) { const sl = (b.floor.y1 - b.floor.y0) / (2 * b.floor.hz); if (Math.abs(sl) > 0.25) top *= run ? 0.8 : 0.9; }
      // steer the velocity instead of replacing it: arcs at speed, snap when slow
      const tx = mag > 0.02 ? wx / mag * top : 0, tz = mag > 0.02 ? wz / mag * top : 0, dvx = tx - s.vx, dvz = tz - s.vz, dl = Math.hypot(dvx, dvz) || 1; const same = (s.vx * tx + s.vz * tz) > 0;
      const acc = (b.air ? 5 : top < 0.05 ? 24 : same ? (Math.hypot(s.vx, s.vz) < 2.4 ? 27 : 17) : 32) * dt, k = Math.min(1, acc / dl), ox = s.vx, oz = s.vz; s.vx += dvx * k; s.vz += dvz * k;
      const sp = Math.hypot(s.vx, s.vz), x0 = b.x, z0 = b.z, y0 = b.y;
      if (sp > 0.01) {
        const free = space.walk(b, s.vx * dt, s.vz * dt, { drop: s.careful || b.room != null ? 0.55 : 1.6 });
        if (!free && b.hitN) { const n = b.hitN, into = s.vx * n[0] + s.vz * n[1]; if (into < 0) { s.vx -= n[0] * into; s.vz -= n[1] * into; } if (run && sp > 3 && into < -2.2 && !b.air) s.tryVault(n[2], wx, wz); }
      } else { const g = space.under(b.x, b.z, b.y); if (!b.air) { b.g = g.y; b.room = g.room; b.floor = g.floor; } const p = space.push(b.x, b.z, b.r, b.y, b.y + b.h, 0.45); if (p[4]) { b.x = p[0]; b.z = p[1]; } }
      const moved = Math.hypot(b.x - x0, b.z - z0); blockT = mag > 0.3 && !(slip > 0) && ((b.x - x0) * wx + (b.z - z0) * wz) / mag < 0.35 * dt ? blockT + dt : 0; s.stuck = sp > 0.6 && moved < sp * dt * 0.25 ? s.stuck + dt : 0; if (s.stuck > 0.1) { s.vx = damp(s.vx, 0, 8, dt); s.vz = damp(s.vz, 0, 8, dt); }
      // vertical: glued on stairs and slopes, real fall from ledges, small hops
      if (b.air) { s.vy -= 17 * dt; b.y += s.vy * dt; const g = space.under(b.x, b.z, b.y + 0.05); s.airT += dt; if (b.y <= g.y && s.vy <= 0) { b.y = g.y; b.air = false; b.g = g.y; b.room = g.room; b.floor = g.floor; s.landed = -s.vy; s.vis.v += s.vy * 0.5; s.vy = 0; } }
      else if (b.g < b.y - 0.5) { b.air = true; s.airT = 0; s.vy = 0; } else b.y = b.g;
      // facing and leaning
      s.speed = Math.hypot(s.vx, s.vz); const y1 = s.yaw; if (s.speed > 0.25 && mag > 0.02) s.yaw = dampAngle(s.yaw, yawOf(s.vx, s.vz), 13, dt); s.yaw = wrap(s.yaw); s.turn = damp(s.turn, wrap(s.yaw - y1) / Math.max(dt, 1e-3), 14, dt);
      const ax = (s.vx - ox) / dt, az = (s.vz - oz) / dt, af = -ax * Math.sin(s.yaw) - az * Math.cos(s.yaw); spring(s.lean, clamp(s.turn * s.speed * 0.018, -0.3, 0.3), 13, 0.55, dt); spring(s.pitch, clamp(af * 0.011 + s.speed * 0.012, -0.22, 0.25), 13, 0.5, dt);
      spring(s.vis, 0, 22, 0.75, dt); if (Math.abs(b.y - y0) > 0.03 && !b.air && !s.landed) s.vis.x = clamp(s.vis.x - (b.y - y0), -0.4, 0.4);   // steps are smoothed for the eye, not for the feet
      s.phase = (s.phase + s.speed * dt / (s.speed > 3 ? 2.5 : 1.45)) % 1; s.sync();
    },
    sync() { pos.set(b.x, b.y, b.z); },
    hop() { if (b.air || s.vault) return false; b.air = true; s.airT = 0; s.vy = 5.0; return true; },
    tryVault(w, wx, wz) {
      if (!w || w.novault) return; const h = w.y1 - b.y; if (h < 0.4 || h > 1.15) return; const l = Math.hypot(wx, wz) || 1, dx = wx / l, dz = wz / l;
      for (let d = 0.9; d <= 2.1; d += 0.3) { const x = b.x + dx * d, z = b.z + dz * d, p = space.push(x, z, b.r, b.y, b.y + b.h, 0.45); if (p[4] && Math.hypot(p[0] - x, p[1] - z) > 0.05) continue; const gy = space.under(x, z, b.y + 0.4).y; if (Math.abs(gy - b.y) > 1.0 || space.ray(b.x, b.y + h + 0.35, b.z, x, b.y + h + 0.35, z) < 1) return; s.vault = { t: 0, T: 0.34 + d * 0.09, x0: b.x, y0: b.y, z0: b.z, x1: x, y1: gy, z1: z, h: h + 0.12 }; return; }
    },
    stepVault(dt) { const v = s.vault; v.t = Math.min(1, v.t + dt / v.T); const t = v.t; b.x = v.x0 + (v.x1 - v.x0) * t; b.z = v.z0 + (v.z1 - v.z0) * t; b.y = v.y0 + (v.y1 - v.y0) * t + Math.sin(t * Math.PI) * v.h; if (t >= 1) { s.vault = null; b.air = false; const g = space.under(b.x, b.z, b.y + 0.1); b.y = b.g = g.y; b.room = g.room; b.floor = g.floor; s.landed = 3; } s.sync(); },
    set(x, y, z, yaw) { b.x = x; b.z = z; b.air = false; const g = space.under(x, z, y + 0.1, 0.6); b.y = b.g = g.y; b.room = g.room; b.floor = g.floor; s.vx = s.vz = s.vy = 0; s.vault = null; s.vis.x = s.vis.v = 0; s.speed = 0; if (yaw != null) s.yaw = yaw; s.sync(); },
  };
  return s;
}
/** follows a path: writes a wish vector into out, false when not walking */
export function createWalker() {
  let pts = null, i = 0, run = false, then = null, t = 0, lastD = 1e9, hold = false;
  const finish = ok => { const f = then; pts = null; then = null; f?.(ok); return false; };
  return {
    onLift: null, get on() { return !!pts; }, get waiting() { return hold; }, get points() { return pts ? pts.slice(i) : []; }, get end() { return pts?.[pts.length - 1]; },
    go(p, o = {}) { if (pts) finish(false); hold = false; pts = p?.length ? p : null; i = 0; run = !!o.run; then = o.then || null; t = 0; lastD = 1e9; if (!pts) finish(false); }, stop() { if (pts) finish(false); },
    step(b, dt, out) {
      for (; pts;) {
        if (hold) return false; const p = pts[i]; if (p.lift && Math.abs(p.y - b.y) > 1 && this.onLift) { hold = true; const q = pts; this.onLift(p, ok => { if (pts !== q) return; hold = false; if (ok) { i++; t = 0; lastD = 1e9; if (i >= pts.length) finish(true); } else finish(false); }); return false; }
        const dx = p.x - b.x, dz = p.z - b.z, d = Math.hypot(dx, dz), last = i === pts.length - 1; const next = () => { i++; t = 0; lastD = 1e9; };
        if (d < (last ? 0.16 : run ? 0.55 : 0.35)) { if (last) return finish(true); next(); continue; }
        if (d < lastD - 0.02) { lastD = d; t = 0; } else if ((t += dt) > 0.9) { if (last) return finish(d < 1.7); next(); continue; }
        const slow = last ? clamp(d / (run ? 1.3 : 0.6), 0.22, 1) : 1; out.x = dx / d * slow; out.z = dz / d * slow; out.run = run; return true;
      }
      return false;
    },
  };
}
