// Path finding for tap-to-walk: a local grid search through real collision for short hops, the city's walking graph for long ones.
class Heap { constructor() { this.a = []; } push(k, v) { const a = this.a; a.push([k, v]); let i = a.length - 1; while (i) { const p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } } pop() { const a = this.a, r = a[0], l = a.pop(); if (a.length) { a[0] = l; let i = 0; for (; ;) { let m = i, c = 2 * i + 1; if (c < a.length && a[c][0] < a[m][0]) m = c; if (++c < a.length && a[c][0] < a[m][0]) m = c; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return r; } get size() { return this.a.length; } }
export function createNav(map, space) {
  const nav = map.nav || { nodes: [], edges: [] }, N = nav.nodes, adj = map.findPath ? [] : N.map(() => []);
  if (!map.findPath) for (const [a, b, kind] of nav.edges) { if (!N[a] || !N[b]) continue; const d = Math.hypot(N[a][0] - N[b][0], (N[a][1] - N[b][1]) * 1.5, N[a][2] - N[b][2]) * (kind === 'cross' ? 1.1 : 1); adj[a].push([b, d, kind]); adj[b].push([a, d, kind]); }
  const buckets = new Map(), bk = (x, z) => Math.floor(x / 20) * 1000 + Math.floor(z / 20);
  N.forEach((n, i) => { const k = bk(n[0], n[2]); if (!buckets.has(k)) buckets.set(k, []); buckets.get(k).push(i); });
  function closest(p, n = 6) {
    const c = []; for (let r = 1; r <= 4 && c.length < n; r++) { c.length = 0; for (let i = -r; i <= r; i++) for (let j = -r; j <= r; j++) for (const k of buckets.get(bk(p.x + i * 20, p.z + j * 20)) || []) { const q = N[k]; c.push([k, Math.hypot(q[0] - p.x, q[2] - p.z) + Math.abs(q[1] - p.y) * 4]); } }
    return c.sort((a, b) => a[1] - b[1]).slice(0, n);
  }
  /** can a body stroll straight from a to b? */
  const probe = { y: 0 };
  function clear(a, b, r = 0.3) {
    probe.y = a.y; const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.ceil(d / 0.3));
    for (let i = 1; i <= n; i++) { const x = a.x + (b.x - a.x) * i / n, z = a.z + (b.z - a.z) * i / n; const p = space.push(x, z, r, probe.y, probe.y + 1.6, 0.45); if (p[4] && Math.hypot(p[0] - x, p[1] - z) > 0.04) return false; const g = space.under(x, z, probe.y); if (g.y > probe.y + 0.45 || g.y < probe.y - 0.6) return false; probe.y = g.y; }
    return Math.abs(probe.y - b.y) < 0.6;
  }
  /** A* on a grid laid over real collision; finds a way around counters, cars, corners and up stairs */
  function local(a, b, size = 0.5, cap = 5200) {
    const open = new Heap(), seen = new Map(), k = (i, j, y) => (i + 1500) * 3000 + (j + 1500) + Math.round((y + 200) / 1.5) * 9e6; let best = null, bh = 1e9, n = 0;
    const H = (x, z, y) => Math.hypot(b.x - x, b.z - z) + Math.abs(b.y - y) * 0.8; const s = { i: 0, j: 0, x: a.x, y: a.y, z: a.z, g: 0, p: null }; open.push(H(a.x, a.z, a.y), s); seen.set(k(0, 0, a.y), 0);
    while (open.size && n++ < cap) {
      const c = open.pop()[1], h = H(c.x, c.z, c.y); if (h < bh) { bh = h; best = c; } if (h < size * 1.1) break;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue; const i = c.i + di, j = c.j + dj, x = a.x + i * size, z = a.z + j * size; const g = space.under(x, z, c.y); if (g.y > c.y + 0.45 || g.y < c.y - 0.9) continue; const y = g.y;
        const cost = c.g + Math.hypot(di, dj) * size * (g.floor || !map.isRoad?.(x, z) ? 1 : 1.5), q = k(i, j, y); if (seen.has(q) && seen.get(q) <= cost) continue; const p = space.push(x, z, 0.3, y, y + 1.6, 0.45); if (p[4] && Math.hypot(p[0] - x, p[1] - z) > 0.08) continue;
        const mx = (x + c.x) / 2, mz = (z + c.z) / 2, m = space.push(mx, mz, 0.24, y, y + 1.6, 0.45); if (m[4] && Math.hypot(m[0] - mx, m[1] - mz) > 0.1) continue;
        seen.set(q, cost); open.push(cost + H(x, z, y), { i, j, x, y, z, g: cost, p: c });
      }
    }
    const out = []; for (let c = best; c; c = c.p) out.push({ x: c.x, y: c.y, z: c.z }); out.reverse(); if (bh < size * 1.5) out.push({ ...b }); out.reached = bh < 1.2; return out;
  }
  function pull(path) { if (path.length < 3) return path; const out = [path[0]]; let i = 0; while (i < path.length - 1) { let j = Math.min(path.length - 1, i + 24); while (j > i + 1 && !clear(path[i], path[j])) j--; out.push(path[j]); i = j; } out.reached = path.reached; return out; }
  function graph(a, b) {
    if (map.findPath) { const r = map.findPath(a, b); return r?.length ? r : null; }
    const S = closest(a), E = closest(b); if (!S.length || !E.length) return null; const goal = new Map(E), dist = new Map(), prev = new Map(), open = new Heap(); const h = i => Math.hypot(N[i][0] - b.x, N[i][2] - b.z);
    for (const [k, d] of S) { const w = d * 1.3; dist.set(k, w); open.push(w + h(k), k); } let end = -1, bd = 1e9;
    while (open.size) { const [f, i] = open.pop(); if (f >= bd) break; const di = dist.get(i); if (goal.has(i) && di + goal.get(i) * 1.3 < bd) { bd = di + goal.get(i) * 1.3; end = i; } for (const [j, w] of adj[i]) { const nd = di + w; if (nd < (dist.get(j) ?? 1e9)) { dist.set(j, nd); prev.set(j, i); open.push(nd + h(j), j); } } }
    if (end < 0) return null; const out = []; for (let i = end; i != null; i = prev.get(i)) out.push({ x: N[i][0], y: N[i][1], z: N[i][2], node: i }); return out.reverse();
  }
  /** shorten a node path without skipping lifts, crossings of doors stay natural because clear() tests real walls */
  function smoothPath(g) { const out = [g[0]]; let i = 0; while (i < g.length - 1) { let j = i + 1; if (!g[j].lift) for (let k = Math.min(g.length - 1, i + 9); k > j; k--) { let ok = true; for (let q = i + 1; q <= k; q++) if (g[q].lift || g[q].kind === 'cross') { ok = false; break; } if (ok && Math.hypot(g[k].x - g[i].x, g[k].z - g[i].z) < 30 && clear(g[i], g[k])) { j = k; break; } } out.push(g[j]); i = j; } return out; }
  /** list of points from a to b (a excluded) */
  function path(a, b) {
    a = { x: a.x, y: a.y, z: a.z }; const d = Math.hypot(a.x - b.x, a.z - b.z); if (d < 40 && clear(a, b)) return Object.assign([{ ...b }], { reached: true });
    if (d < 7 && Math.abs(a.y - b.y) < 1.6) { const l = pull(local(a, b, 0.5, 420)); if (l.reached) return Object.assign(l.slice(1), { reached: true }); }
    let g = graph(a, b); if (g) { g = smoothPath(g);
      while (g.length > 1 && !g[1].lift && Math.hypot(g[1].x - a.x, g[1].z - a.z) < 45 && clear(a, g[1])) g.shift(); while (g.length > 1 && !g[g.length - 1].lift && clear(g[g.length - 2], b)) g.pop();
      const head = clear(a, g[0]) ? [] : pull(local(a, g[0], 0.5, 260)).slice(1), e = g[g.length - 1], tail = clear(e, b) ? [{ ...b }] : pull(local(e, b, 0.5, 260)).slice(1); return Object.assign([...head, ...g, ...tail], { reached: true });
    }
    const l = pull(local(a, b, d > 40 ? 1 : 0.5, 9000)); return Object.assign(l.slice(1), { reached: l.reached });
  }
  return { path, clear, local, graph, closest };
}
