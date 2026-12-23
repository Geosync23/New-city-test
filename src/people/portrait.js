// Little studio: renders a person's real face into a picture for dialogue, contacts and the wardrobe.
import * as THREE from 'three';
import { createCrowd } from './crowd.js';
import { createAvatar } from './avatar.js';
export function createPortraits(renderer) {
  let S = null; const cache = new Map(), N = 208;
  function studio() {
    const scene = new THREE.Scene(), crowd = createCrowd(scene, { max: 4, shadows: false }), rt = new THREE.WebGLRenderTarget(N * 2, N * 2, { type: THREE.HalfFloatType, samples: 0 }), cam = new THREE.PerspectiveCamera(16, 1, 0.1, 20);
    scene.add(new THREE.HemisphereLight(0xdfe8ff, 0xd8a878, 2.0)); const k = new THREE.DirectionalLight(0xffe6c4, 3.0); k.position.set(-2, 2.5, -4); scene.add(k); const b = new THREE.DirectionalLight(0xbfd8ff, 2.4); b.position.set(3, 2, 3); scene.add(b);
    return { scene, crowd, rt, cam, a: null, buf: new Uint16Array(N * N * 16), cv: Object.assign(document.createElement('canvas'), { width: N, height: N }) };
  }
  const lut = new Uint8ClampedArray(65536), half = THREE.DataUtils.fromHalfFloat; for (let i = 0; i < 65536; i++) { let v = half(i); if (!(v > 0)) v = 0; v = v * 0.92; v = (v * (2.51 * v * 0.36 + 0.03 * 1.6)) / (v * (2.43 * v * 0.36 + 0.59 * 0.6) + 0.14 * 0.36); v = Math.min(1, v); lut[i] = 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055); }
  function draw(look, mood, full) {
    S ||= studio(); S.a ? S.a.setLook(look) : (S.a = createAvatar(S.crowd, 0, look), S.scene.add(S.a.root)); const p = S.a.person, m = { happy: [0.92, 0.3, 0.1], sad: [-0.7, -0.5, 0.9], surprised: [0.1, 1, 0], cross: [-0.45, -0.9, -0.7], love: [1, 0.5, 0.2], wink: [0.9, 0.3, 0], tired: [-0.1, -0.25, 0.4] }[mood] || [0.35, 0.05, 0];
    S.a.root.rotation.y = 0.32; S.a.mood(mood); p.f = [...m]; p.gz = [0.15, 0]; p.gt = 9; p.bt = 9; p.bl = 0; p.t = 3; p.look = null; const H = look.height;
    if (full) { S.cam.position.set(0, 1.15, -6.9 * Math.max(0.75, H)); S.cam.lookAt(0, 0.885 * H, 0); } else { S.cam.position.set(0, 1.60 * H, -2.45 * (look.age < 13 ? 0.95 : 1)); S.cam.lookAt(0, 1.50 * H, 0); } S.cam.updateMatrixWorld();
    for (let i = 0; i < 6; i++) { S.a.pose({ dt: 0.05, state: 'idle' }); p.gaze = [0.12, 0.02]; S.crowd.update(0.05, S.cam); }
    const old = renderer.getRenderTarget(), al = renderer.getClearAlpha(), cc = renderer.getClearColor(new THREE.Color()), sh = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setClearColor(0, 0); renderer.setRenderTarget(S.rt); renderer.clear(); renderer.render(S.scene, S.cam); renderer.readRenderTargetPixels(S.rt, 0, 0, N * 2, N * 2, S.buf); renderer.setRenderTarget(old); renderer.setClearColor(cc, al); renderer.shadowMap.autoUpdate = sh;
    const cx = S.cv.getContext('2d'), im = cx.createImageData(N, N), d = im.data, b = S.buf, W = N * 2; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const o = (y * N + x) * 4; let r = 0, g = 0, l = 0, a = 0; for (let k = 0; k < 4; k++) { const q = ((W - 1 - (y * 2 + (k >> 1))) * W + x * 2 + (k & 1)) * 4; if (half(b[q + 3]) > 0.5) { r += lut[b[q]]; g += lut[b[q + 1]]; l += lut[b[q + 2]]; a++; } } if (a) { d[o] = r / a; d[o + 1] = g / a; d[o + 2] = l / a; d[o + 3] = a * 63.75; } } cx.putImageData(im, 0, 0); return S.cv.toDataURL('image/png');
  }
  return {
    get(look, mood = 'neutral', key = null) { const k = (key ?? JSON.stringify(look)) + '|' + mood; let v = cache.get(k); if (!v) { try { v = draw(look, mood, mood === 'full'); } catch (e) { console.warn('portrait', e); v = ''; } cache.set(k, v); } return v; },
    clear(key) { for (const k of [...cache.keys()]) if (!key || k.startsWith(key + '|')) cache.delete(k); },
  };
}
