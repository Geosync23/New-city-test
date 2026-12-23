// The skeleton. A pose is a flat list of channels (hip offset, spine angles, hand and foot targets); limbs are solved
// with two-bone IK so hands really hold things and feet really stand. Output: one 3x4 matrix per bone, world space.
// Person space: feet on y=0, facing -z, right hand at +x. Rest pose: standing, arms straight down.
export const BONES = ['hips','chest','head','armL','foreL','handL','armR','foreR','handR','thighL','shinL','footL','thighR','shinR','footR','prop','skirt'];
export const B = Object.freeze(Object.fromEntries(BONES.map((n, i) => [n, i]))), NB = BONES.length;
/** rest joint positions (x is mirrored for L) */
export const J = { hips: 0.90, waist: 1.00, neck: 1.385, shoulderY: 1.315, shoulderX: 0.162, elbow: 1.055, wrist: 0.82, hipX: 0.088, hipY: 0.86, knee: 0.475, ankle: 0.085 };
const REST = [[0, J.hips, 0], [0, J.waist, 0], [0, J.neck, 0],
  [-J.shoulderX, J.shoulderY, 0], [-J.shoulderX, J.elbow, 0], [-J.shoulderX, J.wrist, 0], [J.shoulderX, J.shoulderY, 0], [J.shoulderX, J.elbow, 0], [J.shoulderX, J.wrist, 0],
  [-J.hipX, J.hipY, 0], [-J.hipX, J.knee, 0], [-J.hipX, J.ankle, 0], [J.hipX, J.hipY, 0], [J.hipX, J.knee, 0], [J.hipX, J.ankle, 0], [0, 0, 0], [0, J.hipY, 0]];

export const CH = ['HX','HY','HZ','HP','HYW','HR','CP','CY','CR','NP','NY','NR','LX','LY','LZ','RX','RY','RZ','LW','RW','LE','RE','AX','AY','AZ','AP','AW','BX','BY','BZ','BP','BW','KO','SQ','PX','PY','PZ','PP','PR'];
export const C = Object.freeze(Object.fromEntries(CH.map((n, i) => [n, i]))), NC = CH.length;
/** P = pitch forward, Y(W) = turn left, R = tilt left; L/R hand target (chest space), A/B left/right ankle target, E elbow out */
export const REST_POSE = new Float32Array(NC);
export function resetPose(p) {
  p.fill(0); p[C.LX] = -0.188; p[C.RX] = 0.188; p[C.LY] = p[C.RY] = 0.815; p[C.LZ] = p[C.RZ] = -0.03; p[C.LE] = p[C.RE] = 0.25;
  p[C.AX] = -0.092; p[C.BX] = 0.092; p[C.AY] = p[C.BY] = J.ankle; p[C.AW] = 0.14; p[C.BW] = -0.14; p[C.SQ] = 1; return p;
}
resetPose(REST_POSE);

const M = new Float32Array(NB * 12), cos = Math.cos, sin = Math.sin, sqrt = Math.sqrt;
/** m[o..] = R(yaw, pitchForward, rollLeft) * diag(s), translation t */
export function setEuler(m, o, tx, ty, tz, yaw, pitch, roll, sx = 1, sy = 1, sz = 1) {
  const cy = cos(yaw), yy = sin(yaw), cx = cos(pitch), xx = -sin(pitch), cz = cos(roll), zz = sin(roll);
  m[o] = (cy * cz + yy * xx * zz) * sx; m[o + 1] = (-cy * zz + yy * xx * cz) * sy; m[o + 2] = yy * cx * sz; m[o + 3] = tx;
  m[o + 4] = cx * zz * sx; m[o + 5] = cx * cz * sy; m[o + 6] = -xx * sz; m[o + 7] = ty;
  m[o + 8] = (-yy * cz + cy * xx * zz) * sx; m[o + 9] = (yy * zz + cy * xx * cz) * sy; m[o + 10] = cy * cx * sz; m[o + 11] = tz;
}
const T = new Float32Array(12), S = [0, 0, 0];
function mul(out, o, a, ai, b, bi) {
  const b0 = b[bi], b1 = b[bi + 1], b2 = b[bi + 2], b3 = b[bi + 3], b4 = b[bi + 4], b5 = b[bi + 5], b6 = b[bi + 6], b7 = b[bi + 7], b8 = b[bi + 8], b9 = b[bi + 9], b10 = b[bi + 10], b11 = b[bi + 11];
  for (let r = 0; r < 12; r += 4) { const x = a[ai + r], y = a[ai + r + 1], z = a[ai + r + 2], w = a[ai + r + 3], k = o + r;
    out[k] = x * b0 + y * b4 + z * b8; out[k + 1] = x * b1 + y * b5 + z * b9; out[k + 2] = x * b2 + y * b6 + z * b10; out[k + 3] = x * b3 + y * b7 + z * b11 + w; }
}
function basis(o, tx, ty, tz, yx, yy, yz, xx, xy, xz) {
  M[o] = xx; M[o + 4] = xy; M[o + 8] = xz; M[o + 1] = yx; M[o + 5] = yy; M[o + 9] = yz;
  M[o + 2] = xy * yz - xz * yy; M[o + 6] = xz * yx - xx * yz; M[o + 10] = xx * yy - xy * yx; M[o + 3] = tx; M[o + 7] = ty; M[o + 11] = tz;
}
// two-bone limb from s to t; p = direction the joint bends to; sign +1 knee, -1 elbow
function limb(o1, o2, sx, sy, sz, tx, ty, tz, l1, l2, px, py, pz, sign) {
  let dx = tx - sx, dy = ty - sy, dz = tz - sz, d = sqrt(dx * dx + dy * dy + dz * dz) || 1e-4; dx /= d; dy /= d; dz /= d;
  const max = (l1 + l2) * 0.998, min = Math.abs(l1 - l2) + 0.06; if (d > max) d = max; else if (d < min) d = min;
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = sqrt(Math.max(0, l1 * l1 - a * a));
  let k = px * dx + py * dy + pz * dz; px -= dx * k; py -= dy * k; pz -= dz * k; k = sqrt(px * px + py * py + pz * pz);
  if (k < 1e-3) { px = 0; py = 0; pz = -sign; k = 1; } px /= k; py /= k; pz /= k;
  const ex = sx + dx * a + px * h, ey = sy + dy * a + py * h, ez = sz + dz * a + pz * h, wx = sx + dx * d, wy = sy + dy * d, wz = sz + dz * d;
  const nx = (dy * pz - dz * py) * sign, ny = (dz * px - dx * pz) * sign, nz = (dx * py - dy * px) * sign;
  basis(o1, sx, sy, sz, (sx - ex) / l1, (sy - ey) / l1, (sz - ez) / l1, nx, ny, nz);
  basis(o2, ex, ey, ez, (ex - wx) / l2, (ey - wy) / l2, (ez - wz) / l2, nx, ny, nz);
}
const L1 = J.shoulderY - J.elbow, L2 = J.elbow - J.wrist, K1 = J.hipY - J.knee, K2 = J.knee - J.ankle;

/** two-handed props sit between the hands and follow the chest; the others are in the right hand */
/** hang or stand upright whatever the wrist does: bag broom cup umbrella flowers */
export const UPRIGHT = new Set([3, 5, 7, 9, 16, 21]);
export const TWO_HAND = new Set([1, 2, 4, 8, 12, 17, 20]);

/** body {head,chest,hip} proportions; writes NB*12 floats (person space, inverse bind applied) into out at `at`. Follow with place(). */
export function solve(p, body, prop, out, at) {
  const sq = p[C.SQ], iq = 1 / sqrt(sq);
  setEuler(M, 0, p[C.HX], J.hips * sq + p[C.HY], p[C.HZ], p[C.HYW], p[C.HP], p[C.HR], iq, sq, iq);
  setEuler(T, 0, 0, J.waist - J.hips, 0, p[C.CY], p[C.CP], p[C.CR]); mul(M, 12, M, 0, T, 0);
  setEuler(T, 0, 0, J.neck - J.waist, 0, p[C.NY], p[C.NP], p[C.NR]); mul(M, 24, M, 12, T, 0);
  for (let s = 0; s < 2; s++) {
    const sg = s ? 1 : -1, w = body.chest, h = s ? C.RX : C.LX, e = p[s ? C.RE : C.LE], o = 36 + s * 36;
    let x = sg * J.shoulderX * w, y = J.shoulderY - J.waist, z = 0;
    const ax = M[12] * x + M[13] * y + M[15], ay = M[16] * x + M[17] * y + M[19], az = M[20] * x + M[21] * y + M[23];
    x = p[h] + sg * J.shoulderX * (w - 1); y = p[h + 1] - J.waist; z = p[h + 2];
    const tx = M[12] * x + M[13] * y + M[14] * z + M[15], ty = M[16] * x + M[17] * y + M[18] * z + M[19], tz = M[20] * x + M[21] * y + M[22] * z + M[23];
    x = sg * e; y = -0.25 - e * 0.35; z = 1 - e * 0.75;   // elbow: back and down, or out
    limb(o, o + 12, ax, ay, az, tx, ty, tz, L1, L2, M[12] * x + M[13] * y + M[14] * z, M[16] * x + M[17] * y + M[18] * z, M[20] * x + M[21] * y + M[22] * z, -1);
    setEuler(T, 0, 0, -L2, 0, 0, p[s ? C.RW : C.LW], 0); mul(M, o + 24, M, o + 12, T, 0);
  }
  for (let s = 0; s < 2; s++) {
    const sg = s ? 1 : -1, a = s ? C.BX : C.AX, o = 108 + s * 36, yaw = p[a + 4], x = sg * J.hipX * body.hip, y = J.hipY - J.hips;
    limb(o, o + 12, M[0] * x + M[1] * y + M[3], M[4] * x + M[5] * y + M[7], M[8] * x + M[9] * y + M[11], p[a], p[a + 1], p[a + 2], K1, K2, sg * p[C.KO] - sin(yaw) * 0.6, 0.25, -1, 1);
    const f = o + 12; setEuler(M, o + 24, M[f + 3] - M[f + 1] * K2, M[f + 7] - M[f + 5] * K2, M[f + 11] - M[f + 9] * K2, yaw, p[a + 3], 0);
  }
  const q = B.prop * 12;
  if (TWO_HAND.has(prop)) {
    const l = 60, r = 96; for (let i = 0; i < 12; i++) M[q + i] = M[12 + i];
    for (let i = 0; i < 12; i += 4) M[q + i + 3] = (M[l + i + 3] + M[r + i + 3]) / 2 + M[12 + i] * p[C.PX] + M[13 + i] * p[C.PY] + M[14 + i] * p[C.PZ];
    setEuler(T, 0, 0, 0, 0, 0, p[C.PP], p[C.PR]); mul(M, q, M, q, T, 0);
  } else if (UPRIGHT.has(prop)) {   // hangs or stands by gravity, turns with the body
    setEuler(M, q, M[99] - M[97] * 0.07 + p[C.PX], M[103] - M[101] * 0.07 + p[C.PY], M[107] - M[105] * 0.07 + p[C.PZ], p[C.HYW] + p[C.CY] * 0.6, p[C.PP], p[C.PR]);
  } else { setEuler(T, 0, p[C.PX], p[C.PY] - 0.07, p[C.PZ], 0, p[C.PP], p[C.PR]); mul(M, q, M, 96, T, 0); }
  {   // skirt: follows the average of both thighs, so cloth folds when sitting and swings when walking
    let yx = M[109] + M[145], yy = M[113] + M[149], yz = M[117] + M[153], l = 1 / (sqrt(yx * yx + yy * yy + yz * yz) || 1); yx *= l; yy *= l; yz *= l;
    let xx = M[0], xy = M[4], xz = M[8]; const d = xx * yx + xy * yy + xz * yz; xx -= yx * d; xy -= yy * d; xz -= yz * d; l = 1 / (sqrt(xx * xx + xy * xy + xz * xz) || 1);
    const h = J.hipY - J.hips; basis(192, M[1] * h + M[3], M[5] * h + M[7], M[9] * h + M[11], yx, yy, yz, xx * l, xy * l, xz * l);
  }
  if (body.head !== 1) for (let i = 24; i < 36; i += 4) { M[i] *= body.head; M[i + 1] *= body.head; M[i + 2] *= body.head; }
  if (body.chest !== 1) for (let i = 12; i < 24; i += 4) M[i] *= body.chest;
  if (body.hip !== 1) for (let i = 0; i < 12; i += 4) { M[i] *= body.hip; M[192 + i] *= body.hip; }
  for (let i = 0; i < NB * 12; i++) out[at + i] = M[i];
  for (let b = 0; b < NB; b++) {   // M * inverse bind (a translation)
    const o = at + b * 12, r = REST[b];
    out[o + 3] -= out[o] * r[0] + out[o + 1] * r[1]; out[o + 7] -= out[o + 4] * r[0] + out[o + 5] * r[1]; out[o + 11] -= out[o + 8] * r[0] + out[o + 9] * r[1];
  }
  return M;
}
/** out = root * local for every bone; root: 3x4 row-major, scale included */
export function place(local, root, out, at) { for (let o = 0; o < NB * 12; o += 12) mul(out, at + o, root, 0, local, o); }
