import { GARMENTS } from '../people/look.js';
// Shared vocabulary of the simulation. Everybody may import this file (no dependencies, worker safe).
export const DT = 0.1;               // simulation step in real seconds
export const DAY = 1440;             // game minutes per day; 1 real second = 1 game minute at speed 1
const en = l => Object.freeze(Object.fromEntries(l.trim().split(/\s+/).map((k, i) => [k, i])));
export const VEH = en(`car van cab bus truck train`);
export const VF = { BRAKE: 1, LEFT: 2, RIGHT: 4, DOORS: 8, LIGHTS: 16, PARKED: 32, TAKEN: 64, CARGO: 128, PLAYER: 256 }; // vehicle flag bits
export const VLEN = [4.3, 5.4, 4.5, 9, 7.6, 15];
// one row per person / vehicle in the live arrays
export const PS = 12, P_ = { x: 0, y: 1, z: 2, yaw: 3, speed: 4, anim: 5, prop: 6, seat: 7, visible: 8, place: 9, floor: 10, veh: 11 };
export const VS = 12, V_ = { x: 0, y: 1, z: 2, yaw: 3, pitch: 4, speed: 5, steer: 6, kind: 7, flags: 8, colour: 9, load: 10, driver: 11 };
export const KS = 8, K_ = { x: 0, y: 1, z: 2, yaw: 3, id: 4, size: 5, where: 6, fragile: 7 };
export const PLACE = { TRUCK: 0, FLOOR: 1, BELT: 2, VAN: 3, HAND: 4, DOORSTEP: 5, PLAYER: 6, HOME: 7 };                     // parcel `where`

// Everything that can be bought: price (retail), cost (wholesale), cat = shelf category, food/energy value, parcel weight kg, size class 0-3
const P = (id, name, shop, cat, price, cost, o = {}) => ({ id, name, shop, cat, price, cost, w: .5, size: 0, ...o });
const g = (id, name, cat, price, cost, food = 0, o = {}) => P(id, name, 'grocery', cat, price, cost, { food, ...o }), f = (id, name, cat, price, w, size, o = {}) => P(id, name, 'furniture', cat, price, Math.round(price / 2), { w, size, ...o }), m = (id, name, price, cost, o = {}) => P(id, name, 'mail', 'mail', price, cost, o);
export const PRODUCTS = [
  g('apples', 'Apples', 'fruit', 4, 2, .14), g('tomato', 'Tomatoes', 'veg', 4, 2, .12), g('onion', 'Onions', 'veg', 2, 1, .06), g('greens', 'Greens', 'veg', 3, 1.5, .1), g('bread', 'Loaf of bread', 'bread', 4, 2, .3), g('cake', 'Lemon cake', 'bread', 9, 5, .25, { fragile: 1 }),
  g('milk', 'Milk', 'dairy', 3, 1.5, .12), g('eggs', 'Eggs', 'dairy', 5, 3, .2, { fragile: 1 }), g('cheese', 'Cheese', 'dairy', 7, 4, .25), g('juice', 'Orange juice', 'drinks', 4, 2, .08), g('fish', 'Fish', 'frozen', 9, 5, .3), g('peas', 'Frozen peas', 'frozen', 3, 1.5, .12),
  g('pasta', 'Pasta', 'pasta', 3, 1, .3), g('beans', 'Tinned beans', 'tins', 2, 1, .2), g('rice', 'Rice', 'rice', 4, 2, .32), g('sauce', 'Tomato sauce', 'sauce', 3, 1.5, .1), g('oats', 'Oats', 'cereal', 4, 2, .28), g('crisps', 'Crisps', 'snacks', 2, 1, .08), g('coffee', 'Coffee beans', 'coffee', 8, 5, .02),
  g('soap', 'Soap', 'soap', 3, 1), g('towels', 'Paper towels', 'paper', 4, 2), g('catfood', 'Cat food', 'pet', 5, 3),
  P('icecream', 'Ice cream', 'street', 'street', 3, 1, { food: .12 }), P('paper', 'Morning paper', 'street', 'street', 2, 1),
  P('braid', 'Gold braid', 'supply', 'supply', 60, 40, { w: .6 }),
  P('espresso', 'Espresso', 'cafe', 'cafe', 3, .5, { food: .04, energy: .1 }), P('soup', 'Soup of the day', 'cafe', 'cafe', 8, 3, { food: .45 }), P('sandwich', 'Sandwich', 'cafe', 'cafe', 7, 3, { food: .4 }), P('pie', 'Slice of pie', 'cafe', 'cafe', 5, 2, { food: .25 }),
  ...GARMENTS.filter(q => q.price > 0).map(q => P(q.id, q.name, 'clothes', 'clothes', q.price, Math.round(q.price * .45), { slot: q.slot, garment: 1, w: 1, size: q.price > 90 ? 1 : 0 })),
  f('sofa', 'Sofa', 'sofa', 420, 45, 3), f('bed', 'Bed', 'bed', 380, 48, 3), f('table', 'Dining table', 'dining_table', 240, 28, 3), f('desk', 'Writing desk', 'desk', 210, 26, 3), f('bookcase', 'Bookcase', 'bookcase', 140, 25, 3), f('armchair', 'Armchair', 'armchair', 180, 22, 3),
  f('lamp', 'Floor lamp', 'lamp', 60, 5, 2, { fragile: 1 }), f('wardrobe', 'Wardrobe', 'wardrobe', 290, 44, 3), f('coffeetable', 'Coffee table', 'coffee_table', 120, 14, 2), f('rug', 'Woven rug', 'rug', 95, 9, 2), f('plant', 'Fig tree', 'plant', 40, 6, 2, { fragile: 1 }), f('mirror', 'Mirror', 'mirror', 85, 8, 2, { fragile: 1 }), f('record', 'Record player', 'record', 130, 6, 1, { fragile: 1 }),
  m('book', 'Novel', 14, 7), m('teapot', 'Teapot', 32, 15, { w: 1.2, fragile: 1 }), m('vinyl', 'Records', 25, 12, { w: 1 }), m('tools', 'Tool kit', 55, 30, { w: 7, size: 1 }), m('dumbbell', 'Dumbbells', 48, 25, { w: 14, size: 1 }), m('camera', 'Camera', 190, 120, { w: 1.5, size: 1, fragile: 1 }), m('kettle', 'Kettle', 38, 20, { w: 2, size: 1 }), m('toy', 'Wooden train', 26, 12, { w: 1.5, size: 1 }), m('flowers', 'Flowers', 18, 9, { size: 1, fragile: 1 }),
];
export const PROD = Object.fromEntries(PRODUCTS.map((p, i) => [p.id, Object.assign(p, { i })]));
