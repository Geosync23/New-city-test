// City view: the whole town from above, like a city builder. Nothing to do but look. Opened from the title and closed back to it.
// The town keeps living while you watch, but it is put back exactly as it was afterwards, so watching never costs the player a day.
import { clamp, damp, el, wrap } from './util.js';
import { icon } from '../ui/icons.js';
const ISO = Math.atan(Math.SQRT1_2), HOME = { x: 0, z: 30, yaw: Math.PI / 4, pitch: ISO, dist: 430 }, MIN = 32, MAX = 900, EDGE = 235, FOV = 24, TILT = [0.2, 1.5];
/** where the camera goes for a pose; land(x,z) is the ground, roof(x,z) the height it has to stay above */
export function place(p, land, roof, out = {}) {
  const h = Math.cos(p.pitch) * p.dist; out.x = p.x + Math.sin(p.yaw) * h; out.z = p.z + Math.cos(p.yaw) * h; out.y = p.y + Math.sin(p.pitch) * p.dist; out.min = Math.max(land(out.x, out.z) + 3, roof(out.x, out.z) + 3); return out;
}
/** a finger moved dx,dy pixels: the ground under it comes along */
export function pan(p, dx, dy, height) { const k = 2 * p.dist * Math.tan(FOV * Math.PI / 360) / height, f = Math.min(3, 1 / Math.sin(p.pitch)), s = Math.sin(p.yaw), c = Math.cos(p.yaw), r = -dx * k, b = -dy * k * f; p.x = clamp(p.x + c * r + s * b, -EDGE, EDGE); p.z = clamp(p.z - s * r + c * b, -EDGE, EDGE); return p; }
/** next of the four isometric directions, one quarter turn on */
export const quarter = (yaw, d) => { const q = Math.PI / 2, n = (yaw - Math.PI / 4) / q; return Math.PI / 4 + q * (d > 0 ? Math.floor(n + 1.001) : Math.ceil(n - 1.001)); };
export function createObserve(G, { land = (x, z) => G.map.groundY(x, z) } = {}) {
  let on = null; const cam = G.camera;
  const roof = (x, z) => { let t = -99; for (const [a, b] of [[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]]) { const h = G.map.buildingAt?.(x + a, z + b); if (h) t = Math.max(t, h.y + h.h); } return t; };
  function open(back) {
    if (on) return; const I = G.input, want = { ...HOME, y: 0 }, now = { ...want, dist: HOME.dist * 1.35, yaw: HOME.yaw - 0.35 }, P = {}, planes = [cam.near, cam.far], sim = G.sim; now.y = want.y = land(now.x, now.z); let lift = 0, first = true, fingers = [], pinch = null, moved = false;
    const before = Promise.resolve(sim?.cmd?.('save', {})).then(r => r?.ok ? r.data : null).catch(() => null); if (sim) sim.quiet = true;
    const ui = el('div', 'pl-obs', '', G.ui?.root || G.playRoot), side = el('div', 'pl-obs-side', '', ui), btn = (parent, ic, label, fn, text = '') => { const b = el('button', '', icon(ic, 26) + text, parent); b.type = 'button'; b.dataset.ui = 1; b.title = label; b.setAttribute('aria-label', label); b.onclick = () => { G.audio?.play?.('tap'); fn(); }; return b; };
    const zoom = d => { want.dist = clamp(want.dist * Math.exp(d), MIN, MAX); }, turn = d => { want.yaw = quarter(want.yaw, d); }, tilt = d => { want.pitch = clamp(want.pitch + d, ...TILT); }, home = () => { want.yaw -= wrap(want.yaw - HOME.yaw); Object.assign(want, { x: HOME.x, z: HOME.z, pitch: ISO, dist: HOME.dist }); };
    btn(ui, 'back', 'Back to the menu', () => close(), '<span>Menu</span>').className = 'out'; btn(side, 'plus', 'Closer', () => zoom(-0.45)); btn(side, 'minus', 'Further away', () => zoom(0.45)); btn(side, 'turnl', 'Turn left', () => turn(-1)); btn(side, 'turnr', 'Turn right', () => turn(1)); btn(side, 'city', 'Back to the isometric view', home);
    const tip = el('div', 'pl-obs-tip', I.touch ? 'Drag to move. Pinch to zoom, twist to turn, two fingers up or down to tilt.' : 'Drag to move, right-drag to turn and tilt, wheel to zoom. Or WASD, Q E, R F.', ui), hush = () => { if (moved) return; moved = true; setTimeout(() => tip.classList.add('off'), 2500); };
    const orbit = (dx, dy) => { want.yaw -= dx * 0.0055; tilt(dy * 0.0042); };
    /** zoom with the ground under the pointer staying where it is */
    const zoomAt = (d, x, y) => { const k0 = want.dist; zoom(d); const k = 1 - want.dist / k0, dx = (x - innerWidth / 2) * k, dy = (y - innerHeight / 2) * k, D = want.dist; want.dist = k0; pan(want, -dx, -dy, innerHeight); want.dist = D; };
    const start = () => { const [a, b] = fingers; pinch = b ? { d: Math.hypot(a.x - b.x, a.y - b.y), r: Math.atan2(b.y - a.y, b.x - a.x), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, sx: 0, sy: 0, sd: 0, sr: 0, kind: '' } : null; };
    const pop = I.push({
      down(p) { p.turn = p.mouse && (p.button > 0 || I.down('ShiftLeft', 'ShiftRight')); if (fingers.length < 2) { fingers.push(p); start(); } return true; },
      move(p) {
        if (!fingers.includes(p)) return; hush(); if (!pinch) { p.turn ? orbit(p.dx, p.dy) : pan(want, p.dx, p.dy, innerHeight); return; }
        const [a, b] = fingers, d = Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), r = Math.atan2(b.y - a.y, b.x - a.x), x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, q = pinch, dr = wrap(r - q.r), dx = x - q.x, dy = y - q.y, z = Math.log(q.d / d); q.d = d; q.r = r; q.x = x; q.y = y;
        // two fingers sliding up or down together tilt; anything else is pinch, twist and move. Decided once per gesture
        if (!q.kind) { q.sx += dx; q.sy += dy; q.sd += z; q.sr += dr; const other = Math.max(Math.abs(q.sd) * 160, Math.abs(q.sr) * 130, Math.abs(q.sx)); if (Math.max(other, Math.abs(q.sy)) < 14) return; q.kind = Math.abs(q.sy) > other * 1.3 ? 'tilt' : 'zoom'; }
        if (q.kind === 'tilt') { tilt(dy * 0.005); return; } want.yaw += dr; zoomAt(z, x, y); pan(want, dx, dy, innerHeight);
      },
      up(p) { fingers = fingers.filter(f => f !== p); start(); }, tap() { return true; }, wheel(d) { hush(); zoomAt(clamp(d, -240, 240) * 0.0012, I.hover.on ? I.hover.x : innerWidth / 2, I.hover.on ? I.hover.y : innerHeight / 2); return true; },
      key(k, dn) { if (dn) { if (k === 'Escape' || k === 'PadB') close(); else if (k === 'KeyQ' || k === 'PadL') turn(-1); else if (k === 'KeyE' || k === 'PadR') turn(1); else if (k === 'Home' || k === 'KeyH' || k === 'PadY') home(); hush(); } return true; },
    });
    function held(dt) {
      const p = I.pad, ax = (a, b) => (I.down(...a) ? 1 : 0) - (I.down(...b) ? 1 : 0), x = ax(['KeyD', 'ArrowRight'], ['KeyA', 'ArrowLeft']) + p.lx, y = ax(['KeyS', 'ArrowDown'], ['KeyW', 'ArrowUp']) + p.ly, s = innerHeight * 0.75 * dt * (I.down('ShiftLeft', 'ShiftRight') ? 2 : 1);
      if (x || y) pan(want, -x * s, -y * s, innerHeight); const t = ax(['KeyR', 'PageUp'], ['KeyF', 'PageDown']) + p.ry, z = ax(['Minus', 'NumpadSubtract'], ['Equal', 'NumpadAdd']) + p.lt - p.rt; if (t) tilt(t * dt * 0.9); if (z) zoom(z * dt * 1.2); if (p.rx) want.yaw -= p.rx * dt * 1.8;
    }
    const release = G.cam.setView((o, dt) => {
      held(dt); want.y = land(want.x, want.z); const k = 11; for (const q of ['x', 'z', 'pitch']) now[q] = damp(now[q], want[q], k, dt); now.yaw = damp(now.yaw, want.yaw, 8, dt); now.y = damp(now.y, want.y, 4, dt); now.dist = Math.exp(damp(Math.log(now.dist), Math.log(want.dist), 8, dt));
      place(now, land, roof, P); const up = Math.max(0, P.min - P.y); lift = first ? up : damp(lift, up, up > lift ? 12 : 3, dt); first = false; o.eye.set(P.x, P.y + lift, P.z); o.look.set(now.x, now.y, now.z); o.focus.copy(o.look); o.fov = FOV;
      G.cam.inside = null; G.cam.free = now.dist; cam.near = clamp(now.dist * 0.03, 0.3, 12); cam.far = 2600;
    }, 1.4); G.cam.free = now.dist; G.cam.inside = null;
    function close() {
      if (!on) return; on = null; pop(); ui.remove(); G.cam.free = 0; [cam.near, cam.far] = planes; release(); I.clear?.();
      const done = before.then(d => { if (d) sim.restore?.(d); if (sim) sim.quiet = false; }); back?.(done);
    }
    on = { want, now, close, home, turn, zoom, tilt };
  }
  return { open, close: () => on?.close(), get on() { return on; } };
}
