// Puts everybody on screen: reads the simulation's rows, dresses people, gives them attention for each other and the player.
import * as THREE from 'three';
import { createCrowd } from '../people/crowd.js';
import { createAvatar, animId } from '../people/avatar.js';
import { makeLook, wear, finish, GARMENTS } from '../people/look.js';
import { ANIM, PROP } from '../people/anims.js';
import { createPets } from '../people/pets.js';
import { createPortraits } from '../people/portrait.js';

const DEFAULT = { seed: 7, age: 27, sex: 'm', role: 'resident', skin: 0xe2ab80, height: 1.0, girth: 0, chest: 1, hip: 1, head: 1.06, slouch: 0.01, bounce: 1.15, hair: 0x5a3a24, hairStyle: 8, eye: 0x4a3020, lip: 0xb4705a, glasses: 0, beard: 0, topKind: 5, top: 0xe0a13a, accent: 0xf5efe2, inner: 0xf5efe2, bottomKind: 0, bottom: 0x33435a, shoes: 0xf0ece2, hat: 0, hatc: 0xc8452e, extra: 4, pattern: 0, autoSleeve: true };

export async function createLife(G) {
  const MAX = 512, SLOTS = 12, crowd = createCrowd(G.scene, { max: MAX, patch: m => G.world?.patch?.(m) }), used = new Set(), portraits = createPortraits(G.renderer);
  let dressed = 0, glance = 0; const pets = createPets(G), talkers = new Map(), near = [];
  const makePerson = look => { let s = MAX - 1; while (used.has(s)) s--; if (s < MAX - SLOTS) throw new Error('too many avatars'); used.add(s); const a = createAvatar(crowd, s, finish({ ...DEFAULT, ...look })), d = a.dispose; a.dispose = () => { d(); used.delete(s); }; return a; };
  const info = id => typeof id === 'string' ? (G.sim?.info?.byKey?.[id] ?? -1) : id;
  function dress() { const L = G.sim?.info?.people; if (!L) return; for (let n = 0; dressed < L.length && dressed < MAX - SLOTS && n < 400; dressed++, n++) { const p = L[dressed]; crowd.setLook(p.id ?? dressed, makeLook(p.seed, { age: p.age, sex: p.sex, role: p.role, season: 'autumn' })); } }
  // theatre evenings: whoever has a ticket changes at home, out of sight, and back into day clothes the next morning
  const dressy = new Set(), want = new Map(); let gownT = 5; function gowns(dt) {
    if ((gownT -= dt) > 0) return; gownT = 6; const h = G.clock.min / 60, I = G.sim?.info?.people; if (!I) return; if (h > 15.5 && h < 20.2) G.sim.ask?.('show', {}).then?.(r => { for (const i of r?.who || []) if (!dressy.has(i) && ['resident', 'office', 'clerk', 'grocer', 'barista', 'loader', 'courier', 'trainer', 'gardener'].includes(I[i]?.role)) want.set(i, 'audience'); }).catch?.(() => { }); else if (h > 2 && h < 9) for (const i of dressy) want.set(i, null);
    for (const [i, role] of want) { const p = crowd.list[i], q = I[i]; if (!p || !q || (p.on && crowd.recent(i))) continue; crowd.setLook(i, makeLook(q.seed, { age: q.age, sex: q.sex, role: role || q.role, season: 'autumn' })); portraits.clear('p' + i); role ? dressy.add(i) : dressy.delete(i); want.delete(i); } }
  const life = {
    pets, crowd, makePerson, GARMENTS, DEFAULT, acting: new Map(),
    /** the story dresses up a moment: somebody holds something special until told otherwise */
    act(id, anim, prop) { const i = info(id); if (i >= 0) anim ? life.acting.set(i, { anim: ANIM[anim] || 0, prop: PROP[prop] || 0 }) : life.acting.delete(i); },
    playerLook: () => finish({ ...DEFAULT, ...(G.save?.get?.('look', null) || {}) }), get look() { return G.player?.avatar?.look || life.playerLook(); },
    setPlayerLook(L) { const l = finish({ ...L }); G.player?.avatar?.setLook?.(l); G.player?.avatar?.pop?.(1.2); G.save?.set?.('look', l); portraits.clear('player'); G.bus.emit('look', { look: l }); return l; },
    wear(id) { return life.setPlayerLook(wear(life.look, id)); },
    /** a simulated person as the game sees them */
    person(id) { const i = info(id); if (!(i >= 0)) return null; const p = crowd.list[i], q = G.sim.info.people[i]; if (!q) return null; const A = G.sim.people, o = i * 12; return { id: i, key: q.key, name: q.name, look: p?.lookData, pos: { x: A[o], y: A[o + 1], z: A[o + 2] }, yaw: A[o + 3], visible: !!A[o + 8], place: A[o + 9], p }; },
    portrait: (look, mood = 'neutral', key) => portraits.get(look, mood, key),
    portraitOf(id, mood) { if (id === 'player') return portraits.get(life.look, mood, 'player'); const p = life.person(id); return p?.look ? portraits.get(p.look, mood, 'p' + p.id) : ''; },
    /** people in conversation: they look at each other; the speaker's mouth moves. 'player' allowed */
    converse(ids) { for (const [i] of talkers) { const p = crowd.list[i]; if (p) { p.talking = false; p.mood = 'neutral'; p.hero = p.i >= MAX - SLOTS; } } talkers.clear(); if (G.player?.avatar) { G.player.avatar.talking = false; G.player.avatar.lookAt(null); } if (!ids?.length) return; const at = id => id === 'player' ? { get x() { return G.player.pos.x; }, get y() { return G.player.pos.y + 1.5; }, get z() { return G.player.pos.z; } } : (() => { const i = info(id); return { get x() { return crowd.list[i]?.x || 0; }, get y() { return (crowd.list[i]?.y || 0) + 1.5; }, get z() { return crowd.list[i]?.z || 0; } }; })(); ids.forEach((id, k) => { const o = at(ids[(k + 1) % ids.length]); if (id === 'player') G.player.avatar?.lookAt?.(o); else { const i = info(id); if (i >= 0) talkers.set(i, o); } }); },
    speak(id, mood, on = true) { for (const [i] of talkers) { const p = crowd.list[i]; if (p) p.talking = false; } if (G.player?.avatar) G.player.avatar.talking = false; if (id === 'player') { if (G.player.avatar) { G.player.avatar.talking = on; G.player.avatar.mood(mood); } return; } const p = crowd.list[info(id)]; if (p) { p.talking = on; p.mood = mood || 'neutral'; } },
    pick: ray => { const i = crowd.pick(ray); return i >= 0 && i < MAX - SLOTS ? i : -1; },
    setQuality(q) { crowd.setDetail([0.6, 0.85, 1.15][q] || 1); for (const L of crowd.list) void L; },
    update(dt) {
      gowns(dt); pets.update(dt);
      const S = G.sim, A = S?.people; if (A) {
        if (dressed < (S.info?.people?.length || 0)) dress(); const n = Math.min(S.nPeople || 0, dressed), P = G.player?.pos, inside = !G.cam?.free && G.player?.room, cx = G.camera.position.x, cz = G.camera.position.z; glance -= dt; near.length = 0; const vc = G.viewClear, blocks = (x, y, z) => { const a = vc.a, b = vc.b, dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = dx * dx + dz * dz || 1e-6; const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (z - a.z) * dz) / l)); const h = a.y + dy * t; return Math.hypot(a.x + dx * t - x, a.z + dz * t - z) < (vc.r || 0.5) && h > y - 0.3 && h < y + 2.1; };
        for (let i = 0; i < n; i++) {
          const o = i * 12; if (!A[o + 8]) { crowd.hide(i); continue; } const x = A[o], y = A[o + 1], z = A[o + 2]; if (A[o + 9] > 0 && !inside && (x - cx) ** 2 + (z - cz) ** 2 > 4900) { crowd.hide(i); continue; }
          if (vc && !talkers.has(i) && blocks(x, y, z)) { crowd.hide(i); continue; } const act = life.acting.get(i), p = crowd.set(i, x, y, z, A[o + 3], act && A[o + 4] < 0.2 ? act.anim : A[o + 5] | 0, A[o + 4], act ? act.prop : A[o + 6] | 0, A[o + 7]); const t = talkers.get(i); if (t) { p.look = t; p.hero = true; continue; }
          const d = P ? Math.hypot(P.x - x, P.z - z) : 99; if (d < 3.6 && Math.abs(P.y - y) < 1.5) near.push(p, d); else p.look = null;
        }
        if (glance < 0) { glance = 0.4; for (let k = 0; k < near.length; k += 2) { const p = near[k], c = Math.sin(p.t * 0.35 + p.i * 3); p.look = c > 0.2 && p.anim !== ANIM.sleep ? eye : null; p.mood = c > 0.75 ? 'happy' : 'neutral'; } }
      }
      const P = G.player?.pos; if (P) { eye.x = P.x; eye.y = P.y + 1.5; eye.z = P.z; }
      { const h = G.clock.min / 60, dark = h < 5 || h > 21 ? 1 : h < 7 ? (7 - h) / 2 : h > 18 ? (h - 18) / 3 : 0, f = dark * (G.player?.room && !G.player.room.startsWith?.('roof') ? 0.10 : 0.20) + (life.glow || 0); crowd.fill.set(f * 1.05, f * 0.84, f * 0.62); }
      if (!life.seen && G.world?.sees) { life.seen = 1; crowd.sees = (x, y, z) => G.world.sees(x, y, z, 0.5, 1.9); } crowd.update(dt, G.camera, G.cam?.focus, G.cam?.free ? 620 : 160);
    },
  };
  const eye = { x: 0, y: 0, z: 0 }; void THREE; void animId;
  return life;
}
