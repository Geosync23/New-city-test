// Instanced batches of town geometry: position+scale, quaternion, tint per instance.
import * as THREE from 'three';
import { makeTownMaterial, makeTownDepth } from './material.js';
let mat = null, depth = null;
export const instMaterial = () => mat || (mat = makeTownMaterial({ inst: true }));
export class Batch {
  constructor(scene, geo, cap, { shadow = true, order = 0 } = {}) {
    const g = this.g = new THREE.InstancedBufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]); g.setIndex(geo.index); g.instanceCount = 0; this.cap = 0; this.n = 0;
    this.mesh = new THREE.Mesh(g, instMaterial()); this.mesh.customDepthMaterial = depth || (depth = makeTownDepth()); this.mesh.castShadow = shadow; this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.renderOrder = order; this.mesh.visible = false; scene.add(this.mesh); this.grow(cap); this.tris = geo.index.count / 3;
  }
  grow(cap) { const o = this.pos; this.cap = cap; const mk = (n, T, norm) => { const a = new THREE.InstancedBufferAttribute(new T(cap * 4), 4, norm); a.setUsage(THREE.DynamicDrawUsage); this.g.setAttribute(n, a); return a; }; const op = this.pos?.array, or = this.rot?.array, oc = this.col?.array; this.pos = mk('iPos', Float32Array); this.rot = mk('iRot', Float32Array); this.col = mk('iCol', Uint8Array, true); if (o) { this.pos.array.set(op); this.rot.array.set(or); this.col.array.set(oc); this.g.dispose(); } }
  begin() { this.n = 0; }
  put(x, y, z, s, qx, qy, qz, qw, color = 0xffffff, seed = 0) { if (this.n >= this.cap) this.grow(this.cap * 2); const i = this.n++ * 4, p = this.pos.array, r = this.rot.array, c = this.col.array; p[i] = x; p[i + 1] = y; p[i + 2] = z; p[i + 3] = s; r[i] = qx; r[i + 1] = qy; r[i + 2] = qz; r[i + 3] = qw; c[i] = color >> 16 & 255; c[i + 1] = color >> 8 & 255; c[i + 2] = color & 255; c[i + 3] = seed & 255; }
  yaw(x, y, z, a, s = 1, color, seed) { this.put(x, y, z, s, 0, Math.sin(a / 2), 0, Math.cos(a / 2), color, seed); }
  end() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) for (const a of [this.pos, this.rot, this.col]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true; } }
}
/** draws into the moving shadow map only */
let ghost = null; export function shadowOnly(b) { b.mesh.material = ghost || (ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); b.mesh.castShadow = true; b.mesh.onBeforeShadow = () => { b.g.instanceCount = b.n; }; b.mesh.onBeforeRender = () => { b.g.instanceCount = 0; }; return b; }
const E = new THREE.Euler(0, 0, 0, 'YXZ'), Q = new THREE.Quaternion();
export const quat = (yaw, pitch = 0, roll = 0) => Q.setFromEuler(E.set(pitch, yaw, roll));
