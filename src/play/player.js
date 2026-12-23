// The player: owns the walking body, the avatar, carried things, the trolley, seats and tap-to-walk.
import { clamp, damp, dampAngle, el, wrap } from './util.js';
import { createBody, createWalker } from './body.js';
const SURF = { checker: 'tile', boards: 'wood', rubber: 'carpet', court: 'stone', road: 'stone', wood: 'wood', parquet: 'wood', carpet: 'carpet', tile: 'tile', marble: 'tile', stone: 'stone', grass: 'grass', park: 'grass', path: 'stone', stairs: 'stone', concrete: 'stone', metal: 'metal' };
export function createPlayer(G) {
  const { THREE } = G, V = THREE.Vector3, pos = new V(), vel = new V(), body = createBody(G.space, pos), walker = createWalker(), wish = { x: 0, z: 0, run: false };
  let seat = null, frozen = 0, held = null, heldStyle = null, mark = null, markT = 9, lookAt = null, stepSide = 0, anim = null;
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.30, 0.42, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, opacity: 0 })); ring.renderOrder = 5; ring.visible = false; G.scene.add(ring);
  const p = {
    pos, vel, body, walker, yaw: 0, speed: 0, state: 'walk', room: null, carry: null, cart: null, vehicle: null, visY: 0, money: 0, needs: {}, bag: [], avatar: null, rideView: null, invisible: false,
    get frozen() { return frozen > 0 || !!G.ui?.modal; }, freeze(on) { frozen = Math.max(0, frozen + (on ? 1 : -1)); if (on) { walker.stop(); body.vx = body.vz = 0; } },
    teleport(o) { walker.stop(); if (p.state === 'sit') p.stand(true); if (p.state === 'drive') G.drive?.leave(true); body.set(o.x, o.y ?? G.space.groundY(o.x, o.z), o.z, o.rot ?? o.yaw); p.yaw = body.yaw; p.state = 'walk'; room(); G.cam.yaw = p.yaw; G.cam.snap(); },
    face(x, z) { if (x?.pos) { z = x.pos.z; x = x.pos.x; } p.want = Math.atan2(-(x - pos.x), -(z - pos.z)); }, look(o) { lookAt = o; },
    walkTo(t, o = {}) {
      if (p.state === 'sit') p.stand(); if (p.state !== 'walk') { o.then?.(false); return false; } const path = G.nav.path(pos, t); if (!path.length) { o.then?.(false); return false; }
      const e = path[path.length - 1]; walker.go(path, { run: o.run ?? Math.hypot(t.x - pos.x, t.z - pos.z) > 7, then: ok => { if (ok && o.yaw != null) p.want = o.yaw; o.then?.(ok); } }); if (o.mark !== false) { ring.position.set(e.x, e.y + 0.05, e.z); markT = 0; } return true;
    },
    go: (t, o = {}) => new Promise(r => p.walkTo(t, { mark: false, ...o, then: r })),
    sit(s) { walker.stop(); seat = s; p.state = 'sit'; body.set(s.x, s.y, s.z, s.rot ?? s.yaw ?? p.yaw); pos.set(s.x, s.y, s.z); p.yaw = s.rot ?? s.yaw ?? p.yaw; }, stand() { if (p.state !== 'sit') return; const s = seat; seat = null; p.state = 'walk'; const a = p.yaw; for (const [f, r] of [[0.65, 0], [0.6, 0.6], [0.6, -0.6], [0, 0.8], [0, -0.8], [-0.7, 0]]) { const x = s.x - Math.sin(a) * f + Math.cos(a) * r, z = s.z - Math.cos(a) * f - Math.sin(a) * r, q = G.space.push(x, z, 0.29, s.y, s.y + 1.6, 0.45); if (!q[4]) { body.set(x, s.y, z, a); return; } } body.set(s.x, s.y, s.z, a); },
    get seat() { return seat; }, hold(o, style = 'box') { if (held) held.removeFromParent(); held = o; heldStyle = o ? style : null; if (o) { const h = p.avatar?.hand || p.avatar?.root; if (h) { h.add(o); if (!p.avatar?.hand) o.position.set(0, 1.05, -0.42); } } }, get held() { return held; },
    /** play an animation in place: act('chop', {T}) ; act(null) stops */
    act(name, o = {}) { anim = name; p.actPose = o; if (name) p.avatar?.play?.(name, o); else p.avatar?.stop?.(); }, emote(n) { p.avatar?.play?.(n, { once: true }); G.bus.emit('emote', { name: n }); },
    hop() { if (p.state === 'sit') { p.stand(); return; } if (p.state === 'walk' && !p.frozen && !p.cart && !p.carry && body.hop()) G.audio?.play?.('whoosh', { vol: 0.25 }); }, setAvatar(a) { p.avatar?.root.removeFromParent(); p.avatar = a; G.scene.add(a.root); if (a.onStep !== undefined || true) a.onStep = step; if (held) p.hold(held, heldStyle); }, update, get wish() { return wish; },
  };
  function step() { const b = body.b, r = b.room; let s = 'stone'; if (r) s = SURF[G.map.roomById?.(r)?.floorMat] || 'wood'; else s = SURF[G.map.surfaceAt?.(b.x, b.z)] || 'stone'; G.audio?.play?.('step.' + s, { vol: 0.12 + p.speed * 0.045, rate: 0.93 + Math.random() * 0.14, pos }); }
  function room() { if (p.room !== body.b.room) { const from = p.room; p.room = body.b.room; G.bus.emit('room', { id: p.room, from }); } }
  function update(dt, ctl) {
    const b = body.b; markT += dt; const busy = p.frozen; wish.x = wish.z = 0; wish.run = false;
    if (p.state === 'walk') {
      const m = busy ? 0 : Math.hypot(ctl.x, ctl.z);
      if (m > 0.05) { walker.stop(); wish.x = ctl.x; wish.z = ctl.z; wish.run = ctl.run; p.want = null; } else if (walker.on && !(G.ui?.modal)) walker.step(b, dt, wish);
      const load = p.cart ? 0.72 : p.carry ? 0.78 : 1; body.careful = walker.on; body.maxSpeed = load * (p.slow || 1); if (p.cart) p.cart.drive?.(dt, wish);
      const y0 = b.y; body.step(dt, wish.x, wish.z, wish.run && !(p.carry?.heavy)); if (p.want != null && Math.hypot(wish.x, wish.z) < 0.05) { body.yaw = dampAngle(body.yaw, p.want, 11, dt); if (Math.abs(wrap(p.want - body.yaw)) < 0.03) p.want = null; }
      if (body.landed > 2) { G.audio?.play?.('step.stone', { vol: 0.3, rate: 0.8 }); } vel.set(body.vx, (b.y - y0) / Math.max(dt, 1e-3), body.vz); p.yaw = body.yaw; p.speed = body.speed; p.visY = body.vis.x; room();
    } else { vel.set(0, 0, 0); p.speed = p.state === 'drive' ? p.speed : 0; p.visY = 0; }
    ring.visible = markT < 0.9 || walker.on; if (ring.visible) { const k = walker.on ? 0.55 : clamp(1 - markT / 0.9); ring.material.opacity = k * 0.9; const s = 1 + Math.max(0, 0.25 - markT) * 3 + Math.sin(markT * 6) * 0.05; ring.scale.set(s, 1, s); }
    const a = p.avatar; if (a) {
      a.root.visible = !p.invisible; if (p.state !== 'drive' && p.state !== 'ride') { a.root.position.set(pos.x, pos.y + p.visY, pos.z); a.root.rotation.y = p.yaw; }
      const st = p.actPose?.state || (p.state === 'sit' ? (seat?.anim || 'sit') : p.state === 'drive' ? 'drive' : p.state === 'ride' ? (p.rideStand ? 'idle' : 'sit') : p.state === 'act' ? (anim || 'idle') : 'walk');
      a.pose({ speed: p.speed, turn: body.turn, lean: body.lean.x, pitch: body.pitch.x, air: b.air ? body.airT + 0.01 : body.vault ? 0.2 : 0, state: st, carry: p.cart ? 'push' : heldStyle, phase: body.phase, look: lookAt, seat: seat?.h ?? 0.46, dt });
    }
    // the camera gets out of the head when it is very close
    if (a && G.cam.mode === 'third' && p.state === 'walk' && !G.cam.shots.length && !G.cam.view) a.root.visible = !p.invisible && G.cam.arm > 0.75;
  }
  void el; void damp; return p;
}
