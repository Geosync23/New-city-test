// Time of day: sky dome, sun and moon with a near shadow map, a long-range town shadow map, ambient light.
import * as THREE from 'three';
import { U, SKY, pick } from './glsl.js';
// hour, horizon, horizon at sun, mid, mid at sun, zenith, glow, sun colour*power, ambient sky, ambient ground, fog, fog at sun, night, share of lit windows
const K = [
  [0, [.030, .045, .085], [.045, .055, .095], [.018, .030, .065], [.018, .030, .065], [.006, .012, .034], [.05, .07, .12], [.36, .50, .86], [.10, .14, .27], [.045, .045, .07], [.026, .038, .072], [.04, .05, .09], 1, .16],
  [5.2, [.10, .09, .14], [.28, .17, .16], [.04, .06, .12], [.08, .08, .13], [.012, .024, .06], [.12, .07, .06], [.30, .36, .60], [.13, .17, .29], [.07, .06, .08], [.08, .08, .13], [.24, .15, .15], .92, .18],
  [6.4, [.60, .46, .46], [1.25, .66, .36], [.30, .36, .50], [.66, .50, .44], [.09, .17, .36], [1.0, .50, .20], [4.4, 2.3, 1.2], [.42, .46, .62], [.30, .23, .20], [.60, .48, .47], [1.1, .66, .42], .25, .34],
  [8.5, [.86, .74, .66], [1.15, .88, .62], [.42, .58, .75], [.70, .70, .68], [.13, .31, .57], [.8, .5, .25], [7.6, 5.7, 3.7], [.56, .68, .92], [.50, .39, .32], [.86, .77, .70], [1.05, .87, .68], 0, .10],
  [13, [.80, .82, .84], [.98, .90, .78], [.36, .57, .80], [.52, .66, .80], [.10, .29, .60], [.5, .42, .28], [8.2, 6.8, 4.9], [.60, .74, 1.0], [.54, .44, .36], [.80, .82, .83], [.95, .88, .78], 0, .07],
  [16.5, [.88, .74, .64], [1.20, .88, .58], [.42, .58, .74], [.72, .70, .66], [.13, .30, .55], [1.0, .62, .28], [7.8, 5.7, 3.6], [.56, .68, .92], [.52, .40, .32], [.86, .76, .68], [1.1, .88, .64], 0, .13],
  [18.6, [.82, .48, .40], [1.5, .66, .26], [.40, .40, .52], [.82, .50, .38], [.10, .16, .36], [1.4, .56, .16], [6.4, 2.9, 1.15], [.44, .44, .60], [.40, .26, .20], [.76, .50, .44], [1.35, .70, .36], .22, .45],
  [19.7, [.36, .23, .30], [.95, .38, .20], [.14, .16, .30], [.36, .22, .28], [.028, .05, .15], [.5, .18, .08], [1.1, .62, .50], [.24, .27, .44], [.15, .11, .13], [.28, .20, .27], [.68, .32, .24], .78, .62],
  [21, [.055, .065, .12], [.10, .08, .13], [.026, .040, .085], [.032, .042, .085], [.008, .016, .045], [.06, .07, .12], [.38, .50, .84], [.13, .17, .31], [.06, .055, .08], [.045, .055, .10], [.075, .07, .11], 1, .55],
  [23.5, [.032, .046, .088], [.048, .056, .098], [.020, .031, .068], [.02, .031, .068], [.006, .013, .036], [.05, .07, .12], [.36, .50, .86], [.11, .15, .28], [.045, .045, .07], [.028, .040, .075], [.04, .05, .09], 1, .20],
];
export function createSky(renderer, scene) {
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 24), new THREE.ShaderMaterial({
    uniforms: pick('uSunDir', 'uNoise', 'uFogCol', 'uFogSun', 'uHor', 'uHorS', 'uMid', 'uMidS', 'uZen', 'uGlow', 'uCloud', 'uCloudD', 'uStars', 'uNight', 'uTime'), side: THREE.BackSide, depthWrite: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.0); gl_Position = p.xyww; }',
    fragmentShader: `uniform sampler2D uNoise; ${SKY} varying vec3 vD; uniform vec3 uFogCol, uFogSun; uniform float uStars, uNight, uTime;
      float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      void main(){ vec3 d = normalize(vD); vec3 c = dlSky(d, 1.0); float s = max(dot(normalize(d.xz+1e-5), normalize(uSunDir.xz+1e-4)),0.0);
        if(uStars > 0.01 && d.y > 0.0){ vec2 p = d.xz/(d.y+0.35)*46.0; vec2 i = floor(p), f = fract(p)-0.5; float r = h2(i); vec2 o = vec2(h2(i+3.1),h2(i+7.7))-0.5; float st = step(0.86,r)*smoothstep(0.10,0.0,length(f-o*0.7))*(0.5+0.5*sin(uTime*(1.0+r*3.0)+r*50.0)); c += vec3(0.8,0.88,1.0)*st*uStars*smoothstep(0.02,0.3,d.y)*1.3; }
        c = mix(mix(uFogCol,uFogSun,s*s), c, smoothstep(-0.005,0.055,d.y));
        float k = dot(d,uSunDir); c += mix(vec3(6.0,4.2,2.4)*smoothstep(0.9993,0.9997,k), vec3(1.5,1.55,1.5)*smoothstep(0.99935,0.99955,k)*(0.7+0.5*texture2D(uNoise,d.xy*4.0).r), step(0.6,uNight));
        gl_FragColor = vec4(c,1.0); }` }));
  dome.frustumCulled = false; dome.renderOrder = 4; dome.matrixAutoUpdate = false; scene.add(dome);
  const sun = new THREE.DirectionalLight(0xffffff, 1), hemi = new THREE.HemisphereLight(0xffffff, 0xffffff, 1);
  sun.castShadow = true; sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.06; sun.shadow.radius = 2; scene.add(sun, sun.target, hemi);
  const dir = U.uSunDir.value, farCam = new THREE.OrthographicCamera(-300, 300, 300, -300, 10, 1200); let farRT = null;
  const lerp = (a, b, t) => a + (b - a) * t, L = THREE.LinearSRGBColorSpace, set = (u, a, b, t) => u.value.setRGB(lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t), L);
  const S = { night: 0 };
  function hour(h, moveSun = true) {
    h = ((h % 24) + 24) % 24; let i = 0; while (i < K.length - 1 && K[i + 1][0] <= h) i++; const a = K[i], b = K[(i + 1) % K.length], w = (b[0] - a[0] + 24) % 24 || 24, t = Math.min(1, (h - a[0]) / w);
    set(U.uHor, a[1], b[1], t); set(U.uHorS, a[2], b[2], t); set(U.uMid, a[3], b[3], t); set(U.uMidS, a[4], b[4], t); set(U.uZen, a[5], b[5], t); set(U.uGlow, a[6], b[6], t);
    const mix = (k, m) => [0, 1, 2].map(j => lerp(a[k][j], b[k][j], t) * m); sun.color.setRGB(...mix(7, 1), L); hemi.color.setRGB(...mix(8, 1.5), L); hemi.groundColor.setRGB(...mix(9, 1.5), L);
    set(U.uFogCol, a[10], b[10], t); set(U.uFogSun, a[11], b[11], t); const n = lerp(a[12], b[12], t); U.uNight.value = n; U.uLit.value = lerp(a[13], b[13], t); U.uStars.value = Math.max(0, n * 1.4 - 0.4);
    const cl = Math.max(0.08, 1 - n), s = U.uHorS.value, o = U.uHor.value; U.uCloud.value.setRGB(s.r * 0.5 + 0.62 * cl, s.g * 0.5 + 0.52 * cl, s.b * 0.5 + 0.48 * cl, L); U.uCloudD.value.setRGB(o.r * 0.6 + 0.08 * cl, o.g * 0.62 + 0.10 * cl, o.b * 0.66 + 0.2 * cl, L);
    U.uLampK.value = Math.max(0, Math.min(1, (n - 0.15) / 0.5)) * 2.4; U.uInK.value = lerp(0.95, 0.78, n);
    // sun from the east over the south to the west; at night a moon from the south-east
    if (!moveSun) { S.night = n; return; }
    const day = h > 5.8 && h < 19.6; let az, el; if (day) { const p = (h - 5.8) / 13.8; az = lerp(-0.12, Math.PI + 0.12, p); el = Math.max(0.10, Math.sin(p * Math.PI) * 0.93); } else { const p = ((h - 19.6 + 24) % 24) / 10.2; az = lerp(0.5, 2.3, p); el = 0.55 + 0.3 * Math.sin(p * Math.PI); }
    dir.set(Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el) + 0.12).normalize();
    sun.intensity = Math.max(0, day ? Math.min(1, (h - 5.8) * 2.2, (19.6 - h) * 2.2) : Math.min(1, ((h - 19.6 + 24) % 24) * 2, ((5.8 - h + 24) % 24) * 2)); S.night = n;
  }
  /** near shadow map follows the view */
  function near(f, r, size) {
    const c = sun.shadow.camera; if (sun.shadow.mapSize.x !== size) { sun.shadow.mapSize.set(size, size); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    const t = r * 2 / size, z = new THREE.Vector3().copy(dir), x = new THREE.Vector3(0, 1, 0).cross(z).normalize(), y = z.clone().cross(x), a = Math.round(f.dot(x) / t) * t, b = Math.round(f.dot(y) / t) * t, d = f.dot(z);
    sun.target.position.set(0, 0, 0).addScaledVector(x, a).addScaledVector(y, b).addScaledVector(z, d); sun.position.copy(sun.target.position).addScaledVector(dir, 140);
    if (c.right !== r) { c.left = c.bottom = -r; c.right = c.top = r; c.near = 20; c.far = 300; c.updateProjectionMatrix(); } sun.updateMatrixWorld(); sun.target.updateMatrixWorld();
  }
  // ---- fixed shadows: one map of the whole town, one sharp map around the view; both are kept until the sun or the view has moved on
  const mkRT = size => { const rt = new THREE.WebGLRenderTarget(size, size, { generateMipmaps: false }), dt = rt.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType); dt.compareFunction = THREE.LessEqualCompare; dt.minFilter = dt.magFilter = THREE.LinearFilter; return rt; };
  const nearCam = new THREE.OrthographicCamera(-40, 40, 40, -40, 10, 420), bias = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1); let nearRT = null;
  const depthPass = (rt, scene2, cam) => { const old = renderer.getRenderTarget(), au = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false; renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene2, cam); renderer.setRenderTarget(old); renderer.shadowMap.autoUpdate = au; };
  function far(scene2, size = 2048) {
    if (!farRT || farRT.width !== size) { farRT?.depthTexture.dispose(); farRT?.dispose(); farRT = mkRT(size); } farCam.position.copy(dir).multiplyScalar(560); farCam.position.y += 15; farCam.lookAt(0, 15, 0); farCam.updateMatrixWorld();
    depthPass(farRT, scene2, farCam); U.uFar.value = farRT.depthTexture; U.uFarOn.value = 1; U.uFarM.value.copy(bias).multiply(farCam.projectionMatrix).multiply(farCam.matrixWorldInverse);
  }
  function fixed(scene2, f, r, size) {
    if (!nearRT || nearRT.width !== size) { nearRT?.depthTexture.dispose(); nearRT?.dispose(); nearRT = mkRT(size); } nearCam.left = nearCam.bottom = -r; nearCam.right = nearCam.top = r; nearCam.updateProjectionMatrix(); nearCam.position.copy(f).addScaledVector(dir, 200); nearCam.lookAt(f); nearCam.updateMatrixWorld();
    depthPass(nearRT, scene2, nearCam); U.uNear.value = nearRT.depthTexture; U.uNearOn.value = 1 / size; U.uNearM.value.copy(bias).multiply(nearCam.projectionMatrix).multiply(nearCam.matrixWorldInverse);
  }
  return { dome, sun, hemi, hour, near, far, fixed, nearCam, farCam, state: S };
}
