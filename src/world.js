import { readEconomy } from "./economy.js";

export const SAVE_KEY = "wanderlight-village-3d-v1";
export const OLD_SAVE_KEY = "wanderlight-valley-v1";
export const river = [[4, -24], [3, -15], [4, -8], [3, 0], [4, 8], [3, 16], [5, 24]];
export const bridge = { x: 3.4, z: 1, length: 7.6, width: 3.2, clearance: .4 };
export const roads = [
  { name: "Main street", width: 2.6, points: [[-15.6, 2.7], [-13.8, 1.3], [-9.5, 1], [-3, 1], [0, 1], [7, 1], [9, 1]] },
  { name: "Northwest doorstep", width: 1.1, points: [[-12, 1], [-12, -2.35]] },
  { name: "North doorstep", width: 1.1, points: [[-5, 1], [-5, -3.35]] },
  { name: "Well path", width: 1.2, points: [[-8, 1], [-7.8, 3], [-7.8, 3.4]] },
  { name: "Garden lane", width: 1.8, points: [[-18, 6.5], [-17, 10], [-13, 12], [-9, 12], [-7, 12.4]] },
  { name: "South doorstep", width: 1.1, points: [[-12, 12], [-12, 10.65]] },
  { name: "Orchard lane", width: 1.8, points: [[9, 1], [11, 1], [13, 3], [15, 4], [16.5, 5.3], [16.5, 9.25], [20, 9.25]] },
  { name: "Orchard walk", width: 1.2, points: [[13, 3], [12, 5.5], [11.5, 7]] },
  { name: "Grove path", width: 1.6, points: [[9, 1], [9.4, -3], [9.4, -7.5], [11, -10], [13, -10.7]] },
  { name: "East doorstep", width: 1.1, points: [[9.4, -2], [13, -2]] },
];
export const houses = [
  { x: -12, z: -5, roof: 0xa65740 },
  { x: -5, z: -6, roof: 0x6f8060 },
  { x: -12, z: 8, roof: 0xb06d4d },
  { x: 13, z: -5, roof: 0xb77956 },
  { x: 20, z: 6, roof: 0x728566 },
];
export const areas = {
  square: { x: -18, z: 4, width: 7.4, depth: 6.4 },
  garden: { x: -5, z: 14, width: 5.5, depth: 4.4 },
  grove: { x: 15, z: -13, width: 6.3, depth: 6.3 },
};
export const stall = { x: -19, z: 2.25, width: 3.5, depth: 1.9 };
export const marketCrate = { x: -15.5, z: 5.7, width: 1.15, depth: .9 };
export const groveBasin = { x: 15, z: -13, width: 1.65, depth: 1.65 };
export const trees = [[-20,-18],[-16,-19],[-21,-10],[-18,-6],[-22,-3],[-22,10],[-18,14],[-20,19],[-11,-15],[-7,-17],[-2,-16],[-1,-10],[-1,13],[-7,17],[-10,20],[9,-19],[14,-17],[19,-19],[20,-11],[10,-12],[21,-2],[22,12],[12,13],[15,17],[20,20],[7,19],[-1,20]]
  .map(([x, z], index) => ({ x, z, scale: .85 + (index % 3) * .13, autumn: index % 5 === 0, orchard: x === 12 && z === 13 }))
  .filter(({ x, z }) => x !== 10 || z !== -12)
  .concat([{ x: 10, z: 10, scale: .9, autumn: false, orchard: true }, { x: 13, z: 11, scale: .9, autumn: false, orchard: true }]);
export const obstacles = [
  ...houses.map(({ x, z }) => ({ x, z, halfWidth: 2.25, halfDepth: 1.75 })),
  ...[stall, marketCrate, groveBasin].map(({ x, z, width, depth }) => ({ x, z, halfWidth: width / 2, halfDepth: depth / 2 })),
  ...trees.map(({ x, z, scale }) => ({ x, z, r: .65 * scale })),
  { x: -6.5, z: 4.5, r: .8 },
];
export const paletteNames = ["fern", "blue", "rose", "moss"];
export const sites = [
  { x: -6.5, z: 4.5, name: "Village well", note: "The old stones are warm in the sun", action: "Leave a flower by the well", kind: "flower", resident: "Mara", dialogue: "Mara: I like to meet the morning here. There's always room for another flower.", improvement: "flower bed", make: "Plant a flower bed", remove: "Lift the flower bed" },
  { x: 1, z: 4, name: "Willowmere Bridge", note: "The river carries the light away", action: "Leave a light by the river", kind: "light", resident: "Ren", dialogue: "Ren: I watch the river from here. A little color makes the crossing feel like home.", improvement: "bridge bunting", make: "Hang bridge bunting", remove: "Take down the bunting" },
  { x: 15, z: 4, name: "Orchard path", note: "A soft place beneath the trees", action: "Leave a flower by the path", kind: "flower", resident: "Ari", dialogue: "Ari: The orchard is lovely for doing nothing at all. Stay as long as you like.", improvement: "orchard bench", make: "Place an orchard bench", remove: "Put away the bench" },
];
export const places = [
  ...sites,
  { x: areas.square.x, z: areas.square.z, name: "Market square", note: "A little market beside the village road", kind: "market", action: "Browse the market" },
  { x: areas.garden.x, z: areas.garden.z, name: "Garden plots", note: "Three shared plots for growing turnips", kind: "farm", action: "Tend the garden" },
  { x: areas.grove.x, z: areas.grove.z, name: "Quiet grove", note: "A non-denominational place for quiet reflection", kind: "grove", action: "Pause at the grove" },
];
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export function locationStatus(x, z, index, traces) {
  const site = places[index];
  const dx = site.x - x, dz = site.z - z;
  const distance = Math.hypot(dx, dz);
  const direction = ["north", "northeast", "east", "southeast", "south", "southwest", "west", "northwest"][(Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) + 8) % 8];
  return { distance, direction, traces: traces.filter((value) => value === index).length };
}
export function distanceToSegment(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1];
  const lengthSquared = dx * dx + dz * dz;
  const t = lengthSquared ? clamp(((x - a[0]) * dx + (z - a[1]) * dz) / lengthSquared, 0, 1) : 0;
  return Math.hypot(x - a[0] - t * dx, z - a[1] - t * dz);
}
export function distanceToLine(x, z, points) {
  return Math.min(...points.slice(1).map((point, index) => distanceToSegment(x, z, points[index], point)));
}
export function isWalkable(x, z, blocked = obstacles) {
  if (Math.abs(x) > 23 || Math.abs(z) > 23) return false;
  const onBridge = x > bridge.x - bridge.length / 2 && x < bridge.x + bridge.length / 2
    && Math.abs(z - bridge.z) < bridge.width / 2 - bridge.clearance;
  if (distanceToLine(x, z, river) < 2.65 && !onBridge) return false;
  return !blocked.some((item) => item.r !== undefined
    ? Math.hypot(x - item.x, z - item.z) < item.r + .4
    : Math.abs(x - item.x) < item.halfWidth + .4 && Math.abs(z - item.z) < item.halfDepth + .4);
}
export function recoverPosition(x, z, blocked = obstacles) {
  if (isWalkable(x, z, blocked)) return { x, z, moved: false };
  for (let radius = .25; radius <= 48; radius += .25) {
    const steps = Math.max(16, Math.ceil(2 * Math.PI * radius / .25));
    for (let step = 0; step < steps; step++) {
      const angle = 2 * Math.PI * step / steps, nx = x + Math.cos(angle) * radius, nz = z + Math.sin(angle) * radius;
      if (isWalkable(nx, nz, blocked)) return { x: nx, z: nz, moved: true };
    }
  }
  throw new Error("No walkable position is available in the village.");
}
function readJSON(storage, key) {
  try { return JSON.parse(storage.getItem(key) || "null"); }
  catch (error) { console.warn(`Wanderlight could not read ${key}.`, error); return null; }
}
export function readProgress(storage) {
  const saved = readJSON(storage, SAVE_KEY);
  const old = readJSON(storage, OLD_SAVE_KEY);
  const palette = saved?.palette || old?.identity?.palette;
  return {
    x: Number.isFinite(saved?.x) ? clamp(saved.x, -22, 22) : -4,
    z: Number.isFinite(saved?.z) ? clamp(saved.z, -22, 22) : 5,
    palette: paletteNames.includes(palette) ? palette : "fern",
    traces: Array.isArray(saved?.traces) ? saved.traces.filter((item) => Number.isInteger(item) && item >= 0 && item < sites.length).slice(-30) : [],
    quality: saved?.quality === "low" ? "low" : "high",
    waypoint: Number.isInteger(saved?.waypoint) && saved.waypoint >= 0 && saved.waypoint < places.length ? saved.waypoint : null,
    improvements: sites.map((_, index) => Array.isArray(saved?.improvements) && saved.improvements[index] === true),
    economy: readEconomy(saved?.economy),
  };
}
