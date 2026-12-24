// Boot and loop. Every module is optional at start: what is missing or broken is replaced by a stand-in.
import * as THREE from 'three';
import { createBus, clamp, damp } from './play/util.js';
import { createStore } from './play/store.js';
import { createPerf, prewarm } from './play/perf.js';
import { createSpace } from './play/space.js';
import { createNav } from './play/nav.js';
import { createInput } from './play/input.js';
import { createCam } from './play/camera.js';
import { createInteract } from './play/interact.js';
import { createActivities } from './play/activities.js';
import { createPlayer } from './play/player.js';
import { createControls } from './play/controls.js';
import { createDrive } from './play/driving.js';
import { createStandin, standMap } from './play/standin.js';
const Q = new URLSearchParams(location.search), $ = id => document.getElementById(id), errors = [], TEST = Q.has('test');
const canvas = $('view'), hud = $('hud'), root = $('play'), veil = $('veil');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping;
const G = window.G = { THREE, scene: new THREE.Scene(), camera: new THREE.PerspectiveCamera(50, 1, 0.1, 1400), renderer, canvas, hud, playRoot: root, clock: { day: 1, min: 480, rate: 1 }, bus: createBus(), save: createStore(), quality: 2, paused: false, goal: null, car: null, errors, query: Q, frame: { ms: 16, n: 0, cpu: 0 } };
async function load(name, path, make, fallback) {
  if (!Q.getAll('off').includes(name)) try { const m = await import(path); const r = await make(m); if (r) return r; } catch (e) { if (!/Failed to fetch|Importing|error loading/i.test(e.message)) console.error('module ' + name + ':', e); else console.warn('no module', name); errors.push(name + ': ' + (e.stack || e.message)); }
  return fallback?.();
}
const guard = (name, o, fn) => { try { fn(); } catch (e) { const k = 'e_' + name; if ((o[k] = (o[k] || 0) + 1) < 4) { console.error(name, e); errors.push(name + ': ' + (e.stack || e.message)); } } };
async function boot() {
  await G.save.open(); if (Q.has('fresh')) G.save.clear();
  const say = (k, t) => { G.ui?.loading?.(k, t); };
  const stand = G.standin = createStandin(G); G.audio = await load('audio', './audio/index.js', m => m.createAudio(G), () => null) || { play() { }, loop() { }, theatre() { }, music() { }, unlock() { } };
  G.map = await load('map', './shared/map.js', m => { const o = m.default || m.map || m.MAP || m; if (!o.roomById && m.roomById) o.roomById = m.roomById; return o.groundY ? o : null; }, standMap); G.space = createSpace(G.map); G.nav = createNav(G.map, G.space); G.spot = id => G.map.SPOT ? G.map.SPOT(id) : G.map.spots.find(s => s.id === id); G.input = createInput(window);
  G.cam = { shots: [], focus: new THREE.Vector3() }; G.player = createPlayer(G); G.act = null; G.cam = createCam(G); G.cam.mode = G.save.get('cam', Q.get('cam') || 'third'); G.interact = createInteract(G, root); G.act = createActivities(G, root); G.controls = createControls(G, root); G.drive = createDrive(G);
  G.ui = await load('ui', './ui/index.js', m => m.createUI(G), () => null); say(0.2, 'Laying out the streets'); G.sim = await load('sim', './sim/host.js', m => m.createSim(G), () => stand.sim(G.map)); say(0.35, 'Waking everybody up'); fit();
  G.world = await load('world', './render/index.js', m => m.createWorld(G), () => stand.world(G.map)); fitKey = ''; /* the world has its own picture size, still tiny from warming up */ say(0.8, 'Putting the kettle on');
  const KL = G.keyLight = new THREE.PointLight(0xffe0b4, 0, 5, 1.4); KL.userData.want = 0; G.scene.add(KL);
  if (!G.world.makeVehicle) await load('vehicles', './render/vehicles.js', m => { G.world.makeVehicle = m.makeVehicle; return true; }); G.life = await load('life', './life/index.js', m => m.createLife(G), () => null); let av = null; try { av = G.life?.makePerson?.(G.life.playerLook?.() || G.save.get('look', undefined)); } catch (e) { console.error('avatar', e); } G.player.setAvatar(av || stand.avatar());
  await load('bridge', './play/bridge.js', m => { G.bridge = m.createBridge(G); return true; }); await load('games', './play/games/index.js', m => { m.registerGames(G); return true; }); await load('places', './play/places.js', m => { G.places = m.createPlaces(G); return true; });
  await load('furnish', './play/furnish.js', m => { G.furnish = m.createFurnish(G); return true; });
  await load('observe', './play/observe.js', async m => { const S = await import('./render/scenery.js').catch(() => null); G.observe = m.createObserve(G, S?.outer ? { land: S.outer } : {}); return true; });
  await load('leaves', './play/leaves.js', m => { G.leaves = m.createLeaves(G); return true; });
  try { await Promise.race([G.sim.ready, new Promise(r => setTimeout(r, 12000))]); } catch (e) { console.error(e); } start(); try { G.warm = prewarm(G); } catch (e) { console.warn('warm', e); } G.story = await load('story', './story/index.js', m => m.createStory(G), () => null); say(1, ''); resize(); G.ready = true;
  requestAnimationFrame(loop); setTimeout(() => veil.classList.add('off'), 120); G.bus.emit('ready', {});
  if (Q.has('act')) G.act.start(Q.get('act'), G.testArgs?.(Q.get('act')) || {});
}
/** tell the player once when the town cannot be kept, and offer an older town that turned up late */
G.bus.on('start', () => { const S = G.save, tell = () => G.ui?.toast?.('This page cannot store your town. It lasts for this visit.', { icon: 'warn' }); if (S.late) S.late.then(async r => { if (!r) return setTimeout(tell, 6000); if (!r.old) return; const c = await G.choose?.('Your town is here', 'An earlier game was found. Go back to it?', [{ id: 'old', label: 'Continue it', go: true }, { id: 'new', label: 'Keep this one' }]); if (c === 'old') location.reload(); else if (c === 'new') r.take(); }); else if (!S.durable) setTimeout(tell, 6000); S.onfail = tell; });
/** a new life starts on the pavement in front of the tower, looking at its door */
function arrival() { const d = G.map.B?.('apartment')?.doors?.[0]; if (!d) return null; const a = d.yaw ?? d.rot ?? 0, x = d.x - Math.sin(a) * 6.5 + Math.cos(a) * 1.5, z = d.z - Math.cos(a) * 6.5 - Math.sin(a) * 1.5; return { x, z, y: G.map.groundY(x, z), rot: a + Math.PI - 0.12 }; }
function start() {
  const spot = G.spot, sv = G.save.get('at', null), at = spot(Q.get('at')) || (Q.has('xz') ? (([x, z, y]) => ({ x: +x, z: +z, y: y ? +y : undefined }))(Q.get('xz').split(',')) : null) || G.sim.info?.resume || (sv && isFinite(sv.x) ? sv : null) || G.story?.startAt || arrival() || spot('start') || spot('lobby.desk') || spot('flat.sofa') || { x: 0, z: 0 }; G.player.teleport(at);
  if (Q.has('min')) { G.clock.min = +Q.get('min'); }
}
let W = 0, H = 0, dpr = 1, unfit = false, fitKey = '';
/** a new size wipes the canvas, so it is only taken on right before the next picture is drawn: nobody ever sees the empty one */
const resize = () => { unfit = true; };
function fit() { unfit = false; W = innerWidth; H = innerHeight; if (!W || !H) return; const max = [1.35, 1.6, 2][G.quality]; dpr = Math.min(devicePixelRatio || 1, max) * (G.perf?.res ?? 1); const key = [W, H, dpr].join(); if (key === fitKey) return; fitKey = key; G.camera.aspect = W / H; G.camera.updateProjectionMatrix(); if (G.world?.resize) G.world.resize(W, H, dpr); else { renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); } }
addEventListener('resize', resize); addEventListener('orientationchange', () => setTimeout(resize, 200));
G.perf = createPerf(G, resize); G.quality = Q.has('q') ? +Q.get('q') : TEST ? 2 : G.perf.tier; if (Q.has('q')) G.fixedQuality = true;
document.addEventListener('visibilitychange', () => { if (TEST) return; const h = document.hidden; try { G.sim?.cmd?.('rate', { v: h ? 0 : G.ui?.settings?.timeSpeed || 1 }); } catch { } if (h) G.save.flush(); });
G.setQuality = q => { G.quality = clamp(q | 0, 0, 2); G.world?.setQuality?.(G.quality); G.life?.setQuality?.(G.quality); G.bus.emit('quality', { q: G.quality }); resize(); };
/** a slow picture must not make a slow town: long frames are played in several steps, as many as the device can afford */
let stepMs = 2; function steps(t) { const n = Math.max(1, Math.min(Math.ceil(t / 0.05), 1 + Math.floor(250 / stepMs))), t0 = performance.now(); for (let i = 0; i < n; i++) G.step(Math.min(t / n, 0.1)); stepMs += ((performance.now() - t0) / n - stepMs) * 0.2; }
let last = 0, tSave = 0, lastMin = -1; function loop(now) { requestAnimationFrame(loop); const real = (now - last) / 1000 || 0.016, raw = Math.min(0.25, real); last = now; if (TEST && G.manual) return; steps(raw < 0.25 ? raw : Math.min(0.6, real)); G.draw(); G.perf.frame(raw, G.frame.cpu); }
/** one game frame; tests call this directly */
G.step = dt => {
  const t0 = performance.now(), P = G.player; if (G.paused) return; G.frame.n++;
  guard('controls', G, () => G.controls.update(dt)); guard('drive', G, () => G.drive.update(dt, G.controls)); guard('player', G, () => P.update(dt, G.controls)); guard('act', G, () => G.act.update(dt)); if (G.keyLight) G.keyLight.intensity = damp(G.keyLight.intensity, G.keyLight.userData.want, 7, dt); guard('places', G, () => G.places?.update?.(dt)); guard('furnish', G, () => G.furnish?.update(dt)); guard('sim', G, () => G.sim.update(dt)); guard('life', G, () => G.life?.update?.(dt)); guard('bridge', G, () => G.bridge?.update?.(dt)); guard('world', G, () => G.world.update?.(dt)); guard('leaves', G, () => { if (!G.leaves) return; if (P.state === 'walk' && P.speed > 1.2) G.leaves.gust(P.pos.x, P.pos.y, P.pos.z, P.vel.x, P.vel.z, 0.75, 0.7); G.leaves.update(dt, P.pos); }); guard('cam', G, () => G.cam.update(dt)); guard('interact', G, () => G.interact.update(dt)); guard('ui', G, () => G.ui?.update?.(dt)); guard('audio', G, () => G.audio?.update?.(dt)); guard('story', G, () => G.story?.update?.(dt));
  const m = Math.floor(G.clock.min); if (m !== lastMin) { lastMin = m; G.bus.emit('minute', { day: G.clock.day, min: m }); } if ((tSave += dt) > 4 && P.state === 'walk' && !P.frozen && !P.body.b.air) { tSave = 0; G.save.set('at', { x: P.pos.x, y: P.pos.y, z: P.pos.z, rot: P.yaw }); } G.frame.ms = G.perf.p50; G.frame.cpu = damp(G.frame.cpu, performance.now() - t0, 2, dt);
};
G.draw = () => { guard('render', G, () => { if (unfit) fit(); if (G.world.render) G.world.render(); else renderer.render(G.scene, G.camera); }); };
boot().catch(e => { console.error('boot', e); veil.insertAdjacentHTML('beforeend', '<small>Something went wrong while loading. Please reload.</small>'); });
