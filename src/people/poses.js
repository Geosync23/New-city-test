// All movement, as functions of time. fn(p, t, k): p channel array (starts at rest), t seconds, k {ph, v, r, r2, bounce, slouch, seat, prop, turn, talk}
import { C, J } from './rig.js';
import { ANIM } from './anims.js';
const { HX,HY,HZ,HP,HYW,HR,CP,CY,CR,NP,NY,NR,LX,LY,LZ,RX,RY,RZ,LW,RW,LE,RE,AX,AY,AZ,AP,AW,BX,BY,BZ,BP,BW,KO,SQ,PX,PY,PZ,PP,PR } = C;
const { sin, cos, PI, max, min, abs, pow } = Math, TAU = PI * 2;
export const clamp = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, mix = (a, b, k) => a + (b - a) * k, ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
const fr = x => x - Math.floor(x);
/** smooth value noise in time, -1..1 */
const wob = (t, s) => sin(t * 0.73 + s * 17) * 0.5 + sin(t * 1.31 + s * 7.7) * 0.3 + sin(t * 0.29 + s * 31) * 0.2;
/** a beat: rises fast, falls slowly, 0..1 */
const hit = (u, a = 0.18) => u < a ? sin(u / a * PI / 2) : pow(1 - (u - a) / (1 - a), 2);
/** an occasional gesture: returns 0..1 envelope for `len` s every `every` s, offset by seed */
const now = (t, every, len, s) => { const u = fr(t / every + s) * every; return u < len ? sin(u / len * PI) : 0; };
const ease = x => x < 0.5 ? 2 * x * x : 1 - pow(-2 * x + 2, 2) / 2;
const both = (p, x, y, z, e = 0.25) => { p[LX] = -x; p[RX] = x; p[LY] = p[RY] = y; p[LZ] = p[RZ] = z; p[LE] = p[RE] = e; };
const L = (p, x, y, z, e = p[LE], w = 0) => { p[LX] = x; p[LY] = y; p[LZ] = z; p[LE] = e; p[LW] = w; };
const R = (p, x, y, z, e = p[RE], w = 0) => { p[RX] = x; p[RY] = y; p[RZ] = z; p[RE] = e; p[RW] = w; };
const LF = (p, x, y, z, pi = 0, yaw = 0.14) => { p[AX] = x; p[AY] = y + J.ankle; p[AZ] = z; p[AP] = pi; p[AW] = yaw; };
const RF = (p, x, y, z, pi = 0, yaw = -0.14) => { p[BX] = x; p[BY] = y + J.ankle; p[BZ] = z; p[BP] = pi; p[BW] = yaw; };

export const strideLen = v => 0.75 + 0.3 * v;
function breathe(p, t, k, a = 1) { const b = sin(t * 1.7 + k.r * 9); p[CP] += k.slouch - b * 0.012 * a; p[NP] -= k.slouch * 0.8; p[LY] += b * 0.004 * a; p[RY] += b * 0.004 * a; p[SQ] += b * 0.003 * a; }
function stand(p, t, k) {   // weight shifts from one leg to the other
  const w = sin(t * 0.37 + k.r * 40), s = ss(-0.4, 0.4, w) * 2 - 1;
  p[HX] += s * 0.028; p[HR] += -s * 0.035; p[CR] += s * 0.05; p[HY] -= 0.006 + 0.006 * (1 - s * s); p[HYW] += s * 0.05; p[NR] += -s * 0.03;
  p[AX] = -0.1; p[BX] = 0.1; if (s > 0) { p[AZ] = -0.05 * s; p[AW] = 0.14 + 0.2 * s; } else { p[BZ] = 0.05 * s; p[BW] = -0.14 + 0.2 * s; }
  breathe(p, t, k);
}
function gait(p, t, k) {
  const v = max(0.05, k.v), j = ss(1.9, 2.9, v), d = mix(0.62, 0.36, j), A = strideLen(v) * d / 2, up = mix(0.075, 0.16, j) * min(1, 0.45 + v * 0.5) * (0.85 + k.bounce * 0.15);
  for (let i = 0; i < 2; i++) {
    const u = fr(k.ph + i * 0.5), a = i ? BX : AX; let y, z, q;
    if (u < d) { const s = u / d, o = ss(0.62, 1, s); z = mix(-A, A, s); q = mix(-0.38 * (1 - j * 0.7), 0, ss(0, 0.2, s)) + o * mix(0.55, 0.75, j); y = o * mix(0.045, 0.07, j); }
    else { const s = (u - d) / (1 - d); z = mix(A, -A, ease(s)) + mix(0, 0.12, j) * sin(s * PI); y = sin(pow(s, 0.8) * PI) * up + mix(0.045, 0.07, j) * (1 - s); q = mix(mix(0.55, 0.95, j), -0.38 * (1 - j * 0.7), ss(0.05, 0.85, s)); }
    p[a] = (i ? 1 : -1) * mix(0.07, 0.045, j); p[a + 1] = J.ankle + y; p[a + 2] = z; p[a + 3] = q; p[a + 4] = (i ? -1 : 1) * mix(0.12, 0.03, j);
  }
  const b = k.bounce, c = cos((k.ph - 0.31) * 2 * TAU), cj = cos((k.ph - 0.44) * 2 * TAU), s = sin(k.ph * TAU + 0.6), sw = min(1, 0.35 + v * 0.45);
  p[HY] = mix(-0.032 + c * 0.017 * b, -0.055 + cj * 0.05 * b, j); p[SQ] = 1 + mix(c * 0.008, cj * 0.03, j) * b;
  p[HX] = -cos((k.ph - 0.31) * TAU) * mix(0.022, 0.012, j); p[HR] = cos((k.ph - 0.31) * TAU) * 0.05 * b * sw; p[HYW] = -s * -0.1 * sw; p[CY] = s * -0.24 * sw; p[NY] = s * 0.13 * sw;
  p[HP] = mix(0.03, 0.1, j); p[CP] = mix(0.02, 0.14, j) + k.slouch + mix(0, cj * -0.03, j); p[CR] = -p[HR] * 1.3; p[NP] = -mix(0.0, 0.16, j) - k.slouch * 0.8 - mix(c, cj, j) * 0.02 * b;
  // arms counter the legs
  const as = mix(0.17, 0.2, j) * sw * (0.8 + b * 0.25);
  for (let i = 0; i < 2; i++) { const q = i ? s : -s, x = i ? RX : LX, sg = i ? 1 : -1;   // forward when the opposite leg is
    const f = -q; p[x] = sg * mix(0.215, 0.16 + f * -0.05, j); p[x + 1] = mix(0.825 + f * f * 0.03 + max(0, f) * 0.05, 1.03 + f * 0.09, j); p[x + 2] = mix(-0.045 - f * as, -0.13 - f * as * 1.05, j); }
  p[LE] = p[RE] = mix(0.18, 0.3, j);
}
const HOLD = { 1: [0.17, 1.02, -0.27], 2: [0.24, 1.0, -0.33], 4: [0.15, 0.98, -0.22], 8: [0.17, 1.08, -0.27], 12: [0.10, 1.1, -0.25], 17: [0.12, 1.04, -0.2], 20: [0.12, 1.06, -0.17] };
function hold(p, t, k, walk) {
  const h = HOLD[k.prop] || HOLD[1], bob = walk ? sin(k.ph * 2 * TAU) * 0.012 * k.bounce : sin(t * 1.7 + k.r * 9) * 0.003;
  both(p, h[0], h[1] + bob, h[2], 0.45); p[CP] -= 0.07; p[NP] += 0.05; p[CY] *= 0.35; p[LW] = p[RW] = -0.5; if (k.prop === 2) p[CP] -= 0.05;
}
function seated(p, t, k, foot = -0.30) {
  p[HY] = k.seat + 0.085 - J.hips; p[HZ] = 0; p[HP] = -0.06; p[CP] = 0.05 + k.slouch; p[NP] = -0.02; LF(p, -0.1, 0, foot, 0, 0.12); RF(p, 0.1, 0, foot, 0, -0.12);
  if (k.seat < 0.3) { p[AZ] = p[BZ] = foot - 0.12; }
  both(p, 0.13, 1.0, -0.24, 0.35); const b = sin(t * 1.5 + k.r * 9); p[CP] -= b * 0.012;   // hands on the thighs
}
function gesture(p, t, k, e = 1) {   // talking hands: each phrase picks another movement
  const T = 1.5 + k.r * 0.5, n = Math.floor(t / T + k.r * 10), u = fr(t / T + k.r * 10), h = fr(sin(n * 12.9898 + k.r * 78) * 43758.5453), a = sin(u * PI) * e, q = sin(t * 7.5 + n);
  if (h < 0.28) { R(p, mix(p[RX], 0.27, a), mix(p[RY], 1.14 + q * 0.03, a), mix(p[RZ], -0.27, a), 0.5, -0.5 * a); }
  else if (h < 0.5) { both(p, mix(p[RX], 0.27, a), mix(p[RY], 1.08 + q * 0.025, a), mix(p[RZ], -0.27, a), mix(p[RE], 0.6, a)); p[CP] -= 0.05 * a; }
  else if (h < 0.7) { L(p, mix(p[LX], -0.2, a), mix(p[LY], 1.2 + q * 0.03, a), mix(p[LZ], -0.24, a), 0.5, -0.4 * a); p[CY] += 0.12 * a; }
  else if (h < 0.84) { R(p, mix(p[RX], 0.06, a), mix(p[RY], 1.18, a), mix(p[RZ], -0.17, a), 0.6); p[NR] += 0.1 * a; }
  p[NP] += sin(t * 5 + n) * 0.035 * e; p[NY] += wob(t * 1.6, k.r) * 0.12; p[NR] += wob(t * 1.2, k.r2) * 0.06; p[CR] += wob(t, k.r2) * 0.04; p[HY] += abs(sin(t * 5 + n)) * 0.004 * e;
}

const F = [];
const def = (names, fn) => { for (const n of names.split(' ')) { if (ANIM[n] === undefined) throw new Error('anim ' + n); F[ANIM[n]] = fn; } };
def('idle', (p, t, k) => {
  stand(p, t, k); p[NY] += ss(0.2, 0.6, wob(t * 0.5, k.r)) * 0.5 - ss(0.2, 0.6, wob(t * 0.5, k.r2 + 3)) * 0.5;
  let a = now(t, 13, 2.2, k.r); if (a) { const s = ss(0, 0.6, a); if (k.r2 < 0.35) { R(p, mix(p[RX], 0.1, s), mix(p[RY], 1.62, s), mix(p[RZ], -0.06, s), 0.7); p[NR] += -0.12 * s; } /* scratch head */ else if (k.r2 < 0.7) { L(p, mix(p[LX], -0.06, s), mix(p[LY], 1.1, s), mix(p[LZ], -0.23, s), 0.6); p[NP] += 0.35 * s; p[NY] += 0.15 * s; } /* look at watch */ else { p[CP] -= 0.12 * s; both(p, mix(0.205, 0.3, s), mix(0.815, 0.95, s), mix(-0.03, 0.12, s), 0.5); } }
  a = now(t, 9, 1.0, k.r2); if (a) { p[AY] += abs(sin(t * 9)) * 0.02 * a; p[AP] = -abs(sin(t * 9)) * 0.25 * a; }   // toe tap
});
def('walk jog run', gait);
def('stairs', (p, t, k) => { gait(p, t, k); p[HP] += 0.08; p[CP] += 0.08; p[AY] += p[AZ] < 0 ? 0.07 : 0; p[BY] += p[BZ] < 0 ? 0.07 : 0; });
def('carryIdle', (p, t, k) => { stand(p, t, k); hold(p, t, k, false); });
def('carryWalk', (p, t, k) => { gait(p, t, k); hold(p, t, k, true); });
def('push', (p, t, k) => { if (k.v > 0.08) gait(p, t, k); else stand(p, t, k); p[CY] *= 0.3; p[CP] += 0.1; p[HP] += 0.05; p[NP] -= 0.1; both(p, 0.21, 1.0, -0.36, 0.4); p[LW] = p[RW] = -0.4; });
def('stack', (p, t, k) => { stand(p, t, k); const T = 2.6, u = fr(t / T + k.r), n = Math.floor(t / T + k.r), hi = fr(sin(n * 91.7) * 437.5), y = 0.75 + hi * 0.85, a = ss(0, 0.35, u) - ss(0.7, 1, u), low = max(0, 1.0 - y);
  p[HY] -= (1 - a) * 0.1 + a * low * 0.7; p[CP] += (1 - a) * 0.28 + a * low * 0.5; both(p, 0.12, mix(0.9, y + 0.1, a), mix(-0.25, -0.42, a), 0.4); p[NP] += mix(0.3, (1.2 - y) * 0.4, a); p[KO] = 0.3; p[PP] = 0; });
def('scan', (p, t, k) => { stand(p, t, k); const u = fr(t / 1.5 + k.r); L(p, -0.22 + ss(0, 0.4, u) * 0.2, 1.0, -0.33, 0.4); R(p, 0.05 + ss(0.35, 0.8, u) * 0.3 - ss(0.85, 1, u) * 0.3, 1.02 + sin(u * PI) * 0.05, -0.34, 0.45); p[NP] = 0.28; p[CY] = 0.12 - ss(0.3, 0.8, u) * 0.3 + ss(0.85, 1, u) * 0.18; p[NY] = p[CY]; });
def('sit', (p, t, k) => { seated(p, t, k); p[NY] += wob(t * 0.5, k.r) * 0.45; const a = now(t, 11, 3, k.r); if (k.r2 > 0.5) { RF(p, 0.0, 0.33, -0.36, 0.3, 0.1); p[KO] = 0; } p[CR] += a * 0.05; });
def('sitWatch', (p, t, k) => { seated(p, t, k); const l = wob(t * 0.22, k.r); p[CR] = l * 0.05; p[NR] = l * 0.06; p[NP] = -0.12; p[CP] += k.r2 < 0.4 ? 0.12 : -0.04; if (k.r2 < 0.3) { R(p, 0.05, 1.32, -0.15, 0.4); L(p, -0.05, 1.0, -0.22, 0.5); } });
def('sitTalk', (p, t, k) => { seated(p, t, k); gesture(p, t, k, 0.9); });
def('sitEat', (p, t, k) => { seated(p, t, k); const u = fr(t / 2.4 + k.r), a = ss(0, 0.28, u) - ss(0.42, 0.7, u); L(p, -0.14, 1.09, -0.3, 0.5); R(p, mix(0.14, 0.03, a), mix(1.09, 1.4, a), mix(-0.32, -0.17, a), 0.55); p[CP] += 0.1 + a * 0.05; p[NP] += 0.16 - a * 0.12; p[NP] += u > 0.45 ? sin(t * 14) * 0.02 : 0; });
def('drink', (p, t, k) => { stand(p, t, k); const u = fr(t / 5 + k.r), a = ss(0, 0.12, u) - ss(0.34, 0.5, u); R(p, mix(0.13, 0.05, a), mix(1.1, 1.4, a), mix(-0.26, -0.16, a), 0.5); p[NP] -= a * 0.25; p[PP] = a * -0.7; });
def('cook', (p, t, k) => { stand(p, t, k); const s = t * 5; L(p, -0.16, 1.04, -0.33, 0.4); R(p, 0.12 + cos(s) * 0.045, 1.1, -0.36 + sin(s) * 0.045, 0.6, -0.3); p[CP] += 0.08; p[NP] += 0.3; p[CR] += sin(s) * 0.012; const a = now(t, 8, 1.4, k.r); R(p, mix(p[RX], 0.03, a), mix(p[RY], 1.4, a), mix(p[RZ], -0.2, a), 0.6); p[NP] -= a * 0.25; });
def('sleep', (p, t, k) => { const b = sin(t * 1.1 + k.r * 9); p[HY] = k.seat + 0.12 - J.hips; p[HP] = -PI / 2; p[CP] = 0.03 - b * 0.03; p[NP] = 0.12; p[NR] = k.r > 0.5 ? 0.35 : -0.3; LF(p, -0.09, k.seat + 0.02, -0.74, -PI / 2 + 0.4, 0.3); RF(p, 0.09, k.seat + 0.02, -0.72, -PI / 2 + 0.4, -0.3); both(p, 0.1, 1.08 + b * 0.012, -0.17, 0.6); p[KO] = 0.1; });
def('talk', (p, t, k) => { stand(p, t, k); gesture(p, t, k); });
def('talk2', (p, t, k) => { stand(p, t, k); gesture(p, t * 1.35, k, 1.25); p[HY] += abs(sin(t * 6)) * 0.008; });
def('listen', (p, t, k) => { stand(p, t, k); const a = now(t, 3.1, 0.9, k.r); p[NP] += sin(a * 9) * 0.05 * a; p[NR] += 0.07 * wob(t * 0.8, k.r2); if (k.r2 < 0.5) { L(p, 0.07, 1.08, -0.2, 0.5); R(p, -0.05, 1.12, -0.23, 0.55); } else if (k.r2 < 0.75) both(p, 0.17, 0.98, 0.0, 1); });
def('wave', (p, t, k) => { stand(p, t, k); const w = sin(t * 9.5); R(p, 0.34 + w * 0.09, 1.6, -0.1, 0.9); p[CR] += 0.07 + w * 0.02; p[NR] += 0.08; p[HY] += abs(w) * 0.012; });
def('dance', (p, t, k) => { const b = t * 2.05 + (k.r * 2 | 0) * 0.5, u = fr(b), s = sin(b * PI), m = (Math.floor(b / 8) + (k.r2 * 4 | 0)) % 4, h = hit(u, 0.35);
  p[HY] = -0.06 + h * 0.05; p[SQ] = 0.97 + h * 0.05; p[HX] = s * 0.06; p[HR] = -s * 0.1; p[CR] = s * 0.13; p[HYW] = s * 0.18; p[CY] = -s * 0.25; p[NP] = 0.06 - h * 0.1; p[KO] = 0.25;
  LF(p, -0.14, s > 0 ? 0.04 * s : 0, s > 0 ? -0.05 : 0, s > 0 ? 0.35 * s : 0, 0.3); RF(p, 0.14, s < 0 ? -0.04 * s : 0, s < 0 ? -0.05 : 0, s < 0 ? -0.35 * s : 0, -0.3);
  if (m === 0) { both(p, 0.27, 1.13 + h * 0.06, -0.2, 0.7); p[LY] += s * 0.1; p[RY] -= s * 0.1; } else if (m === 1) { both(p, 0.24, 1.55 + h * 0.12, -0.05, 0.8); p[LX] += s * 0.1; p[RX] += s * 0.1; }
  else if (m === 2) { R(p, 0.12 + s * 0.2, s > 0 ? 1.62 : 1.0, -0.2, 0.7); L(p, -0.2, 0.98, -0.05, 0.9); } else { both(p, 0.14, 1.1, -0.24, 0.6); p[LZ] += sin(b * TAU) * 0.09; p[RZ] -= sin(b * TAU) * 0.09; } });
def('ballet', (p, t, k) => { const T = 9, u = fr(t / T + k.r2 * 0), n = u * 5; 
  const up = 0.085; p[SQ] = 1.02; p[NP] = -0.08;
  if (n < 1) { const a = sin(n * PI); p[HY] = -a * 0.2; p[KO] = 0.9; LF(p, -0.12, 0, 0, 0, 0.9); RF(p, 0.12, 0, 0, 0, -0.9); both(p, mix(0.2, 0.42, a), mix(0.95, 1.2, a), -0.18, 0.6); }
  else if (n < 2) { const a = sin((n - 1) * PI); p[HY] = up * a; LF(p, -0.05, up * a, 0, 0.9 * a, 0.5); RF(p, 0.05, up * a, 0, 0.9 * a, -0.5); both(p, mix(0.2, 0.12, a), mix(0.95, 1.72, a), mix(-0.18, -0.1, a), 0.8); }
  else if (n < 4) { const w = n - 2, a = ss(0, 0.2, w) - ss(1.8, 2, w), y = ease(clamp((w - 0.15) / 1.7)) * TAU * 3; p[HY] = up * a; p[HYW] = y; const c = cos(y), s = sin(y);   // pirouette on the left foot, right toe at the knee
    LF(p, 0, up * a, 0, 0.95 * a, y); const kx = 0.15 * a + 0.1 * (1 - a), kz = -0.05; RF(p, kx * c + kz * s, 0.38 * a, -kx * s + kz * c, 0.9 * a, y - 0.6); p[KO] = 0.8 * a; both(p, mix(0.25, 0.13, a), 1.12, -0.26, 0.8); p[NY] = -sin(y) * 0.5 * a; }
  else { const a = sin((n - 4) * PI); p[HP] = a * 0.5; p[CP] = -a * 0.45; p[NP] = -a * 0.2; LF(p, 0, 0, 0, 0, 0.4); RF(p, 0.05, a * 0.72, a * 0.62, a * 1.5, -0.3); L(p, -0.1, mix(1, 1.5, a), -mix(0.2, 0.42, a), 0.5); R(p, mix(0.2, 0.46, a), 1.18, 0.05, 0.5); } });
def('treadmill', (p, t, k) => { const v = k.v > 0.4 ? k.v : 2.9, q = { ...k, v, ph: k.v > 0.4 ? k.ph : t * v / strideLen(v) }; gait(p, t, q); });
def('lift', (p, t, k) => { const u = fr(t / 3.4 + k.r), a = ss(0.05, 0.32, u) - ss(0.62, 0.95, u), b = ss(0.22, 0.4, u) - ss(0.52, 0.66, u); p[HY] = -(1 - a) * 0.26; p[CP] = (1 - a) * 0.45; p[HP] = (1 - a) * 0.35; p[NP] = -(1 - a) * 0.55; p[KO] = 0.5; both(p, 0.26, mix(mix(0.72, 1.25, a), 1.75, b), mix(-0.24, -0.12, b), mix(0.2, 0.8, b)); LF(p, -0.17, 0, 0, 0, 0.35); RF(p, 0.17, 0, 0, 0, -0.35); p[SQ] = 1 + b * 0.03; p[CR] = sin(t * 40) * 0.008 * b; });
def('bench', (p, t, k) => { F[ANIM.sleep](p, t, k); const u = fr(t / 2.6 + k.r), a = (1 - cos(u * TAU)) / 2; p[HY] = k.seat + 0.1 - J.hips; both(p, 0.27, 1.25, -mix(0.17, 0.5, a), 0.9); p[NR] = 0; p[NP] = 0.15; LF(p, -0.22, 0, -0.35, 0, 0.3); RF(p, 0.22, 0, -0.35, 0, -0.3); });
def('bike', (p, t, k) => { const w = t * 8 + k.r * 6; p[HY] = 0.93 + 0.0 - J.hips; p[HZ] = 0.12; p[HP] = 0.35; p[CP] = 0.35; p[NP] = -0.5; both(p, 0.2, 1.12, -0.5, 0.4); LF(p, -0.1, 0.24 + sin(w) * 0.16, -0.12 + cos(w) * 0.16, 0.25 + sin(w) * 0.2, 0); RF(p, 0.1, 0.24 - sin(w) * 0.16, -0.12 - cos(w) * 0.16, 0.25 - sin(w) * 0.2, 0); p[HR] = sin(w) * 0.03; p[CR] = -sin(w) * 0.04; });
def('punch', (p, t, k) => { const b = t * 2.6 + k.r, n = Math.floor(b), u = fr(b), h = hit(u, 0.2), r = n % 2, q = n % 4 === 3 ? 0.12 : 0; p[HY] = -0.07 + abs(sin(t * 8)) * 0.025; p[KO] = 0.3; p[CP] = 0.12; p[NP] = 0.05; both(p, 0.1, 1.36, -0.2, 0.3); LF(p, -0.12, 0, -0.16, 0, 0.2); RF(p, 0.13, 0.02, 0.15, 0.3, -0.5); const z = mix(-0.2, -0.56, h); if (r) { R(p, mix(0.1, 0.0, h), 1.36 + q * h, z, 0.3 + q * 3); p[CY] = 0.5 * h - 0.15; } else { L(p, mix(-0.1, 0, h), 1.36, z, 0.3); p[CY] = -0.4 * h - 0.15; } });
def('yoga', (p, t, k) => { const u = fr(t / 16 + k.r) * 4, n = u | 0, a = ss(0, 0.25, u - n) - ss(0.75, 1, u - n); breathe(p, t, k); if (n % 2 === 0) { RF(p, mix(0.09, 0.05, a), 0.42 * a, -0.03, 0.8 * a, -1.2 * a); p[KO] = a; p[HX] = -0.05 * a; both(p, mix(0.205, 0.03, a), mix(0.815, 1.78, a), -0.05, mix(0.25, 0.8, a)); } else { const w = n === 1 ? 1 : -1; LF(p, mix(-0.1, -0.34, a), 0, 0, 0, 0.9 * a); RF(p, mix(0.1, 0.34, a), 0, 0, 0, -0.9 * a); p[HY] = -0.16 * a; both(p, mix(0.2, 0.62, a), mix(0.82, 1.32, a), 0, 0.4); p[NY] = w * a * 1.1; p[HX] = -w * 0.08 * a; } });
def('sew', (p, t, k) => { seated(p, t, k); const f = ss(-0.3, 0.3, wob(t, k.r)); both(p, 0.13, 1.14, -0.36 - fr(t * 0.6) * 0.06 * f, 0.6); p[CP] += 0.22; p[NP] += 0.24; p[BP] = sin(t * 11) * 0.12 * f; p[LY] += sin(t * 22) * 0.004 * f; });
def('type', (p, t, k) => { seated(p, t, k); both(p, 0.12, 1.12, -0.32, 0.5); p[LY] += max(0, sin(t * 17 + k.r * 9)) * 0.018; p[RY] += max(0, sin(t * 14 + 2)) * 0.018; p[CP] += 0.06; p[NP] += 0.08; p[NY] += now(t, 7, 2, k.r) * 0.4; });
def('sweep', (p, t, k) => { stand(p, t, k); const u = sin(t * 3.4), s = u * 0.5 + 0.5; p[CP] += 0.2; p[NP] += 0.18; p[CY] = u * 0.3; R(p, 0.17, 0.96, -0.24 - s * 0.05, 0.4); L(p, 0.02, 1.22, -0.27 - s * 0.03, 0.5); p[HX] += u * 0.03; p[HYW] += u * 0.12; p[PR] = 0.1 + u * 0.38; p[PP] = 0.35 + s * 0.1; });
def('drive', (p, t, k) => { seated(p, t, k, -0.45); p[HP] = -0.2; p[CP] = 0.02; const a = clamp(k.turn, -1, 1) * 1.4, c = cos(a) * 0.16, s = sin(a) * 0.16; L(p, -c, 1.17 - s, -0.42, 0.4); R(p, c, 1.17 + s, -0.42, 0.4); p[NY] = clamp(k.turn, -1, 1) * 0.35; p[CR] = -k.turn * 0.08; });
def('applaud', (p, t, k) => { if (k.seat > 0.2 && k.sitting) seated(p, t, k); else stand(p, t, k); const f = 5.5 + k.r * 1.6, u = abs(sin(t * f + k.r2 * 6)); both(p, 0.02 + u * 0.09, 1.2 + k.r2 * 0.12, -0.27, 0.6); p[HY] += u * 0.006; p[NR] = wob(t, k.r) * 0.1; });
def('cheer', (p, t, k) => { const u = fr(t * 1.7 + k.r), h = sin(u * PI); p[HY] = h * 0.13 - 0.04; p[SQ] = 0.95 + h * 0.08; LF(p, -0.1, max(0, h * 0.13 - 0.01), 0, h * 0.6); RF(p, 0.1, max(0, h * 0.13 - 0.01), 0, h * 0.6); both(p, 0.27, 1.58 + h * 0.12, -0.05, 0.8); p[LX] += sin(t * 9) * 0.05; p[RX] += sin(t * 9) * 0.05; p[NP] = -0.15; });
def('queue', (p, t, k) => { stand(p, t, k); const c = (t / 7 + k.r * 5) % 3, n = c | 0, a = ss(0, 0.12, c - n) - ss(0.85, 1, c - n); if (n === 0) { L(p, mix(p[LX], 0.07, a), mix(p[LY], 1.09, a), mix(p[LZ], -0.2, a), 0.5); R(p, mix(p[RX], -0.05, a), mix(p[RY], 1.13, a), mix(p[RZ], -0.23, a), 0.55); p[BP] = -abs(sin(t * 7)) * 0.3 * a; } else if (n === 1) { p[CR] += 0.16 * a; p[NR] += 0.12 * a; p[HX] += -0.05 * a; p[NP] -= 0.08 * a; p[HY] += 0.02 * a; both(p, mix(0.205, 0.17, a), mix(0.815, 0.97, a), mix(-0.03, 0, a), mix(0.25, 1, a)); } else { L(p, mix(p[LX], -0.06, a), mix(p[LY], 1.12, a), mix(p[LZ], -0.23, a), 0.6); p[NP] += 0.32 * a; } });
def('phone', (p, t, k) => { if (k.v > 0.2) gait(p, t, k); else stand(p, t, k); R(p, 0.06, 1.2, -0.25, 0.4, 0.4); L(p, k.v > 0.2 ? p[LX] : -0.03, k.v > 0.2 ? p[LY] : 1.14, k.v > 0.2 ? p[LZ] : -0.24, 0.4); p[NP] = 0.38; p[CP] += 0.05; p[RX] += max(0, sin(t * 6)) * 0.006; });
def('read', (p, t, k) => { if (k.sitting) seated(p, t, k); else stand(p, t, k); both(p, 0.1, 1.12, -0.26, 0.4); p[NP] += 0.26; p[NY] += sin(t * 1.4 + k.r) * 0.06; const a = now(t, 9, 0.8, k.r); p[RX] -= a * 0.12; });
def('hammer saw', (p, t, k) => { stand(p, t, k); const u = fr(t * 1.8 + k.r), h = u < 0.65 ? ss(0, 0.65, u) : 1 - pow((u - 0.65) / 0.35, 2.5); p[CP] += 0.2 - h * 0.1; p[NP] += 0.2; L(p, -0.06, 0.98, -0.36, 0.4); R(p, 0.1, mix(1.03, 1.42, h), mix(-0.38, -0.2, h), 0.6, -h * 0.7); p[HY] -= 0.05 - h * 0.02; });
F[ANIM.saw] = (p, t, k) => { stand(p, t, k); const u = sin(t * 7); p[CP] += 0.38; p[HP] += 0.1; p[HY] -= 0.1; p[NP] += 0.1; L(p, -0.16, 0.92, -0.36, 0.4); R(p, 0.1, 0.98 + u * 0.03, -0.28 - u * 0.12, 0.3, -0.4); p[CY] = u * 0.12; };
def('rope', (p, t, k) => { stand(p, t, k); const u = fr(t * 0.75 + k.r), a = 0.5 - 0.5 * cos(u * PI * 2), b = 1 - a; R(p, 0.05, mix(0.95, 1.7, a), -0.27, 0.6); L(p, -0.03, mix(0.95, 1.7, b), -0.27, 0.6); p[HY] = -0.05 - abs(sin(u * TAU)) * 0.07; p[CP] += 0.05 + abs(sin(u * TAU)) * 0.12; p[CR] = (a - 0.5) * 0.18; p[NP] = -0.3; LF(p, -0.14, 0, -0.1, 0, 0.2); RF(p, 0.14, 0, 0.12, 0, -0.4); });
def('lean', (p, t, k) => { breathe(p, t, k); p[HZ] = 0.04; p[HP] = -0.1; p[CP] = 0.02; LF(p, -0.09, 0, -0.16); RF(p, 0.02, 0, -0.24, 0, 0.1); L(p, 0.07, 1.08, -0.2, 0.5); R(p, -0.05, 1.12, -0.23, 0.55); p[NY] = wob(t * 0.4, k.r) * 0.6; });
def('pick', (p, t, k) => { stand(p, t, k); const u = fr(t / 1.9 + k.r), a = ss(0, 0.4, u) - ss(0.6, 1, u); p[HY] -= a * 0.36; p[HP] = a * 0.35; p[CP] += a * 0.55; p[NP] += a * -0.1; p[KO] = 0.4; p[HZ] = a * 0.12; both(p, mix(0.2, 0.17, a), mix(0.85, 0.83, a), mix(-0.05, -0.34, a), 0.4); });
def('sort', (p, t, k) => { stand(p, t, k); const u = fr(t / 1.7 + k.r), s = ss(0.2, 0.55, u) - ss(0.75, 1, u), q = k.r2 < 0.5 ? 1 : -1; p[CY] = q * s * 0.8; p[HYW] = q * s * 0.3; p[NY] = q * s * 0.3; both(p, 0.17, 1.0 + sin(s * PI) * 0.12, -0.33, 0.45); p[CP] += 0.1; });
def('umbrella', (p, t, k) => { if (k.v > 0.1) gait(p, t, k); else stand(p, t, k); R(p, 0.13, 1.17, -0.2, 0.3); p[RW] = 0; p[PP] = 0; });
def('polish wipe', (p, t, k) => { stand(p, t, k); const s = t * 4.2; p[CP] += 0.12; R(p, 0.08 + cos(s) * 0.13, 1.14 + sin(s) * 0.08, -0.4, 0.5); L(p, -0.17, 1.0, -0.2, 0.7); p[NP] += 0.12; p[CR] = cos(s) * 0.04; p[HX] += cos(s) * 0.012; });
F[ANIM.wipe] = (p, t, k) => { stand(p, t, k); const s = t * 4; p[CP] += 0.3; p[HP] += 0.1; p[NP] += 0.15; R(p, 0.1 + cos(s) * 0.15, 0.98, -0.42 + sin(s) * 0.06, 0.4); L(p, -0.2, 0.96, -0.32, 0.4); p[CY] = cos(s) * 0.08; };
def('wash', (p, t, k) => { stand(p, t, k); p[CP] += 0.12; p[NP] += 0.24; both(p, 0.07 + sin(t * 8) * 0.03, 1.02, -0.35, 0.5); p[LZ] += cos(t * 8) * 0.03; });
def('bow', (p, t, k) => { const u = fr(t / 3.6), a = ss(0.05, 0.3, u) - ss(0.6, 0.85, u); breathe(p, t, k); p[HP] = a * 0.7; p[CP] = a * 0.45; p[NP] = a * 0.35; p[HZ] = a * 0.1; R(p, mix(0.2, 0.02, a), mix(0.82, 1.08, a), mix(-0.03, -0.24, a), 0.6); L(p, mix(-0.2, -0.45, a), mix(0.82, 1.1, a), mix(-0.03, 0.1, a), 0.4); LF(p, -0.07, 0, 0.12 * a, 0.2 * a); RF(p, 0.07, 0, -0.06 * a); });
def('play', (p, t, k) => { if (k.sitting !== false && k.seat > 0.2) seated(p, t, k); else stand(p, t, k); const s = sin(t * 4.2 + k.r * 0.4), v = sin(t * 26) * 0.006; L(p, -0.2 + v, 1.33, -0.36, 0.2, -0.6); R(p, 0.17 + s * 0.1, 1.25 - s * 0.04, -0.28 + s * 0.07, 0.75); p[NR] = 0.28; p[NY] = 0.3; p[NP] = 0.12; p[CR] = sin(t * 1.05) * 0.07; p[CP] += sin(t * 1.05 + 1) * 0.04; });
def('conduct', (p, t, k) => { breathe(p, t, k); const b = t * 1.05, u = fr(b) * TAU, e = 0.8 + 0.5 * sin(t * 0.4); R(p, 0.24 + sin(u) * 0.14 * e, 1.34 + cos(u * 2) * 0.12 * e, -0.32, 0.7); L(p, -0.24 - sin(u + 0.4) * 0.1 * e, 1.24 + cos(u * 2 + 0.3) * 0.08 * e, -0.3, 0.7); p[CP] += cos(u * 2) * 0.05 * e; p[CY] = sin(b * 0.7) * 0.25; p[NY] = sin(b * 0.7) * 0.2; p[HY] = -0.01 + cos(u * 2) * 0.012; p[NP] = -cos(u * 2) * 0.07; });
def('spot', (p, t, k) => { stand(p, t, k); R(p, 0.13, 1.22, -0.34, 0.5); L(p, -0.13, 1.18, -0.36, 0.5); p[CP] += 0.14; p[NP] += 0.12; p[CY] = wob(t * 0.8, k.r) * 0.25; p[HYW] += p[CY] * 0.5; });
def('stretch', (p, t, k) => { breathe(p, t, k); const u = fr(t / 5 + k.r), a = sin(u * PI), s = sin(u * TAU * 2); both(p, mix(0.2, 0.06, a), mix(0.82, 1.78, a), 0.02, 0.8); p[CR] = s * 0.22 * a; p[CP] -= 0.12 * a; p[HY] = 0.03 * a; p[AP] = p[BP] = 0.3 * a; p[AY] += 0.03 * a; p[BY] += 0.03 * a; });
def('coat', (p, t, k) => { stand(p, t, k); const a = (1 - cos(fr(t / 2.4 + k.r) * TAU)) / 2; both(p, 0.13, 1.08, mix(-0.22, -0.4, a), 0.45); p[CP] += a * 0.1; p[NP] += 0.1 * a; });
def('sign', (p, t, k) => { stand(p, t, k); L(p, -0.06, 1.1, -0.27, 0.5); R(p, 0.05 + sin(t * 9) * 0.025 + fr(t * 0.5) * 0.06, 1.17 + sin(t * 13) * 0.012, -0.28, 0.6); p[NP] = 0.38; });
def('knock', (p, t, k) => { stand(p, t, k); const u = fr(t / 2.2), a = ss(0, 0.12, u) - ss(0.5, 0.65, u), h = u > 0.12 && u < 0.5 ? abs(sin((u - 0.12) * 25)) : 0; R(p, mix(0.2, 0.12, a), mix(0.82, 1.42, a), mix(-0.03, -0.26 - h * 0.12, a), 0.3); p[NR] = 0.08 * a; });
def('tryOn', (p, t, k) => { stand(p, t, k); const u = fr(t / 6 + k.r), s = sin(u * TAU); p[HYW] += s * 0.7; p[NY] = -s * 0.8; both(p, 0.21, 1.0, -0.02, 0.9); p[CP] -= 0.05; p[NP] += 0.1; p[HR] += sin(t * 3) * 0.03; });
def('trapdoor', (p, t, k) => { stand(p, t, k); const a = t * 3.2; p[CP] += 0.3; p[HY] -= 0.1; both(p, 0.07, 1.0 + sin(a) * 0.16, -0.38 + cos(a) * 0.12, 0.5); p[NP] += 0.05; p[CP] += sin(a) * 0.08; });
def('surprise', (p, t, k) => { stand(p, t, k); p[CP] -= 0.14; p[NP] -= 0.06; both(p, 0.24, 1.3 + sin(t * 20) * 0.006, -0.2, 0.7); p[HY] += 0.01; });
def('laugh', (p, t, k) => { stand(p, t, k); const h = abs(sin(t * 8)); p[CP] += -0.1 + h * 0.07; p[NP] -= 0.18; p[SQ] += h * 0.015; L(p, -0.02, 1.08, -0.21, 0.6); R(p, 0.16, 1.0, -0.18, 0.7); });
def('fall', (p, t, k) => { p[HP] = 0.15; both(p, 0.42, 1.45 + sin(t * 14) * 0.05, -0.05, 0.6); LF(p, -0.12, 0.16, -0.12, 0.3); RF(p, 0.1, 0.1, 0.14, 0.6); });
def('tap', (p, t, k) => { stand(p, t * 0.3, k); const b = t * 4.4, u = fr(b), s = Math.floor(b) % 2, l = Math.floor(b / 8) % 2, h = sin(u * PI); p[HY] = -0.05 + h * 0.035; p[KO] = 0.2; const a = s ? 'R' : 'L'; if (a === 'L') LF(p, -0.1 - h * (l ? 0.12 : 0), h * 0.1, -h * (l ? 0.02 : 0.16), h * 0.5 - 0.25); else RF(p, 0.1 + h * (l ? 0.12 : 0), h * 0.1, -h * (l ? 0.02 : 0.16), h * 0.5 - 0.25); const w = sin(b * PI / 2); both(p, 0.3 + abs(w) * 0.06, 1.1 + w * 0.06, -0.14, 0.7); p[CR] = w * 0.07; p[HYW] = w * 0.12; p[NP] = -0.08; p[NR] = -w * 0.08; });
def('clapDance', (p, t, k) => { const b = t * 2.1, u = fr(b), s = sin(b * PI), c = Math.floor(b) % 2, h = hit(u, 0.25); p[HY] = -0.05 + h * 0.05; p[HX] = s * 0.07; p[HR] = -s * 0.09; p[CR] = s * 0.1; p[SQ] = 0.98 + h * 0.03; if (c) both(p, mix(0.2, 0.03, h), 1.5 + h * 0.08, -0.2, 0.8); else both(p, 0.16, 0.92 + h * 0.05, -0.12, 0.5); LF(p, -0.13, s > 0.2 ? 0.05 * s : 0, 0, s > 0.2 ? 0.4 * s : 0, 0.25); RF(p, 0.13, s < -0.2 ? -0.05 * s : 0, 0, s < -0.2 ? -0.4 * s : 0, -0.25); p[KO] = 0.2; });
def('clockwork', (p, t, k) => { const q = x => { const n = Math.floor(x), u = fr(x); return n + ss(0, 0.22, u) + sin(clamp((u - 0.22) / 0.3) * PI * 3) * 0.05 * (1 - u); }, b = q(t * 1.9), a = sin(b * PI / 2), c = cos(b * PI / 2); p[HYW] = a * 0.35; p[CY] = -a * 0.2; p[NY] = c * 0.5; p[HP] = 0.02; R(p, 0.27, 1.05 + a * 0.32, -0.2, 0.15); L(p, -0.27, 1.05 - a * 0.32, -0.2, 0.15); p[HY] = -0.012; LF(p, -0.09, max(0, a) * 0.09, -max(0, a) * 0.07); RF(p, 0.09, max(0, -a) * 0.09, -max(0, -a) * 0.07); });
def('kneel', (p, t, k) => { breathe(p, t, k); p[HY] = -0.4; p[CP] = 0.12; LF(p, -0.11, 0, -0.27); RF(p, 0.1, 0.03, 0.36, 1.1); L(p, -0.13, 0.98, -0.24, 0.3); R(p, 0.1, 1.05, -0.24, 0.5); p[NP] = 0.18; });
for (const n in ANIM) if (!F[ANIM[n]]) throw new Error('no pose for ' + n);
export const POSES = F;
/** anims whose origin is on a seat */
export const SEATED = new Set(['sit', 'sitEat', 'sitTalk', 'sitWatch', 'sew', 'type', 'drive'].map(n => ANIM[n]));
/** anims that use the step cycle */
export const MOVING = new Set(['walk', 'jog', 'run', 'carryWalk', 'push', 'stairs', 'umbrella', 'phone'].map(n => ANIM[n]));
