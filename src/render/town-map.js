// The light map of the town: lamp light, ground height, indoor roof heights, shop glow. One texture for every material.
import * as THREE from 'three';
import { MAP } from '../shared/map.js';
import { U } from './glsl.js';
export function bakeTownMap() {
  const N = 704, S = 440, px = S / N, f = new Float32Array(N * N * 4), g = MAP.groundAt, ix = x => (x / S + 0.5) * N - 0.5;
  const M = 221, gh = new Float32Array(M * M); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) gh[j * M + i] = g((i / (M - 1) - 0.5) * S, (j / (M - 1) - 0.5) * S);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const u = (i + 0.5) / N * (M - 1), v = (j + 0.5) / N * (M - 1), a = Math.min(M - 2, u | 0), b = Math.min(M - 2, v | 0), s = u - a, t = v - b, k = (j * N + i) * 4; f[k + 1] = (gh[b * M + a] * (1 - s) + gh[b * M + a + 1] * s) * (1 - t) + (gh[(b + 1) * M + a] * (1 - s) + gh[(b + 1) * M + a + 1] * s) * t; f[k + 2] = -20; }
  const splat = (x, z, r, p, ch) => { const i0 = Math.max(0, Math.floor(ix(x - r))), i1 = Math.min(N - 1, Math.ceil(ix(x + r))), j0 = Math.max(0, Math.floor(ix(z - r))), j1 = Math.min(N - 1, Math.ceil(ix(z + r))); for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot((i + 0.5) * px - S / 2 - x, (j + 0.5) * px - S / 2 - z) / r; if (d < 1) { const w = (1 - d * d); f[(j * N + i) * 4 + ch] += p * w * w / (1 + d * d * 2.5); } } };
  for (const p of MAP.props) { if (p.kind === 'lamp') splat(p.x - Math.sin(p.yaw) * 1.5, p.z - Math.cos(p.yaw) * 1.5, 13, 0.95, 0); if (p.kind === 'bus_shelter' || p.kind === 'newsstand' || p.kind === 'market_stall' || p.kind === 'pavilion' || p.kind === 'bandstand') splat(p.x, p.z, 7, 0.7, 0); }
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) for (const z of [149, 157.5, 166]) splat(MAP.X[i] + s * 8.6, z, 10, 0.6, 0);
  for (const h of MAP.buildings) { if (h.open) { for (let x = -24; x <= 24; x += 8) { splat(h.ox + x, 114.5, 8, 0.6, 0); splat(h.ox + x, 125.5, 8, 0.6, 0); } continue; } const shop = h.shop || (h.enter && h.kind !== 'house' && h.kind !== 'depot') || h.kind === 'office'; if (shop) { const n = { N: [0, -1], S: [0, 1], E: [1, 0], W: [-1, 0] }[h.face], k = Math.max(1, Math.round(h.w / 3)); for (let q = 0; q < k; q++) { const o = (q + 0.5) / k * h.w - h.w / 2; splat(h.ox + n[1] * o + n[0] * 1.2, h.oz - n[0] * o + n[1] * 1.2, 5.5, h.id === 'theatre' ? 1.1 : 0.5, 3); } }
    if (h.enter) { const top = h.id === 'apartment' ? h.y + h.h - 0.1 : h.id === 'theatre' ? h.y + 14.6 : h.y + (h.kind === 'house' ? 2.95 : h.groundH - 0.05 || 5); for (let j = Math.ceil(ix(h.z0)); j <= ix(h.z1); j++) for (let i = Math.ceil(ix(h.x0)); i <= ix(h.x1); i++) f[(j * N + i) * 4 + 2] = top; } }
  const d = new Uint16Array(f.length), hf = THREE.DataUtils.toHalfFloat; for (let k = 0; k < f.length; k++) d[k] = hf(f[k]);
  const t = new THREE.DataTexture(d, N, N, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; U.uLamp.value = t;
  const lit = new Uint8Array(256 * 4).fill(255), lt = new THREE.DataTexture(lit, 256, 1, THREE.RGBAFormat); lt.minFilter = lt.magFilter = THREE.NearestFilter; lt.needsUpdate = true; U.uBld.value = lt;
  return { setLit(id, v) { const b = typeof id === 'number' ? id : MAP.B(id)?.index; if (b === undefined) return; const q = v < 0 ? 255 : Math.min(250, Math.round(v * 250)); if (lit[(b + 1) * 4] !== q) { lit[(b + 1) * 4] = q; lt.needsUpdate = true; } } };
}
