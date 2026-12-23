// Growing the town without breaking saves. The simulation stores plain indices (building 17, spot 402). Rules for whoever adds to the map:
// 1. never rename or reorder an id that has been published, 2. new places go to the END of their list, with the prefix of their district,
// 3. raise VERSION when anything is added, then run `node test/world/registry.test.mjs --write` once to publish the new order.
export const VERSION = 3;
/** the town as it stands and the ground that is kept free for what comes next. `open` districts exist, the others are only planned */
export const DISTRICTS = [
  { id: 'oldtown', name: 'Old Town', prefix: '', open: true, bounds: { x0: -210, z0: -210, x1: 210, z1: 210 } },
  { id: 'harbour', name: 'The Harbour', prefix: 'h.', open: false, bounds: { x0: 230, z0: -20, x1: 520, z1: 260 }, gate: { x: 212.7, y: 4.75, z: 120, yaw: -Math.PI / 2, lanes: 'exit' }, rail: { x: 330, y: 11, z: 120, station: 'st.harbour' }, ideas: ['quay with cranes', 'fish auction', 'lighthouse', 'dry dock', 'sailors\' chapel'] },
];
/** order: names of a list, as stored with a save. Returns for every old index the index of today, -1 where a thing is gone */
export function remap(old, now) { const at = new Map(now.map((id, i) => [id, i])); return Int32Array.from(old, id => at.get(id) ?? -1); }
export const districtOf = (x, z) => DISTRICTS.find(d => x >= d.bounds.x0 && x <= d.bounds.x1 && z >= d.bounds.z0 && z <= d.bounds.z1) || null;
