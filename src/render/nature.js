// Trees as instances in two levels of detail.
import * as THREE from 'three';
import { Builder, C } from './builder.js';
import { Batch } from './inst.js';
import { MAP } from '../shared/map.js';
import { rng } from './textures.js';
const LEAVES = [[0x5f7a34, 0x7d9240], [0x6c8138, 0x99a144], [0xc0902c, 0xdcae3e], [0xb0602a, 0xd08a36], [0x4f6f3a, 0x6a8a44], [0x9a9a36, 0xc0ba48]];
function crown(b, r, near, [c0, c1]) {
  const h = 2.7, lean = (r() - 0.5) * 0.4; b.bld = [0, 0, 0, 0]; b.col(0x5b4636, C.MATTE).rod([0, -0.3, 0], [lean, h + 1.2, lean * 0.4], 0.17, near ? 7 : 4, 0.09); if (near) for (let k = 0; k < 3; k++) { const a = r() * 6.3; b.rod([lean * 0.6, h - 0.4 + k * 0.25, 0], [lean + Math.cos(a) * 1.1, h + 1.0 + k * 0.3, Math.sin(a) * 1.1], 0.07, 4, 0.04); }
  const cx = lean, cy = h + 1.7, n = near ? 7 : 4, soft = [cx, cy - 0.4, 0];
  for (let i = 0; i < n; i++) { const a = i / (n - 1) * Math.PI * 2 + r(), R = i ? 0.95 + r() * 0.4 : 0, up = i ? (r() - 0.42) * 1.5 : 1.0, k = i ? 1.15 + r() * 0.45 + (near ? 0 : 0.35) : 1.7; b.col(r() < 0.5 ? c0 : c1, C.LEAF, 0.92 + r() * 0.16); b.blob(cx + Math.cos(a) * R, cy + up, Math.sin(a) * R, k, k * 0.86, k, r, 0.16, near ? 1 : 0, soft); }
}
function pine(b, r, near) { b.bld = [0, 0, 0, 0]; b.col(0x5b4636, C.MATTE).rod([0, -0.3, 0], [0, 6, 0], 0.18, near ? 6 : 4, 0.06); const n = near ? 5 : 3; for (let k = 0; k < n; k++) { const t = k / n, R = 2.1 * (1 - t) + 0.35; b.col(k % 2 ? 0x3f5c35 : 0x4a6a3a, C.LEAF); b.blob(0, 1.9 + t * 5.6, 0, R, (near ? 1.05 : 1.6) * (1 - t * 0.35), R, r, 0.2, near ? 1 : 0, [0, 1 + t * 4, 0]); } }
export function createTrees(scene) {
  const kinds = [], mk = (f) => [true, false].map(near => { const b = new Builder(); f(b, near); return new Batch(scene, b.geometry(), 64); });
  for (let k = 0; k < 6; k++) kinds.push(mk((b, near) => crown(b, rng(40 + k), near, LEAVES[k]))); kinds.push(mk((b, near) => pine(b, rng(9), near)));
  const r = rng(5), list = MAP.trees.map(t => ({ ...t, k: t.pine ? 6 : t.pit ? [0, 1, 2, 3, 5, 1][Math.floor(r() * 6)] : Math.floor(r() * 6), a: r() * 6.28 })), fr = new THREE.Frustum(), M = new THREE.Matrix4(), sp = new THREE.Sphere();
  return { list, update(cam, focus, nearD, maxD) {
    M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(M); for (const k of kinds) for (const b of k) b.begin(); const c = cam.position;
    for (const t of list) { const d = Math.hypot(t.x - c.x, t.y - c.y, t.z - c.z); if (d > maxD) continue; sp.center.set(t.x, t.y + 4 * t.s, t.z); sp.radius = 5 * t.s; if (!fr.intersectsSphere(sp) && Math.hypot(t.x - focus.x, t.z - focus.z) > 28) continue; kinds[t.k][d < nearD ? 0 : 1].yaw(t.x, t.y, t.z, t.a, t.s); }
    for (const k of kinds) for (const b of k) b.end();
  } };
}
