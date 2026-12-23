// What people say. Always built from what is really going on in their life right now.
import { clock } from './life.js';
import { PROD } from './const.js';
const low = s => s ? s[0].toLowerCase() + s.slice(1) : s;
export function mood(p) { const n = p.needs, m = (n.food + n.energy + n.fun + n.social + n.hygiene * .5) / 4.5; return Math.max(0, Math.min(1, m)); }
export const moodWord = m => m > .8 ? 'happy' : m > .62 ? 'content' : m > .45 ? 'a little tired' : 'grumpy';
export function line(sim, p, level = 0) {
  const S = sim.S, R = sim.R, n = p.needs, t = S.th, l = [], add = (w, s) => l.push([w * (.6 + R.f()), s]), h = S.homes[p.hh], m = sim.min;
  if (p.doing?.startsWith('Chatting')) add(1, 'Oh, we were just catching up.'); if (n.food < .35) add(2, R.pick(['I could eat a whole market stall right now.', 'Is that soup I smell? Please say it is soup.'])); if (n.energy < .3) add(2, 'I have been on my feet since ' + clock(p.wake) + '. My shoes have opinions.');
  if (p.on && p.jobName) add(1.6, R.pick([`Can't chat long, I'm on until ${clock(p.shift[1])}.`, `Being a ${p.jobName} is mostly walking, honestly.`])); if (p.ticket === S.day) add(2.2, `I have a ticket for the Aurelia tonight. ${t?.sold || 0} seats are gone already.`); if (p.memory.some(x => x.startsWith('Saw the show'))) add(1.2, 'The bit with the lanterns? I may have cried. A little. Into my scarf.'); const so = p.memory.find(x => x.includes('sold out')); if (so) add(1.3, `${so.split(' was')[0]}, sold out! I walked all the way for it.`);
  if (h?.parcels.length) add(1.4, 'The courier has been, I just need to fetch my parcel.'); if (S.parcels.some(k => k.to === p.id)) add(1.5, `I ordered ${low(PROD[S.parcels.find(k => k.to === p.id).item].name)}. Any day now.`);
  if (sim.dark) add(.8, R.pick(['The town looks best when the windows light up.', 'Careful on the stairs, the lamps are romantic, not bright.'])); add(.8, `You know what I love? ${p.taste[0][0].toUpperCase() + p.taste[0].slice(1)}.`); add(.6, R.pick(['Every street here goes up. Both ways, somehow.', 'Have you been up to the lookout yet? Go near sunset.', 'The trains are on time. I checked. Twice.'])); if (p.ties.length && level > .2) { const [o, k] = R.pick(p.ties); add(1, `Do you know ${S.people[o].short || S.people[o].name}? My ${k}. ${S.people[o].doing ? 'Probably ' + low(S.people[o].doing) + ' right now.' : ''}`); } if (level > .5) add(1.6, 'There you are! I was hoping to run into you.'); if (m < 540) add(.7, 'Morning! Too early for opinions.');
  l.sort((a, b) => b[0] - a[0]); return l[0][1];
}
export function next(sim, p) { const m = sim.min / 60, S = sim.S; if (p.on) return `Work until ${clock(p.shift[1])}, then free`; if (p.ticket === S.day) return 'The show at half past seven'; if (p.shift && m < p.shift[0] && p.job) return `Work from ${clock(p.shift[0])}`; if (m > p.bed - 1.5) return 'Off to bed soon'; return 'No plans yet'; }
export function person(sim, p) {
  const c = sim.city, S = sim.S, m = mood(p), f = S.player.friends[p.id], b = p.home >= 0 ? c.b[p.home] : null; return { id: p.id, key: p.key, name: p.name, age: p.age, job: p.jobName, role: p.role, home: b ? b.address || b.name : 'the coast', floor: p.floor, doing: p.asleep ? 'Sleeping' : p.doing, why: p.why, next: next(sim, p), mood: m, moodWord: moodWord(m), needs: { ...p.needs }, money: Math.round(p.money), taste: p.taste, ties: p.ties.map(([id, kind]) => ({ id, name: S.people[id].name, kind })), memory: [...p.memory], level: f || 0, line: line(sim, p, f || 0) };
}
