// One interaction language: the best thing near you lifts a small label; E, a tap on it or the round button does it.
import { clamp, damp, el, spring, wrap } from './util.js';
import { icon } from './icons.js';
export function createInteract(G, root) {
  const pts = new Map(), tag = el('button', 'pl-tag', '', root), round = el('button', 'pl-round', '', root), v = new G.THREE.Vector3(), pop = { x: 0, v: 0 }; tag.dataset.ui = round.dataset.ui = 1; tag.type = round.type = 'button';
  let cur = null, shown = '', busy = false, pressed = 0; const hidden = () => G.act?.current || G.ui?.modal || G.player.frozen || busy || G.cam.shots.some(s => s.talk);
  const at = p => typeof p.at === 'function' ? p.at() : p.at;
  async function run(p = cur, mark = p?.mark?.()) { if (!p || busy) return; busy = true; pressed = 1; pop.v -= 6; try { G.audio?.play?.('pop', { vol: 0.5 }); G.bus.emit('interact', { id: p.id }); await p.run(G, mark); } catch (e) { console.error('interact', p.id, e); } finally { busy = false; } }
  // what a finger meant is what it saw when it came down: labels move, change owner and vanish in a crowd, and a slow picture is old
  const seen = []; let held = null; let drawn = 0; const recall = (test = () => true) => { const now = drawn, /* the last picture anybody has seen, however long ago */ span = Math.max(260, (G.perf?.p50 || 16) * 2.5); for (let i = seen.length - 1; i >= 0 && now - seen[i].t < span; i--) if (test(seen[i])) return seen[i]; return null; };
  const go = s => { if (!s || hidden()) return false; const p = pts.get(s.p.id), a = p && s.mark == null && at(p); if (!p || (s.mark == null && ((p.when && !p.when()) || !a || Math.hypot(a.x - G.player.pos.x, a.z - G.player.pos.z) > p.r + 1.5))) return false; run(p, s.mark); return true; };
  round.addEventListener('pointerdown', () => { held = recall(); round.classList.add('hit'); }); for (const e of ['pointerup', 'pointercancel', 'pointerleave']) round.addEventListener(e, () => setTimeout(() => round.classList.remove('hit'), 160)); const fire = e => { e.preventDefault(); e.stopPropagation(); const s = held; held = null; if (!go(s)) run(); }; tag.addEventListener('click', fire); round.addEventListener('click', fire);
  const api = {
    add(p) { pts.set(p.id, { r: 1.6, prio: 0, icon: 'hand', ...p }); return () => { if (pts.get(p.id)?.run === p.run) pts.delete(p.id); }; }, remove(id) { pts.delete(id); }, get: id => pts.get(id), get current() { return cur; },
    /** a finger may start the joystick on top of the label; a plain tap on it still counts */
    hit(x, y) { return hidden() ? null : recall(s => Math.abs(x - s.x) < s.w / 2 + 8 && y > s.y - s.h - 8 && y < s.y + 12); }, go, get busy() { return busy; }, run, points: pts,
    /** something interactive close to a tapped place */
    near(x, y, z, r = 1.1) { let b = null, bd = r; for (const p of pts.values()) { if (p.when && !p.when()) continue; const a = at(p); if (!a || Math.abs(a.y - y) > 2) continue; const d = Math.hypot(a.x - x, a.z - z); if (d < bd) { bd = d; b = p; } } return b; }, pos: at,
    update(dt) {
      drawn = performance.now(); const P = G.player, fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw); let best = null, bs = 1e9;
      if (!hidden()) for (const p of pts.values()) { const a = at(p); if (!a) continue; const dx = a.x - P.pos.x, dz = a.z - P.pos.z, d = Math.hypot(dx, dz); if (d > p.r || a.y - P.pos.y > 2.6 || a.y - P.pos.y < -1.2 || (p.when && !p.when())) continue; const f = d > 0.3 ? (dx * fx + dz * fz) / d : 1; const s = d * (1.35 - f * 0.45) - p.prio * 0.6 - (p === cur ? 0.25 : 0) - (p.id === 'person' && G.goal?.at && (G.goal.icon === 'talk' || G.goal.icon === 'sign') && Math.hypot(a.x - G.goal.at.x, a.z - G.goal.at.z) < 2.6 ? 2.6 : 0) - (G.goal?.at && (p.id === 'person') === !!G.goal.person && Math.hypot(a.x - G.goal.at.x, a.z - G.goal.at.z) < 1.4 ? 1.6 : 0); if (s < bs) { bs = s; best = p; } }
      if (best !== cur) { cur = best; if (cur) { pop.x = 0.55; pop.v = 5; G.audio?.play?.('tap', { vol: 0.15 }); } }
      const on = !!cur; spring(pop, on ? 1 : 0, 18, 0.5, dt); const show = on || pop.x > 0.04; if (!show) { if (shown !== '') { shown = ''; tag.style.display = 'none'; round.classList.remove('on'); } return; }
      if (cur) { const l = typeof cur.label === 'function' ? cur.label() : cur.label, k = l + cur.icon + G.input.touch; if (k !== shown) { shown = k; tag.innerHTML = `<span>${icon(cur.icon, 20)}</span><b>${l}</b>${G.input.touch ? '' : '<kbd>E</kbd>'}`; tag.style.display = 'flex'; round.innerHTML = icon(cur.icon, 30); round.setAttribute('aria-label', l); round.classList.toggle('on', G.input.touch); }
        const a = at(cur); v.set(a.x, a.y + (cur.lift ?? 0.55), a.z).project(G.camera); const W = innerWidth, H = innerHeight; let x = (v.x * 0.5 + 0.5) * W, y = (0.5 - v.y * 0.5) * H; if (v.z > 1) { x = W - x; y = H * 0.4; } const w = tag.offsetWidth / 2 + 8; api._x = clamp(x, w, W - w); if (P.state === 'walk' && !P.invisible) { v.set(P.pos.x, P.pos.y + 1.82, P.pos.z).project(G.camera); const hx = (v.x * 0.5 + 0.5) * W, hy = (0.5 - v.y * 0.5) * H; if (Math.abs(hx - api._x) < w + 26 && y > hy - 6 && y < hy + 190) y = hy - 14; } api._y = damp(api._y ?? y, clamp(y, H < 500 ? 130 : 200, H - (H < 500 ? 70 : 150)), 16, dt); }
      else round.classList.remove('on');
      tag.style.pointerEvents = G.input.touch ? 'none' : ''; tag.style.transform = `translate(${api._x | 0}px,${api._y | 0}px) translate(-50%,-100%) scale(${Math.max(0, pop.x).toFixed(3)})`; tag.style.opacity = clamp(pop.x * 1.6); if (cur) { seen.push({ t: drawn, p: cur, mark: cur.mark?.(), x: api._x, y: api._y, w: tag.offsetWidth, h: tag.offsetHeight }); if (seen.length > 60) seen.splice(0, 30); }
    },
  };
  void wrap; void pressed; return api;
}
