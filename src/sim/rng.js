// Deterministic randomness. The generator state is one number, so it is saved with the game.
export const H2 = (a, b = 0) => { let h = Math.imul(a ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(b + 0x7f4a7c15 | 0, 0xc2b2ae35); h ^= h >>> 15; h = Math.imul(h, 0x2c1b3c6d); h ^= h >>> 12; return (h >>> 0) / 4294967296; };
export class Rng {
  constructor(s = 1) { this.s = s | 0; }
  f() { let t = this.s = this.s + 0x6D2B79F5 | 0; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }
  r(a, b) { return a + (b - a) * this.f(); } i(n) { return this.f() * n | 0; } pick(a) { return a[this.f() * a.length | 0]; } chance(p) { return this.f() < p; }
}
