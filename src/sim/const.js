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

// Everything that can be bought: price (retail), cost (wholesale), food/energy value, parcel weight kg, size class 0-3
const P = (id, name, shop, price, cost, o = {}) => ({ id, name, shop, price, cost, w: .5, size: 0, ...o });
export const PRODUCTS = [
  P('bread', 'Loaf of bread', 'grocery', 4, 2, { food: .3 }), P('milk', 'Milk', 'grocery', 3, 1.5, { food: .12 }), P('eggs', 'Eggs', 'grocery', 5, 3, { food: .2, fragile: 1 }),
  P('tomato', 'Tomatoes', 'grocery', 4, 2, { food: .12 }), P('pasta', 'Pasta', 'grocery', 3, 1, { food: .3 }), P('cheese', 'Cheese', 'grocery', 7, 4, { food: .25 }),
  P('fish', 'Fish', 'grocery', 9, 5, { food: .3 }), P('apples', 'Apples', 'grocery', 4, 2, { food: .14 }), P('onion', 'Onions', 'grocery', 2, 1, { food: .06 }),
  P('greens', 'Greens', 'grocery', 3, 1.5, { food: .1 }), P('coffee', 'Coffee beans', 'grocery', 8, 5, { food: .04 }), P('cake', 'Lemon cake', 'grocery', 9, 5, { food: .25, fragile: 1 }),
  P('soap', 'Soap', 'grocery', 3, 1), P('flowers', 'Flowers', 'grocery', 10, 6),
  P('espresso', 'Espresso', 'cafe', 3, .5, { food: .04, energy: .1 }), P('soup', 'Soup of the day', 'cafe', 8, 3, { food: .45 }), P('sandwich', 'Sandwich', 'cafe', 7, 3, { food: .4 }), P('pie', 'Slice of pie', 'cafe', 5, 2, { food: .25 }),
  P('jumper', 'Knitted jumper', 'clothes', 45, 22), P('coat', 'Wool coat', 'clothes', 120, 60, { w: 2, size: 1 }), P('scarf', 'Scarf', 'clothes', 22, 9), P('shirt', 'Shirt', 'clothes', 35, 15),
  P('trousers', 'Trousers', 'clothes', 48, 22), P('dress', 'Dress', 'clothes', 75, 35), P('boots', 'Boots', 'clothes', 90, 45, { w: 2, size: 1 }), P('hat', 'Hat', 'clothes', 28, 12),
  P('lamp', 'Floor lamp', 'furniture', 60, 30, { w: 5, size: 2, fragile: 1 }), P('armchair', 'Armchair', 'furniture', 180, 90, { w: 22, size: 3 }), P('rug', 'Woven rug', 'furniture', 95, 45, { w: 9, size: 2 }),
  P('bookshelf', 'Bookshelf', 'furniture', 140, 70, { w: 25, size: 3 }), P('plant', 'Fig tree', 'furniture', 40, 18, { w: 6, size: 2, fragile: 1 }), P('sofa', 'Sofa', 'furniture', 420, 220, { w: 45, size: 3 }),
  P('table', 'Dining table', 'furniture', 240, 120, { w: 28, size: 3 }), P('mirror', 'Mirror', 'furniture', 85, 40, { w: 8, size: 2, fragile: 1 }),
  P('book', 'Novel', 'mail', 14, 7), P('teapot', 'Teapot', 'mail', 32, 15, { w: 1.2, fragile: 1 }), P('vinyl', 'Records', 'mail', 25, 12, { w: 1 }), P('tools', 'Tool kit', 'mail', 55, 30, { w: 7, size: 1 }),
  P('dumbbell', 'Dumbbells', 'mail', 48, 25, { w: 14, size: 1 }), P('camera', 'Camera', 'mail', 190, 120, { w: 1.5, size: 1, fragile: 1 }), P('kettle', 'Kettle', 'mail', 38, 20, { w: 2, size: 1 }), P('toy', 'Wooden train', 'mail', 26, 12, { w: 1.5, size: 1 }),
];
export const PROD = Object.fromEntries(PRODUCTS.map((p, i) => [p.id, Object.assign(p, { i })]));
