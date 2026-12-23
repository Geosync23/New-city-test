// The town on screen. createWorld(G) builds everything from the shared map and returns the setters other modules use.
import * as THREE from 'three';
import { U, patchMaterial } from './glsl.js';
import { makeTownMaterial } from './material.js';
import { Builder } from './builder.js';
import { createSky } from './sky.js';
import { createPost } from './post.js';
import { bakeTownMap } from './town-map.js';
import { createTrees } from './nature.js';
import * as Gr from './ground.js';
import * as Tw from './town.js';
import { MAP } from '../shared/map.js';
import { rng } from './textures.js';
export { patchMaterial };

const Q = [{ near: 55, far: 700, sh: 1024, r: 34, post: 'low', tree: 45 }, { near: 82, far: 900, sh: 1536, r: 44, post: 'mid', tree: 65 }, { near: 110, far: 1200, sh: 2048, r: 52, post: 'high', tree: 90 }];
const optional = async (path, f) => { try { return f(await import(path)); } catch (e) { console.error('render part', path, e); return null; } };

export async function createWorld(G) {
  const { renderer, scene, camera } = G, breathe = (p, t) => { G.ui?.loading?.(p, t); return new Promise(r => setTimeout(r, 0)); };
  renderer.toneMapping = THREE.NoToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false; camera.far = 1400; camera.near = 0.12;
  const sky = createSky(renderer, scene), townMap = bakeTownMap(), post = createPost(renderer), mat = makeTownMaterial(), matPlain = makeTownMaterial({ cut: false }), matHouse = makeTownMaterial({ cut: false, front: true }); let cutting = null; await breathe(0.4, 'Paving the hills');
  const group = new THREE.Group(); group.name = 'town'; group.matrixAutoUpdate = false; scene.add(group); const chunks = [], casters = []; let plates = null;
  const mesh = (b, o = {}) => { const m = new THREE.Mesh(b.geometry(), mat); m.castShadow = o.shadow !== false; m.receiveShadow = true; m.matrixAutoUpdate = false; m.geometry.computeBoundingSphere(); group.add(m); m.userData.tris = b.tris; return m; };
  // ground
  { const b = new Builder(); b.bld[1] = 2; Gr.streets(b); mesh(b, { shadow: false }); } { const b = new Builder(); Gr.bridges(b); Gr.railings(b); casters.push(mesh(b)); }
  for (const half of [0, 1]) { const b = new Builder(), r = rng(3); b.bld[1] = 2; MAP.blocks.forEach((q, i) => { if ((i & 1) === half) Gr.blockGround(b, q, r); }); if (half) Gr.paths(b); casters.push(mesh(b)); } await breathe(0.5, 'Raising the houses');
  // houses per block, two levels of detail
  for (const q of MAP.blocks) {
    const list = MAP.buildings.filter(h => !h.enter && h.kind !== 'landmark' && h.id !== 'markethall' && h.x > q.x0 && h.x < q.x1 && h.z > q.z0 && h.z < q.z1); if (!list.length) continue;
    const hi = new Builder(), lo = new Builder(); for (const h of list) { Tw.house(hi, h); Tw.houseFar(lo, h); } const c = { q, hi: mesh(hi), lo: mesh(lo), near: false }; c.hi.userData.house = c.lo.userData.house = true; c.hi.visible = false; chunks.push(c); casters.push(c.lo); await breathe(0.5 + chunks.length * 0.008, 'Raising the houses');
  }
  { const b = new Builder(); Tw.plates(b); plates = mesh(b, { shadow: false }); }
  { const b = new Builder(); for (const h of MAP.buildings) if (h.kind === 'landmark' || h.id === 'markethall') Tw.landmark(b, h); casters.push(mesh(b)); }
  for (const h of MAP.buildings) if (h.enter && !h.open) { const b = new Builder(); Tw.special(b, h.id); casters.push(mesh(b)); } await breathe(0.65, 'Planting trees');
  const trees = createTrees(scene), parts = [], ctx = { G, scene, group, mesh, mat, casters, sky, townMap, MAP, U };
  for (const [p, f] of [['./scenery.js', m => m.createScenery(ctx)], ['./props.js', m => m.createProps(ctx)], ['./interior.js', m => m.createInteriors(ctx)], ['./dynamic.js', m => m.createDynamic(ctx)], ['./vehicles.js', m => m.createVehicles(ctx)], ['./stage.js', m => m.createStage(ctx)], ['./ambient.js', m => m.createAmbient(ctx)]]) { const r = await optional(p, f); if (r) parts.push(r); await breathe(0.7, 'Setting the tables'); }

  let q = Q[G.quality ?? 2], frame = 0, farT = 0, cutK = 0, cutRoom = null, coneK = 0, lodT = 0; const focus = new THREE.Vector3(), v = new THREE.Vector3(), ray = new THREE.Raycaster();
  const W = {
    parts: {}, townMap, sky, post, chunks, group, patch: patchMaterial, setLit: townMap.setLit, lit: townMap.setLit, U,
    setQuality(n) { q = Q[n] || Q[2]; post.setTier(q.post); },
    resize(w, h, dpr) { renderer.setPixelRatio(dpr); renderer.setSize(w, h, false); post.resize(Math.round(w * dpr), Math.round(h * dpr)); },
    update(dt) {
      U.uTime.value = (U.uTime.value + dt) % 3600; const hour = (G.clock?.min ?? 600) / 60; W.hour = hour;
      focus.copy(G.cam?.focus || v.set(0, 8, 0)); U.uFocus.value.copy(focus); farT -= dt; frame++;
      if (farT <= 0) { sky.hour(hour); sky.far(casters); farT = 3; }
      // cutaway of the house we are in, and a hole through houses that hide the player
      const cam = G.cam || {}, room = cam.inside ? MAP.rooms.find(r => r.id === cam.inside) : null, inRoom = room && !room.open ? room : null, iso = cam.mode === 'iso' && G.player?.state !== 'drive' && !cam.shots?.length;
      if (inRoom) { cutRoom = inRoom; const h = MAP.B(inRoom.b), high = inRoom.y1 - inRoom.y0; U.uCutR.value.set(h.x0 - 1.8, h.z0 - 1.8, h.x1 + 1.8, h.z1 + 2.6); const fy = Math.floor((focus.y - 1.2 - inRoom.y0) / 4) * 4; U.uCutY.value.x = inRoom.y0 + Math.max(0, high > 6 ? fy : 0); U.uCutY.value.y = Math.min(inRoom.y1 - 0.06, inRoom.y0 + Math.max(0, high > 6 ? fy : 0) + (high > 6 ? 8.5 : 2.75)); U.uCutY.value.w = 1.05; }
      const want = inRoom && iso ? 1 : 0; cutK += Math.sign(want - cutK) * Math.min(Math.abs(want - cutK), dt * 4); U.uCutY.value.z = cutK * 1.02; U.uPivot.value.copy(focus);
      const cone = iso ? 1 : 0; coneK += Math.sign(cone - coneK) * Math.min(Math.abs(cone - coneK), dt * 3); U.uCone.value = coneK;
      W.cut = cutK; W.cutRoom = cutRoom; for (const p of parts) p.update?.(dt, focus, q);
    },
    render() {
      camera.updateMatrixWorld(); const c = camera.position; v.set(c.x - focus.x, 0, c.z - focus.z).normalize(); U.uCamH.value.set(v.x, v.z);
      for (const k of chunks) { const d = Math.hypot(Math.max(k.q.x0 - c.x, c.x - k.q.x1, 0), Math.max(k.q.z0 - c.z, c.z - k.q.z1, 0), Math.max(0, c.y - 40) * 0.6); if (d < q.near) k.near = true; else if (d > q.near + 12) k.near = false; k.hi.visible = k.near; k.lo.visible = !k.near; }
      plates.visible = c.y - focus.y < 12 && c.distanceTo(focus) < 40; trees.update(camera, focus, q.tree, 520); U.uFog.value.x = 120; U.uFog.value.y = 900; const dist = c.distanceTo(focus); sky.near(focus, Math.min(q.r + 26, Math.max(G.cam?.inside ? 16 : q.r * 0.7, dist * 1.1)), q.sh);
      for (const p of parts) p.render?.(camera, focus, q); { const need = cutK > 0.001 || coneK > 0.001; if (need !== cutting) { cutting = need; for (const m of group.children) if (m.isMesh) m.material = need ? mat : m.userData.house ? matHouse : matPlain; } } renderer.info.reset(); renderer.shadowMap.autoUpdate = true; const iso = G.cam?.mode === 'iso'; post.render(scene, camera, dist, iso ? Math.max(9, dist * 0.42) : 400, G.cam?.inside ? 1 : iso ? 0 : 0.6, null); W.stats = { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
    },
    /** first floor or ground under a ray that the cutaway leaves visible */
    pick(r) { const o = r.origin || r.ray?.origin, d = r.direction || r.ray?.direction; if (!o) return null; let y = o.y; for (let t = 0; t < 400; t += 0.25) { const x = o.x + d.x * t, z = o.z + d.z * t; y = o.y + d.y * t; if (cutK > 0.5 && y > U.uCutY.value.y) continue; const f = MAP.floorAt(x, y, z); if (f.y >= y - 0.02) return { x, y: f.y, z, b: f.b, room: f.room }; } return null; },
    block(a, b) { const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) / 0.2); for (let k = 1; k <= n; k++) { const t = k / n, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t, z = a.z + (b.z - a.z) * t; for (const s of MAP.solidsNear(x, z)) { if (s.thin || y < s.y0 || y > s.y1) continue; const dx = x - s.x, dz = z - s.z; if (Math.abs(dx * s.c - dz * s.s) < s.hx + 0.12 && Math.abs(dx * s.s + dz * s.c) < s.hz + 0.12) return (k - 1) / n; } } return 1; },
  };
  for (const p of parts) if (p.api) for (const k in p.api) W[k] = p.api[k]; W.setQuality(G.quality ?? 2);
  // draw both material sets once behind the loading screen, so that nothing stutters later
  try { await breathe(0.75, 'Polishing the windows'); const p0 = camera.position.clone(), q0 = camera.quaternion.clone(), f0 = focus.clone(); post.resize(64, 64); camera.position.set(30, 40, 75); camera.lookAt(0, 8, 10); camera.updateMatrixWorld(); sky.hour(10); sky.far(casters); focus.set(0, 8, 20); U.uFocus.value.copy(focus); for (const k of [1, 0]) { coneK = k; W.render(); await breathe(0.77, 'Polishing the windows'); } camera.position.copy(p0); camera.quaternion.copy(q0); focus.copy(f0); farT = 0; } catch (e) { console.error('warm-up', e); }
  return W;
}
