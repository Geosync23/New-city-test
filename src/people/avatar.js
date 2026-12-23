// One controllable person: the player, or anybody the game wants to direct by hand. Drawn by the crowd system in full detail.
import * as THREE from 'three';
import { ANIM, PROP } from './anims.js';
import { B } from './rig.js';
const spring = (k, d) => ({ x: 0, v: 0, step(to, dt) { const n = Math.max(1, Math.ceil(dt / 0.012)); dt /= n; for (let i = 0; i < n; i++) { this.v += ((to - this.x) * k - this.v * d) * dt; this.x += this.v * dt; } return this.x; } });
const ONCE = { wave: 1.7, cheer: 1.8, bow: 3.6, surprise: 1.1, laugh: 1.8, applaud: 2.4, knock: 1.5, stretch: 5, pick: 1.9, sign: 1.8, drink: 2.6, dance: 7.8, scan: 1.5, talk: 2.4, coat: 2.4 };
const ALIAS = { chop: 'cook', stir: 'cook', fry: 'cook', eat: 'sitEat', pushup: 'lift', squat: 'lift', nod: 'listen', celebrate: 'cheer', hello: 'wave', pull: 'rope', run: 'jog', carry: 'carryIdle', grab: 'pick', reach: 'stack' };
const STYLE = { box: 1, bag: 3, hand: 0, push: 0 };
export const animId = n => typeof n === 'number' ? n : ANIM[n] ?? ANIM[ALIAS[n]] ?? 0;

export function createAvatar(crowd, slot, look) {
  const p = crowd.setLook(slot, look), root = new THREE.Object3D(), hand = new THREE.Object3D(), head = new THREE.Object3D(); root.name = 'avatar'; root.add(hand, head); hand.matrixAutoUpdate = head.matrixAutoUpdate = false;
  p.on = true; p.m = root; p.anim = 0; p.hero = true; p.ownLook = true; const lf = spring(120, 15), ls = spring(120, 15), sq = spring(260, 17); let one = null, oneT = 0, hold = null, wasAir = 0;
  const visible = o => { for (; o; o = o.parent) if (!o.visible) return false; return true; };
  // hand: between the hands for boxes, in the right hand otherwise. Object space: up = +y, in front = -z
  p.after = M => { const H = p.h || 1, q = (hold === 'box' || hold === 'basket') ? B.prop : B.handR, o = q * 12, e = hand.matrix.elements, box = q === B.prop;
    if (box) { const l = B.handL * 12, r = B.handR * 12, c = B.chest * 12; for (let k = 0; k < 3; k++) { e[k] = M[c + k * 4] / p.body.chest; e[4 + k] = M[c + k * 4 + 1]; e[8 + k] = M[c + k * 4 + 2]; e[12 + k] = (M[l + k * 4 + 3] + M[r + k * 4 + 3]) / 2 * H; } }
    else { e[0] = e[5] = e[10] = 1; e[1] = e[2] = e[4] = e[6] = e[8] = e[9] = 0; for (let k = 0; k < 3; k++) e[12 + k] = (M[o + k * 4 + 3] - M[o + k * 4 + 1] * 0.07) * H; }
    e[3] = e[7] = e[11] = 0; e[15] = 1; hand.matrixWorldNeedsUpdate = true; const h = B.head * 12, f = head.matrix.elements; for (let k = 0; k < 3; k++) { f[k] = M[h + k * 4]; f[4 + k] = M[h + k * 4 + 1]; f[8 + k] = M[h + k * 4 + 2]; f[12 + k] = (M[h + k * 4 + 3] + M[h + k * 4 + 1] * 0.17) * H; } head.matrixWorldNeedsUpdate = true; root.updateWorldMatrix(false, true); };
  const a = {
    root, hand, head, person: p, slot, get look() { return p.lookData; }, setLook(L) { crowd.setLook(slot, L); }, get onStep() { return p.onStep; }, set onStep(f) { p.onStep = f; },
    /** every frame. state: any animation name */
    pose(o) {
      const dt = o.dt || 0.016; p.on = visible(root); p.sp = o.speed || 0; p.turn = o.turn || 0; p.look = o.look ? (o.look.pos || o.look) : a.lookTarget || null; p.seat = o.seat ?? 0.46; p.air = o.air || 0;
      if (wasAir && !p.air) sq.v -= 2.6; if (!wasAir && p.air) sq.v += 2.2; wasAir = p.air; p.squash = 1 + Math.max(-0.22, Math.min(0.18, sq.step(0, dt)));
      p.lean[0] = lf.step(Math.max(-0.4, Math.min(0.4, o.pitch || 0)), dt); p.lean[1] = ls.step(Math.max(-0.4, Math.min(0.4, o.lean || 0)), dt);
      hold = o.carry || null; const st = o.state || 'walk'; let n = animId(st), pr = a.prop || 0;
      if (st === 'walk') { if (hold === 'push') n = ANIM.push; else if (hold === 'box' || hold === 'basket') n = p.sp > 0.12 ? ANIM.carryWalk : ANIM.carryIdle; }
      if (one) { oneT -= dt; const moving = p.sp > 0.6 && !one.hold; if ((one.once && oneT <= 0) || moving) one = null; else n = one.id; }
      if (n === ANIM.carryIdle || n === ANIM.carryWalk) p.k.prop = 1; crowd.play(p, n, n === ANIM.sleep ? 0.5 : 0.2); p.oneT = one ? 0 : -1; p.prop = pr; void STYLE;
    },
    play(name, o = {}) { const id = animId(name); one = { id, once: o.once ?? (o.hold ? false : false), hold: o.hold || o.once === false || o.T != null }; oneT = o.T ?? ONCE[name] ?? 2; if (o.once) one.hold = false; p.anim = -2; crowd.play(p, id, 0.16); p.t0 = p.t; p.s = p.s || new Float32Array(p.pose.length); p.s.set(p.last || p.pose); p.mix = 0; p.fadeT = 0.16; p.speedK = o.rate || 1; },
    stop() { one = null; p.speedK = 1; }, hold(prop) { a.prop = typeof prop === 'string' ? PROP[prop] || 0 : prop || 0; }, mood(m) { p.mood = m || 'neutral'; }, get talking() { return p.talking; }, set talking(v) { p.talking = !!v; }, pop(k = 1) { sq.v += 3 * k; }, lookAt(t) { a.lookTarget = t; }, dispose() { p.on = false; p.m = null; root.removeFromParent(); },
  };
  return a;
}
