// What needs do to you, gently: pace, yawns, a rumbling stomach, a good morning that carries the whole day.
const ROUTINE = [['shower', 'hygiene', 'Shower'], ['eat', 'food', 'Breakfast'], ['wear', 'shirt', 'Get dressed'], ['view', 'sun', 'Look outside']];
const SAY = { food: ['Your stomach has started a podcast.', 'You are now looking at pigeons differently.', 'Somewhere, a sandwich is thinking of you.'], energy: ['You yawn so wide a tourist takes a picture.', 'Your eyelids are filing a complaint.', 'Even your shoes are tired.'], hygiene: ['A bee has started following you.', 'The lift mirror looked away.', 'You smell like a very long day.'], fun: ['You have started reading the backs of tickets.', 'Life could use a kite.', 'You caught yourself counting bricks.'], social: ['You said good morning to a lamp post.', 'It has been a while since anybody used your name.', 'You are writing letters in your head.'], fitness: ['The stairs have noticed.', 'Your knees make a sound like a door.', 'The hill won today.'] };
export { ROUTINE };
/** o: {needs(), day(), hour(), indoorsHome(), state(), slow(k), yawn(), sfx(n,v), toast(t,o), strip(list|null), story() -> S.f, save()} */
export function createBodySense(o) {
  let t = 0, last = {}, calm = 300, yawn = 20; const R = () => { const f = o.f(); if (f.rt?.d !== o.day()) f.rt = { d: o.day(), on: 0 }; return f.rt; };
  return {
    wake() { const r = R(); r.on = 1; r.shower = r.eat = r.wear = r.view = 0; o.save(); },
    did(k) { const r = R(); if (!r.on || r[k]) return; r[k] = 1; o.save(); if (ROUTINE.every(q => r[q[0]])) { r.on = 0; o.f().buzz = o.day(); o.sfx('level', 0.4); o.toast('A proper morning. You feel two centimetres taller and a little faster, all day.', { icon: 'star', tone: 'good', ms: 5500 }); o.strip(null); } },
    talked() { const n = o.needs(), f = o.f(); if ((n.hygiene ?? 1) < 0.16 && f.smell !== o.day()) { f.smell = o.day(); return ['Lovely to see you. Shall we stand by the window?', 'Is it raining? No? Pity. For you.', 'You have a very… present smell today.'][o.day() % 3]; } return null; },
    tick(dt) {
      t -= dt; calm -= dt; yawn -= dt; if (t > 0) return; t = 0.5; const n = o.needs(), f = o.f(), r = f.rt, h = o.hour(); if (n.energy == null) return;
      let k = 1; if (n.energy < 0.18) k *= 0.88; if (n.food < 0.12) k *= 0.93; if (f.buzz === o.day()) k *= 1.09; if (n.fitness > 0.75) k *= 1.04; o.slow(k);
      if (n.energy < 0.2 && yawn < 0 && o.state() === 'idle') { yawn = 38; o.yawn(); }
      if (calm < 0) for (const q of ['food', 'energy', 'hygiene', 'social', 'fun', 'fitness']) if (n[q] < 0.17 && last[q] !== o.day()) { last[q] = o.day(); calm = 100; if (q === 'food') o.sfx('growl', 0.5); o.toast(SAY[q][o.day() % 3], { icon: q, ms: 4200, sound: 'none' }); break; }
      if (f.tour && !f.knocked && o.home()) { o.strip([['sofa', 'sofa', 'Try the sofa'], ['fridge', 'bag', 'Look into the fridge'], ['shower', 'hygiene', 'Test the shower']].map(q => ({ id: q[0], icon: q[1], label: q[2], done: !!f.tour[q[0]] })), 'Look around'); return; }
      const show = r?.on && r.d === o.day() && h < 11.5 && h > 5 && o.home(); if (r?.on && h > 11.5) { r.on = 0; o.save(); } o.strip(show ? ROUTINE.map(q => ({ id: q[0], icon: q[1], label: q[2], done: !!r[q[0]] })) : null);
    },
  };
}
