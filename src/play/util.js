// small maths, event bus, safe storage
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => b + (a - b) * Math.exp(-k * dt);
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
export const dampAngle = (a, b, k, dt) => a + wrap(b - a) * (1 - Math.exp(-k * dt));
export const yawOf = (dx, dz) => Math.atan2(-dx, -dz);
export const fwd = a => [-Math.sin(a), -Math.cos(a)];
/** critically tunable spring: s = {x, v}; w = frequency (rad/s), z = damping ratio */
export function spring(s, target, w, z, dt) {
  const n = Math.max(1, Math.ceil(dt * w / 0.4)), h = dt / n;
  for (let i = 0; i < n; i++) { s.v += (w * w * (target - s.x) - 2 * z * w * s.v) * h; s.x += s.v * h; }
  return s.x;
}
export function mulberry(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export function createBus() {
  const m = new Map();
  return {
    on(n, f) { if (!m.has(n)) m.set(n, new Set()); m.get(n).add(f); return () => m.get(n).delete(f); },
    once(n, f) { const off = this.on(n, d => { off(); f(d); }); return off; },
    emit(n, d) { for (const f of [...(m.get(n) || [])]) { try { f(d, n); } catch (e) { console.error('bus', n, e); } } for (const f of [...(m.get('*') || [])]) { try { f(d, n); } catch (e) { console.error('bus *', e); } } },
  };
}
export function createSave(key = 'newcity1') {
  let mem = {}; try { mem = JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch { }
  let town = null; try { town = JSON.parse(localStorage.getItem(key + ':sim') || 'null') || mem.sim || null; } catch { } delete mem.sim;   // the town is large: its own drawer, written only when it changes
  let t = 0; const flush = () => { t = 0; try { localStorage.setItem(key, JSON.stringify(mem)); } catch { } };
  try { addEventListener('pagehide', flush); } catch { }
  return {
    get: (k, d) => k === 'sim' ? (town ?? d) : k in mem ? structuredClone(mem[k]) : d,
    set(k, v) { if (k === 'sim') { town = v; try { localStorage.setItem(key + ':sim', JSON.stringify(v)); } catch { } return; } mem[k] = v; if (!t) t = setTimeout(flush, 400); }, flush,
    clear() { mem = {}; town = null; try { localStorage.removeItem(key + ':sim'); } catch { } flush(); }, get empty() { return !Object.keys(mem).length; },
  };
}
export const el = (tag, cls, html, parent) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; parent?.append(e); return e; };
