// Who somebody is on the outside. Deterministic from a seed; pure data, usable in the worker.
export const TOP = { tee: 0, shirt: 1, sweater: 2, jacket: 3, coat: 4, hoodie: 5, dress: 6, suit: 7, hivis: 8, apron: 9, leotard: 10, tank: 11, uniform: 12, dungarees: 13 };
export const BOT = { trousers: 0, shorts: 1, skirt: 2, longskirt: 3, leggings: 4, tutu: 5 };
export const HAIR = { bald: 0, crop: 1, part: 2, bob: 3, long: 4, bun: 5, pony: 6, afro: 7, curls: 8, buzz: 9, quiff: 10, ring: 11, pigtails: 12 };
export const HAT = { none: 0, cap: 1, beanie: 2, fedora: 3, peaked: 4, straw: 5, helmet: 6, beret: 7, headset: 8, chef: 9, headband: 10 };
export const EXTRA = { none: 0, scarf: 1, tie: 2, bowtie: 3, satchel: 4, necklace: 5, whistle: 6 };
export const PATTERN = { none: 0, stripes: 1, plaid: 2, dots: 3, band: 4, pin: 5 };

const SKIN = [0xf6d2b4, 0xeec09a, 0xe2ab80, 0xd09468, 0xb87a50, 0x9a6140, 0x7c4a30, 0x5d3623, 0xf3c7a6, 0xc88a5e];
const HAIRC = [0x2a201c, 0x3b2a20, 0x5a3a24, 0x7a4e2c, 0xa8713c, 0xd6a55c, 0xb8502a, 0x1d1b22, 0x4a3028];
const GREY = [0xb9b4ad, 0xd8d3ca, 0x8d8983];
const TOPS = [0xc8452e, 0xe0a13a, 0x2f6f73, 0x3d5a80, 0xf0e6d2, 0x8a3b4c, 0x5f7f52, 0xd97b52, 0x4a4a5c, 0xe8c9a0, 0x2b8a8a, 0xb7c4b1, 0x6b4e71, 0xf2b8a0, 0x27435c];
const COATS = [0xc9a26b, 0x7a4b32, 0x2f4858, 0x9b2f2a, 0x4d5d46, 0x33343d, 0xd8b98a, 0x6a2f3d, 0xb5651d, 0x3f6d72];
const BOTS = [0x33435a, 0x2b2d36, 0x6b5a45, 0x8f7a5c, 0x4c5b66, 0x3d3a45, 0x5a4636, 0x7d8a8f];
const SHOE = [0x3a2a22, 0xf0ece2, 0x7a4a2e, 0xc8452e, 0x24262c, 0x3f6d72, 0xa8713c];
const EYES = [0x3b2618, 0x4a3020, 0x5b7a4a, 0x3f6a8a, 0x2a1c14, 0x6b5a3a];

export function rand(seed) { let a = (Math.imul(seed, 2654435761 | 0) + 1013904223) | 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
export const mixc = (a, b, k) => { let r = 0; for (const s of [16, 8, 0]) r |= Math.round(((a >> s) & 255) * (1 - k) + ((b >> s) & 255) * k) << s; return r; };

/** what people wear at work */
const UNIFORM = {
  concierge: () => ({ topKind: 12, top: 0x7c2130, accent: 0xe3b04b, inner: 0xf5efe2, bottomKind: 0, bottom: 0x2b2630, shoes: 0x1e1a1c, hat: 4, hatc: 0x7c2130, extra: 0, pattern: 0 }),
  grocer: () => ({ topKind: 9, top: 0xf3ecdc, accent: 0x3f7d4f, bottomKind: 0, bottom: 0x3b4150, extra: 0, pattern: 5, hat: 0 }),
  loader: (L, r) => ({ topKind: 8, top: 0x33435a, sleeve: r() < 0.5 ? L.skin : 0x33435a, accent: 0xf07f1e, inner: 0xf6e27a, bottomKind: 0, bottom: 0x4a4038, shoes: 0x6b4526, hat: r() < 0.5 ? 6 : 1, hatc: 0xf4c430, extra: 0, pattern: 0 }),
  courier: () => ({ topKind: 3, top: 0xf0431e, accent: 0xf4f1ea, inner: 0x2b2d36, bottomKind: 0, bottom: 0x2b3244, shoes: 0xf0ece2, hat: 1, hatc: 0xf0431e, extra: 4, pattern: 4 }),
  clerk: (L, r) => ({ topKind: 1, top: r() < 0.5 ? 0xf0431e : 0xf4f1ea, accent: 0xf0431e, pattern: 0, hat: 0, extra: 6 }),
  barista: (L, r) => ({ topKind: 9, top: r() < 0.5 ? 0x4c5b66 : 0xe8dcc4, accent: 0x8a4b2f, bottomKind: 0, bottom: 0x33435a, hat: r() < 0.3 ? 7 : 0, hatc: 0x8a4b2f, extra: 0, pattern: 0 }),
  cook: () => ({ topKind: 1, top: 0xf7f3ea, accent: 0xc8452e, bottomKind: 0, bottom: 0x3a3a42, hat: 9, hatc: 0xfaf7f0, extra: 1, pattern: 0 }),
  trainer: () => ({ topKind: 11, top: 0x16818a, accent: 0xf4c430, bottomKind: 1, bottom: 0x24262c, shoes: 0xf0ece2, hat: 10, hatc: 0xf4c430, extra: 6, pattern: 4 }),
  gymgoer: (L, r) => ({ topKind: r() < 0.5 ? 11 : 0, bottomKind: r() < 0.5 ? 1 : 4, shoes: 0xf0ece2, hat: r() < 0.4 ? 10 : 0, extra: 0 }),
  dancer: (L, r) => ({ topKind: 10, top: [0x3a3a48, 0xb95d78, 0x6b4e71, 0x3f6d72][r() * 4 | 0], sleeve: r() < 0.5 ? L.skin : null, bottomKind: L.sex === 'f' && r() < 0.6 ? 5 : 4, bottom: L.sex === 'f' ? 0xf0c4c0 : 0x3a3a48, shoes: 0xf0b8a8, hat: 0, extra: 0, hairStyle: L.sex === 'f' ? 5 : L.hairStyle, pattern: 0 }),
  stagehand: (L, r) => ({ topKind: 0, top: 0x2b2d34, sleeve: r() < 0.5 ? L.skin : 0x2b2d34, bottomKind: 0, bottom: 0x3a3c44, shoes: 0x1c1c20, hat: r() < 0.7 ? 8 : 1, hatc: 0x1c1c20, accent: 0xf0431e, extra: 0, pattern: 0 }),
  carpenter: (L, r) => ({ topKind: 13, top: r() < 0.5 ? 0xc8452e : 0xe8c9a0, accent: 0x4a6076, bottomKind: 0, bottom: 0x4a6076, shoes: 0x7a4a2e, hat: r() < 0.5 ? 1 : 0, hatc: 0x8f7a5c, pattern: 2, extra: 0 }),
  sewer: (L, r) => ({ topKind: 9, accent: 0x7d5a86, glasses: r() < 0.6 ? 1 : 0, extra: 0, hat: 0 }),
  usher: () => ({ topKind: 12, top: 0x1f3a4a, accent: 0xe3b04b, inner: 0xf5efe2, bottomKind: 0, bottom: 0x1c2430, shoes: 0x1e1a1c, hat: 0, extra: 3, pattern: 0 }),
  musician: L => ({ topKind: 7, top: 0x1d1d24, inner: 0xfaf7f0, bottomKind: L.sex === 'f' && L.seed % 2 ? 3 : 0, bottom: 0x1d1d24, shoes: 0x141418, accent: 0x1d1d24, extra: 3, hat: 0, pattern: 0 }),
  conductor: L => ({ ...UNIFORM.musician(L), hairStyle: L.sex === 'f' ? 3 : 10, hair: 0xd8d3ca }),
  cleaner: (L, r) => ({ topKind: 13, top: 0xf0e6d2, accent: 0x3f8f8a, bottomKind: 0, bottom: 0x3f8f8a, hat: r() < 0.5 ? 10 : 0, hatc: 0xf0b8a8, pattern: 0, extra: 0 }),
  actor: (L, r) => ({ topKind: L.sex === 'f' ? 6 : 4, bottomKind: L.sex === 'f' ? 3 : 0, top: [0x9b2f5a, 0x2f5a9b, 0xd6a53c, 0x4b8a5a][r() * 4 | 0], accent: 0xf4d35e, pattern: 3, extra: 1, hat: L.sex === 'f' ? 0 : 3, hatc: 0x4a2f5a }),
  driver: () => ({ topKind: 7, top: 0x2f4858, inner: 0xdfe8ec, accent: 0xe3b04b, bottomKind: 0, bottom: 0x2b3440, hat: 4, hatc: 0x2f4858, extra: 2, pattern: 0 }),
  gardener: () => ({ topKind: 13, top: 0xd9c08a, accent: 0x5f7f52, bottomKind: 0, bottom: 0x5f7f52, shoes: 0x4d5d46, hat: 5, hatc: 0xe3c77a, pattern: 2, extra: 0 }),
  office: (L, r) => ({ topKind: r() < 0.6 ? 7 : 1, inner: 0xf5efe2, extra: L.sex === 'm' && r() < 0.7 ? 2 : r() < 0.4 ? 4 : 0, hat: 0, top: [0x3a4356, 0x5a4a42, 0x4b5a55, 0x6d5f6f, 0xa98a62][r() * 5 | 0], bottomKind: L.sex === 'f' && r() < 0.5 ? 2 : 0, pattern: r() < 0.3 ? 5 : 0 }),
  audience: (L, r) => L.sex === 'f' ? { topKind: 6, bottomKind: r() < 0.6 ? 3 : 2, top: [0x7a1f3a, 0x1f4a5a, 0x3a3c48, 0xb8862f, 0x4b2f5a][r() * 5 | 0], extra: 5, hat: 0, pattern: 0 } : { topKind: 7, top: [0x2c2e36, 0x2f3a52, 0x4a2f34][r() * 3 | 0], inner: 0xfaf7f0, extra: r() < 0.6 ? 3 : 2, bottomKind: 0, bottom: 0x24262c, hat: 0, pattern: 0 },
};

export function makeLook(seed, { age, sex, role = 'resident', season = 'autumn' } = {}) {
  const r = rand(seed), pick = a => a[Math.min(a.length - 1, r() * a.length | 0)];
  age ??= 6 + r() * 74 | 0; sex ??= r() < 0.5 ? 'f' : 'm'; if (role === 'child') age = Math.min(age, 11);
  const f = sex === 'f', kid = age < 13, old = age > 62, skin = pick(SKIN), L = { seed, age, sex, role, skin };
  L.height = kid ? 0.60 + age * 0.024 : (f ? 0.95 : 1.005) + (r() - 0.5) * 0.12 - (old ? 0.035 : 0);
  L.girth = kid ? 0.05 : Math.min(1, Math.max(-0.2, (r() + r() + r()) / 1.5 - 0.72 + age * 0.004));
  L.chest = kid ? 0.9 : f ? 0.93 : 1.04; L.hip = f ? 1.06 : 0.97; L.head = kid ? 1.32 : 1.02 + r() * 0.06; L.slouch = old ? 0.1 + r() * 0.14 : r() * 0.06; L.bounce = kid ? 1.5 : old ? 0.5 : 0.75 + r() * 0.6;
  L.hair = old || (age > 48 && r() < 0.5) ? pick(GREY) : pick(HAIRC); L.eye = pick(EYES); L.glasses = r() < (old ? 0.55 : 0.16) ? 1 + (r() * 3 | 0) : 0; L.beard = !f && age > 20 && r() < 0.38 ? 1 + (r() * 3 | 0) : 0;
  L.shoes = pick(SHOE); L.accent = pick(TOPS); L.bottom = pick(BOTS); L.pattern = 0; L.extra = 0; L.hat = 0; L.hatc = pick(COATS);
  if ((skin === 0x5d3623 || skin === 0x7c4a30) && !old) L.hair = pick([0x1d1b22, 0x2a201c, 0x3b2a20]);
  L.hairStyle = kid ? (f ? pick([12, 6, 3, 8]) : pick([1, 2, 8, 10])) : f ? pick([3, 4, 4, 5, 6, 7, 8, 3, 2]) : old ? pick([11, 0, 1, 2, 11]) : pick([1, 2, 9, 10, 7, 8, 1, 0, 4]);
  L.lip = mixc(skin, f ? 0xc23a4a : 0x8a3a30, f ? 0.5 + r() * 0.3 : 0.3);
  const winter = season === 'winter', warm = season === 'summer' || season === 'spring', k = r();
  L.topKind = warm ? pick([0, 0, 1, 11, 6, 1]) : winter ? pick([4, 4, 3, 5]) : pick([4, 3, 3, 2, 2, 5, 4, 1, 7, 6]);
  if (!f && L.topKind === 6) L.topKind = 2;
  L.top = L.topKind === 4 || L.topKind === 3 ? pick(COATS) : pick(TOPS); L.inner = pick([0xf5efe2, 0xe0a13a, 0x3d5a80, 0xc8452e, 0x2b2d36, 0xb7c4b1]);
  L.bottomKind = f ? (k < 0.45 ? 0 : k < 0.65 ? 2 : k < 0.8 ? 3 : 4) : warm && r() < 0.4 ? 1 : 0;
  if (L.topKind === 6) L.bottomKind = r() < 0.6 ? 2 : 3;
  if ([0, 1, 2, 6].includes(L.topKind) && r() < 0.5) L.pattern = pick([1, 1, 2, 3, 4]);
  if (r() < (winter ? 0.7 : 0.3)) L.extra = 1; else if (r() < 0.18) L.extra = 4;
  if (r() < (winter ? 0.6 : 0.26)) L.hat = winter ? pick([2, 2, 7]) : pick(f ? [7, 2, 5] : [1, 3, 2]);
  L.sleeve = null; const u = UNIFORM[role]?.(L, r); if (u) Object.assign(L, u);
  L.autoSleeve = L.sleeve == null;
  return finish(L);
}
/** derived colours, and rules that keep things from poking through each other. Call after changing fields by hand. */
export function finish(L) {
  if (L.autoSleeve) L.sleeve = [0, 11].includes(L.topKind) || (L.topKind === 6 && L.seed % 2) ? L.skin : L.top;
  if (L.topKind === 6) L.bottom = L.top;
  L.shin = L.bottomKind === 1 || L.bottomKind === 3 ? L.skin : L.bottomKind === 2 ? (L.seed % 3 ? L.skin : 0x33303a) : L.bottom;
  L.thigh = L.bottomKind === 2 || L.bottomKind === 3 ? L.shin : L.bottom;
  L.hairShown = L.hat && L.hat !== 8 && L.hat !== 10 ? ({ 7: 3, 8: 1, 10: 1, 5: 1 }[L.hairStyle] ?? L.hairStyle) : L.hairStyle;
  return L;
}

/** what the clothes shop sells; also what the player's wardrobe is made of */
export const GARMENTS = [
  { id: 'tee-stripe', name: 'Sailor tee', slot: 'top', price: 18, color: 0xf0e6d2, set: { topKind: 0, top: 0xf0e6d2, accent: 0x3d5a80, pattern: 1 } },
  { id: 'jumper-mustard', name: 'Mustard jumper', slot: 'top', price: 42, color: 0xe0a13a, set: { topKind: 2, top: 0xe0a13a, pattern: 0 } },
  { id: 'jumper-fairisle', name: 'Grandad jumper', slot: 'top', price: 48, color: 0x5f7f52, set: { topKind: 2, top: 0x5f7f52, accent: 0xf0e6d2, pattern: 4 } },
  { id: 'coat-camel', name: 'Camel coat', slot: 'top', price: 95, color: 0xc9a26b, set: { topKind: 4, top: 0xc9a26b, inner: 0x2b2d36, pattern: 0 } },
  { id: 'coat-red', name: 'Statement coat', slot: 'top', price: 110, color: 0xc8452e, set: { topKind: 4, top: 0xc8452e, inner: 0xf5efe2, pattern: 0 } },
  { id: 'jacket-denim', name: 'Denim jacket', slot: 'top', price: 64, color: 0x4a6f96, set: { topKind: 3, top: 0x4a6f96, inner: 0xf5efe2, pattern: 0 } },
  { id: 'hoodie-teal', name: 'Teal hoodie', slot: 'top', price: 38, color: 0x2b8a8a, set: { topKind: 5, top: 0x2b8a8a, accent: 0xf5efe2, pattern: 0 } },
  { id: 'suit-midnight', name: 'Midnight suit', slot: 'top', price: 140, color: 0x27304a, set: { topKind: 7, top: 0x27304a, inner: 0xfaf7f0, pattern: 0, bottomKind: 0, bottom: 0x27304a, extra: 3, accent: 0x9b2f2a } },
  { id: 'dress-plum', name: 'Plum evening dress', slot: 'top', price: 120, color: 0x7a1f4a, set: { topKind: 6, top: 0x7a1f4a, bottomKind: 3, pattern: 0, extra: 5, accent: 0xe3b04b } },
  { id: 'dress-dots', name: 'Polka day dress', slot: 'top', price: 68, color: 0x2f6f73, set: { topKind: 6, top: 0x2f6f73, accent: 0xf5efe2, bottomKind: 2, pattern: 3 } },
  { id: 'jeans', name: 'Good jeans', slot: 'bottom', price: 36, color: 0x33435a, set: { bottomKind: 0, bottom: 0x33435a } },
  { id: 'cords', name: 'Rust corduroys', slot: 'bottom', price: 44, color: 0xa8582c, set: { bottomKind: 0, bottom: 0xa8582c } },
  { id: 'shorts', name: 'Optimistic shorts', slot: 'bottom', price: 22, color: 0x8f7a5c, set: { bottomKind: 1, bottom: 0x8f7a5c } },
  { id: 'skirt-forest', name: 'Forest skirt', slot: 'bottom', price: 34, color: 0x4d5d46, set: { bottomKind: 2, bottom: 0x4d5d46 } },
  { id: 'boots', name: 'Chestnut boots', slot: 'shoes', price: 72, color: 0x7a4a2e, set: { shoes: 0x7a4a2e } },
  { id: 'trainers', name: 'Loud trainers', slot: 'shoes', price: 58, color: 0xf0431e, set: { shoes: 0xf0431e } },
  { id: 'beanie', name: 'Knitted beanie', slot: 'hat', price: 16, color: 0xc8452e, set: { hat: 2, hatc: 0xc8452e } },
  { id: 'fedora', name: 'Fedora with opinions', slot: 'hat', price: 46, color: 0x5a4636, set: { hat: 3, hatc: 0x5a4636 } },
  { id: 'beret', name: 'Beret', slot: 'hat', price: 24, color: 0x24262c, set: { hat: 7, hatc: 0x24262c } },
  { id: 'nohat', name: 'Bare head', slot: 'hat', price: 0, color: 0xf6d2b4, set: { hat: 0 } },
  { id: 'scarf', name: 'Very long scarf', slot: 'neck', price: 20, color: 0xe0a13a, set: { extra: 1, accent: 0xe0a13a } },
  { id: 'specs', name: 'Round glasses', slot: 'face', price: 30, color: 0x24262c, set: { glasses: 1 } },
  { id: 'noglasses', name: 'No glasses', slot: 'face', price: 0, color: 0xf6d2b4, set: { glasses: 0 } },
];
export const garment = id => GARMENTS.find(g => g.id === id);
/** put a garment on; returns a new look */
export function wear(look, id) { const g = garment(id); if (!g) return look; const L = { ...look, ...g.set }; if (g.slot === 'top') { L.autoSleeve = true; if (look.topKind === 6 && L.topKind !== 6) { L.bottomKind = 0; L.bottom = 0x33435a; } } if (g.slot === 'bottom' && L.topKind === 6) { L.topKind = 2; L.autoSleeve = true; } return finish(L); }
