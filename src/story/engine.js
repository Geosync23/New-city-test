// Runs the steps: one goal at a time, any order of events, never stuck. No DOM, no three.js.
import { createDays } from './days.js';
import { STEPS, byId, SIDES, TALKS, REPLIES, HINTS, finale, lantern } from './script.js';
/** host: {say,pick,toast,banner,msg,hint,sfx,wait,direct,release,give,gift,has,earn,ticket,collect,waiting,uniform,summary,credits,shot,music,hour(),day(),place(),goal(o),save(s),stepDone(id),inBuilding(id)} */
export function createEngine(H, saved) {
  const S = { v: 2, step: STEPS[0].id, f: {}, sides: {}, done: {}, began: {}, ended: {}, day: 1, dayStart: H.simDay?.() ?? 1, ...(saved || {}) }; let roofT = 0, running = false, hint = null, hintT = 0, job = null, talking = false, dead = false, lastSig = '', waitingFor = null;
  for (const q of STEPS) for (const k in q.talk || {}) if (S.f['told.' + q.id] && !S.f['met.' + k]) delete S.f['told.' + q.id];   // closed in the middle of a conversation: have it again
  const save = () => H.save({ ...S }), x = {
    f: S.f, get day() { return S.step === 'free' ? Math.max(4, H.simDay()) : S.day; }, get hour() { return H.hour(); }, /** a new morning came although this story day is not finished */ get missed() { return H.simDay() > S.dayStart && H.hour() > 5; }, set(k, v) { S.f[k] = v; save(); }, inPlace: p => H.inBuilding(p), side(id) { if (!S.sides[id]) { S.sides[id] = 1; save(); } },
    say: (k, t, m) => H.say(k, t, m), async pick(k, t, c, m) { const r = await H.say(k, t, m, Object.entries(c).map(([id, label]) => ({ id, label }))); return r ?? Object.keys(c)[0]; }, hint(id) { const h = HINTS[id]; if (h && !S.f['hint.' + id]) { hint = id; hintT = 0; } },
  }; Object.assign(x, Object.fromEntries(['toast', 'banner', 'msg', 'sfx', 'wait', 'direct', 'release', 'give', 'gift', 'has', 'earn', 'ticket', 'collect', 'waiting', 'uniform', 'summary', 'credits', 'shot', 'music', 'canPlace', 'canCook', 'emote', 'there', 'arrival', 'emote2', 'point', 'reveal', 'canAct', 'act', 'fun', 'eat', 'carryCat', 'until', 'waitsAt', 'places', 'inCart', 'dinner', 'driving', 'onShift', 'callLift'].map(k => [k, (...a) => H[k]?.(...a)])));
  const days = createDays(S, x, H, () => save()), step = () => byId[S.step], tryRun = async (what, fn) => { try { await fn(); } catch (e) { console.error('story', what, e); } }, sb = s => typeof s.sub === 'function' ? s.sub(x) : s.sub, txt = s => typeof s.text === 'function' ? s.text(x) : s.text, hr = () => { const h = x.hour; return h < 5 ? h + 24 : h; }, early = s => s.from != null && hr() < s.from, late = s => s.until != null && hr() >= s.until && !s.busy?.(x);
  function advance(i) {
    // jump over everything already done, or no longer possible; days wait for morning
    for (; i < STEPS.length; i++) { const s = STEPS[i]; if (s.day > x.day && s.id !== 'free') { break; } if (s.done(x)) { S.done[s.id] = 1; continue; } if (s.skip?.(x)) { S.done[s.id] = 2; continue; } break; }
    S.step = STEPS[Math.min(i, STEPS.length - 1)].id; save();
  }
  async function begin() { const s = step(); if (S.began[s.id]) return; S.began[s.id] = 1; save(); if (s.start) await tryRun(s.id + '.start', () => s.start(x)); }
  function goal() {
    if (job) { H.goal({ ...job, step: 'job' }); return; } const s = step(), dg = s.id === 'free' && days.goal(); if (dg) { H.goal(dg); return; } const e = early(s), p = s.progress?.(x), wait = s.day > x.day || late(s); if (s.id === 'show' && S.f.seated === x.day && !wait && ['show', 'interval'].includes(H.phase?.())) { H.goal({ step: s.id, text: H.phase() === 'interval' ? 'Interval. The bar is open' : 'Enjoy the show', sub: 'Tap here to skip to the applause', target: null, until: 22.15, icon: 'mask' }); return; } const sub = sb(s);
    H.goal(wait ? { step: s.id, text: s.lateText || 'Call it a night', sub: 'Bed is on the eleventh floor', target: { spot: 'flat.bed', via: 1 }, icon: 'bed' } : e ? { step: s.id, text: s.waitText, sub: 'Look around, eat something, take a ride', target: null, until: s.from, icon: 'clock' } : { step: s.id, text: txt(s), sub, target: s.target(x), icon: s.icon, progress: p });
  }
  const api = {
    S, x, get step() { return step(); }, get talking() { return talking; }, get running() { return running; },
    async start() { goal(); const s = step(); if (s.again && S.began[s.id]) { S.began[s.id] = 0; } await begin(); goal(); },
    async tick(dt) {
      if (dead) return; if (hint) { const h = HINTS[hint]; hintT += dt; if (h[2](x) || hintT > 26) { S.f['hint.' + hint] = 1; hint = null; H.hint(null); save(); } else H.hint(hintT > 0.8 ? h : null); }
      if (S.f.inRoof && !S.f.lantern && !S.f.finale && step().id === 'roof' && !running && !talking && (H.guests?.() ?? 9) < 4 && x.there('concierge')) { running = true; S.f.lantern = 1; await tryRun('lantern', () => lantern(x)); running = false; roofT = 0; }
      if (S.f.inRoof && !S.f.finale && step().id === 'roof' && !running && !talking && ((roofT += dt) > 85 || (H.guests?.() ?? 9) >= (roofT > 30 ? 3 : 4))) { running = true; await tryRun('finale', () => finale(x)); running = false; }
      const s = step(); if (running || talking) { goal(); return; } if (s.arrive && s.day <= x.day && (s.from == null || hr() >= s.from - (s.lead || 0)) && !late(s) && S.began['a.' + s.id] !== H.simDay()) { S.began['a.' + s.id] = H.simDay(); save(); tryRun(s.id + '.arrive', () => s.arrive(x)); } if (s.mid && !late(s) && hr() >= s.midAt && S.began['m.' + s.id] !== H.simDay()) { S.began['m.' + s.id] = H.simDay(); save(); tryRun(s.id + '.mid', () => s.mid(x)); } if (s.bed && (S.f.wokeAtBed || (H.simDay() > S.dayStart && x.hour > 5 && x.hour < 14))) { S.f.wokeAtBed = 0; S.day = s.day + 1; S.dayStart = H.simDay(); } const ok = s.day <= x.day && s.done(x), sk = !ok && s.day <= x.day && s.skip?.(x);
      if (ok || sk) { running = true; S.done[s.id] = ok ? 1 : 2; if (ok) H.stepDone(s.id); if (s.end && !S.ended[s.id]) { S.ended[s.id] = 1; if (ok || ['shift', 'show'].includes(s.id)) await tryRun(s.id + '.end', () => s.end(x)); } advance(s.i + 1); goal(); running = false; begin().then(goal); }
      else if (!S.began[s.id] && s.day <= x.day) begin().then(goal); if (s.id === 'free' && !job) days.tick(); goal();
    },
    /** a person is addressed. true = the story handled it */
    async talk(key) {
      if (talking) return true; talking = true; try { const s = step(); if (key && s.day <= x.day) { for (const q of STEPS) { if (q.day > x.day || !q.talk?.[key] || S.f['told.' + q.id]) continue; if (q.i > s.i + (q.day === x.day && /coffee|work|june|hello|knock|sign/.test(q.id) ? 7 : 0)) continue; if (q.i < s.i && !/coffee|knock|hello/.test(q.id)) continue; if (q.id === 'unpack' && !H.waiting()) continue; if (q.id === 'sunset' && (!H.near?.('lookout.bench') || early(q) || late(q))) continue; if (q.id === 'june' && !H.inBuilding('theatre')) continue; await tryRun('talk ' + q.id, () => q.talk[key](x)); S.f['told.' + q.id] = 1; S.f['met.' + key] = 1; save(); return true; } }
        if (key && s.id === 'free' && await days.talk(key)) { save(); return true; }
        const r = TALKS[key] ? await TALKS[key](x) : false; if (r) S.f['met.' + key] ??= 1; save(); return r; } catch (e) { console.error('story talk', key, e); return true; } finally { talking = false; }
    },
    event(type, d = {}) {
      const f = S.f, n = (k, v = 1) => { f[k] = (f[k] || 0) + v; };
      switch (type) {
        case 'room': { const p = String(d.place || d.id || ''); if (p.startsWith('flat')) f.inFlat = 1; f.inRoof = p === 'roof' ? 1 : 0; if (p) f['been.' + p.split('.')[0]] = 1; break; }
        case 'view': f.view = 1; if (/look/.test(d.id || '')) f.lookout = 1; break; case 'basket': f.basket = (d.total ?? (f.basket || 0) + 1); break; case 'rideEnd': f.offTrain = 1; break; case 'mode': f.mode = 1; break; case 'moved': f.moved = (f.moved || 0) + d.d; if (f.moved > 2) f.offTrain = 1; return; case 'phone': if (d.open) f.phone = 1; break; case 'lift': f.liftRide = 1; break;
        case 'buy': if (d.shop === 'grocery') { const l = (d.items || []).map(i => i.item || i.id || i); f.food = (f.food || 0) + l.filter(i => !['soap', 'towels', 'catfood'].includes(i)).length + (d.n > l.length ? 1 : 0); f.basket = 0; if (l.includes('catfood')) f.hasCatfood = 1; } if (d.shop === 'furniture') f.ordered = 1; n('bought'); break;
        case 'order': f.ordered = 1; break; case 'eat': f.ate = 1; if (!d.snack && d.place !== 'cafe') f.cooked = 1; n('meals'); break; case 'wake': if (step().bed) f.wokeAtBed = 1; break;
        case 'shift': if (d.state === 'start') f.shift = 1; if (d.state === 'done') { f.shiftDone = 1; f.shiftDay = x.day; f.stars = d.stars; f.parcels = (f.parcels || 0) + (d.n || 0); f.tips = (f.tips || 0) + (d.tips || 0); } break; case 'deliver': n('delivered'); break;
        case 'wear': n('outfits'); if (x.day >= 3 && d.id !== 'uniform') f.wore3 = 1; break; case 'placed': f.placed = 1; break; case 'collect': if (d.ok !== false && x.day >= 3) f.unpacked = 1; break; case 'enterCar': f.drove = 1; break; case 'ride': f['ride.' + d.kind] = 1; n('rides'); break;
        case 'activity': if (d.result?.ok) { n('plays'); if (d.id === 'cook') f.cooked = 1; if (['gym', 'kite', 'stones', 'dance', 'chess'].includes(d.id) && x.day >= 3) f.fun3 = 1; if (d.id === 'fly') { f.flew = 1; f.flyScore = d.result.score ?? 0.8; if (H.phase?.() === 'show' && step().id === 'show') { f.role = 'rope'; f.showSeen = 1; } } } break;
        case 'interact': if (f.tour && d.id === 'flat.fridge') f.tour.fridge = 1; else return; break; case 'shower': if (f.tour) f.tour.shower = 1; break;
        case 'sit': if (f.tour) f.tour.sofa = 1; if (/^theatre/.test(d.id || '') && ['seating', 'show'].includes(H.phase?.())) f.seated = x.day; break; case 'showEnd': case 'applause': if (step().id === 'show' && (f.seated === x.day || H.inBuilding('theatre'))) f.showSeen = 1; break; case 'photo': f.photos = (f.photos || 0) + 1; if (f.picPlace && H.nearPoi?.(f.picPlace, 45)) f.picDone = x.day; if (H.near?.('lookout.bench', 30)) f.photoLookout = 1; break;
        case 'talk': n('chats'); break; case 'reply': if (/^day\./.test(d.id || '')) { days.reply(d.id); break; } REPLIES[d.id]?.(x); if (/^job/.test(d.id || '')) f.job = 1; break; default: return;
      } save();
    },
    jobGoal(g) { job = g; goal(); }, remind() { return sb(step()); }, refresh: goal,
    tasks() { const s = step(), l = STEPS.filter(q => q.day === Math.min(x.day, 3) && q.id !== 'free' && S.done[q.id] !== 2 && (q.i <= s.i || S.done[q.id])).map(q => ({ text: txt(q), sub: sb(q), done: S.done[q.id] === 1, now: q.id === s.id })); for (const k in S.sides) if (SIDES[k]) l.push({ text: SIDES[k].text, sub: SIDES[k].sub, done: !!SIDES[k].done(x) }); return [...days.tasks(), ...l]; }, days,
    shopList() { const l = []; if (!S.f.cooked) for (const item of H.dinner()) if (!H.has(item) && !H.inCart?.(item)) l.push({ item, n: 1 }); if (S.f.catfood && !S.f.gravyFed && !S.f.hasCatfood && !H.inCart?.('catfood')) l.push({ item: 'catfood', n: 1 }); return l; }, stop() { dead = true; }, state: () => ({ ...S }),
  };
  return api;
}
