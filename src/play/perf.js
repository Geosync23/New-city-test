// Keeps the picture fluid: picks a sensible start level for the device, then trades pixels first, detail second, in both directions.
// Hidden overlay with numbers to read out: long press on the clock (or ?perf, or key P held with Shift).
import { clamp, el } from './util.js';
export function gpuName(gl) { try { const x = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { return ''; } }
/** a guess from what the browser tells: 0 light, 1 phone, 2 rich */
export function probe({ gpu = '', cores = 4, mem = 4, coarse = false, px = 1e6 } = {}) {
  const g = gpu.toLowerCase(), num = +(g.match(/(?:adreno[^\d]*|mali-[gt])(\d+)/)?.[1] || 0);
  if (/swiftshader|llvmpipe|software|basic render/.test(g)) return [0, 'software'];
  if (/adreno/.test(g)) return num >= 730 ? [1, 'phone', 1] : num >= 618 ? [1, 'phone', 0.85] : [0, 'older phone', 0.9];
  if (/mali|immortalis/.test(g)) return /immortalis/.test(g) || num >= 710 ? [1, 'phone', 1] : num >= 76 && num < 100 || num >= 610 ? [1, 'phone', 0.85] : [0, 'older phone', 0.9];
  if (/powervr|vivante|videocore|tegra/.test(g)) return [0, 'older phone', 0.9]; if (/xclipse/.test(g)) return [1, 'phone', 1];
  if (/apple/.test(g)) return coarse ? [1, 'phone', 1] : [2, 'desktop'];
  if (coarse) return [cores >= 8 && mem >= 6 ? 1 : 0, 'phone', 0.9];
  if (/intel|uhd|iris/.test(g)) return [1, 'laptop', px > 2.5e6 ? 0.8 : 1]; return [2, 'desktop'];
}
export function createPerf(G, resize) {
  const gpu = gpuName(G.renderer.getContext()), coarse = globalThis.matchMedia?.('(pointer:coarse)').matches ?? false, [tier, why, start = 1] = probe({ gpu, cores: navigator.hardwareConcurrency, mem: navigator.deviceMemory, coarse, px: innerWidth * innerHeight * (devicePixelRatio || 1) ** 2 });
  const N = 60, win = new Float32Array(N), sorted = new Float32Array(N), hist = new Float32Array(240); let n = 0, hold = 4, good = 0, box = null, tShow = 0, hi = 0, lastEv = '', evT = -9, clock = 0; const caps = [0, 1, 2].map(() => ({ r: 1, until: 0, wait: 25 })), lock = { q: 9, until: 0, wait: 60 }, hitches = []; let bad = 0;
  const P = { gpu, tier, why, res: start, p50: 16, p95: 16, p90: 16, fps: 60, hitches, changes: 0, MIN: [0.55, 0.6, 0.6],
    /** one real frame of raw seconds */
    frame(raw, cpu) {
      const ms = raw * 1000; clock += raw; hist[hi = (hi + 1) % 240] = ms; win[n++ % N] = ms; if (ms > 55 && clock > 3) { hitches.push({ t: clock, ms: Math.round(ms), cpu: Math.round(cpu), why: clock - evT < 1.2 ? lastEv : '' }); if (hitches.length > 30) hitches.shift(); }
      if (n % 15 === 0) { sorted.set(win); sorted.sort(); P.p50 = sorted[N >> 1]; P.p95 = sorted[Math.floor(N * 0.95)]; P.p90 = sorted[Math.floor(N * 0.88)]; let s = 0; for (const v of win) s += v; P.fps = 1000 * N / Math.max(1, s); } if (box && clock > tShow) { tShow = clock + 0.5; draw(cpu); }
      if (G.fixedQuality || document.hidden || G.query.has('test')) return; if ((hold -= raw) > 0 || n < N) return;
      // late frames: fewer pixels, then a lighter level. A steady run on time: try for more, but remember what was too much and wait longer each time
      const late = P.p50 > 19.5 ? 2 : P.p90 > 21 ? 1 : 0, c = caps[G.quality]; bad = late ? bad + raw * late : Math.max(0, bad - raw * 0.5); if (late) good = 0; else good += raw;
      if (bad > 2.2) { bad = 0; const f = late === 2 ? clamp(Math.sqrt(15.5 / P.p50), 0.76, 0.92) : 0.92, r = P.res * f; if (P.res >= c.r - 0.005 || c.r === 1) c.wait = Math.min(480, c.wait * 1.8); c.r = Math.min(c.r, Math.max(P.MIN[G.quality], P.res - 0.05)); c.until = clock + c.wait; if (r > P.MIN[G.quality] - 0.02 && !(G.quality > tier && r < 0.8)) set(G.quality, Math.max(P.MIN[G.quality], r)); else if (G.quality > 0) { lock.q = G.quality; lock.wait = Math.min(900, lock.wait * 2.5); lock.until = clock + lock.wait; set(G.quality - 1, 0.95); } else hold = 5; }
      else if (good > 7) { good = 0; if (clock > c.until) c.r = 1; if (P.res < c.r - 0.02) set(G.quality, Math.min(c.r, P.res + 0.08)); else if (P.res > 0.97 && G.quality < 2 && !(G.quality + 1 >= lock.q && clock < lock.until)) set(G.quality + 1, 0.85); }
    },
    /** the moment before something heavy: do not judge the next second */
    pause(s = 1.5) { hold = Math.max(hold, s); }, toggle(on = !box) { if (!on) { box?.remove(); box = null; return; } box = el('div', 'pl-perf', '', G.playRoot); box.dataset.ui = 1; box.onclick = () => { try { navigator.clipboard.writeText(box.innerText); G.ui?.toast?.('Copied.'); } catch { } }; tShow = 0; },
    report: () => ({ fps: +P.fps.toFixed(0), p50: +P.p50.toFixed(1), p95: +P.p95.toFixed(1), q: G.quality, res: +P.res.toFixed(2), gpu, why, hitches: hitches.slice(-8) }),
  };
  function set(q, r) { P.res = r; P.changes++; good = bad = 0; hold = q === G.quality ? 1.6 : 4; n = 0; if (q !== G.quality) G.setQuality(q); else resize(); }
  function draw(cpu) {
    const w = Math.max(...hist), s = G.world?.stats || G.renderer.info.render, cv = G.renderer.domElement, h = hitches.slice(-3).reverse().map(q => `${q.ms} ms ${q.why ? 'at ' + q.why : ''}`).join('<br>');
    box.innerHTML = `<b>${P.fps.toFixed(0)} fps</b> middle ${P.p50.toFixed(1)} ms, slow ${P.p95.toFixed(1)}, worst ${w.toFixed(0)}<br>Level ${['light', 'medium', 'rich'][G.quality]}${G.fixedQuality ? ' (fixed)' : ''}, pixels ${Math.round(P.res * 100)}% ${cv.width}x${cv.height}<br>Game ${cpu.toFixed(1)} ms, town ${(G.sim?.ms ?? 0).toFixed?.(1) ?? '-'} ms<br>${s.calls} draws, ${Math.round((s.tris ?? s.triangles) / 1000)}k triangles<br>${gpu.replace(/ANGLE \(|\)$/g, '').slice(0, 44)}, ${navigator.hardwareConcurrency || '?'} cores${h ? '<br>Hitches: ' + h : ''}`;
  }
  G.bus.on('*', (d, name) => { if (/^(room|activity:start|enterCar|leaveCar|mode|ride|quality|sim:showStart)$/.test(name)) { lastEv = name + (d?.id ? ' ' + d.id : ''); evT = clock; } });
  // long press on the clock
  let pt = 0; addEventListener('pointerdown', e => { if (e.target?.closest?.('.tick')) pt = setTimeout(() => { pt = 0; P.toggle(); try { navigator.vibrate?.(20); } catch { } }, 900); }, true); for (const t of ['pointerup', 'pointercancel']) addEventListener(t, () => { clearTimeout(pt); pt = 0; }, true); addEventListener('keydown', e => { if (e.code === 'KeyP' && e.shiftKey) P.toggle(); }); if (G.query.has('perf')) P.toggle(true);
  return P;
}
/** compile everything the games and effects will need while the loading screen is still up */
export function prewarm(G) {
  const { THREE } = G, g = new THREE.Group(), tex = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1), geo = new THREE.PlaneGeometry(0.001, 0.001), shown = []; tex.needsUpdate = true; const M = o => new THREE.MeshStandardMaterial({ roughness: 0.75, ...o }), mats = [M({}), M({ map: tex }), M({ map: tex, transparent: true }), M({ emissive: 0xffffff }), M({ vertexColors: true, side: 2, emissive: 0x111111 }), new THREE.MeshBasicMaterial({ color: 0xffffff }), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }), new THREE.LineBasicMaterial({ transparent: true }), ...(G.warmMats || [])];
  { const n = new Float32Array(12).fill(1); geo.setAttribute('color', new THREE.BufferAttribute(n, 3)); } for (const m of mats) { const o = m.isLineBasicMaterial ? new THREE.Line(geo, m) : new THREE.Mesh(geo, m); o.castShadow = o.receiveShadow = !o.isLine; o.frustumCulled = false; g.add(o); }
  G.camera.updateMatrixWorld(); g.position.copy(G.camera.position).add(new THREE.Vector3(0, 0, -2).applyQuaternion(G.camera.quaternion)); G.scene.add(g); for (const o of G.scene.children) if (!o.visible && o !== g) { shown.push(o); o.visible = true; }
  try { G.draw(); } finally { for (const o of shown) o.visible = false; g.removeFromParent(); geo.dispose(); mats.forEach(m => { m.userData.keep = true; }); }
  return mats;   // kept alive: a material that is thrown away takes its program with it
}
