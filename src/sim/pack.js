// Saves in a small space. Lists of similar things (people, vehicles, homes, parcels) are stored column by column: every name once, common values once.
// Nothing is lost except digits behind the third, and nothing here knows what the columns mean.
const LISTS = ['people', 'veh', 'homes', 'parcels', 'biz', 'pets'], r3 = v => typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1000) / 1000 : v, round = (k, v) => r3(v);
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k) && o[k] !== undefined, flatObj = v => v && typeof v === 'object' && !Array.isArray(v);
/** column -> [mode, ...]: 0 all the same, 1 a few exceptions, 2 a plain list, 3 words from a list. Missing values stay missing. */
function column(list, k) {
  const n = list.length, vals = [], idx = []; for (let i = 0; i < n; i++) if (has(list[i], k)) { idx.push(i); vals.push(r3(list[i][k])); } if (!vals.length) return null; const txt = vals.map(v => JSON.stringify(v, round)), count = new Map(); for (const t of txt) count.set(t, (count.get(t) || 0) + 1); let best = txt[0], bc = 0; for (const [t, c] of count) if (c > bc) { bc = c; best = t; }
  const full = vals.length === n; if (full && bc === n) return [0, vals[0]]; if (full && bc > n * .55) { const i = [], v = []; let last = 0; txt.forEach((t, j) => { if (t !== best) { i.push(j - last); last = j; v.push(vals[j]); } }); return [1, JSON.parse(best), i, v]; }
  if (typeof vals[0] === 'string' && vals.every(v => typeof v === 'string') && count.size < vals.length * .7) { const w = [...count.keys()], at = new Map(w.map((t, i) => [t, i])), a = txt.map(t => at.get(t)); return full ? [3, w.map(t => JSON.parse(t)), a] : [4, w.map(t => JSON.parse(t)), a, steps(idx)]; } return full ? [2, vals] : [5, vals, steps(idx)];
}
const steps = a => a.map((v, i) => i ? v - a[i - 1] : v), walk = a => { let s = 0; return a.map(v => s += v); };
function table(list) { const keys = new Set(); for (const o of list) for (const k in o) keys.add(k); const c = {}, sub = {}; for (const k of keys) { const v = list.map(o => o[k]); if (v.every(flatObj) && k !== 'bag' && k !== 'pantry') sub[k] = table(v); else { const q = column(list, k); if (q) c[k] = q; } } return { n: list.length, c, ...(Object.keys(sub).length ? { s: sub } : {}) }; }
function untable(t) {
  const l = Array.from({ length: t.n }, () => ({})), copy = v => v && typeof v === 'object' ? structuredClone(v) : v; for (const k in t.c) { const q = t.c[k]; switch (q[0]) { case 0: for (const o of l) o[k] = copy(q[1]); break; case 1: { for (const o of l) o[k] = copy(q[1]); const i = walk(q[2]); i.forEach((j, n) => l[j][k] = q[3][n]); break; } case 2: q[1].forEach((v, i) => l[i][k] = v); break; case 3: q[2].forEach((v, i) => l[i][k] = q[1][v]); break; case 4: { const i = walk(q[3]); q[2].forEach((v, n) => l[i[n]][k] = q[1][v]); break; } case 5: { const i = walk(q[2]); q[1].forEach((v, n) => l[i[n]][k] = v); } } }
  for (const k in t.s || {}) untable(t.s[k]).forEach((v, i) => l[i][k] = v); return l;
}
/** numbers that repeat (free places, empty bays): value and length of each run */
const runs = a => { const o = []; for (const v of a) if (o.length && o[o.length - 2] === v) o[o.length - 1]++; else o.push(v, 1); return o; }, unruns = a => { const o = []; for (let i = 0; i < a.length; i += 2) for (let k = 0; k < a[i + 1]; k++) o.push(a[i]); return o; };
export function pack(S) { const o = { ...S }, t = {}; for (const k of LISTS) if (S[k]?.length) { t[k] = table(S[k]); delete o[k]; } const q = {}; for (const k in S.queues) if (S.queues[k].length) q[k] = S.queues[k]; o.queues = q; for (const k of ['spotBy', 'bayBy']) o[k] = runs(S[k]); return JSON.stringify({ packed: 1, t, o }, round); }
export function unpack(x) { const d = typeof x === 'string' ? JSON.parse(x) : x; if (!d.packed) return d; const S = d.o; for (const k in d.t) S[k] = untable(d.t[k]); for (const k of LISTS) S[k] ||= []; for (const k of ['spotBy', 'bayBy']) S[k] = unruns(S[k]); return S; }
