// The town on screen. createWorld(G) builds everything from the shared map and returns the setters other modules use.
import * as THREE from 'three';
import { U, patchMaterial } from './glsl.js';
import { makeTownMaterial } from './material.js';
import { Builder, coarse } from './builder.js';
import { Mega, Horizon, drawTable, place, MEGAV } from './mega.js';
import { createSky } from './sky.js';
import { createPost } from './post.js';
import { bakeTownMap } from './town-map.js';
import { createTrees } from './nature.js';
import * as Gr from './ground.js';
import * as Tw from './town.js';
import { MAP } from '../shared/map.js';
import { rng } from './textures.js';
export { patchMaterial };

// k: reach of small and large things, hi: detailed houses, tree/car: close models, r: sharp shadows around the view
const Q = [
  { hi: 34, k: 0.8, tree: 13, car: 14, sh: 1024, st: 1024, r: 30, far: 1536, post: 'low', every: 9 },
  { hi: 90, k: 1.6, tree: 36, car: 36, sh: 1024, st: 1536, r: 40, far: 2048, post: 'mid', every: 7 },
  { hi: 104, k: 1.9, tree: 38, car: 36, sh: 2048, st: 2048, r: 46, far: 2048, post: 'high', every: 5 },
];
const optional = async (path, f) => { try { return f(await import(path)); } catch (e) { console.error('render part', path, e); return null; } };
const depthMat = (inst, table) => new THREE.ShaderMaterial({ colorWrite: false, side: THREE.DoubleSide, uniforms: table || {}, defines: inst ? { INST: 1 } : table ? { PACKED: 1 } : {}, vertexShader: `${table ? MEGAV : ''}#ifdef INST
  attribute vec4 iPos, iRot; vec3 q4(vec4 q, vec3 v){ return v + 2.0*cross(q.xyz, cross(q.xyz, v) + q.w*v); }
  #endif
  void main(){
  #ifdef PACKED
  vec4 mt = mgT(); vec3 p = mgR(mgP(), mt.w) + mt.xyz;
  #else
  vec3 p = position;
  #endif
  #ifdef INST
  p = q4(iRot, p*iPos.w) + iPos.xyz;
  #endif
  gl_Position = projectionMatrix*viewMatrix*vec4(p, 1.0); }`, fragmentShader: 'void main(){ gl_FragColor = vec4(1.0); }' });

/** view volume for spheres and boxes */
class View {
  constructor() { this.f = new THREE.Frustum(); this.m = new THREE.Matrix4(); }
  set(cam) { this.m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.f.setFromProjectionMatrix(this.m); return this; }
  sphere(x, y, z, r) { for (const p of this.f.planes) if (p.normal.x * x + p.normal.y * y + p.normal.z * z + p.constant < -r) return false; return true; }
  box(b) { for (const p of this.f.planes) { const n = p.normal; if (n.x * (n.x > 0 ? b.x1 : b.x0) + n.y * (n.y > 0 ? b.y1 : b.y0) + n.z * (n.z > 0 ? b.z1 : b.z0) + p.constant < 0) return false; } return true; }
}

export async function createWorld(G) {
  const { renderer, scene, camera } = G, breathe = (p, t) => { G.ui?.loading?.(p, t); return new Promise(r => setTimeout(r, 0)); };
  renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false; camera.far = 1400; camera.near = 0.12;
  const sky = createSky(renderer, scene), townMap = bakeTownMap(), post = createPost(renderer), mega = new Mega(), movers = [], table = drawTable(), matCut = makeTownMaterial({ mega: true, table }), matPlain = makeTownMaterial({ cut: false, front: true, mega: true, table }), movCut = makeTownMaterial({ mega: true }), movPlain = makeTownMaterial({ cut: false, front: true, mega: true }), mat = makeTownMaterial(); await breathe(0.4, 'Paving the hills');
  const take = (b, o) => { mega.add(b, o); b.clear(); }, flat = { cast: 0 };
  { const b = new Builder(); b.bld[1] = 2; Gr.streets(b, () => take(b, flat)); Gr.zebras(b); take(b, flat); b.bld[1] = 0; Gr.bridges(b, () => take(b, { cast: 1 })); take(b, { cast: 1 }); Gr.railings(b, () => take(b, { cast: 2, far: 95, scaled: 1 })); take(b, { cast: 2, far: 95, scaled: 1 }); }
  { const r = rng(3); for (const q of MAP.blocks) { const b = new Builder(); b.bld[1] = 2; Gr.blockGround(b, q, r); q.park || q.r === 4 ? mega.split(b, 34, { cast: 1 }) : take(b, { cast: 1 }); } const b = new Builder(); b.bld[1] = 2; Gr.paths(b, () => take(b, { cast: 0, far: 150, scaled: 1 })); take(b, { cast: 0, far: 150, scaled: 1 }); } await breathe(0.5, 'Raising the houses');
  let hn = 0; for (const h of MAP.buildings) { if (h.enter || h.kind === 'landmark' || h.id === 'markethall') continue; const b = new Builder(); Tw.house(b, h); take(b, { hi: h.index, cast: 2 }); Tw.houseFar(b, h); take(b, { lo: h.index, cast: 1 }); if (++hn % 24 === 0) await breathe(0.5 + hn * 0.0007, 'Raising the houses'); }
  { const b = new Builder(), o = { cast: 0, far: 38, scaled: 1 }; Tw.plates(b, () => take(b, o)); take(b, o); }
  for (const h of MAP.buildings) { if (h.kind !== 'landmark' && h.id !== 'markethall' && !(h.enter && !h.open)) continue; const near = new Builder(), far = coarse(new Builder(), 0.3); if (h.enter) { Tw.special(near, h.id); Tw.special(far, h.id); } else { Tw.landmark(near, h); Tw.landmark(far, h); } take(near, { hi: h.index, own: h.id, cast: 2 }); take(far, { lo: h.index, own: h.id, cast: 1 }); } await breathe(0.65, 'Planting trees');
  const trees = createTrees(scene), parts = [], horizon = new Horizon(), view = new View(), ctx = { G, scene, mega, movers, mat, matMega: movCut, sky, townMap, MAP, U };
  for (const [p, f] of [['./scenery.js', m => m.createScenery(ctx)], ['./props.js', m => m.createProps(ctx)], ['./interior.js', m => m.createInteriors(ctx)], ['./decor.js', m => m.createDecor(ctx)], ['./dynamic.js', m => m.createDynamic(ctx)], ['./vehicles.js', m => m.createVehicles(ctx)], ['./stage.js', m => m.createStage(ctx)], ['./ambient.js', m => m.createAmbient(ctx)]]) { const r = await optional(p, f); if (r) parts.push(r); await breathe(0.7, 'Setting the tables'); }
  mega.build(); const main = mega.view(matCut, table); scene.add(main);
  // the same pieces once more for the two fixed shadow maps
  const tN = drawTable(), tF = drawTable(), dA = depthMat(false), dI = depthMat(true), nearScene = new THREE.Scene(), farScene = new THREE.Scene(), nearSel = mega.view(depthMat(false, tN), tN), farSel = mega.view(depthMat(false, tF), tF), treeSh = trees.shadowMeshes(dI); for (const q of [nearScene, farScene]) q.matrixAutoUpdate = false; nearScene.add(nearSel, ...treeSh); farScene.add(farSel); for (const m of movers) { m.shadow = m.mov.view(dA); nearScene.add(m.shadow); }
  const closed = parts.find(p => p.closed)?.closed || new Set(), occluders = MAP.buildings.filter(h => !h.open && (!h.enter || h.id === 'theatre' || h.id === 'depot') && !['greenhouse', 'observatory'].includes(h.id)).map(h => ({ x0: h.x0 + 0.3, x1: h.x1 - 0.3, z0: h.z0 + 0.3, z1: h.z1 - 0.3, top: h.y + h.h - 0.2 })), isHi = new Uint8Array(256);

  let q = Q[G.quality ?? 2], cutting = null, sunT = 0, cutK = 0, cutRoom = null, coneK = 0, own = null, sealed = false; const focus = new THREE.Vector3(), v = new THREE.Vector3(), shAt = new THREE.Vector3(1e9, 0, 0), shStat = { tris: 0, n: 0 };
  const boxD = (p, x, y, z) => { const a = Math.max(p.x0 - x, x - p.x1, 0), b = Math.max(p.y0 - y, y - p.y1, 0), c = Math.max(p.z0 - z, z - p.z1, 0); return Math.sqrt(a * a + b * b + c * c); };
  /** is a room worth drawing from here */
  function roomSeen(p, c, iso) { const r = cutRoom; if (p.inner !== own) return !own && boxD(p, c.x, c.y, c.z) < 17 * q.k + 6 && p.inner !== 'depot'; if (!p.room && !p.shaft) return true; if (p.shaft) return !iso; const m = p.room; if (own === 'apartment' && r && (m.y1 < r.y0 - 1 || m.y0 > r.y1 + 1)) return false; if (iso) return true; if (m === r || own !== 'theatre') return true; if (m.id === 'theatre' && r && /hall|stage|bar|cloak|box/.test(r.id)) return true; if (r?.id === 'theatre' && /bar|cloak|box|hall/.test(m.id)) return true; const pair = r ? r.id + '|' + m.id : ''; if (/hall\|theatre\.stage|stage\|theatre\.hall|stage\|theatre\.dock|dock\|theatre\.stage/.test(pair)) return true; return boxD(p, c.x, c.y, c.z) < 5; }
  /** does something small (lamp, awning, stall) stand between the camera and the view point? then the fading material is needed */
  function blocked(a, b) { const m = 0.55, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z; for (const p of mega.parts) { if (!p.cast || !p.scaled && p.hi === undefined || p.inner) continue; if (p.hi !== undefined) { if (!isHi[p.hi]) continue; if (boxD(p, a.x, a.y, a.z) < 1.2) return true; continue; } let t0 = 0, t1 = 1, ok = true; for (const [o, d, l, h] of [[a.x, dx, p.x0, p.x1], [a.y, dy, p.y0, p.y1], [a.z, dz, p.z0, p.z1]]) { if (Math.abs(d) < 1e-6) { if (o < l - m || o > h + m) { ok = false; break; } continue; } let u = (l - m - o) / d, v = (h + m - o) / d; if (u > v) [u, v] = [v, u]; t0 = Math.max(t0, u); t1 = Math.min(t1, v); if (t0 > t1) { ok = false; break; } } if (ok) return true; } for (const m of movers) for (const p of m.mov.parts) if (p.door && p.on && boxD(p, a.x, a.y, a.z) < 1.7) return true; return false; }
  // ---- fixed shadows as a queue of small jobs, a few ten thousand triangles per frame
  const jobs = [], CH = 17000; let nearBusy = false;
  const slices = (m, sc, map) => { // long runs are cut too: starts are byte offsets into a 32 bit index
    const A = m._multiDrawStarts, B = m._multiDrawCounts, n = m._multiDrawCount, out = []; let S = [], N = [], D = [], t = 0;
    const flush = () => { if (!S.length) return; const s0 = Int32Array.from(S), c0 = Int32Array.from(N), d0 = Float32Array.from(D); out.push({ t, f: () => { const k = m._multiDrawCount; only(sc, m); m._multiDrawStarts = s0; m._multiDrawCounts = c0; m._multiDrawCount = s0.length; m.visible = true; if (m.table) place(m.table, d0, d0.length / 4); map.draw(sc); m._multiDrawStarts = A; m._multiDrawCounts = B; m._multiDrawCount = k; } }); S = []; N = []; D = []; t = 0; };
    for (let i = 0; i < n; i++) { let o = A[i], c = B[i]; while (c > 0) { const k = Math.min(c, Math.max(3, (CH - t) * 3)); S.push(o); N.push(k); if (i < m.nI) D.push(m.D[i * 4], m.D[i * 4 + 1], m.D[i * 4 + 2], m.D[i * 4 + 3]); t += k / 3; o += k * 4; c -= k; if (t >= CH) flush(); } } flush(); return out; };
  const only = (sc, m) => { for (const c of sc.children) c.visible = c === m; };
  function nearJobs() {
    const f = focus, r = q.r, hi2 = 26 * 26, map = sky.nearMap, nc = map.cam; trees.shadowSelect(f.x, f.z, (r * 1.5) ** 2); shAt.copy(f); nc.left = nc.bottom = -r; nc.right = nc.top = r; nc.position.copy(f).addScaledVector(U.uSunDir.value, 200); nc.lookAt(f); map.begin(q.st); const nv = new View().set(nc), me = own; nearBusy = true;
    let t = mega.select(nearSel, p => { if (!p.cast || p.cast === 3 || !nv.box(p)) return false; if (p.inner) return p.inner === me; const d2 = (Math.max(p.x0 - f.x, f.x - p.x1, 0)) ** 2 + (Math.max(p.z0 - f.z, f.z - p.z1, 0)) ** 2; return p.hi !== undefined ? d2 < hi2 : p.lo !== undefined ? d2 >= hi2 : true; });
    for (const m of movers) t += m.mov.select(m.shadow, p => p.on && p.door && boxD(p, f.x, f.y, f.z) < 25); jobs.push(...slices(nearSel, nearScene, map)); for (const m of movers) jobs.push(...slices(m.shadow, nearScene, map));
    let set = [], n = 0; const flush = () => { if (!set.length) return; const L = set; jobs.push({ t: n, f: () => { only(nearScene, null); for (const m of L) m.visible = true; map.draw(nearScene); } }); set = []; n = 0; }; for (const m of treeSh) { const c = m.geometry.index.count / 3 * m.geometry.instanceCount; if (!c) continue; if (n + c > CH) flush(); set.push(m); n += c; t += c; } flush(); jobs.push({ t: 0, f: () => { map.end(); nearBusy = false; } }); shStat.tris = t; shStat.n++;
  }
  function sunJobs(hour) { sky.hour(hour, true); const map = sky.farMap, c = map.cam; c.position.copy(U.uSunDir.value).multiplyScalar(560); c.position.y += 15; c.lookAt(0, 15, 0); map.begin(q.far); mega.select(farSel, p => (p.cast === 1 || p.cast === 3) && p.hi === undefined && !p.inner); jobs.push(...slices(farSel, farScene, map), { t: 0, f: () => map.end() }); nearJobs(); }
  function runJobs(all) { let t = 0; while (jobs.length && (all || t === 0 || t + jobs[0].t <= CH * 1.1)) { const j = jobs.shift(); j.f(); t += j.t; } }
  function shadows(hour) {
    const d2 = (focus.x - shAt.x) ** 2 + (focus.z - shAt.z) ** 2 + (focus.y - shAt.y) ** 2, lost = d2 > (G.cam?.free && shAt.x < 1e8 ? 1e9 : (q.r * 0.9) ** 2); if (lost) { jobs.length = 0; nearBusy = false; sunJobs(hour); sunT = q.every; runJobs(true); return; }
    if (!jobs.length) { if (sunT <= 0) { sunJobs(hour); sunT = q.every; } else if (nearDirty || d2 > (q.r * 0.26) ** 2) { nearDirty = false; nearJobs(); } } runJobs(false);
  }
  let nearDirty = false;
  // ---- weather: eased towards what the simulation says; W.testWeather overrides it in tests
  const wx = { rain: 0, wet: 0, wind: 0.2, cloud: 0.2, fog: 0 }; let wxOn = false;
  function weather(dt) { const s = W.testWeather || G.sim?.weather; if (s) { const k = wxOn && !W.testWeather ? 1 - Math.exp(-dt * 0.5) : 1; for (const n in wx) { const v = +s[n]; if (isFinite(v)) wx[n] += (Math.max(0, Math.min(1, v)) - wx[n]) * k; } wxOn = true; } U.uWx.value.set(wx.rain, wx.wet, wx.wind, wx.cloud); sky.state.fog = wx.fog; W.rain = wx.rain; W.weather = wx; }
  const W = {
    parts: {}, townMap, sky, post, mega, horizon, patch: patchMaterial, setLit: townMap.setLit, lit: townMap.setLit, U, mat,
    setQuality(n) { q = Q[n] || Q[2]; q.view = view; post.setTier(q.post); jobs.length = 0; nearBusy = false; shAt.set(1e9, 0, 0); },
    resize(w, h, dpr) { renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); post.resize(Math.round(w * dpr), Math.round(h * dpr)); },
    /** true when a thing of radius r and height h at x,y,z can be on screen (view and houses considered) */
    sees: (x, y, z, r = 1, h = 2) => view.sphere(x, y + h / 2, z, r + h / 2) && horizon.point(x, y, z, r, h),
    update(dt) {
      U.uTime.value = (U.uTime.value + dt) % 3600; const hour = W.testHour ?? (G.clock?.min ?? 600) / 60; W.hour = hour;
      focus.copy(G.cam?.focus || v.set(0, 8, 0)); U.uFocus.value.copy(focus); sunT -= dt; weather(dt); sky.hour(hour, false);
      // cutaway of the house we are in, and a hole through houses that hide the player
      const cam = G.cam || {}, room = cam.inside ? MAP.rooms.find(r => r.id === cam.inside) : null, inRoom = room && !room.open ? room : null, iso = cam.mode === 'iso' && G.player?.state !== 'drive' && !cam.shots?.length;
      if (inRoom) { cutRoom = inRoom; const h = MAP.B(inRoom.b), high = inRoom.y1 - inRoom.y0; U.uCutR.value.set(h.x0 - 1.8, h.z0 - 1.8, h.x1 + 1.8, h.z1 + 2.6); const fy = Math.floor((focus.y - 1.2 - inRoom.y0) / 4) * 4; U.uCutY.value.x = inRoom.y0 + Math.max(0, high > 6 ? fy : 0); U.uCutY.value.y = Math.min(inRoom.y1 - 0.06, inRoom.y0 + Math.max(0, high > 6 ? fy : 0) + (high > 6 ? 8.5 : 2.75)); U.uCutY.value.w = 1.05; }
      if (inRoom) { const R = inRoom, w = R.x1 - R.x0, d = R.z1 - R.z0, H = R.y1 - R.y0; U.uRmB.value.set(R.x1, R.y1, R.z1, 1); if (H < 5.2) { U.uRmA.value.set(R.x0, R.y0, R.z0, 5.5); U.uRmC.value.set(Math.max(1, Math.round(w / 4.5)), Math.max(1, Math.round(d / 4.5)), R.y1 - 0.7, 0.95); } else if (H < 8.2) { U.uRmA.value.set(R.x0, R.y0, R.z0, 16); U.uRmC.value.set(Math.max(1, Math.round(w / 6.6)), Math.max(1, Math.round(d / 5.6)), R.y1 - 2, 0.95); } else { U.uRmA.value.set(R.x0, R.y0, R.z0, 95); U.uRmC.value.set(1, 1, R.y1 - 4.2, 1.25); } } else U.uRmB.value.w = 0;
      const o0 = own; own = inRoom ? inRoom.b : null; if (own !== o0) nearDirty = true; sealed = !!(inRoom && !iso && closed.has(inRoom.id));
      const want = inRoom && iso ? 1 : 0; cutK += Math.sign(want - cutK) * Math.min(Math.abs(want - cutK), dt * 4); U.uCutY.value.z = cutK * 1.02; U.uPivot.value.copy(focus);
      const thru = !iso && !G.cam?.free && G.cam?.through ? 1 : 0, cone = iso || thru ? 1 : 0; coneK += Math.sign(cone - coneK) * Math.min(Math.abs(cone - coneK), dt * (iso ? 3 : thru ? 30 : 6)); U.uCone.value = coneK;
      W.cut = cutK; W.cutRoom = cutRoom; for (const p of parts) p.update?.(dt, focus, q);
    },
    render() {
      camera.updateMatrixWorld(); camera.matrixWorldInverse.copy(camera.matrixWorld).invert(); renderer.info.reset(); const c = camera.position, f = focus, free = G.cam?.free || 0, iso = !free && G.cam?.mode === 'iso', inside = !!G.cam?.inside; v.set(c.x - f.x, 0, c.z - f.z).normalize(); U.uCamH.value.set(v.x, v.z);
      if (free) U.uPivot.value.copy(f).sub(c).setLength(0.5).add(c); // from above no tree has to give way
      shadows(W.hour ?? 10);
      const st = renderer.info.render.triangles, sc = renderer.info.render.calls, zoom = q.zoom = Math.tan(camera.fov * Math.PI / 360) / 0.4663, dist = c.distanceTo(f), t0 = performance.now(); view.set(camera);
      if (cutK > 0.01 || coneK > 0.01) horizon.on = false; else horizon.build(c.x, c.y, c.z, occluders);
      const K = q.k, need = cutK > 0.001 || coneK > 0.001 || !free && blocked(c, f); if (need !== cutting) { cutting = need; main.material = need ? matCut : matPlain; for (const m of movers) m.mesh.material = need ? movCut : movPlain; }
      mega.select(main, p => {
        if (p.inner) return roomSeen(p, c, iso) && view.box(p); if (sealed || p.own && p.own === own && closed.has(cutRoom?.id) && !iso) return false;
        const h = p.hi ?? p.lo; if (h !== undefined) { if (p.hi !== undefined) { const d = boxD(p, c.x, c.y, c.z) * zoom; isHi[h] = d < q.hi + (isHi[h] ? 3 : 0) ? 1 : 0; if (!isHi[h]) return false; } else if (isHi[h]) return false; }
        else if (p.roof) { if (iso && f.y > p.y0 - 3.5 && f.x > p.x0 - 12 && f.x < p.x1 + 14 && Math.abs(f.z - 120) < 14) return false; }
        else if (p.scaled && boxD(p, c.x, c.y, c.z) * zoom > p.far * K) return false;
        return view.box(p) && (p.open || horizon.sees(p));
      });
      for (const m of movers) m.mov.select(m.mesh, p => { const d = boxD(p, c.x, c.y, c.z) * zoom; return m.ok(p, d / K) && (!sealed || (p.door?.d.b ?? p.lift?.b) === own) && view.box(p) && horizon.sees(p); });
      trees.update(camera, zoom, horizon, q, sealed); { const f = wx.fog, r = wx.rain; U.uFog.value.x = 120 * (1 - f * 0.96) * (1 - r * 0.6); U.uFog.value.y = 900 - 740 * f - 380 * r * (1 - f); if (free) { U.uFog.value.x += 60 + free * 0.5; U.uFog.value.y += 150 + free * 0.6; } } sky.near(f, Math.min(q.r, Math.max(inside ? 12 : 22, dist * 0.8)), q.sh);
      for (const p of parts) p.render?.(camera, f, q); W.pickMs = performance.now() - t0; renderer.shadowMap.autoUpdate = true; post.render(scene, camera, dist, free ? 4000 : iso ? Math.max(9, dist * 0.42) : 400, inside ? 1 : iso ? 0 : 0.6, null);
      W.stats = { calls: renderer.info.render.calls - sc, tris: renderer.info.render.triangles - st, once: { calls: sc, tris: Math.round(st) }, pickMs: +W.pickMs.toFixed(2) };
    },
    /** first floor or ground under a ray that the cutaway leaves visible */
    pick(r) { const o = r.origin || r.ray?.origin, d = r.direction || r.ray?.direction; if (!o) return null; let y = o.y; for (let t = 0; t < 400; t += 0.25) { const x = o.x + d.x * t, z = o.z + d.z * t; y = o.y + d.y * t; if (cutK > 0.5 && y > U.uCutY.value.y) continue; const f = MAP.floorAt(x, y, z); if (f.y >= y - 0.02) return { x, y: f.y, z, b: f.b, room: f.room }; } return null; },
    block(a, b) { const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 0.2); for (let k = 1; k <= n; k++) { const t = k / n, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, z = a.z + (b.z - a.z) * t; for (const s of MAP.solidsNear(x, z)) { if (s.thin || y < s.y0 || y > s.y1) continue; const dx = x - s.x, dz = z - s.z; if (Math.abs(dx * s.c - dz * s.s) < s.hx + 0.12 && Math.abs(dx * s.s + dz * s.c) < s.hz + 0.12) return (k - 1) / n; } } return 1; },
  };
  for (const p of parts) if (p.api) for (const k in p.api) W[k] = p.api[k]; G.world = G.world || W; W.setQuality(G.quality ?? 2);
  /** what the last picture was made of, for tests */
  W.tally = () => { const r = {}; main.log = []; W.render(); for (const p of main.log) { const n = p.inner ? 'room ' + (p.room?.id || p.inner) : p.own ? 'place ' + p.own + (p.hi !== undefined ? ' hi' : ' lo') : p.hi !== undefined ? 'houses hi' : p.lo !== undefined ? 'houses lo' : p.scaled ? 'things' : 'ground and scenery'; r[n] = (r[n] || 0) + p.count / 3; } main.log = null; scene.traverse(o => { if (o.isMesh && o.visible && !o.isBatchedMesh && o.geometry.index) { const n = o.parent?.name || o.material.name || (o.geometry.isInstancedBufferGeometry ? 'instances' : 'other'); r[n] = (r[n] || 0) + o.geometry.index.count / 3 * (o.geometry.isInstancedBufferGeometry ? o.geometry.instanceCount : o.count ?? 1); } }); return Object.entries(r).sort((a, b) => b[1] - a[1]).slice(0, 9).map(e => e[0] + ' ' + (e[1] / 1000).toFixed(0) + 'k').join(', '); };
  /** bytes on the graphics card: buffers, textures, render targets */
  W.memory = () => { let b = mega.bytes; for (const m of movers) b += m.mov.bytes; const seen = new Set(); scene.traverse(o => { const g = o.geometry; if (!g || seen.has(g) || g === mega.g) return; seen.add(g); for (const k in g.attributes) { const a = g.attributes[k]; if (!seen.has(a)) { seen.add(a); b += a.count * a.itemSize * (a.array?.BYTES_PER_ELEMENT || 4); } } if (g.index && !seen.has(g.index)) { seen.add(g.index); b += g.index.count * 4; } }); const px = (w, h, B) => w * h * B; let t = px(704, 704, 8) + 3 * px(256, 256, 4) * 1.33 + px(q.far, q.far, 4) + px(q.st, q.st, 4) + px(q.sh, q.sh, 4) * 2; return { buffersMB: +(b / 1048576).toFixed(1), texturesMB: +(t / 1048576).toFixed(1), screenMB: +(post.bytes() / 1048576).toFixed(1) }; };
  /** vertices, triangles per kind of piece, for tests */
  W.bufferTally = () => { const r = {}; for (const p of mega.parts) { const k = p.hi !== undefined ? 'houses near' : p.lo !== undefined ? 'houses far' : p.inner ? 'inside ' + p.inner : p.own ? 'shell ' + p.own : p.scaled ? 'small things' : 'ground and rest', e = r[k] ||= [0, 0]; e[0] += p.nv; e[1] += p.nv ? p.count / 3 : 0; } return r; };
  // draw both material sets once behind the loading screen, so that nothing stutters later
  try { await breathe(0.75, 'Polishing the windows'); const p0 = camera.position.clone(), q0 = camera.quaternion.clone(), f0 = focus.clone(); post.resize(64, 64); camera.position.set(30, 40, 75); camera.lookAt(0, 8, 10); W.hour = 10; focus.set(0, 8, 20); U.uFocus.value.copy(focus); for (const k of [1, 0]) { coneK = k; W.render(); await breathe(0.77, 'Polishing the windows'); } camera.position.copy(p0); camera.quaternion.copy(q0); focus.copy(f0); shAt.set(1e9, 0, 0); } catch (e) { console.error('warm-up', e); }
  return W;
}
