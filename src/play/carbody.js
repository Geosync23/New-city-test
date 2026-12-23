// Arcade car with weight: pure logic (tested in node). Forward = (-sin a, -cos a).
import { clamp, damp, spring, wrap, yawOf } from './util.js';
export const CARS = {
  car: { vmax: 23, acc: 9.5, brake: 24, rmin: 4.6, lat: 16, grip: 8.5, L: 4.3, W: 1.85, base: 2.55, track: 1.55, roll: 0.0088, squat: 0.0075, h: 1.4 },
  van: { vmax: 18.5, acc: 6.6, brake: 19, rmin: 5.6, lat: 11.5, grip: 7.2, L: 5.4, W: 2.05, base: 3.3, track: 1.7, roll: 0.0155, squat: 0.0085, h: 2.4 },
};
export function createCarBody(space, kind = 'car', opt = {}) {
  const K = { ...CARS[kind] }, c = {
    K, kind, x: 0, y: 0, z: 0, yaw: 0, vx: 0, vz: 0, vy: 0, yawRate: 0, steer: 0, speed: 0, slip: 0, drift: false, driftT: 0, air: 0, gPitch: 0, gRoll: 0, roll: { x: 0, v: 0 }, pitch: { x: 0, v: 0 }, bob: { x: 0, v: 0 }, wheelRot: 0, load: 0, hits: [], throttle: 0, braking: false, kick: 0, landed: 0, wh: [0, 0, 0, 0], skid: 0, pull: { x: 0, v: 0 }, rough: 0, kerb: 0, scrape: 0,
    set(x, y, z, yaw) { Object.assign(c, { x, z, yaw, vx: 0, vz: 0, vy: 0, yawRate: 0, steer: 0, speed: 0, slip: 0, drift: false, air: 0, kick: 0, skid: 0, rough: 0, scrape: 0 }); c.pull.x = c.pull.v = 0; c.y = space.under(x, z, y + 0.4, 0.8).y; c.sample(); c.y = c.gy; c.gPitch = c.tPitch; c.gRoll = c.tRoll; },
    sample() {
      const s = Math.sin(c.yaw), k = Math.cos(c.yaw), b = K.base / 2, t = K.track / 2, h = c.wh; let i = 0;
      for (const f of [b, -b]) for (const r of [-t, t]) { const y = space.under(c.x - s * f + k * r, c.z - k * f - s * r, c.y + 0.35, 0.55).y; h[i++] = Math.abs(y - c.y) > 1.6 ? c.y : y; }
      c.gy = (h[0] + h[1] + h[2] + h[3]) / 4; c.tPitch = Math.atan2(h[0] + h[1] - h[2] - h[3], 2 * K.base); c.tRoll = Math.atan2(h[1] + h[3] - h[0] - h[2], 2 * K.track);
    },
    /** inp = {steer -1..1 (right +), throttle -1..1, hand} */
    step(dt, inp, others = null) {
      c.hits.length = 0; c.landed = 0; c.kerb = 0; c.scrape = damp(c.scrape, 0, 7, dt); const n = Math.max(1, Math.ceil(dt / 0.0125)), h = dt / n; for (let i = 0; i < n; i++) c.sub(h, inp, others);
      c.speed = -c.vx * Math.sin(c.yaw) - c.vz * Math.cos(c.yaw);
    },
    sub(dt, inp, others) {
      const fx = -Math.sin(c.yaw), fz = -Math.cos(c.yaw), rx = -fz, rz = fx; let vf = c.vx * fx + c.vz * fz, vr = c.vx * rx + c.vz * rz; const sp = Math.hypot(vf, vr), heavy = 1 + c.load * 0.35, grounded = !c.air, vf0 = vf;
      const st = clamp(inp.steer || 0, -1, 1), rate = Math.abs(st) > Math.abs(c.steer) ? 7.5 : 11; c.steer += clamp(st - c.steer, -rate * dt, rate * dt); const th = clamp(inp.throttle || 0, -1, 1); c.throttle = th; c.braking = th < -0.05 && vf > 0.6;
      if (grounded) {
        if (th > 0) vf += (vf < -0.5 ? K.brake : K.acc / heavy * Math.max(0, 1 - (vf / K.vmax) ** 2) * (vf < 6 ? 1.25 : 1)) * th * dt;
        else if (th < 0) vf = vf > 0.6 ? Math.max(0, vf + K.brake / Math.sqrt(heavy) * th * dt) : vf + K.acc * 0.75 * th * Math.max(0, 1 + vf / 7) * dt;
        else vf = Math.abs(vf) < 0.35 ? damp(vf, 0, 10, dt) : vf - Math.sign(vf) * (1.1 + Math.abs(vf) * 0.09) * dt;
        if (Math.abs(vf) > 0.4 || Math.abs(th) > 0.05) vf -= 9.8 * Math.sin(c.gPitch) * 0.42 * dt; if (inp.hand) vf = damp(vf, 0, 0.75, dt);
        // slide: handbrake, or steering hard while fast
        if (!c.drift && ((inp.hand && sp > 6 && Math.abs(c.steer) > 0.25) || (Math.abs(c.steer) > 0.96 && sp > K.vmax * (0.72 - 0.14 * (c.wet || 0)) && th > -0.3))) { c.drift = true; c.driftT = 0; vr -= Math.sign(c.steer) * sp * 0.10; }
        const sl = Math.atan2(vr, Math.max(2, Math.abs(vf))); c.slip = sl; if (c.drift) { c.driftT += dt; if ((!inp.hand && Math.abs(sl) < 0.10 && c.driftT > 0.25) || sp < 4) { c.drift = false; if (c.driftT > 0.7 && th > 0) c.kick = Math.min(1, c.driftT / 2); } }
        if (c.kick > 0) { vf += c.kick * 9 * dt; c.kick = Math.max(0, c.kick - dt * 2.2); }
        const v = Math.abs(vf), max = Math.min(v / K.rmin, K.lat / Math.sqrt(heavy) * (c.drift ? 1.75 : 1) / Math.max(v, 1)), want = -c.steer * max * Math.sign(vf || 1) - (c.drift ? clamp(sl, -1, 1) * (inp.hand ? 0.35 : 1.0) : 0);
        c.yawRate = damp(c.yawRate, want, c.drift ? 5.5 : 10.5 / Math.sqrt(heavy), dt);
        const vr1 = damp(vr, 0, (c.drift ? (inp.hand ? 1.7 : 2.6) : v < 5 ? 15 : K.grip) * (1 - 0.32 * (c.wet || 0)), dt); vf += Math.sign(vf) * Math.abs(vr - vr1) * (c.drift ? 0.55 : 0.3); vr = vr1; c.skid = c.drift ? clamp(0.25 + Math.abs(vr) / 5) : c.braking && th < -0.8 && vf > 8 ? 0.55 : th > 0.9 && vf > 0.2 && vf < 3.6 && !inp.hand ? 0.3 : inp.hand && sp > 3 ? 0.5 : 0;
      } else { c.yawRate = damp(c.yawRate, 0, 0.6, dt); c.skid = 0; }
      c.vx = fx * vf + rx * vr; c.vz = fz * vf + rz * vr; c.yaw += c.yawRate * dt; const sr = Math.sin(c.yaw), cr = Math.cos(c.yaw);
      // body motion
      const longA = (vf - vf0) / dt; spring(c.pull, clamp(longA * 0.055, -0.75, 0.6), 6.5, 0.8, dt); spring(c.roll, clamp(-c.yawRate * vf * K.roll * heavy, -0.17, 0.17), 10, 0.36, dt); spring(c.pitch, clamp(longA * K.squat, -0.11, 0.10), 10.5, 0.42, dt); spring(c.bob, 0, 13, 0.32, dt); c.wheelRot += vf * dt / 0.33;
      // move; refuse walls of earth, drops, rooms and water
      const ox = c.x, oz = c.z, oy = c.y, dir = Math.sign(vf || 1) * K.L / 2, tilt = Math.abs(Math.sin(c.gPitch)) * K.L; c.x += c.vx * dt; c.z += c.vz * dt;
      const bad = (x, z) => { const nx = x - sr * dir, nz = z - cr * dir, q = space.under(nx, nz, c.y + 0.35 + tilt / 2, 0.6); return q.y > c.y + 0.75 + tilt || (q.y < c.y - 2.2 - tilt && !c.air) || (q.room != null && !q.floor?.drive) || !!opt.blocked?.(nx, nz); };
      if (bad(c.x, c.z)) {
        let ok = false; if (sp > 0.3) for (const a of [0.35, -0.35, 0.75, -0.75, 1.15, -1.15]) { const q = Math.cos(a), w = Math.sin(a), vx = (c.vx * q - c.vz * w) * q, vz = (c.vx * w + c.vz * q) * q; if (bad(ox + vx * dt * 3, oz + vz * dt * 3)) continue; if (Math.abs(a) > 0.6 && sp > 4) c.hits.push({ v: sp * Math.abs(w) * 0.5, kind: 'edge', sp }); c.vx = vx; c.vz = vz; c.x = ox + vx * dt; c.z = oz + vz * dt; const want = wrap(yawOf(vx * dir, vz * dir) - c.yaw); c.yaw += clamp(want, -2.2 * dt, 2.2 * dt); c.scrape = 1; ok = true; break; }
        if (!ok) { c.x = ox; c.z = oz; if (sp > 1) c.hits.push({ v: sp, kind: 'edge', sp }); c.vx *= -0.15; c.vz *= -0.15; c.yawRate *= 0.5; }
      }
      const h0 = c.wh[0], h1 = c.wh[1], h2 = c.wh[2], h3 = c.wh[3]; c.sample(); { const k = Math.max(Math.abs(c.wh[0] - h0), Math.abs(c.wh[1] - h1), Math.abs(c.wh[2] - h2), Math.abs(c.wh[3] - h3)) - Math.abs(Math.sin(c.gPitch)) * sp * dt; if (k > 0.05 && !c.air) { c.kerb = Math.max(c.kerb, Math.min(1, k * 5 + sp * 0.02)); c.bob.v += Math.min(0.55, k * 2.4); c.roll.v += ((c.wh[0] - h0) - (c.wh[1] - h1) + (c.wh[2] - h2) - (c.wh[3] - h3)) * -1.6; } }
      // vertical: springs over kerbs, light flight over crests
      if (!c.air) {
        if (c.vy > 0.9 && sp > 9 && c.gy < oy + c.vy * dt - 9.8 * dt * dt - 0.004) { c.air = 1e-3; c.y = oy + c.vy * dt; }
        else { c.y = c.gy; const nv = damp(c.vy, clamp((c.gy - oy) / dt, -8, 8), 26, dt); c.bob.v += clamp((c.vy - nv) * 0.3, -0.5, 0.5); c.vy = nv; }
      } else { c.air += dt; c.vy -= 13 * dt; c.y = oy + c.vy * dt; if (c.y <= c.gy) { c.y = c.gy; c.landed = Math.max(c.landed, -c.vy); c.bob.v += c.vy * 0.35; c.vy = 0; c.air = 0; } }
      if (grounded) { c.gPitch = damp(c.gPitch, c.tPitch, 16, dt); c.gRoll = damp(c.gRoll, c.tRoll, 16, dt); }
      c.collide(others);
    },
    /** soft contacts: three circles along the car */
    collide(others) {
      const o = K.L / 2 - K.W / 2, r = K.W / 2 + 0.04;
      for (const f of [o, 0, -o]) {
        const s = Math.sin(c.yaw), k = Math.cos(c.yaw), px = c.x - s * f, pz = c.z - k * f, y = c.y + Math.sin(c.gPitch) * f, p = space.push(px, pz, r, y, y + K.h, 0.4);
        if (p[4]) { const nx = p[2], nz = p[3], w = p[5]; c.x += p[0] - px; c.z += p[1] - pz; c.impact(nx, nz, f, 'wall', w); }
        if (others) for (const q of others) { const dx = px - q.x, dz = pz - q.z, d = Math.hypot(dx, dz), R = r + q.r; if (d > R || d < 1e-4 || Math.abs((q.y ?? c.y) - c.y) > 2.5) continue; const nx = dx / d, nz = dz / d, soft = q.soft ? 0.25 : 1; c.x += nx * (R - d) * soft; c.z += nz * (R - d) * soft; c.impact(nx, nz, f, q.kind || 'car', q, q.vx || 0, q.vz || 0, soft); }
      }
    },
    impact(nx, nz, f, kind, what, ox = 0, oz = 0, soft = 1) {
      const into = (c.vx - ox) * nx + (c.vz - oz) * nz; if (into >= 0) return; const j = -into * (1 + 0.28 * soft) * (soft < 1 ? 0.35 : 1), v = Math.hypot(c.vx, c.vz), s = Math.sin(c.yaw), k = Math.cos(c.yaw), ax = -s * f, az = -k * f;
      c.vx += nx * j; c.vz += nz * j; c.yawRate += clamp((az * nx - ax * nz) * j * 0.10, -1.4, 1.4); if (kind === 'wall' && v > 1.5) { const g = -into / v; if (g < 0.82) { const d = Math.sign(-c.vx * s - c.vz * k) || 1, w = wrap(yawOf((c.vx - nx * 0) * d, c.vz * d) - c.yaw); c.yaw += clamp(w, -0.05, 0.05) * (1 - g * 0.5); c.scrape = 1; } } if (-into > 1) c.hits.push({ v: -into, kind, what, nx, nz, sp: v }); c.bob.v += Math.min(0.5, -into * 0.05); c.roll.v += clamp((nx * k - nz * s) * j * 0.05, -0.8, 0.8); if (-into > 3) c.drift = false;
    },
  };
  return c;
}
