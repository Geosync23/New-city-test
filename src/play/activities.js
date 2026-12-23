// Runs one hands-on mini-game at a time and always settles its promise.
import { el } from './util.js';
import { icon } from './icons.js';
export function createActivities(G, root) {
  const reg = new Map(), api = { current: null, register(id, f) { reg.set(id, f); }, has: id => reg.has(id), start, cancel() { api.current?.finish({ ok: false, cancelled: true }); }, /** what a sensible finger would do right now, read-only: {gesture, from, to, ms} in CSS px, or null = wait */
    hint() { try { return api.current?.game?.hint?.() || null; } catch (e) { console.warn('hint', e); return null; } }, update(dt) { const c = api.current; if (!c?.game) return; try { for (const l of [...c.later]) if ((l.t -= dt) <= 0) { c.later.delete(l); l.f(); if (c.over) return; } c.game.update?.(dt); ghost(c, dt); } catch (e) { console.error('activity', c.id, e); c.finish({ ok: false, error: true }); } } };
  /** first time in a game: a ghost finger shows the move until you have done it twice */
  const finger = el('div', 'pl-ghost', '<i></i>', root); let g = null, gt = 0; const learnt = new Set(G.save?.get('learnt', []) || []);
  function ghost(c, dt) {
    if (!c.teach || c.over) { if (g) { g = null; finger.classList.remove('on'); } return; } c.age = (c.age || 0) + dt; if (c.age < 1.1) return; if (G.input.pointers.size) { g = null; finger.classList.remove('on'); return; }
    if (!g) { if ((gt -= dt) > 0) return; const h = api.hint(); if (!h) return; g = { ...h, t: 0, T: Math.max(0.25, h.gesture === 'tap' ? 0.25 : Math.min(1.2, h.ms / 1000 * 1.6)) }; finger.className = 'pl-ghost on ' + h.gesture; }
    g.t += dt; const k = Math.min(1, g.t / g.T), e = k * k * (3 - 2 * k); finger.style.transform = `translate(${g.from[0] + (g.to[0] - g.from[0]) * e}px,${g.from[1] + (g.to[1] - g.from[1]) * e}px)`; finger.classList.toggle('down', g.t < g.T); if (g.t > g.T + 0.28) { gt = g.gesture === 'tap' ? 0.05 : 0.7; g = null; finger.classList.remove('on'); }
  }
  G.bus.on('activity:gesture', () => { const c = api.current; if (c?.teach && --c.teach <= 0) { learnt.add(c.id); G.save?.set('learnt', [...learnt]); } });
  async function start(id, args = {}) {
    const f = reg.get(id); if (!f) { console.warn('no activity', id); return { ok: false, missing: true }; } if (api.current) api.cancel();
    const box = el('div', 'pl-act pl-' + id, '', root), offs = []; let settle; const result = new Promise(r => settle = r), cur = { id, args, game: null, over: false, later: new Set(), teach: learnt.has(id) || G.autoplay ? 0 : 3 };
    cur.finish = r => { if (cur.over) return; cur.over = true; finger.classList.remove('on'); try { cur.game?.end?.(r); } catch (e) { console.error(e); } for (const o of offs.reverse()) try { o(); } catch (e) { console.error(e); } box.classList.add('out'); setTimeout(() => box.remove(), 320); if (api.current === cur) api.current = null; const res = { ok: true, ...r }; G.bus.emit('activity:end', { id, result: res }); settle(res); };
    api.current = cur;
    const ctx = {
      G, root: box, THREE: G.THREE, cam: (fn, T) => { const o = G.cam.setView(fn, T); offs.push(o); return o; }, shot: s => { const o = G.cam.shot(s); offs.push(o); return o; }, input: l => { const up = l.up; l.up = function (p, x) { up?.call(this, p, x); if (!x) G.bus.emit('activity:gesture', {}); }; const o = G.input.push(l); offs.push(o); return o; }, on: (n, fn) => offs.push(G.bus.on(n, fn)), defer: fn => offs.push(fn), after: (t, f) => cur.later.add({ t, f }), done: cur.finish, get over() { return cur.over; },
      add: o => { G.scene.add(o); offs.push(() => { G.scene.remove(o); o.traverse(m => { if (m.userData.own !== false && m.geometry && !m.isInstancedMesh) m.geometry.dispose(); }); }); return o; },
      toast: (t, o) => G.ui?.toast ? G.ui.toast(t, o) : ctx.say(t), say(t, tone = '') { let s = box.querySelector('.pl-say'); if (!s) s = el('div', 'pl-say', '', box); s.className = 'pl-say ' + tone; void s.offsetWidth; s.classList.add('go'); s.textContent = t; },
      head(title, sub = '', leave = true) { const h = el('div', 'pl-head', `<div class="plate"><b>${title}</b><span>${sub}</span></div>`, box); if (leave) { const b = el('button', 'pl-leave plate', icon('x', 22), h); b.dataset.ui = 1; b.setAttribute('aria-label', 'Leave'); b.onclick = () => cur.finish({ ok: false, cancelled: true }); } return { set: (a, b) => { h.querySelector('b').textContent = a; h.querySelector('span').innerHTML = b ?? ''; }, el: h }; },
      burst(x, y, text, tone = 'good') { const b = el('div', 'pl-burst ' + tone, text, box); b.style.left = x + 'px'; b.style.top = y + 'px'; setTimeout(() => b.remove(), 900); }, loop: (n, o = { vol: 1 }) => { const id = 'act.' + n; G.audio?.loop?.(id, n, o); offs.push(() => G.audio?.loop?.(id, n, null)); }, sound: (n, o) => G.audio?.play?.(n, o), buzz: ms => { try { navigator.vibrate?.(ms); } catch { } },
    };
    if (!args.free) { G.player.walker?.stop(); G.player.freeze(true); offs.push(() => G.player.freeze(false)); }
    G.bus.emit('activity:start', { id, args });
    try { cur.game = await f(ctx, args) || {}; if (cur.over) cur.game.end?.({ ok: false }); } catch (e) { console.error('activity', id, e); cur.finish({ ok: false, error: true }); }
    return result;
  }
  return api;
}
