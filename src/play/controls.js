// Turns fingers, mouse, keys and pads into intent: walk wish, look, taps, pedals.
import { clamp, damp, el } from './util.js';
import { icon } from './icons.js';
export function createControls(G, root) {
  const I = G.input, stick = el('div', 'pl-stick', '<i></i>', root), nub = stick.firstChild, side = el('div', 'pl-side', '', root), ped = el('div', 'pl-pedals', `<div class="dr" data-ui data-k="hand">${icon('drift', 30)}</div><div class="brk" data-ui data-k="brk">${icon('down', 32)}</div><div class="gas" data-ui data-k="gas">${icon('up', 34)}</div>`, root);
  const c = { x: 0, z: 0, run: false, steer: 0, throttle: 0, hand: false, two: G.save.get('twoThumb', false), kSteer: 0 }, R = 56, held = { gas: 0, brk: 0, hand: 0 }; let sp = null, lp = null, iso = null, pinch = null, pressT = 0;
  const btn = (ic, label, fn) => { const b = el('button', '', icon(ic, 26), side); b.type = 'button'; b.dataset.ui = 1; b.title = label; b.setAttribute('aria-label', label); b.onclick = fn; return b; };
  const bHorn = btn('horn', 'Horn', () => G.drive?.horn()), bView = btn('iso', 'Change view', () => G.player.state === 'ride' ? G.ride.view() : G.cam.toggle()), bExit = btn('exit', 'Get out', () => G.drive?.leave()); c.buttons = { bHorn, bView, bExit, side };
  for (const d of ped.children) { const k = d.dataset.k, set = v => e => { e.preventDefault(); if (v) { try { d.setPointerCapture(e.pointerId); } catch { } } held[k] = v; d.classList.toggle('dn', !!v); }; d.addEventListener('pointerdown', set(1)); d.addEventListener('pointerup', set(0)); d.addEventListener('pointercancel', set(0)); }
  const driving = () => G.player.state === 'drive', show = (p, car) => { stick.style.transform = `translate(${p.sx}px,${p.sy}px)`; stick.classList.toggle('car', !!car); stick.classList.add('on'); nub.style.transform = ''; };
  const ray = new G.THREE.Raycaster(), ndc = new G.THREE.Vector2();
  c.pick = (x, y) => { ndc.set(x / innerWidth * 2 - 1, 1 - y / innerHeight * 2); ray.setFromCamera(ndc, G.camera); return G.space.pick(ray.ray.origin, ray.ray.direction, 220, G.player.pos.y, G.player.room); };
  function tapWalk(p) {
    if (G.player.frozen || driving() || G.player.state === 'ride') return; const h = c.pick(p.x, p.y); if (!h) return; const t = performance.now(), dbl = t - pressT < 350; pressT = t;
    const it = G.interact.near(h.x, h.y, h.z, 1.2); if (it) { const a = G.interact.pos(it), dx = G.player.pos.x - a.x, dz = G.player.pos.z - a.z, l = Math.hypot(dx, dz) || 1; if (l < it.r) { G.player.face(a.x, a.z); G.interact.run(it); return; } G.player.walkTo({ x: a.x + dx / l * 0.7, y: G.player.pos.y > a.y - 1.9 && G.player.pos.y < a.y ? G.player.pos.y : a.y, z: a.z + dz / l * 0.7 }, { then: ok => { if (ok && (!it.when || it.when())) { G.player.face(a.x, a.z); G.interact.run(it); } } }); return; }
    G.bus.emit('tapWorld', { ...h, sx: p.x, sy: p.y }); if (!c.tapUsed) G.player.walkTo(h, { run: dbl || undefined }); c.tapUsed = false;
  }
  I.push({
    down(p) {
      p.label = G.interact.hit?.(p.x, p.y) || null;
      if (driving() && !G.player.frozen) { if (p.mouse) { lp = p; return true; } if (!sp && (!c.two || p.x < innerWidth * 0.5)) { sp = p; show(p, true); return true; } lp = p; return true; }
      if (iso && !p.mouse) { pinch = { a: iso, b: p, d: Math.hypot(iso.x - p.x, iso.y - p.y), r: Math.atan2(p.y - iso.y, p.x - iso.x) }; iso.moved = p.moved = 99; return true; }
      if (G.cam.mode === 'iso' && G.player.state !== 'ride') { if (p.mouse && p.button === 2) lp = p; else iso = p; return true; }
      if (p.mouse || p.x > innerWidth * 0.5 || G.player.state === 'ride') { lp = p; return true; } if (!sp) { sp = p; return true; } lp = p; return true;
    },
    move(p) {
      if (pinch && (p === pinch.a || p === pinch.b)) { const { a, b } = pinch, d = Math.hypot(a.x - b.x, a.y - b.y), r = Math.atan2(b.y - a.y, b.x - a.x); G.cam.zoom(Math.log(pinch.d / Math.max(20, d))); let w = r - pinch.r; if (w > Math.PI) w -= 2 * Math.PI; if (w < -Math.PI) w += 2 * Math.PI; G.cam.isoYaw += w; pinch.d = d; pinch.r = r; return; }
      if (p === lp) { if (p.moved > 4) G.cam.drag(p.dx, p.dy, p.mouse ? 0.8 : 1.15); return; } if (p === sp && !stick.classList.contains('on') && p.moved > 7) show(p, driving());
      if (p === sp) { const dx = p.x - p.sx, dy = p.y - p.sy, l = Math.hypot(dx, dy), m = driving() ? 68 : R; if (l > m * 1.25) { const k = 1 - m * 1.25 / l; p.sx += dx * k; p.sy += dy * k; stick.style.transform = `translate(${p.sx}px,${p.sy}px)`; } const q = Math.min(1, m / Math.max(l, 1)); nub.style.transform = `translate(${dx * q}px,${dy * q}px)`; }
    },
    up(p) { if (pinch && (p === pinch.a || p === pinch.b)) { pinch = null; iso = null; } if (p === sp) { sp = null; stick.classList.remove('on'); } if (p === lp) lp = null; if (p === iso) iso = null; },
    tap(p) { if (p.moved >= 12) return; const s = p.label || G.interact.hit?.(p.x, p.y); if (s) { if (!G.interact.go(s) && G.interact.current) G.interact.run(); return; } tapWalk(p); }, wheel(d) { G.cam.zoom(d * 0.0012); },
    key(k, on) {
      if (!on || G.ui?.modal) return; if ((k === 'KeyE' || k === 'PadX') && !G.act.current) { if (driving()) G.drive?.leave(); else if (G.player.state === 'ride') G.ride?.leave(); else if (G.interact.current) G.interact.run(); else if (G.player.state === 'sit') G.player.stand(); }
      else if (k === 'KeyF' || k === 'PadY') { if (driving()) G.drive.leave(); else G.drive?.enterNearest(); } else if (k === 'KeyV' || k === 'PadRS') { if (G.player.state === 'ride') G.ride.view(); else G.cam.toggle(); } else if (k === 'KeyH') G.drive?.horn(); else if ((k === 'Space' || k === 'PadA') && !driving()) G.player.hop(); else if (k === 'Escape' && G.act.current) G.act.cancel();
    },
  });
  /** the tapped or pressed place steers in iso mode: walk towards the finger */
  c.update = dt => {
    I.poll(); const P = G.player, d = driving(), pad = I.pad; let x = 0, y = 0, run = true;
    if (I.down('KeyW', 'ArrowUp')) y -= 1; if (I.down('KeyS', 'ArrowDown')) y += 1; if (I.down('KeyA', 'ArrowLeft')) x -= 1; if (I.down('KeyD', 'ArrowRight')) x += 1;
    if (!d) {
      if (x || y) { run = !I.down('ShiftLeft', 'ShiftRight', 'AltLeft'); const l = Math.hypot(x, y); x /= l; y /= l; } else if (Math.hypot(pad.lx, pad.ly) > 0.02) { x = pad.lx; y = pad.ly; }
      else if (sp && stick.classList.contains('on')) { x = clamp((sp.x - sp.sx) / R, -1, 1); y = clamp((sp.y - sp.sy) / R, -1, 1); const l = Math.hypot(x, y); if (l < 0.12) x = y = 0; else if (l > 1) { x /= l; y /= l; } }
      const a = G.cam.moveYaw, s = Math.sin(a), k = Math.cos(a); c.x = k * x + s * y; c.z = -s * x + k * y; c.run = run;
      if (iso && !pinch && (iso.moved > 10 || performance.now() - iso.t0 > 95) && P.state === 'walk') { const h = c.pick(iso.x, iso.y); if (h) { const dx = h.x - P.pos.x, dz = h.z - P.pos.z, l = Math.hypot(dx, dz); if (l > 0.35) { const m = clamp(l / 3.2, 0.3, 1); c.x = dx / l * m; c.z = dz / l * m; c.run = true; iso.moved = 99; } } }
      if (P.state === 'sit' && Math.hypot(c.x, c.z) > 0.4 && !P.frozen && !P.seat?.lock) P.stand(); if (pad.rx || pad.ry) G.cam.drag(pad.rx * dt * 520, pad.ry * dt * 420);
    } else {
      c.x = c.z = 0; let st = 0, th = 0, hand = I.down('Space', 'PadA') || !!held.hand; const v = Math.abs(P.vehicle?.body.speed || 0);
      if (sp) { const dx = (sp.x - sp.sx) / 62, dy = (sp.y - sp.sy) / 62, ax = Math.abs(dx); st = Math.sign(dx) * Math.pow(clamp((ax - 0.07) / 0.93), 1.35); if (!c.two) { const up = -dy; th = up > -0.42 ? clamp(0.62 + up * 0.7 + ax * 0.12, 0.42, 1) : -clamp((-up - 0.42) / 0.5, 0.2, 1); if (P.vehicle?.body.speed < 0.6 && th < 0) th = Math.min(th, -0.55); c.flick = ax > 1.02 && v > 9 ? (c.flick || 0) + dt : 0; if (c.flick > 0.1) hand = true; } } else c.flick = 0;
      if (c.two) th = held.gas ? 1 : held.brk ? -1 : 0; if (y || x) { th = -y; const k = clamp(1.05 - v * 0.018, 0.55, 1); c.kSteer = damp(c.kSteer, x * k, x ? 9 : 14, dt); } else c.kSteer = damp(c.kSteer, 0, 14, dt); if (Math.abs(c.kSteer) > 0.02) st = c.kSteer; if (pad.on) { if (Math.abs(pad.lx) > 0.02) st = Math.sign(pad.lx) * Math.pow(Math.abs(pad.lx), 1.4); if (pad.rt > 0.03 || pad.lt > 0.03) th = pad.rt - pad.lt; if (pad.rx || pad.ry) G.cam.drag(pad.rx * dt * 520, pad.ry * dt * 420); }
      if (P.frozen) { st = 0; const sv = P.vehicle?.body.speed || 0; th = -Math.sign(sv) * 0.7 * Math.min(1, v); hand = false; } c.steer = st; c.throttle = th; c.hand = hand;
    }
    const t = I.touch, on = !G.act.current && !G.ui?.modal && !G.ride?.intro; side.hidden = !on; bHorn.hidden = !d; bExit.hidden = !d; bView.hidden = d || !t; bView.style.display = bView.hidden ? 'none' : ''; ped.classList.toggle('on', d && c.two && on && t); side.style.bottom = d && c.two ? '250px' : ''; const m = G.cam.mode; if (m !== c._m) { c._m = m; bView.innerHTML = icon(m === 'iso' ? 'third' : 'iso', 26); }
  };
  c.release = () => { sp = lp = iso = pinch = null; stick.classList.remove('on'); }; c.setTwo = v => { c.two = v; G.save.set('twoThumb', v); };
  return c;
}
