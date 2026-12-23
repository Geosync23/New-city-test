// Where the game keeps your town: an Android app's bridge, localStorage, the private database of a hosted page, or (last resort) this visit only.
// An app may add before the page loads: window.NewCityNative = { storeGet(key) -> string|null, storeSet(key, string), storeDel(key) }, plain values or promises.
// The rest of the game only sees get/set/flush; everything is read once by open() before anybody asks.
const N = () => globalThis.NewCityNative, use = async (name, ms) => { try { return globalThis.claude?.use ? await Promise.race([globalThis.claude.use(name), new Promise(r => setTimeout(r, ms, null))]) : null; } catch { return null; } };
const PART = 180000, sleep = ms => new Promise(r => setTimeout(r, ms));
/** text <-> short text: gzip as base64 where the browser can */
async function pack(t) { if (!globalThis.CompressionStream) return 't' + t; const b = new Uint8Array(await new Response(new Blob([t]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()); let s = ''; for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode(...b.subarray(i, i + 32768)); return 'z' + btoa(s); }
async function unpack(s) { if (s[0] === 't') return s.slice(1); const b = Uint8Array.from(atob(s.slice(1)), c => c.charCodeAt(0)); return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).text(); }
export { pack, unpack };

const backs = {
  async app() { const n = N(); if (!n?.storeGet || !n.storeSet) return null; return { name: 'app', get: async k => await n.storeGet(k) || null, set: async (k, v) => { await n.storeSet(k, v); }, del: async k => { await n.storeDel?.(k); } }; },
  async local() { let l; try { l = globalThis.localStorage; l.setItem('newcity.probe', '1'); l.removeItem('newcity.probe'); } catch { return null; } return { name: 'local', sync: true, get: async k => l.getItem(k), set: async (k, v) => l.setItem(k, v), del: async k => l.removeItem(k), now: (k, v) => l.setItem(k, v) }; },
  async page(ms) {
    if (!globalThis.claude?.use) return null; const [db, user] = await Promise.all([use('db', ms), use('user', ms)]); const id = db && user && await Promise.race([Promise.resolve(user.id()).catch(() => null), sleep(ms)]); if (!id) return null; const col = db.collection('data/users/' + id), doc = k => col.doc(k.replace(/[^\w-]/g, '_'));
    // documents are capped: large values are split, and the head is written last so that a torn save is never read
    const need = async p => { const s = await p; if (!s.exists && s.metadata?.fromCache) throw new Error('not answered yet'); return s.exists ? s.data() : null; };
    return { name: 'page', slow: true, async get(k) { const h = await need(doc(k).get()); if (!h) return null; const P = await Promise.all(Array.from({ length: h.n }, (_, i) => need(doc(`${k}-${h.v}-${i}`).get()))); if (P.some(p => !p)) return null; return unpack(P.map(p => p.d).join('')); },
      async set(k, v) { const z = await pack(v), n = Math.ceil(z.length / PART), h = (this.ver[k] = (this.ver[k] ?? Date.now() % 2) ^ 1); for (let i = 0; i < n; i++) await doc(`${k}-${h}-${i}`).set({ d: z.slice(i * PART, (i + 1) * PART) }); await doc(k).set({ v: h, n, at: Date.now() }); }, async del(k) { await doc(k).delete(); }, ver: {}, async seen(k) { const h = await need(doc(k).get()); if (h) this.ver[k] = h.v; return !!h; } };
  },
};
export function createStore(key = 'newcity1') {
  const KEYS = [key, key + ':sim'], mem = { [KEYS[0]]: {}, [KEYS[1]]: null }; let back = null, timer = 0, busy = null; const dirty = new Set(), last = {}; const S = {
    /** 'app' | 'local' | 'page' | 'visit' */
    kind: 'visit', get durable() { return S.kind !== 'visit'; }, late: null, onfail: null,
    async open(ms = 6000) {
      const read = async b => { const [a, s] = await Promise.all(KEYS.map(k => b.get(k))); if (b.seen) await Promise.all(KEYS.map(k => b.seen(k))); const m = a ? JSON.parse(a) : {}; let town = s ? JSON.parse(s) : null; if (m.sim) { town ||= m.sim; delete m.sim; } return [m, town]; };
      for (const f of [backs.app, backs.local]) { const b = await f().catch(() => null); if (!b) continue; try { [mem[KEYS[0]], mem[KEYS[1]]] = await read(b); } catch (e) { console.warn('save not readable', e); } back = b; S.kind = b.name; return S; }
      const slow = (async () => { const b = await backs.page(70000); if (!b) return null; for (let i = 0; ; i++) try { return { b, d: await read(b) }; } catch (e) { if (i > 4) throw e; await sleep(1500); } })().catch(e => { console.warn('page storage', e?.message || e); return null; });
      const r = await Promise.race([slow, sleep(ms)]); if (r) { back = r.b; [mem[KEYS[0]], mem[KEYS[1]]] = r.d; S.kind = 'page'; return S; }
      // the page's storage may answer after the game has started: never overwrite a town that was not looked at
      S.late = slow.then(q => { if (!q) return null; const old = q.d[0].story ? q.d : null, take = () => { back = q.b; S.kind = 'page'; KEYS.forEach(k => dirty.add(k)); plan(); }; if (!old) take(); return { old, take }; }); return S;
    },
    get: (k, d) => k === 'sim' ? mem[KEYS[1]] ?? d : k in mem[KEYS[0]] ? structuredClone(mem[KEYS[0]][k]) : d,
    set(k, v) { if (k === 'sim') { mem[KEYS[1]] = v; dirty.add(KEYS[1]); } else { mem[KEYS[0]][k] = v; dirty.add(KEYS[0]); } plan(); },
    flush() { clearTimeout(timer); timer = 0; if (back?.now) { for (const k of dirty) { try { back.now(k, JSON.stringify(mem[k])); dirty.delete(k); } catch (e) { fail(e); } } return Promise.resolve(); } return write(true); },
    clear() { mem[KEYS[0]] = {}; mem[KEYS[1]] = null; KEYS.forEach(k => dirty.add(k)); return S.flush(); }, get empty() { return !Object.keys(mem[KEYS[0]]).length; },
  };
  const fail = e => { console.warn('save failed', e?.message || e); if (S.kind !== 'visit') { S.kind = 'visit'; S.onfail?.(); } };
  /** small things soon, a hosted database at a gentle pace */
  const plan = () => { if (!timer) timer = setTimeout(() => { timer = 0; write(); }, back?.slow ? 12000 : 400); };
  async function write(all) {
    if (!back) return; if (busy) { await busy; if (!dirty.size) return; } return busy = (async () => { for (const k of [...dirty]) { if (!all && back.slow && performance.now() - (last[k] || -1e9) < 10000) { plan(); continue; } dirty.delete(k); const v = mem[k]; try { await back.set(k, JSON.stringify(v)); last[k] = performance.now(); if (S.kind === 'visit') S.kind = back.name; } catch (e) { dirty.add(k); fail(e); setTimeout(plan, 20000); } } })().finally(() => { busy = null; });
  }
  try { addEventListener('pagehide', () => S.flush()); } catch { } return S;
}
