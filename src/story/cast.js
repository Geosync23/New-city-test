// Named residents of the story. Pure data. The simulation creates one real person per entry and gives them this key,
// so they can be met, followed and phoned like anybody else. `place` is where they work, `shift` in hours.
export const CAST = [
  { key: 'concierge', name: 'Barnaby Okafor', short: 'Barnaby', age: 61, sex: 'm', role: 'concierge', home: 'nearby', place: 'apartment', shift: [6, 22], seed: 1101 },
  { key: 'neighbour', name: 'Mina Castellan', short: 'Mina', age: 72, sex: 'f', role: 'resident', home: 'apartment', place: null, shift: null, seed: 1202 },
  { key: 'boss', name: 'Dot Fennimore', short: 'Dot', age: 54, sex: 'f', role: 'clerk', home: 'nearby', place: 'depot', shift: [6, 18], seed: 1303 },
  { key: 'loader', name: 'Tomasz Bielak', short: 'Tomasz', age: 38, sex: 'm', role: 'loader', home: 'nearby', place: 'depot', shift: [6, 16], seed: 1404 },
  { key: 'friend', name: 'Ravi Solano', short: 'Ravi', age: 29, sex: 'm', role: 'barista', home: 'nearby', place: 'cafe', shift: [7, 17], seed: 1505 },
  { key: 'fly', name: 'June Abara', short: 'June', age: 33, sex: 'f', role: 'stagehand', home: 'nearby', place: 'theatre', shift: [10, 22.5], seed: 1606 },
  { key: 'dancer', name: 'Teo Lind', short: 'Teo', age: 26, sex: 'm', role: 'dancer', home: 'apartment', place: 'theatre', shift: [10, 22.5], seed: 1707 },
  { key: 'grocer', name: 'Pia Halloran', short: 'Pia', age: 45, sex: 'f', role: 'grocer', home: 'nearby', place: 'grocery', shift: [7, 19], seed: 1808 },
];
export const castByKey = Object.fromEntries(CAST.map(c => [c.key, c]));
