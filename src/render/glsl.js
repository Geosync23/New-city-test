// Shared uniforms and GLSL: sky, fog, night lamps, long shadows, cutaway.
import * as THREE from 'three';
import { getTextures } from './textures.js';
const tex = getTextures(), v3 = (...a) => ({ value: new THREE.Vector3(...a) }), v4 = (...a) => ({ value: new THREE.Vector4(...a) }), col = () => ({ value: new THREE.Color() });
export const U = {
  uTime: { value: 0 }, uNoise: { value: tex.noise }, uAgg: { value: tex.agg }, uCrack: { value: tex.crack },
  uSunDir: { value: new THREE.Vector3(-0.42, 0.56, 0.8).normalize() }, uNight: { value: 0 }, uLit: { value: 0.12 },
  uHor: col(), uHorS: col(), uMid: col(), uMidS: col(), uZen: col(), uGlow: col(), uCloud: col(), uCloudD: col(), uStars: { value: 0 }, uWx: v4(0, 0, 0.2, 0.2), // rain, wet, wind, cloud
  uFogCol: col(), uFogSun: col(), uFog: v4(150, 900, 0.0, 1), uFocus: v3(),
  uFar: { value: null }, uFarM: { value: new THREE.Matrix4() }, uFarOn: { value: 0 }, uNear: { value: null }, uNearM: { value: new THREE.Matrix4() }, uNearOn: { value: 0 },
  uLamp: { value: null }, uLampK: { value: 0 }, uLampC: { value: new THREE.Color(1.0, 0.62, 0.28) }, uIn: { value: new THREE.Color(1.0, 0.86, 0.68) }, uInK: { value: 1.0 },
  uBld: { value: null }, uBelt: { value: 0 },
  uCutR: v4(0, 0, 0, 0), uCutY: v4(0, 0, 0, 0), uPivot: v3(), uCone: { value: 0 }, uCamH: { value: new THREE.Vector2(0.7, 0.7) }, uHall: v4(1, 0, 0, 0), uRmA: v4(0, 0, 0, 0), uRmB: v4(0, 0, 0, 0), uRmC: v4(1, 1, 0, 1), uStage: { value: new THREE.Color(1, 0.85, 0.62) },
};
export const pick = (...n) => Object.fromEntries(n.map(k => [k, U[k]]));

export const UTIL = /* glsl */`
float dlHash(float n){ return fract(sin(n*12.9898)*43758.5453); }
float dlHash2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
float dlLine(float x, float p, float w){ float a = fwidth(x); float f = abs(fract(x/p+0.5)-0.5)*p; float e = max(w, a*0.6); return (1.0-smoothstep(e-a*0.5, e+a, f))*min(1.0, w/e); }
`;
export const SKY = /* glsl */`
uniform vec4 uWx; uniform vec3 uSunDir, uHor, uHorS, uMid, uMidS, uZen, uGlow, uCloud, uCloudD;
vec3 dlSky(vec3 d, float clouds){
  float h = max(d.y, 0.0), s = max(dot(d, uSunDir), 0.0), side = dot(normalize(d.xz+1e-4), normalize(uSunDir.xz+1e-4))*0.5+0.5;
  vec3 c = mix(mix(uHor, uHorS, side*side), mix(uMid, uMidS, side*0.6), smoothstep(0.0,0.22,h)); c = mix(c, uZen, smoothstep(0.12,0.85,h));
  if(clouds>0.0 && d.y>0.015){
    vec2 p = d.xz/(d.y+0.16);
    float n = texture2D(uNoise, p*vec2(0.10,0.17)+0.13).r*0.62 + texture2D(uNoise, p*vec2(0.31,0.52)).g*0.38;
    float oc = smoothstep(0.35,1.0,uWx.w); float m = smoothstep(0.50-0.42*oc,0.74-0.30*oc,n)*smoothstep(0.02,0.20,d.y);
    float lit = texture2D(uNoise, (p+uSunDir.xz*0.35)*vec2(0.10,0.17)+0.13).r;
    c = mix(c, mix(uCloud, uCloudD, smoothstep(0.35,0.8,lit)*0.75), m*0.8*clouds);
  }
  return c + (1.0-0.9*smoothstep(0.35,1.0,uWx.w))*uGlow*(pow(s,6.0)*0.32 + pow(s,48.0)*0.7);
}
`;
export const FOG = /* glsl */`
uniform vec3 uFogCol, uFogSun, uFocus; uniform vec4 uFog;
vec3 dlFog(vec3 col, vec3 wp){
  vec3 v = wp - cameraPosition; float r = min(length(wp.xz - uFocus.xz), length(v)); float f = smoothstep(uFog.x, uFog.y, r); f = 1.0-pow(1.0-f, 1.6); f *= mix(1.0, 0.6, smoothstep(30.0, 120.0, wp.y));
  float s = max(dot(normalize(v.xz+1e-5), normalize(uSunDir.xz+1e-4)), 0.0);
  return mix(col, mix(uFogCol, uFogSun, s*s), f);
}
`;
export const FAR = /* glsl */`
uniform highp sampler2DShadow uFar, uNear; uniform mat4 uFarM, uNearM; uniform float uFarOn, uNearOn; float dlFarOnly(vec3 wp, vec3 n);
float dlFar(vec3 wp, vec3 n){
  if(uFarOn < 0.5) return 1.0; float nk = 0.0, ns = 1.0;
  if(uNearOn > 0.0){ vec3 c = (uNearM*vec4(wp + n*0.07, 1.0)).xyz; vec2 e = abs(c.xy-0.5); nk = smoothstep(0.5, 0.46, max(e.x,e.y)); if(nk > 0.0){ c.z -= 0.0010; float t = 0.85*uNearOn; ns = 0.25*(texture(uNear, c+vec3(-t,-t*0.4,0.)) + texture(uNear, c+vec3(t*0.4,-t,0.)) + texture(uNear, c+vec3(t,t*0.4,0.)) + texture(uNear, c+vec3(-t*0.4,t,0.))); if(nk > 0.999) return ns; } }
  return mix(dlFarOnly(wp, n), ns, nk);
}
float dlFarOnly(vec3 wp, vec3 n){
  vec3 c = (uFarM*vec4(wp + n*0.45, 1.0)).xyz; if(c.x<0.0||c.x>1.0||c.y<0.0||c.y>1.0||c.z>1.0) return 1.0;
  c.z -= 0.0007; const float t = 0.9/2048.0;
  return 0.25*(texture(uFar, c+vec3(-t,-t*0.4,0.)) + texture(uFar, c+vec3(t*0.4,-t,0.)) + texture(uFar, c+vec3(t,t*0.4,0.)) + texture(uFar, c+vec3(-t*0.4,t,0.)));
}
`;
/** town map: R lamp light, G ground height, B indoor roof height (or -99), A shop glow */
export const LAMP = /* glsl */`
uniform highp sampler2D uLamp; uniform float uLampK, uInK; uniform vec3 uLampC, uIn; uniform vec4 uHall, uRmA, uRmB, uRmC; uniform vec3 uStage;
vec4 dlTown(vec3 wp, vec3 n){ return texture2D(uLamp, (wp.xz + n.xz*0.55)/440.0+0.5); }
float dlInside(vec4 t, vec3 wp, vec3 n){ return step(wp.y + n.y*0.5, t.b); }
/** light of a room: from above, with a soft highlight on polished things */
vec3 dlRoomLight(vec3 wp, vec3 n, vec3 v, float gloss){ vec3 l = normalize(vec3(0.35,0.86,0.36)); float d = 0.74+0.18*n.y+0.20*dot(n,l), am = 1.0;
  // the room we are in: corners darken, every ceiling lamp throws its own pool. uRmA/B corners, uRmC lamps across x, across z, height, power
  vec3 e0 = wp-uRmA.xyz, e1 = uRmB.xyz-wp; if(min(min(e0.x,e0.z),min(e1.x,e1.z)) > -0.45 && e0.y > -0.4 && e1.y > -0.4 && uRmB.w > 0.5){
    vec3 m = min(e0,e1); am = (0.62+0.38*smoothstep(-0.1,1.3,m.x))*(0.62+0.38*smoothstep(-0.1,1.3,m.z))*(0.70+0.30*smoothstep(-0.05,0.9,e1.y))*(0.78+0.22*smoothstep(-0.05,0.8,e0.y));
    vec2 cs = (uRmB.xz-uRmA.xz)/uRmC.xy, ce = uRmA.xz+(floor(clamp((wp.xz-uRmA.xz)/cs, vec2(0.0), uRmC.xy-0.01))+0.5)*cs; vec3 L = vec3(ce.x,uRmC.z,ce.y)-wp; float dd = dot(L,L), R2 = uRmA.w; L *= inversesqrt(dd+1e-3); float nl = max(dot(n,L)*0.8+0.2, 0.0); float up = n.y < -0.5 ? 0.95 : 1.0;
    d = (n.y < -0.5 ? 0.80 : d)*0.74*am + uRmC.w*up*(nl*R2/(R2+dd) + (n.y < -0.5 ? 0.55*R2/(R2+dd*1.6) : 0.0)); gloss *= 1.2; l = L; } float g = d + gloss*pow(max(dot(reflect(v,n),l),0.0),9.0);
  // the auditorium has its own light: house lights and the glow of the stage. uHall: house 0..1, stage 0..1
  if(wp.x > -13.2 && wp.x < 11.2 && wp.z > -22.1 && wp.z < 8.5 && wp.y > 4.0 && wp.y < 23.5){ float st = wp.z < -7.9 ? 1.25 : 0.55*exp(-(wp.z+7.9)*0.10)*(0.45+0.55*max(-n.z,0.0)+0.25*max(n.y,0.0)); return uIn*uInK*g*mix(0.10,1.0,uHall.x)*(wp.z < -7.9 ? mix(0.55,1.0,uHall.x) : 1.0) + uStage*uHall.y*st*(0.75+0.25*n.y+0.2*max(n.z,0.0)); }
  return uIn*uInK*g; }
vec3 dlLampLight(vec4 t, vec3 wp, vec3 n){ float h = wp.y - t.g; float pool = t.r*t.r/(0.55+t.r)*1.15; return mix(uLampC, vec3(1.0,0.78,0.50), clamp(pool*0.55,0.0,1.0))*(pool*smoothstep(8.5,1.5,h)*(0.55+0.45*n.y) + t.a*smoothstep(4.2,0.6,h)*0.8)*uLampK; }
`;
/** cutaway. uCutR: house rectangle, uCutY: floor, ceiling cut, strength, wall height left standing. flag 1 = wall or facade */
export const CUT = /* glsl */`
uniform vec4 uCutR, uCutY; uniform vec3 uPivot; uniform vec2 uCamH; uniform float uCone;
float dlIGN(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(0.06711056,0.00583715)))); }
bool dlCut(vec3 wp, float flag){
  float q = dlIGN(floor(gl_FragCoord.xy));
  if((flag < 1.5 || flag > 2.5) && uCutY.z > 0.01 && wp.x > uCutR.x && wp.x < uCutR.z && wp.z > uCutR.y && wp.z < uCutR.w){
    if(wp.y > uCutY.y && q < uCutY.z) return true;
    if(flag > 0.5 && wp.y > uCutY.x + uCutY.w && dot(wp.xz - uPivot.xz, uCamH) > 0.35 && q < uCutY.z) return true;
  }
  bool leaf = flag > 2.5; if(leaf && q < smoothstep(4.2, 2.2, length(wp - cameraPosition))*1.02) return true;
  if((uCone > 0.01 && flag > 0.5 && flag < 1.5) || leaf){
    vec3 ax = uPivot - cameraPosition; float L = length(ax); ax /= L; vec3 v = wp - cameraPosition; float a = dot(v, ax), r = length((v - ax*a)*vec3(1.0,1.2,1.0)), R = leaf ? 0.7 + a*0.07 + 3.2*uCutY.z : (0.9 + a*0.075)*uCone, e = 0.3 + 0.025*a;
    float k = (1.0 - smoothstep(R - e, R, r))*(1.0 - smoothstep(L - (leaf ? 1.2 : 2.4), L - (leaf ? 0.5 : 1.5), a)); if(q < k*1.02) return true;
  }
  return false;
}
`;
const NAMES = ['uNoise', 'uSunDir', 'uHor', 'uHorS', 'uMid', 'uMidS', 'uZen', 'uGlow', 'uCloud', 'uCloudD', 'uWx', 'uFogCol', 'uFogSun', 'uFog', 'uFocus', 'uFar', 'uFarM', 'uFarOn', 'uNear', 'uNearM', 'uNearOn', 'uLamp', 'uLampK', 'uLampC', 'uIn', 'uInK', 'uCutR', 'uCutY', 'uPivot', 'uCone', 'uCamH', 'uTime', 'uNight', 'uHall', 'uStage', 'uRmA', 'uRmB', 'uRmC'];
export const shared = () => pick(...NAMES);
const LIGHT = 'getDirectionalLightInfo( directionalLight, directLight );';
export const sunHook = f => f.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(LIGHT, LIGHT + ' directLight.color *= dlFar(dlW, dlNW);'));

/** gives any lit three.js material the town's fog, night lamps, indoor light and long shadows */
export function patchMaterial(mat, { cut = false } = {}) {
  if (!mat || mat.userData.town) return mat; mat.userData.town = true;
  const prev = mat.onBeforeCompile?.bind(mat), key = mat.customProgramCacheKey?.bind(mat);
  mat.onBeforeCompile = (s, r) => {
    prev?.(s, r); Object.assign(s.uniforms, shared());
    if (!/varying vec3 dlW;/.test(s.vertexShader)) {
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 dlW; varying vec3 dlNW;').replace('#include <project_vertex>', `#include <project_vertex>
      { vec4 w4 = vec4(transformed,1.0);
      #ifdef USE_INSTANCING
        w4 = instanceMatrix*w4;
      #endif
        dlW = (modelMatrix*w4).xyz; }
      #ifdef FLAT_SHADED
        dlNW = vec3(0.0,1.0,0.0);
      #else
        dlNW = normalize((vec4(transformedNormal,0.0)*viewMatrix).xyz);
      #endif`);
    }
    if (!s.vertexShader.includes('transformedNormal =') && !/defaultnormal_vertex/.test(s.vertexShader)) s.vertexShader = s.vertexShader.replace(/dlNW = normalize\(.*\);/, 'dlNW = vec3(0.0,1.0,0.0);');
    s.fragmentShader = sunHook(s.fragmentShader).replace('#include <common>', `#include <common>\nvarying vec3 dlW; varying vec3 dlNW; uniform sampler2D uNoise;\n${UTIL}${SKY}${FOG}${FAR}${LAMP}${cut ? CUT : ''}`)
      .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
      { vec4 tw = dlTown(dlW, dlNW); float inn = dlInside(tw, dlW, dlNW); reflectedLight.indirectDiffuse *= 1.0-0.7*inn; reflectedLight.indirectDiffuse += diffuseColor.rgb*(inn > 0.5 ? dlRoomLight(dlW, normalize(dlNW), normalize(dlW-cameraPosition), 0.0) : dlLampLight(tw, dlW, dlNW)); }`)
      .replace('#include <opaque_fragment>', '#include <opaque_fragment>\n gl_FragColor.rgb = dlFog(gl_FragColor.rgb, dlW);');
    if (cut) s.fragmentShader = s.fragmentShader.replace('void main() {', 'void main() {\nif(dlCut(dlW, 0.0)) discard;');
  };
  mat.customProgramCacheKey = () => (key ? key() : '') + '|town' + (cut ? 'c' : ''); mat.needsUpdate = true;
  return mat;
}
