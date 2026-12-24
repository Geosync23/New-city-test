// Everybody on screen: one system for the crowd, the people close by and the player. Poses are computed here (rig + poses),
// written as bone matrices into one texture, and three detail levels of the same body read them as instances.
import * as THREE from 'three';
import { solve, place, resetPose, NC, NB, C } from './rig.js';
import { POSES, SEATED, MOVING, strideLen, clamp, ss } from './poses.js';
import { ANIM, PROP } from './anims.js';
import { buildPerson, CONST_COLORS } from './mesh.js';

const BW = NB * 3 + 3, PER = 8, LW = 16;
const MOOD = { neutral: [0.25, 0, 0], happy: [0.9, 0.25, 0.1], sad: [-0.7, -0.5, 0.9], surprised: [0.1, 1, 0], cross: [-0.45, -0.9, -0.7], love: [1, 0.5, 0.2], wink: [0.9, 0.3, 0], tired: [-0.1, -0.25, 0.4] };
const DECL = /* glsl */`
attribute vec4 aSkin; attribute vec3 aPart; attribute vec2 aFat; attribute vec2 iRow;
uniform highp sampler2D uBones, uLooks;
vec4 ppB(int c){ int j=int(iRow.y+0.5); return texelFetch(uBones, ivec2(c + (j%${PER})*${BW}, j/${PER}), 0); }
vec4 ppL(int c){ return texelFetch(uLooks, ivec2(c, int(iRow.x+0.5)), 0); }
mat4 ppM(int b){ vec4 a=ppB(b*3), c=ppB(b*3+1), d=ppB(b*3+2); return mat4(a.x,c.x,d.x,0., a.y,c.y,d.y,0., a.z,c.z,d.z,0., a.w,c.w,d.w,1.); }
bool ppHidden(){ int cat=int(aPart.x+0.5); if(cat==0) return false; vec4 a=ppL(13), b=ppL(14); float v = cat==1?a.x:cat==2?a.y:cat==3?a.z:cat==4?a.w:cat==5?b.x:cat==6?b.y:cat==7?b.z:ppB(${NB * 3}).w;
  return ((int(aPart.y+0.5) >> int(v+0.5)) & 1) == 0; }
`;
const SKIN = /* glsl */`
bool ppOff = ppHidden(); mat4 ppA = ppM(int(aSkin.x+0.5)); if(aSkin.z > 0.001) ppA = ppA*(1.0-aSkin.z) + ppM(int(aSkin.y+0.5))*aSkin.z;
vec4 ppX = ppL(15); vec3 ppPos = position; ppPos.xz += aFat*ppX.x;
`;
const GEO = {}, geo = q => GEO[q] ||= buildPerson(q), TIERS = [4, 8, 14], REACH = [5, 14, 27], SLOTS = 26;   // how many people in full, good and light detail; everybody else is a small figure
/** only what this person wears: hidden variants cost nothing */
function dress(q, look, has) {
  const g = geo(q), p = g.attributes.aPart.array, idx = g.index.array, on = [0, look[0], look[1], look[2], look[3], look[4], look[5], look[6], has], map = new Map(), I = [];
  for (let i = 0; i < idx.length; i += 3) { const v = idx[i] * 3, c = p[v]; if (c && !((p[v + 1] >> on[c]) & 1)) continue; for (let k = 0; k < 3; k++) { let n = map.get(idx[i + k]); if (n === undefined) { n = map.size; map.set(idx[i + k], n); } I.push(n); } }
  const o = new THREE.InstancedBufferGeometry(); for (const n in g.attributes) { const a = g.attributes[n], s = a.itemSize, d = new Float32Array(map.size * s); for (const [v, m] of map) for (let k = 0; k < s; k++) d[m * s + k] = a.array[v * s + k]; o.setAttribute(n, new THREE.BufferAttribute(d, s)); }
  o.setIndex(I); o.setAttribute('iRow', new THREE.InstancedBufferAttribute(new Float32Array(2), 2)); o.instanceCount = 1; o.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5); return o;
}

export function createCrowd(scene, { max = 480, patch = null, shadows = true } = {}) {
  const ROWS = Math.ceil((max + SLOTS) / PER), bones = new Float32Array(BW * PER * ROWS * 4), looks = new Float32Array(LW * max * 4), mk = (d, w, h) => { const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true; return t; };
  const tB = mk(bones, BW * PER, ROWS), tL = mk(looks, LW, max), uni = { uBones: { value: tB }, uLooks: { value: tL } }, fill = { value: new THREE.Vector3() };
  const pal = CONST_COLORS.map(h => { const c = new THREE.Color(h); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; }).join(',');
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.85, metalness: 0, side: THREE.DoubleSide }); mat.name = 'people';
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, uni, { uFill: fill });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${DECL}
varying vec3 vPCol; varying vec3 vPRest; varying vec2 vPUv; flat varying vec4 vPK; flat varying vec3 vPAcc, vPHair, vPEye, vPLip; flat varying vec4 vPF1, vPF2;\nconst vec3 ppPal[16] = vec3[16](${pal});`)
      .replace('#include <beginnormal_vertex>', `${SKIN}
vec3 objectNormal = mat3(ppA)*normal; int ppS = int(aPart.z+0.5); vPCol = (ppS==28 ? ppL(0).rgb : ppS<16 ? ppL(ppS).rgb : ppPal[ppS-16]) * mix(1.0, aSkin.w, 0.9);
vPRest = position; vec4 ppE = ppL(14); vPK = vec4(float(ppS), ppE.w, ppX.y, ppX.z); vPAcc = ppL(7).rgb; vPHair = ppL(1).rgb; vPEye = ppL(11).rgb; vPLip = ppL(10).rgb; vPF1 = ppB(${NB * 3}); vPF2 = ppB(${NB * 3 + 1}); vPUv = vec2(ppE.y, 0.0);`)
      .replace('#include <begin_vertex>', 'vec3 transformed = ppOff ? vec3(0.0,-1e4,0.0) : (ppA*vec4(ppPos,1.0)).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vPCol; varying vec3 vPRest; varying vec2 vPUv; flat varying vec4 vPK; flat varying vec3 vPAcc, vPHair, vPEye, vPLip; flat varying vec4 vPF1, vPF2;
uniform vec3 uFill;
float ppAA(float d){ float w = max(fwidth(d), 1e-4); return smoothstep(w, -w, d); }
float ppCap(vec2 p, vec2 a, vec2 b, float r){ vec2 q=p-a, d=b-a; return length(q-d*clamp(dot(q,d)/dot(d,d),0.,1.))-r; }
vec3 ppFace(vec3 c){   // painted features, in centimetres on the front of the head
  vec2 p = vec2(vPRest.x, vPRest.y-1.556)*100.0; if(vPRest.z > 0.0) return c; float px = max(fwidth(p.x)+fwidth(p.y), 0.001);
  float blink = vPF1.x, smile = vPF1.y, open = vPF1.z; vec2 look = vPF2.xy; float brow = vPF2.z, tilt = vPF2.w, wink = vPUv.y;
  c = mix(c, c*vec3(1.05,0.74,0.70), 0.42*exp(-dot(vec2(abs(p.x)-6.3,(p.y+3.1)*1.25),vec2(abs(p.x)-6.3,(p.y+3.1)*1.25))*0.16));   // cheeks
  c *= 1.0 - 0.10*exp(-dot(vec2(abs(p.x)-4.4,p.y-0.2),vec2(abs(p.x)-4.4,p.y-0.2))*0.10);
  if(vPUv.x > 0.5){ float st = smoothstep(-2.4,-4.2,p.y + abs(p.x)*0.12 - 0.02*p.x*p.x); c = mix(c, vPHair, st*0.30); }
  float sx = p.x < 0.0 ? -1.0 : 1.0; vec2 e = vec2(abs(p.x)-4.35, p.y)*0.93; float bl = clamp(blink, 0.0, 1.0);
  float hy = mix(2.15, 0.12, bl), ey = e.y + bl*0.55; float eye = length(vec2(e.x/1.62, ey/hy))-1.0; eye *= min(1.62,hy);
  float lash = abs(eye) - 0.16; lash = max(lash, -(ey+0.35));
  vec3 w = mix(vec3(0.93,0.90,0.86), vec3(0.72,0.66,0.64), smoothstep(0.6,2.2,ey));
  vec2 q = vec2(p.x - sx*4.2 - look.x*0.75, p.y + bl*0.55 - look.y*0.7); float ir = length(q*vec2(1.0,0.92));
  w = mix(w, vPEye*1.2, ppAA(ir-1.36)); w = mix(w, vPEye*0.30, ppAA(abs(ir-1.30)-0.10)); w = mix(w, vec3(0.012,0.010,0.012), ppAA(ir-0.74)); w = mix(w, vec3(1.0), ppAA(length(q-vec2(0.46,0.55))-0.34)); w += 0.14*ppAA(length(q+vec2(0.35,0.55))-0.26);
  c = mix(c, w, ppAA(eye)); c = mix(c, vec3(0.045,0.026,0.024), ppAA(lash)*0.92);
  vec2 b0 = vec2(2.55, 3.35+brow*1.15-tilt*0.85), b1 = vec2(6.1, 3.15+brow*0.95+tilt*0.65), bm = mix(b0,b1,0.5)+vec2(0.0,0.50); vec2 ap = vec2(abs(p.x),p.y);
  float bd = min(ppCap(ap,b0,bm,0.40), ppCap(ap,bm,b1,0.33)); c = mix(c, vPHair*0.72, ppAA(bd)*0.95);
  float mw = 2.15+0.55*max(smile,0.0)-open*0.5, mx = clamp(p.x/mw,-1.0,1.0), my = -5.35 + smile*0.95*(mx*mx-0.45); float up = my + open*0.35*(1.0-mx*mx), lo = my - open*1.9*(1.0-mx*mx);
  float th = 0.24*(1.0-0.55*mx*mx); float md = max(abs(p.x)-mw, max(p.y-up-th, lo-th-p.y)); c = mix(c, vPLip, ppAA(max(abs(p.x)-mw*0.86, max(p.y-up-0.42*(1.0-mx*mx), lo-0.62*(1.0-mx*mx)-p.y)))*0.75);
  vec3 mc = mix(vec3(0.16,0.035,0.04), vec3(0.62,0.20,0.19), smoothstep(lo+0.9,lo+0.1,p.y)); mc = mix(mc, vec3(0.94,0.92,0.88), step(up-0.42,p.y)*smoothstep(0.35,0.6,open)); c = mix(c, open>0.06 ? mc : vPLip*0.35, ppAA(md));
  return c; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
vec3 ppc = vPCol; int pps = int(vPK.x+0.5), ppt = int(vPK.y+0.5); float pRough = 0.88;
if(pps==28){ ppc = ppFace(ppc); pRough = 0.62; } else if(pps==0) pRough = 0.62; else if(pps==1) pRough = 0.55; else if(pps==6) pRough = 0.45; else if(pps>=16) pRough = pps==18||pps==31 ? 0.32 : pps==16 ? 0.5 : 0.8;
if(ppt>0 && (pps==2 || pps==3 || pps==4) && vPK.z > -1.0){ vec3 r = vPRest*100.0; float fade = 1.0-smoothstep(0.6,1.6,fwidth(r.y)+fwidth(r.x)); bool tp = pps!=4 || vPK.w>0.5;
  if(tp){ if(ppt==1) ppc = mix(ppc, vPAcc, ppAA(abs(fract(r.y/4.6)-0.5)*4.6-0.85)); else if(ppt==2){ float a = ppAA(abs(fract(r.y/5.4)-0.5)*5.4-0.95), b = ppAA(abs(fract((r.x+r.z)/5.4)-0.5)*5.4-0.95); ppc = mix(ppc, ppc*0.45, (a+b)*0.42); } else if(ppt==3){ vec2 g = vec2(r.x+r.z*0.8, r.y)/4.4; g.x += 0.5*mod(floor(g.y),2.0); ppc = mix(ppc, vPAcc, ppAA(length(fract(g)-0.5)*4.4-0.85)*mix(0.35,1.0,fade)); }
    else if(ppt==4){ if(pps!=4){ ppc = mix(ppc, vPAcc, ppAA(abs(r.y-(pps==2?120.0:121.0))-2.3)); ppc = mix(ppc, vPAcc, ppAA(abs(r.y-125.2)-0.5)); } } else if(ppt==5) ppc = mix(ppc, mix(ppc,vec3(1.0),0.30), ppAA(abs(fract((r.x+r.z)/2.4)-0.5)*2.4-0.10)*fade); } }
if(pps==1) ppc *= 0.92 + 0.16*sin(vPRest.x*420.0)*sin(vPRest.z*380.0+vPRest.y*60.0)*(1.0-smoothstep(0.002,0.008,fwidth(vPRest.x)+fwidth(vPRest.z)));
diffuseColor.rgb = ppc;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = pRough;')
      .replace('#include <opaque_fragment>', `{ float rim = pow(1.0-clamp(dot(normal, normalize(vViewPosition)),0.0,1.0), 3.0); outgoingLight += outgoingLight*rim*0.55 + diffuseColor.rgb*uFill*(0.62+0.5*normal.y+0.35*rim); }\n#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => 'people6'; patch?.(mat);
  const dep = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); dep.onBeforeCompile = s => { Object.assign(s.uniforms, uni); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${DECL}`).replace('#include <begin_vertex>', `${SKIN}\nvec3 transformed = ppOff ? vec3(0.0,-1e4,0.0) : (ppA*vec4(ppPos,1.0)).xyz;`); }; dep.customProgramCacheKey = () => 'peopleD6';
  const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide, shadowSide: THREE.BackSide });   // shadow casters use the light body
  const group = new THREE.Group(); group.name = 'people'; scene.add(group);
  // everybody far away in one draw, all shadows in another; the few people close by have a mesh each, cut to what they wear
  const flock = (material, shadow) => { const src = geo(-1), g = new THREE.InstancedBufferGeometry(); for (const n in src.attributes) g.setAttribute(n, src.attributes[n]); g.index = src.index; const row = new THREE.InstancedBufferAttribute(new Float32Array(max * 2), 2); row.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iRow', row); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e5);
    const m = new THREE.Mesh(g, material), o = { g, m, row, n: 0 }; m.frustumCulled = false; m.matrixAutoUpdate = false; m.visible = false; if (shadow) { m.castShadow = shadows; m.customDepthMaterial = dep; m.onBeforeShadow = () => { g.instanceCount = o.n; }; m.onBeforeRender = () => { g.instanceCount = 0; }; } else m.receiveShadow = true; group.add(m); return o; };
  const tiny = flock(mat, false), ghosts = flock(ghost, true), slots = Array.from({ length: Math.min(SLOTS, max) }, (_, j) => { const m = new THREE.Mesh(new THREE.BufferGeometry(), mat); m.frustumCulled = false; m.matrixAutoUpdate = false; m.receiveShadow = true; m.visible = false; group.add(m); return { j, m, p: null, q: -1, key: '', used: 0 }; }), stock = new Map(); let built = 0;
  function wearing(p, q) { const k = p.i + '|' + q + '|' + p.prop, c = stock.get(k); if (c && c.v === p.lookV) { c.t = frame; return c.g; } if (built > 0 && q < 2) return null; built++; if (c) c.g.dispose(); const o = p.i * LW * 4 + 52, g = dress(q, [looks[o], looks[o + 1], looks[o + 2], looks[o + 3], looks[o + 4], looks[o + 5], looks[o + 6]], p.prop); stock.set(k, { g, v: p.lookV, t: frame }); if (stock.size > 90) for (const [a, b] of stock) if (frame - b.t > 600) { b.g.dispose(); stock.delete(a); if (stock.size < 70) break; } return g; }

  const P = Array.from({ length: max }, () => null), pB = new Float32Array(NC), root = new Float32Array(12), frustum = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere(new THREE.Vector3(), 1.4), body = { head: 1, chest: 1, hip: 1 };
  let clock = 0, frame = 0, detail = 1; const counts = { hero: 0, near: 0, far: 0, posed: 0 };
  const col = new THREE.Color(), put = (o, hex) => { col.setHex(hex); looks[o] = col.r; looks[o + 1] = col.g; looks[o + 2] = col.b; looks[o + 3] = 1; };
  function person(i) {
    const r = Math.sin(i * 91.7 + 3) * 43758.5453, a = r - Math.floor(r), q = Math.sin(i * 47.3 + 9) * 23421.631, b = q - Math.floor(q);
    return P[i] ||= { i, on: false, x: 0, y: 0, z: 0, yaw: 0, m: null, anim: 0, prev: -1, mix: 1, t: a * 50, t0: 0, prop: 0, seat: 0.46, sp: 0, vs: 0, turn: 0, look: null, id: a, k: { ph: a, v: 0, r: a, r2: b, bounce: 1, slouch: 0, seat: 0.46, prop: 0, turn: 0, sitting: false }, pose: new Float32Array(NC), loc: new Float32Array(NB * 12), F: new Float32Array(8), s: null,
      ly: 0, lp: 0, gaze: [0, 0], gt: a * 3, blink: 0, bt: 1 + b * 4, mood: 'neutral', f: [0.2, 0, 0], talk: 0, talking: false, open: 0, hero: false, lastDraw: -9, fade: 0.22, lean: [0, 0], air: 0, squash: 1, extra: null, wink: 0, step: 0, slot: -1, onStep: null, oneT: -1, speedK: 1 };
  }
  function setLook(i, L) {
    const p = person(i), o = i * LW * 4; p.lookData = L; const cs = [L.skin, L.hair, L.top, L.sleeve, L.bottom, L.shin, L.shoes, L.accent, L.inner ?? 0xf5efe2, L.hatc, L.lip, L.eye, L.thigh]; cs.forEach((c, k) => put(o + k * 4, c ?? 0x888888));
    looks.set([L.topKind, L.bottomKind, L.hairShown ?? L.hairStyle, L.hat], o + 52); looks.set([L.glasses, L.beard, L.extra, L.pattern], o + 56); looks.set([L.girth, 0, L.topKind === 6 ? 1 : 0, 0], o + 60);
    p.k.bounce = L.bounce; p.k.slouch = L.slouch; p.h = L.height; p.body = { head: L.head * 1.13, chest: L.chest * (1 + Math.max(0, L.girth) * 0.05), hip: L.hip }; p.lookV = (p.lookV || 0) + 1; tL.needsUpdate = true; return p;
  }
  function set(i, x, y, z, yaw, anim, speed = 0, prop = 0, seat = 0) {
    const p = person(i); if (!p.on) { p.on = true; p.x = x; p.z = z; p.anim = -1; } p.x = x; p.y = y; p.z = z; p.yaw = yaw; play(p, anim, p.fade); p.sp = speed; p.prop = prop; if (seat) p.seat = seat; else p.seat = anim === ANIM.sleep || anim === ANIM.bench ? 0.55 : 0.46; return p;
  }
  function play(p, a, fade = 0.22) { if (p.anim === a) return; const smooth = p.anim >= 0 && !(MOVING.has(p.anim) && MOVING.has(a) && p.anim < 3 && a < 3); if (smooth) { p.s = p.s || new Float32Array(NC); p.s.set(p.pose); p.mix = 0; p.fadeT = fade; } p.anim = a; p.t0 = p.t; }
  const hide = i => { if (P[i]) P[i].on = false; };

  function animate(p, dt) {
    const k = p.k, H = p.h || 1; p.t += dt * p.speedK; p.vs += (p.sp - p.vs) * Math.min(1, dt * 9); k.v = p.vs / H; k.seat = p.seat / H; k.prop = p.prop; k.turn += (p.turn - k.turn) * Math.min(1, dt * 10); k.sitting = SEATED.has(p.anim) || p.sitting === true;
    if (p.phase != null) k.ph = p.phase; else k.ph += k.v * dt / strideLen(k.v); if (k.ph > 1000) k.ph -= 1000;
    if (p.onStep) { const s = Math.floor(k.ph * 2 + 0.1); if (s !== p.step) { p.step = s; if (p.vs > 0.3 && MOVING.has(p.anim) && !p.air) p.onStep(s & 1); } }
    const q = resetPose(p.pose), t = p.oneT >= 0 ? p.t - p.t0 : p.t; let a = p.anim; if (a < 0) a = 0; if (MOVING.has(a) && a < 3 && p.vs < 0.12) a = 0; else if (a === ANIM.carryWalk && p.vs < 0.12) a = ANIM.carryIdle; else if (a === ANIM.stairs && p.vs < 0.12) a = 0; else if (a === 0 && p.vs > 0.25) a = 1;
    if (a !== p.sub) { if (p.sub !== undefined && p.mix >= 1) { p.s = p.s || new Float32Array(NC); p.s.set(p.last || q); p.mix = 0; p.fadeT = 0.2; } p.sub = a; }
    POSES[a](q, t, k); if (p.air > 0) { pB.set(q); POSES[ANIM.fall](q, t, k); const e = Math.min(1, p.air * 6) * 0.75; for (let c = 0; c < NC; c++) q[c] = pB[c] + (q[c] - pB[c]) * e; }
    if (p.mix < 1) { p.mix = Math.min(1, p.mix + dt / (p.fadeT || 0.22)); const e = p.mix * p.mix * (3 - 2 * p.mix), s = p.s; for (let c = 0; c < NC; c++) q[c] = s[c] + (q[c] - s[c]) * e; }
    // spring layer: lean, squash
    q[C.HP] += p.lean[0] * 0.5; q[C.CP] += p.lean[0] * 0.5; q[C.HR] += p.lean[1] * 0.7; q[C.CR] += p.lean[1] * 0.4; q[C.NR] -= p.lean[1] * 0.6; q[C.SQ] *= p.squash; if (p.squash < 1) q[C.HY] += (p.squash - 1) * 0.4;
    (p.last ||= new Float32Array(NC)).set(q);
    // attention: eyes first, then head, then shoulders
    let ty = 0, tp = 0; if (p.look) { const dx = p.look.x - p.x, dy = p.look.y - (p.y + 1.5 * H), dz = p.look.z - p.z, d = Math.hypot(dx, dz); let a2 = Math.atan2(-dx, -dz) - p.yaw - q[C.HYW] * 0.5; a2 = Math.atan2(Math.sin(a2), Math.cos(a2)); if (Math.abs(a2) < 2.1 && d > 0.15) { ty = clamp(a2, -1.25, 1.25); tp = clamp(-Math.atan2(dy, d), -0.6, 0.6); } }
    const e = Math.min(1, dt * 7); p.ly += (ty - p.ly) * e; p.lp += (tp - p.lp) * e; const wl = p.look ? 1 : 0; p.lw = (p.lw || 0) + (wl - (p.lw || 0)) * e; q[C.NY] = q[C.NY] * (1 - p.lw * 0.75) + p.ly * 0.72; q[C.CY] += p.ly * 0.2; q[C.NP] = q[C.NP] * (1 - p.lw * 0.6) + p.lp * 0.8;
  }
  function face(p, dt) {
    p.bt -= dt; if (p.bt < 0) { p.bt = p.anim === ANIM.sleep ? 1 : (1.4 + Math.random() * 4.2) * (Math.random() < 0.15 ? 0.08 : 1); p.bl = 0.17; } p.bl = Math.max(0, (p.bl || 0) - dt); let blink = p.bl > 0 ? Math.sin(p.bl / 0.17 * Math.PI) * 1.3 : 0; if (p.anim === ANIM.sleep || p.mood === 'asleep') blink = 1;
    p.gt -= dt; if (p.gt < 0) { p.gt = 0.5 + Math.random() * 2.6; const s = p.look ? 0.18 : 0.75; p.gz = [(Math.random() * 2 - 1) * s, (Math.random() * 2 - 1) * s * 0.4]; } const g = p.gz || p.gaze, e = Math.min(1, dt * 22); const sx = clamp((p.look ? -(p.ly * 0) : 0) + g[0], -1, 1); p.gaze[0] += (sx - p.gaze[0]) * e; p.gaze[1] += (g[1] - p.gaze[1]) * e;
    const m = MOOD[p.mood] || MOOD.neutral, em = Math.min(1, dt * 8); for (let i = 0; i < 3; i++) p.f[i] += (m[i] - p.f[i]) * em;
    const an = p.anim, talk = p.talking || an === ANIM.talk || an === ANIM.talk2 || an === ANIM.sitTalk, laugh = an === ANIM.laugh || an === ANIM.cheer; const o = talk ? clamp(0.32 + 0.4 * Math.sin(p.t * 19) * Math.sin(p.t * 7.3 + p.i), 0, 0.9) : laugh ? 0.75 + 0.2 * Math.sin(p.t * 16) : an === ANIM.surprise ? 0.8 : an === ANIM.sitEat ? Math.max(0, Math.sin(p.t * 9)) * 0.2 : 0; p.open += (o - p.open) * Math.min(1, dt * 24);
    let sm = p.f[0], br = p.f[1], ti = p.f[2]; if (laugh || an === ANIM.dance || an === ANIM.wave || an === ANIM.applaud) { sm = Math.max(sm, 0.95); br = Math.max(br, 0.3); } if (an === ANIM.lift || an === ANIM.bench) { sm = -0.4; br = -0.6; ti = -0.5; } if (an === ANIM.queue) { br = Math.min(br, -0.15); sm = Math.min(sm, -0.15); }
    const F = p.F; F[0] = blink; F[1] = sm; F[2] = p.open; F[3] = p.prop; F[4] = p.gaze[0]; F[5] = p.gaze[1]; F[6] = br; F[7] = ti;
  }

  const add = (g, i, j) => { g.row.array[g.n * 2] = i; g.row.array[g.n * 2 + 1] = j; g.n++; }, close = []; let sees = null;
  function write(p, j) {   // root of the person, then every bone into row j
    const H = p.h || 1; if (p.m) { const m = p.m.matrixWorld.elements; for (let r = 0; r < 3; r++) { root[r * 4] = m[r] * H; root[r * 4 + 1] = m[4 + r] * H; root[r * 4 + 2] = m[8 + r] * H; root[r * 4 + 3] = m[12 + r]; } } else { const c = Math.cos(p.yaw) * H, s = Math.sin(p.yaw) * H; root[0] = c; root[1] = 0; root[2] = s; root[3] = p.x; root[4] = 0; root[5] = H; root[6] = 0; root[7] = p.y; root[8] = -s; root[9] = 0; root[10] = c; root[11] = p.z; }
    const at = j * BW * 4; place(p.loc, root, bones, at); for (let c = 0; c < 8; c++) bones[at + NB * 12 + c] = p.F[c];
  }
  /** dt seconds; camera decides detail; focus = the point shadows are about */
  function update(dt, camera, focus, reach = 160) {
    clock += dt; frame++; built = 0; camera.updateMatrixWorld(); pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse); frustum.setFromProjectionMatrix(pm); const e = camera.matrixWorld.elements, cx = e[12], cy = e[13], cz = e[14], zoom = camera.isPerspectiveCamera ? Math.tan(camera.fov * Math.PI / 360) * 2 : 0.05, fx = focus ? focus.x : cx, fz = focus ? focus.z : cz;
    tiny.n = ghosts.n = 0; counts.hero = counts.near = counts.far = counts.tiny = counts.posed = 0; close.length = 0; let nv = slots.length;
    for (let i = 0; i < max; i++) {
      const p = P[i]; if (!p || !p.on || !p.lookData) continue; if (p.m) { const m = p.m.matrixWorld.elements; p.x = m[12]; p.y = m[13]; p.z = m[14]; p.yaw = Math.atan2(m[8], m[10]); }
      const D = Math.hypot(p.x - cx, p.y + 1 - cy, p.z - cz), d = D * zoom; sph.center.set(p.x, p.y + 0.9, p.z); let seen = D < reach && frustum.intersectsSphere(sph); if (seen && !p.hero && sees && !sees(p.x, p.y, p.z)) seen = false; const sh = Math.hypot(p.x - fx, p.z - fz) < 25 && (seen || frustumNear(p, 9));
      p.acc = (p.acc || 0) + dt; if (!seen && !sh && !p.onStep) { p.t += dt; continue; }
      const skip = p.hero ? 1 : d < 12 ? 1 : d < 30 ? 2 : d < 90 ? 3 : 6; p.d = d - (p.slot >= 0 ? 0.8 : 0) - (p.hero ? 100 : 0);
      if (p.lastDraw < frame - 6 || (frame + i) % skip === 0 || p.mix < 1 && d < 25) { const h = Math.min(p.acc, 0.1); p.acc = 0; animate(p, h); counts.posed++; if (d < REACH[1] || p.talking || p.hero) face(p, h); else { const F = p.F; F[0] = p.anim === ANIM.sleep ? 1 : 0; F[1] = 0.25; F[2] = 0; F[3] = p.prop; } const M = solve(p.pose, p.body, p.prop, p.loc, 0); p.after?.(M); }
      p.lastDraw = frame; p.sh = sh; if (seen && (d < REACH[2] * detail || p.hero)) close.push(p); else if (seen || sh) { const j = nv++; write(p, j); if (seen) { add(tiny, i, j); counts.tiny++; } if (sh) add(ghosts, i, j); }
    }
    close.sort((a, b) => a.d - b.d); let k0 = 0, k1 = 0, k2 = 0;
    for (const p of close) {
      let q = p.hero || (p.d < REACH[0] * detail && k0 < TIERS[0]) ? 2 : p.d < REACH[1] * detail && k1 < TIERS[1] ? 1 : k2 < TIERS[2] ? 0 : -1; let g = null, s = null; if (q >= 0) { s = slots[p.slot]; if (!s || s.p !== p) { s = slots.find(o => !o.p || o.used < frame - 1); if (s) { if (s.p) s.p.slot = -1; s.p = p; p.slot = s.j; } } if (s) { g = wearing(p, q); if (!g && s.q >= 0 && s.owner === p.i) g = s.m.geometry; } }
      if (g && s) { q === 2 ? k0++ : q ? k1++ : k2++; s.used = frame; s.q = q; if (s.m.geometry !== g || s.owner !== p.i) { s.m.geometry = g; s.owner = p.i; const a = g.attributes.iRow; if (a.array[0] !== p.i || a.array[1] !== s.j) { a.array[0] = p.i; a.array[1] = s.j; a.needsUpdate = true; } } write(p, s.j); q === 2 ? counts.hero++ : q ? counts.near++ : counts.far++; if (p.sh) add(ghosts, p.i, s.j); }
      else { if (s && s.p === p && s.used < frame) { s.p = null; p.slot = -1; } const j = nv++; write(p, j); add(tiny, p.i, j); counts.tiny++; if (p.sh) add(ghosts, p.i, j); }
    }
    for (const s of slots) { const on = s.used === frame; s.m.visible = on; if (!on && s.p) { s.p.slot = -1; s.p = null; } }
    for (const g of [tiny, ghosts]) { g.g.instanceCount = g.n; g.m.visible = g.n > 0; if (g.n) { g.row.clearUpdateRanges(); g.row.addUpdateRange(0, g.n * 2); g.row.needsUpdate = true; } } for (let r = 0; r * PER < nv; r++) tB.addUpdateRange(r * PER * BW * 4, Math.min(PER, nv - r * PER) * BW * 4); if (nv) tB.needsUpdate = true;
  }
  const recent = i => (P[i]?.lastDraw ?? -9) > frame - 90;
  const frustumNear = (p, r) => { sph.radius = r; const k = frustum.intersectsSphere(sph); sph.radius = 1.4; return k; };
  const tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
  function pick(ray, maxD = 80) { let best = -1, bd = maxD; for (const p of P) { if (!p?.on || p.lastDraw < frame - 1) continue; tmp.set(p.x, p.y + 0.9, p.z); const t = tmp2.copy(tmp).sub(ray.origin).dot(ray.direction); if (t < 0 || t > bd) continue; tmp2.copy(ray.direction).multiplyScalar(t).add(ray.origin).sub(tmp); if (Math.hypot(tmp2.x, tmp2.z) < 0.42 + t * 0.006 && Math.abs(tmp2.y) < 1.05) { best = p.i; bd = t; } } return best; }
  return { set sees(f) { sees = f; }, group, material: mat, fill: fill.value, recent, person, setLook, set, hide, play, update, pick, counts, setDetail: d => { detail = d; }, list: P, dispose() { group.removeFromParent(); tB.dispose(); tL.dispose(); mat.dispose(); } };
}
void ss; void PROP;
