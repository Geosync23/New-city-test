// Pointers, keys and gamepad as one stack of layers. The topmost layer that returns true keeps the event.
export function createInput(target = window) {
  const layers = [], keys = new Set(), ptr = new Map(), pad = { lx: 0, ly: 0, rx: 0, ry: 0, lt: 0, rt: 0, on: false }, was = {}, hover = { x: 0, y: 0, on: false };
  let touch = matchMedia?.('(pointer:coarse)').matches ?? false, last = 0;
  const send = (fn, ...a) => { for (let i = layers.length - 1; i >= 0; i--) { const f = layers[i][fn]; if (f && f.call(layers[i], ...a) === true) return true; } return false; };
  const ui = e => e.target?.closest?.('[data-ui],button,input,a,select,textarea');
  target.addEventListener('pointerdown', e => {
    last = performance.now(); touch = e.pointerType !== 'mouse'; if (ui(e)) return; e.preventDefault(); try { document.activeElement?.blur?.(); } catch { }
    const p = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0, sx: e.clientX, sy: e.clientY, t: 0, t0: e.timeStamp || performance.now(), button: e.button, mouse: e.pointerType === 'mouse', moved: 0, owner: null }; ptr.set(p.id, p);
    for (let i = layers.length - 1; i >= 0; i--) if (layers[i].down?.(p) === true) { p.owner = layers[i]; break; }
  }, { passive: false });
  addEventListener('pointermove', e => {
    const p = ptr.get(e.pointerId); if (!p) { hover.x = e.clientX; hover.y = e.clientY; hover.on = e.pointerType === 'mouse'; return; }
    p.dx = e.clientX - p.x; p.dy = e.clientY - p.y; p.x = e.clientX; p.y = e.clientY; p.moved = Math.max(p.moved, Math.hypot(p.x - p.sx, p.y - p.sy)); p.t = performance.now() - p.t0;
    if (p.owner) p.owner.move?.(p); else send('move', p);
  });
  const end = (e, cancel) => { const p = ptr.get(e.pointerId); if (!p) return; ptr.delete(p.id); p.t = (e.timeStamp || performance.now()) - p.t0; const tap = !cancel && p.moved < 12 && p.t < 320; if (p.owner) { p.owner.up?.(p, cancel); if (tap) p.owner.tap?.(p); } else { send('up', p, cancel); if (tap) send('tap', p); } };
  addEventListener('pointerup', e => end(e)); addEventListener('pointercancel', e => end(e, true));
  target.addEventListener('wheel', e => { if (ui(e)) return; e.preventDefault(); send('wheel', e.deltaY * (e.deltaMode ? 20 : 1)); }, { passive: false });
  addEventListener('contextmenu', e => { if (!ui(e)) e.preventDefault(); });
  // Buttons answer the finger itself. Browsers send no click when another finger was or is on the glass (thumb on the stick, other hand on the button)
  const press = new Map(); let sent = null; const btn = e => e.target?.closest?.('button');
  addEventListener('pointerdown', e => { const b = e.pointerType !== 'mouse' && btn(e); if (b) press.set(e.pointerId, { b, x: e.clientX, y: e.clientY }); }, true); addEventListener('pointercancel', e => press.delete(e.pointerId), true);
  addEventListener('pointerup', e => { const q = press.get(e.pointerId); if (!q) return; press.delete(e.pointerId); if (!q.b.isConnected || q.b.disabled || Math.hypot(e.clientX - q.x, e.clientY - q.y) > 24) return; sent = { t: performance.now(), x: e.clientX, y: e.clientY }; q.b.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, clientX: e.clientX, clientY: e.clientY, detail: 1 })); });
  addEventListener('click', e => { if (e.isTrusted && sent && performance.now() - sent.t < 700 && Math.hypot(e.clientX - sent.x, e.clientY - sent.y) < 30) { sent = null; e.stopImmediatePropagation(); e.preventDefault(); } }, true);
  const typing = e => /INPUT|TEXTAREA|SELECT/.test(e.target?.tagName || '');
  addEventListener('keydown', e => { if (typing(e)) return; if (/^(Arrow|Space|Tab)/.test(e.code) && !ui(e)) e.preventDefault(); if (e.repeat) return; last = performance.now(); keys.add(e.code); send('key', e.code, true); });
  addEventListener('keyup', e => { keys.delete(e.code); send('key', e.code, false); });
  const clear = () => { keys.clear(); for (const p of [...ptr.values()]) end({ pointerId: p.id }, true); }; addEventListener('blur', clear); document.addEventListener('visibilitychange', () => document.hidden && clear());
  const dz = v => Math.abs(v) < 0.16 ? 0 : (v - Math.sign(v) * 0.16) / 0.84;
  return {
    push(layer) { layers.push(layer); return () => { const i = layers.indexOf(layer); if (i >= 0) layers.splice(i, 1); for (const p of ptr.values()) if (p.owner === layer) { p.owner = null; layer.up?.(p, true); } }; },
    keys, pointers: ptr, hover, pad, get touch() { return touch; }, get lastUse() { return last; }, down: (...c) => c.some(k => keys.has(k)), clear,
    poll() {
      let g = null; try { g = [...(navigator.getGamepads?.() || [])].find(p => p && p.connected); } catch { } pad.on = !!g; if (!g) { pad.lx = pad.ly = pad.rx = pad.ry = pad.lt = pad.rt = 0; return; }
      pad.lx = dz(g.axes[0] || 0); pad.ly = dz(g.axes[1] || 0); pad.rx = dz(g.axes[2] || 0); pad.ry = dz(g.axes[3] || 0); pad.lt = g.buttons[6]?.value || 0; pad.rt = g.buttons[7]?.value || 0;
      const B = { 0: 'PadA', 1: 'PadB', 2: 'PadX', 3: 'PadY', 4: 'PadL', 5: 'PadR', 9: 'PadStart', 11: 'PadRS' }; for (const i in B) { const d = !!g.buttons[i]?.pressed; if (d !== !!was[i]) { was[i] = d; if (d) keys.add(B[i]); else keys.delete(B[i]); send('key', B[i], d); } }
    },
  };
}
