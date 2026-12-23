// Trees: eight characters in three levels of detail, coloured per tree, drawn as instances.
import * as THREE from 'three';
import { Builder, C } from './builder.js';
import { Batch } from './inst.js';
import { MAP } from '../shared/map.js';
import { rng } from './textures.js';
const GREEN = [0x6d8a3c, 0x7d9240, 0x5f7a34, 0x8f9a40], WARM = [0xdcae3e, 0xd08a36, 0xc8622c, 0xb84a2a, 0xe0bf55, 0xc0ba48];
/** lod 0 close, 1 middle, 2 far. Leaves are white-ish here, the instance brings the colour (flag 3 = gives way to the camera) */
const leaf = (b, v) => { b.bld = [0, 3, 1, 0]; b.col(0xffffff, C.LEAF, v); }, bark = (b, c = 0x5b4636) => { b.bld = [0, 3, 0, 0]; b.col(c, C.MATTE); };
const trunk = (b, r, lod, h, w, lean = 0, forks = 3, c) => { bark(b, c); b.rod([0, -0.4, 0], [lean, h, lean * 0.4], w, [8, 5, 3][lod], w * 0.55); if (!lod) for (let k = 0; k < forks; k++) { const a = k / forks * 6.28 + r(); b.rod([lean * 0.75, h * 0.78 + k * 0.12, 0], [lean + Math.cos(a) * 1.3, h + 1.0 + k * 0.25, Math.sin(a) * 1.3], w * 0.42, 5, w * 0.2); } };
const cloud = (b, r, lod, list, soft) => list.slice(0, [99, 6, 3][lod]).forEach(([x, y, z, q, v]) => { const g = lod === 2 ? 1.28 : lod === 1 && list.length > 6 ? 1.12 : 1; leaf(b, v * (0.94 + r() * 0.12)); b.blob(x, y, z, q * g, q * 0.84 * g, q * g, r, lod ? 0.10 : 0.075, [2, 1, 0][lod], soft); });
const ring = (r, n, cy, R, q, up = 1.4) => { const L = [[0, cy + 0.9, 0, q * 1.35, 1.06]]; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + r() * 0.5; L.push([Math.cos(a) * R, cy + (r() - 0.4) * up, Math.sin(a) * R, q * (0.85 + r() * 0.35), 0.9 + r() * 0.14]); } return L; };
const SHAPES = {
  round: (b, r, l) => { trunk(b, r, l, 3.3, 0.18, 0.12); cloud(b, r, l, ring(r, 7, 4.5, 1.15, 1.25), [0, 4.2, 0]); },
  tall: (b, r, l) => { trunk(b, r, l, 4.0, 0.19, -0.1); cloud(b, r, l, [[0, 6.6, 0, 1.35, 1.08], [0.35, 5.0, 0.3, 1.55, 1], [-0.5, 5.4, -0.4, 1.35, 0.95], [0.6, 6.1, -0.5, 1.1, 1], [-0.4, 4.2, 0.6, 1.2, 0.9], [0.5, 4.1, -0.5, 1.1, 0.92], [0.1, 7.5, 0.1, 0.9, 1.1]], [0, 5.2, 0]); },
  spread: (b, r, l) => { trunk(b, r, l, 3.0, 0.24, 0.25, 5); const L = ring(r, 7, 4.2, 2.1, 1.2, 0.9); cloud(b, r, l, L, [0, 3.6, 0]); },
  poplar: (b, r, l) => { trunk(b, r, l, 2.4, 0.16, 0, 0); const n = [5, 3, 2][l]; for (let k = 0; k < n; k++) { const t = k / (n - 1 || 1), q = [0.85, 1.1, 1.2, 1.0, 0.65][Math.round(t * 4)]; leaf(b, 0.88 + t * 0.2); b.blob((r() - 0.5) * 0.2, 2.8 + t * 4.6, (r() - 0.5) * 0.2, q * 1.05, l === 2 ? 2.8 : l ? 2.5 : 2.1, q * 1.05, r, 0.12, l === 2 ? 0 : 1, [0, 5, 0]); } },
  willow: (b, r, l) => { trunk(b, r, l, 3.4, 0.22, 0.35, 4); cloud(b, r, l === 2 ? 2 : 1, [[0.3, 5.1, 0, 1.9, 1.05], [1.3, 4.6, 0.6, 1.3, 1], [-1.0, 4.6, 0.8, 1.35, 0.96], [-0.2, 4.6, -1.3, 1.35, 1]], [0, 4, 0]); if (l < 2) { const n = l ? 9 : 17; for (let k = 0; k < n; k++) { const a = k / n * 6.283 + r() * 0.2, R = 1.7 + r() * 0.5, h = 1.8 + r() * 1.3; leaf(b, 0.82 + r() * 0.25); b.blob(0.3 + Math.cos(a) * R, 4.3 - h * 0.42, Math.sin(a) * R, 0.38, h * 0.55, 0.38, r, 0.12, l ? 0 : 1, [0.3, 5, 0]); } } },
  birch: (b, r, l) => { trunk(b, r, l, 4.4, 0.12, 0.3, 4, 0xd8d2c4); if (!l) { b.col(0x3a332c, C.MATTE); for (let k = 0; k < 7; k++) b.box(0.02 + k * 0.035, 0.5 + k * 0.5, 0.085 - k * 0.006, 0.13, 0.05, 0.05, 'xXyYZ'); } cloud(b, r, l, [[0.3, 5.8, 0, 1.0, 1.08], [0.9, 5.0, 0.4, 0.85, 1], [-0.5, 5.1, 0.4, 0.9, 0.95], [0.2, 4.6, -0.8, 0.85, 0.96], [0.4, 6.6, 0.2, 0.7, 1.1], [-0.5, 4.2, -0.3, 0.7, 0.9], [1.0, 4.1, -0.3, 0.65, 0.92], [-0.2, 4.0, 0.9, 0.7, 0.9]], [0.3, 5, 0]); },
  cherry: (b, r, l) => { trunk(b, r, l, 2.0, 0.15, -0.25, 5); cloud(b, r, l, ring(r, 6, 3.0, 1.2, 0.95, 0.8), [0, 2.7, 0]); },
  pine: (b, r, l) => { bark(b); b.rod([0, -0.4, 0], [0, 6.6, 0], 0.18, [7, 5, 3][l], 0.05); const n = [6, 4, 3][l]; for (let k = 0; k < n; k++) { const t = k / n, R = 2.2 * (1 - t) + 0.4; leaf(b, 0.86 + 0.2 * t); b.cyl(0, 1.3 + t * 5.6, 0, R, 0.12, 1.5 + (l ? 0.7 : 0), [11, 8, 5][l], false); if (!l) { b.ao = 0.45; b.cyl(0, 1.32 + t * 5.6, 0, 0.1, R * 0.98, 0.02, 11, false); b.ao = 1; } } },
};
const NAMES = Object.keys(SHAPES);
export function createTrees(scene) {
  const kinds = NAMES.map((n, k) => [0, 1, 2].map(l => { const b = new Builder(); SHAPES[n](b, rng(40 + k), l); return new Batch(scene, b.geometry(), 48, { shadow: false }); }));
  const r = rng(5), pickS = t => t.pine ? 7 : t.tub ? 6 : t.pit ? [0, 0, 1, 5, 6, 0, 1][Math.floor(r() * 7)] : t.z > 143 && t.z < 176 && r() < 0.6 ? 4 : [0, 0, 1, 2, 2, 3, 5, 6, 4][Math.floor(r() * 9)];
  const list = MAP.trees.map(t => { const k = pickS(t), warm = r() < (t.pit ? 0.5 : 0.42); return { ...t, k, a: r() * 6.28, col: k === 7 ? [0x4f6f3e, 0x46653a][Math.floor(r() * 2)] : k === 6 && r() < 0.5 ? [0xd98a8a, 0xe0a07a][Math.floor(r() * 2)] : warm ? WARM[Math.floor(r() * 6)] : GREEN[Math.floor(r() * 4)] }; }), fr = new THREE.Frustum(), M = new THREE.Matrix4(), sp = new THREE.Sphere();
  // shadow of the trees: plain crowns in the static shadow maps
  const S = []; const shadowMeshes = (mat) => kinds.map((k, i) => { const src = k[1].g, g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', src.attributes.position); g.setIndex(src.index); const L = list.filter(t => t.k === i), p = new Float32Array(L.length * 4), q = new Float32Array(L.length * 4); L.forEach((t, j) => { p.set([t.x, t.y, t.z, t.s], j * 4); q.set([0, Math.sin(t.a / 2), 0, Math.cos(t.a / 2)], j * 4); }); g.setAttribute('iPos', new THREE.InstancedBufferAttribute(p, 4)); g.setAttribute('iRot', new THREE.InstancedBufferAttribute(q, 4)); g.instanceCount = L.length; const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.matrixAutoUpdate = false; S.push({ m, L, p, q }); return m; });
  return { list, kinds, shadowMeshes, /** only trees near the point throw detailed shadows */ shadowSelect(x, z, r2) { for (const s of S) { let n = 0; const a = s.m.geometry.attributes.iPos, b = s.m.geometry.attributes.iRot; for (const t of s.L) { if (r2 && (t.x - x) ** 2 + (t.z - z) ** 2 > r2) continue; a.array.set([t.x, t.y, t.z, t.s], n * 4); b.array.set([0, Math.sin(t.a / 2), 0, Math.cos(t.a / 2)], n * 4); n++; } s.m.geometry.instanceCount = n; a.needsUpdate = b.needsUpdate = true; } },
    update(cam, zoom, hz, q, hide) {
      M.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); fr.setFromProjectionMatrix(M); for (const k of kinds) for (const b of k) b.begin(); const c = cam.position;
      if (!hide) for (const t of list) { const d = Math.hypot(t.x - c.x, t.y + 3 - c.y, t.z - c.z) * zoom; sp.center.set(t.x, t.y + 4.2 * t.s, t.z); sp.radius = 4.4 * t.s; if (!fr.intersectsSphere(sp) || hz && !hz.point(t.x, t.y, t.z, 2.6 * t.s, 8.4 * t.s)) continue; kinds[t.k][d < q.tree ? 0 : d < q.tree * 4 ? 1 : 2].yaw(t.x, t.y, t.z, t.a, t.s, t.col); }
      for (const k of kinds) for (const b of k) b.end();
    } };
}
