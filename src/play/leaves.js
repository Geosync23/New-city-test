// Autumn on the ground: leaves lie under the trees and along the kerbs and get up when somebody passes. One draw call.
import { mulberry } from './util.js';
const N = 260, CELL = 2.6, R = 21;
export function createLeaves(G) {
  const { THREE } = G, M = G.map, trees = new Map(), key = (i, j) => i * 4096 + j; for (const t of M.trees || []) { const k = key(Math.floor(t.x / 8), Math.floor(t.z / 8)); if (!trees.has(k)) trees.set(k, []); trees.get(k).push(t); }
  const near = (x, z) => { let b = 99; const i = Math.floor(x / 8), j = Math.floor(z / 8); for (let a = -1; a <= 1; a++) for (let c = -1; c <= 1; c++) for (const t of trees.get(key(i + a, j + c)) || []) b = Math.min(b, Math.hypot(t.x - x, t.z - z)); return b; };
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.11, -0.065, 0.018, 0, 0.065, 0.018, 0, 0, 0, 0.1], 3)); geo.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3)); geo.setIndex([0, 1, 2, 1, 3, 2]);
  const mat = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, emissive: 0x2a1206 }); G.world?.patch?.(mat); const im = new THREE.InstancedMesh(geo, mat, N); im.frustumCulled = false; im.receiveShadow = true; const COL = [0xd9692a, 0xe39a2e, 0xb8452a, 0xc98a35, 0x9a5a2a].map(c => new THREE.Color(c)); for (let i = 0; i < N; i++) im.setColorAt(i, COL[i % 5]); G.scene.add(im);
  const L = Array.from({ length: N }, () => ({ on: 0 })), have = new Map(), O = new THREE.Object3D(); let t = 0, ci = 1e9, cj = 1e9, dirty = true, free = L.map((_, i) => i);
  function fill(x, z) { // cells keep their leaves, whatever you blew away stays blown away until you leave
    const i0 = Math.floor(x / CELL), j0 = Math.floor(z / CELL); if (i0 === ci && j0 === cj) return; ci = i0; cj = j0; const n = Math.ceil(R / CELL);
    for (const [k, c] of have) if (Math.hypot(c.i - i0, c.j - j0) > n + 1.5) { for (const q of c.l) { L[q].on = 0; free.push(q); } have.delete(k); dirty = true; }
    for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) { if (a * a + b * b > n * n) continue; const i = i0 + a, j = j0 + b, k = key(i + 2048, j + 2048); if (have.has(k)) continue; const c = { i, j, l: [] }, r = mulberry(k * 31 + 7), cx = (i + 0.5) * CELL, cz = (j + 0.5) * CELL, d = near(cx, cz), m = d < 3.5 ? 5 : d < 7 ? 2 : r() < 0.12 ? 1 : 0; have.set(k, c);
      for (let q = 0; q < m && free.length; q++) { const px = cx + (r() - 0.5) * CELL, pz = cz + (r() - 0.5) * CELL, s = M.surfaceAt?.(px, pz); if (s === 'water' || s === 'floor') continue; const y = M.groundY(px, pz), id = free.pop(); Object.assign(L[id], { on: 1, x: px, y: y + 0.015 + r() * 0.012, z: pz, vx: 0, vy: 0, vz: 0, a: r() * 6.28, tx: 0, tz: 0, w: 0, s: 0.8 + r() * 0.7, up: 0 }); c.l.push(id); dirty = true; } }
  }
  return {
    mesh: im,
    /** wind of something passing: position, velocity, reach */
    gust(x, y, z, vx, vz, r, k = 1) { const sp = Math.hypot(vx, vz); if (sp < 0.8) return; for (const l of L) { if (!l.on) continue; const dx = l.x - x, dz = l.z - z, d2 = dx * dx + dz * dz; if (d2 > r * r || Math.abs(l.y - y) > 1.6) continue; const f = (1 - Math.sqrt(d2) / r) * k; if (l.up > 0.15 && Math.random() > 0.2) continue; l.vx += vx * 0.42 * f + dx * f * 0.9 + (Math.random() - 0.5) * sp * 0.3 * f; l.vz += vz * 0.42 * f + dz * f * 0.9 + (Math.random() - 0.5) * sp * 0.3 * f; l.vy = Math.max(l.vy, (0.6 + Math.random() * 0.9) * Math.min(3.2, sp * 0.24) * f); l.w = (Math.random() - 0.5) * 16; l.up = Math.max(l.up, 0.01); } },
    update(dt, F) {
      t += dt; const inside = G.player.room && G.player.state !== 'drive'; im.visible = !inside && G.quality > 0; if (!im.visible) return; fill(F.x, F.z); let live = false;
      for (const l of L) { if (!l.on || !l.up) continue; live = true; l.up += dt; l.vy -= 2.6 * dt; const dr = Math.exp(-1.5 * dt), fl = Math.sin(t * 9 + l.a) * 0.9; l.vx = l.vx * dr + fl * dt * 1.3; l.vz = l.vz * dr + Math.cos(t * 8 + l.a) * dt * 1.2; l.vy = Math.max(-1.1, l.vy); l.x += l.vx * dt; l.y += l.vy * dt; l.z += l.vz * dt; l.a += l.w * dt * 0.5; l.tx = Math.sin(t * 7 + l.a) * 1.1; l.tz = Math.cos(t * 6 + l.a * 2) * 1.1; if (l.vy < 0) { const g = M.groundY(l.x, l.z) + 0.02; if (l.y <= g) { l.y = g; l.vy = 0; const s = Math.exp(-7 * dt); l.vx *= s; l.vz *= s; l.tx *= 0.2; l.tz *= 0.2; if (Math.hypot(l.vx, l.vz) < 0.12) { l.up = 0; l.tx = l.tz = 0; dirty = true; } } } }
      if (live || dirty) { dirty = false; for (let i = 0; i < N; i++) { const l = L[i]; if (!l.on) { O.scale.setScalar(0); O.position.set(0, -99, 0); } else { O.position.set(l.x, l.y, l.z); O.rotation.set(l.tx, l.a, l.tz); O.scale.setScalar(l.s); } O.updateMatrix(); im.setMatrixAt(i, O.matrix); } im.instanceMatrix.needsUpdate = true; }
    },
  };
}
