import { readEconomy, readWarehouse } from "./economy.js";

export const SAVE_KEY = "wanderlight-village-3d-v1";
export const OLD_SAVE_KEY = "wanderlight-valley-v1";
export const worldBounds = { minX: -62, maxX: 62, minZ: -33, maxZ: 27 };
export const mapBounds = { minX: -65, maxX: 65, minZ: -36, maxZ: 30 };
export const districts = [
  { id: "alpine", name: "Alpine Catchment", minX: -62, maxX: -33, origin: { x: -50, z: 1 } },
  { id: "foothills", name: "Pinewood Foothills", minX: -33, maxX: -23, origin: { x: -27, z: 8 } },
  { id: "working", name: "Working Village", minX: -23, maxX: 3.4, origin: { x: -18, z: 4 } },
  { id: "quiet", name: "Quiet Quarter & Orchard", minX: 3.4, maxX: 30, origin: { x: 15, z: -13 } },
  { id: "coast", name: "Dunes & Sunshore", minX: 30, maxX: 62, origin: { x: 46, z: 4 } },
];
const district = Object.fromEntries(districts.map((zone) => [zone.id, zone]));
const offset = (anchor, x = 0, z = 0) => ({ x: anchor.x + x, z: anchor.z + z });
const point = (anchor, x = 0, z = 0) => [anchor.x + x, anchor.z + z];
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
export const coast = [[60,-36],[59,-28],[60,-20],[62,-12],[61,-4],[59,4],[58.5,12],[57.8,20],[60,24],[62,27],[61,30]];
export const river = [[-57.5, -23], [-47, -26], [-35, -28], [-22, -29], [-10, -29], [1, -28], [4, -24], [3, -15], [4, -8], [3, 0], [4, 8], [3, 16], [5, 24], [7, 28], [24, 28], [34, 23], [46, 20], [70, 20]];
export const bridge = { x: 3.4, z: 1, length: 7.6, width: 3.2, clearance: .4 };
export const areas = {
  square: { ...district.working.origin, width: 7.4, depth: 6.4 },
  garden: { ...offset(district.working.origin, 13, 10), width: 5.5, depth: 4.4 },
  grove: { ...offset(district.quiet.origin, 4, -6), width: 6.3, depth: 6.3 },
  green: { ...offset(district.quiet.origin, 4, 10.6), width: 5, depth: 3 },
};
const makeBuilding = (anchor, dx, dz, extra = {}) => {
  const position = offset(anchor, dx, dz);
  const width = 4.5, depth = 3.5;
  return { ...position, width, depth, door: offset(position, 0, depth / 2 + .9), ...extra };
};
export const houses = [
  makeBuilding(areas.square, 6, -9, { roof: 0xa65740 }),
  makeBuilding(areas.square, 13, -10, { roof: 0x6f8060 }),
  makeBuilding(areas.square, 6, 4, { roof: 0xb06d4d }),
  makeBuilding(district.quiet.origin, -2, 8, { roof: 0xb77956 }),
  makeBuilding(district.quiet.origin, 5, 19, { roof: 0x728566 }),
];
export const buildings = [
  makeBuilding(areas.garden, 1, -5, { kind: "warehouse" }),
  makeBuilding(district.quiet.origin, 4, 7, { kind: "gallery" }),
];
export const stall = { ...offset(areas.square, -1, -1.75), width: 3.5, depth: 1.9 };
export const marketCrate = { ...offset(areas.square, 2.5, 1.7), width: 1.15, depth: .9 };
export const groveBasin = { ...offset(areas.grove), width: 1.65, depth: 1.65 };
export const well = { ...offset(areas.square, 11.5, .5), r: .8 };
export const gardenPlots = [-1.5, 0, 1.5].map((x) => offset(areas.garden, x, 0));
export const signposts = [
  { ...offset(district.alpine.origin, 6, 4.5), r: .25, color: 0xb9dbd5 },
  { ...offset(district.foothills.origin, -4, -2.2), r: .25, color: 0x72966c },
  { ...offset(areas.square, -4, -2), r: .25, color: 0xc98e69 },
  { ...offset(bridge, 4.6, 2.4), r: .25, color: 0x87b2a1 },
  { ...offset(district.coast.origin, -15, 1.3), r: .25, color: 0xe7c581 },
];
export const sightlines = [
  [point(bridge, 3.6, 0), point(bridge, 5.6, 0)],
  [point(buildings[1].door), point(buildings[1].door, 0, 2)],
  [point(areas.grove, 0, 2.4), point(areas.grove, 5, 9.4)],
];
export const roadWidths = { spine: 2.6, lane: 1.8, spur: 1.2, doorstep: 1.1 };
const road = (name, type, points, terrain) => ({ name, type, width: roadWidths[type], points, ...(terrain ? { terrain } : {}) });
const w = (x, z) => point(areas.square, x, z);
const q = (x, z) => point(district.quiet.origin, x, z);
const f = (x, z) => point(district.foothills.origin, x, z);
const a = (x, z) => point(district.alpine.origin, x, z);
const c = (x, z) => point(district.coast.origin, x, z);
export const roads = [
  road("Primary spine", "spine", [w(2.4,-1.3), w(4.2,-2.7), w(8.5,-3), w(15,-3), point(bridge,-3.4,0), point(bridge,3.6,0), q(-6,14)]),
  road("Northwest doorstep", "doorstep", [w(6,-3), point(houses[0].door)]),
  road("North doorstep", "doorstep", [w(13,-3), point(houses[1].door)]),
  road("Well path", "spur", [w(10,-3), point(well,-1.3,-1.5), point(well,-1.3,-1.1)]),
  road("Supply lane", "lane", [w(0,2.5), w(1,6), w(5,8), w(9,8), point(areas.garden,-2,-1.6)]),
  road("Warehouse frontage", "spur", [point(areas.garden,-2,-1.6), point(buildings[0].door)]),
  road("South doorstep", "doorstep", [w(6,8), point(houses[2].door)]),
  road("Orchard lane", "lane", [q(-6,14), q(-4,14), q(-2,16), q(0,17), q(1.5,18.3), q(1.5,22.25), q(5,22.25)]),
  road("Orchard walk", "spur", [q(-2,16), q(-3,18.5), q(-3.5,20)]),
  road("Grove lane", "lane", [q(-6,14), q(-5.6,10), q(-5.6,5.5), q(-4,3), q(-3,-1), point(areas.grove,-3,2.5), point(areas.grove,0,2.4)]),
  road("East doorstep", "doorstep", [q(-5.6,11), point(houses[3].door, 0, .35)]),
  road("Gallery frontage", "spur", [point(houses[3].door, 0, .35), q(1,11), point(buildings[1].door)]),
  road("Forest road", "lane", [w(-3.5,0), f(0,-4), f(-3.5,-4.5)], "forest"),
  road("Mountain approach", "lane", [f(-3.5,-4.5), f(-6,-5), a(11,2), a(6,2)], "snow"),
  road("Forest clearing path", "spur", [f(0,-4), f(-1,-2.5), f(0,0)], "forest"),
  road("Mountain trail", "lane", [a(6,2), a(1,2), a(-3,0), a(-4,-3)], "snow"),
  road("Headwaters trail", "spur", [a(-4,-3), a(-6,-6), a(-5,-10), a(-4,-13)], "snow"),
  road("Coast approach", "lane", [q(5,22.25), c(-21,5.25), c(-16,4), c(-11,2), c(-7,2)], "sand"),
  road("Beach walk", "spur", [c(-7,2), c(-1,2), c(4,-1), c(8,0), c(10.5,3)], "sand"),
];
const peakCandidates = [[-10,-25,5.5,7],[3,-17,6.4,8.5],[-11,-14,6,7.5],[-4,13,6.8,8],[12,15,5.8,6.8]]
  .map(([x,z,size,height]) => ({ ...offset(district.alpine.origin, x, z), size, height }));
const footprint = (item) => ({ ...item, halfWidth: item.width / 2, halfDepth: item.depth / 2 });
const builtFootprints = [...houses, ...buildings, stall, marketCrate, groveBasin].map(footprint);
const publicAreas = Object.values(areas).map(footprint);
export function clearForScenery(x, z, radius = .8, extra = []) {
  return x - radius >= worldBounds.minX && x + radius <= worldBounds.maxX
    && z - radius >= worldBounds.minZ && z + radius <= worldBounds.maxZ
    && x + radius < coastX(z) - .4
    && distanceToLine(x, z, river) >= riverClearance(x) + radius
    && roads.every(({ points, width }) => distanceToLine(x, z, points) >= width / 2 + radius + .4)
    && sightlines.every((line) => distanceToLine(x, z, line) >= radius + .6)
    && [...builtFootprints, ...publicAreas, ...signposts, ...extra].every((item) => item.r !== undefined
      ? Math.hypot(x - item.x, z - item.z) >= radius + item.r
      : Math.abs(x - item.x) >= item.halfWidth + radius || Math.abs(z - item.z) >= item.halfDepth + radius);
}
export const peaks = peakCandidates.filter(({ x, z, size }) => clearForScenery(x, z, size / 2));
const peakFootprints = peaks.map(({ x, z, size }) => ({ x, z, halfWidth: size / 2, halfDepth: size / 2 }));
const scenicTrees = (anchor, candidates, make, radius) => candidates.map(([x, z], index) => ({ ...offset(anchor, x, z), ...make(index) }))
  .filter((tree) => clearForScenery(tree.x, tree.z, radius(tree), [...peakFootprints, well]));
export const trees = [
  ...scenicTrees(district.working.origin, [[-2,-22],[2,-23],[-3,-14],[0,-10],[-4,-7],[-4,6],[0,10],[-2,15],[7,-19],[11,-21],[16,-20],[17,-14],[17,9],[11,13],[8,16],[19,16]],
    (i) => ({ scale: .85 + (i % 3) * .13, autumn: i % 5 === 0, orchard: false }), (t) => 1.1 * t.scale),
  ...scenicTrees(district.quiet.origin, [[-6,-6],[-1,-5],[4,-6],[5,2],[6,0],[7,2],[5,3.3],[0,30],[5,33],[-8,32]],
    (i) => ({ scale: .85 + (i % 3) * .13, autumn: i % 5 === 0, orchard: false }), (t) => 1.1 * t.scale),
  ...scenicTrees(areas.grove, [[-4.8,4.2],[0,5],[2.5,5],[4.8,3],[-4.8,-2],[4.8,-2]],
    (i) => ({ scale: [.9,1,1.05][i % 3], autumn: false, orchard: false }), (t) => 1.1 * t.scale),
  ...scenicTrees(district.quiet.origin, [[-5,23],[-2,24],[-3,26]],
    () => ({ scale: .9, autumn: false, orchard: true }), (t) => 1.1 * t.scale),
];
export const snowTrees = scenicTrees(district.alpine.origin, [[16,-13],[10,-10],[-9,-20],[-10,-4],[-10,6],[-6,7],[4,10],[18,11],[2,17],[15,21],[8,19],[-9,21]],
  (i) => ({ scale: [.8, 1, 1.15][i % 3] }), (t) => 1.3 * t.scale);
export const forestTrees = scenicTrees(district.foothills.origin, [[3,-24],[1,-21],[-2,-24],[-5,-22],[2,-17],[-2,-18],[-6,-17],[1,-13],[-4,-13],[-8,-13],[3,3],[-1,5],[-4,2],[-8,6],[2,8],[-2,9],[-5,10],[-9,9]],
  (i) => ({ scale: [.85, 1, 1.15][i % 3] }), (t) => 1.3 * t.scale);
export const coastalTrees = scenicTrees(district.coast.origin, [[-15,-20],[-7,-20],[2,-18],[8,-14],[8,10],[0,11],[-10,11],[-17,14]],
  (i) => ({ scale: i % 3 === 0 ? .8 : 1 }), (t) => 1.3 * t.scale);
export const obstacles = [
  ...builtFootprints,
  ...trees.map(({ x, z, scale }) => ({ x, z, r: .65 * scale })),
  ...peaks.map(({ x, z, size }) => ({ x, z, halfWidth: size / 2, halfDepth: size / 2 })),
  ...snowTrees.map(({ x, z }) => ({ x, z, r: .65 })),
  ...forestTrees.map(({ x, z, scale }) => ({ x, z, r: .65 * scale })),
  ...coastalTrees.map(({ x, z }) => ({ x, z, r: .6 })),
  well, ...signposts,
];
export const paletteNames = ["fern", "blue", "rose", "moss"];
export const sites = [
  { ...well, name: "Village well", note: "The old stones are warm in the sun", action: "Leave a flower by the well", kind: "flower", resident: "Mara", dialogue: "Mara: For the warehouse code, count the garden plots, our three neighbors, the river bridges, and the sides of the square. One digit each, in that order.", improvement: "flower bed", make: "Plant a flower bed", remove: "Lift the flower bed" },
  { ...offset(bridge, -2.4, 3), name: "Willowmere Bridge", note: "The river carries the light away", action: "Leave a light by the river", kind: "light", resident: "Ren", dialogue: "Ren: I watch the river from here. A little color makes the crossing feel like home.", improvement: "bridge bunting", make: "Hang bridge bunting", remove: "Take down the bunting" },
  { ...offset(district.quiet.origin, 0, 17), name: "Orchard path", note: "A soft place beneath the trees", action: "Leave a flower by the path", kind: "flower", resident: "Ari", dialogue: "Ari: The orchard is lovely for doing nothing at all. Stay as long as you like.", improvement: "orchard bench", make: "Place an orchard bench", remove: "Put away the bench" },
];
export const places = [
  ...sites,
  { x: areas.square.x, z: areas.square.z, name: "Market square", note: "A little market beside the village road", kind: "market", action: "Browse the market" },
  { x: areas.garden.x, z: areas.garden.z, name: "Garden plots", note: "Three shared plots for growing turnips", kind: "farm", action: "Tend the garden" },
  { x: areas.grove.x, z: areas.grove.z, name: "Quiet grove", note: "A non-denominational place for quiet reflection", kind: "grove", action: "Pause at the grove" },
  { ...district.alpine.origin, name: "Frostpine overlook", note: "A snowy trail among the mountain pines", kind: "mountain", action: "Enjoy the mountain view", reflection: "Snow rests on the pines. The mountain trail is yours to wander." },
  { ...district.coast.origin, name: "Sunshore beach", note: "Warm sand and a quiet stretch of coast", kind: "beach", action: "Pause by the sea", reflection: "Sunlight falls on the shore. Stay as long as you like." },
  { ...offset(district.alpine.origin, -4, -13), name: "Headwaters trail", note: "A quiet viewpoint above the mountain stream", kind: "spring", action: "Listen to the stream", reflection: "The mountain stream gathers below the snow and finds its way toward the village." },
  { ...district.foothills.origin, name: "Pinewood clearing", note: "A sheltered clearing between village and mountain", kind: "forest", action: "Pause in the forest", reflection: "The pines shelter a quiet clearing. Beyond them, the trail climbs toward the snow." },
  { ...buildings[0].door, name: "Village warehouse", note: "A shared store on the market-to-garden lane", kind: "warehouse", action: "Visit the warehouse" },
  { ...buildings[1].door, name: "Little gallery", note: "A riverside collection on the east bank", kind: "gallery", action: "Visit the gallery" },
];

export function mountainHeight(x) {
  return Math.min(3.75, Math.max(0, -31 - x) * .12);
}
export function riverClearance(x) {
  return 1.4 + 1.25 * clamp((x + 57.5) / 22.5, 0, 1);
}
export function coastX(z) {
  for (let i = 1; i < coast.length; i++) {
    const [x0, z0] = coast[i - 1], [x1, z1] = coast[i];
    if (z <= z1) return x0 + (x1 - x0) * clamp((z - z0) / (z1 - z0), 0, 1);
  }
  return coast.at(-1)[0];
}
export function mapPosition(x, z) {
  return { x: (x - mapBounds.minX) / (mapBounds.maxX - mapBounds.minX), y: (z - mapBounds.minZ) / (mapBounds.maxZ - mapBounds.minZ) };
}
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
  let distance = Infinity;
  for (let i = 1; i < points.length; i++) distance = Math.min(distance, distanceToSegment(x, z, points[i - 1], points[i]));
  return distance;
}
export function isWalkable(x, z, blocked = obstacles) {
  if (x < worldBounds.minX || x > worldBounds.maxX || z < worldBounds.minZ || z > worldBounds.maxZ) return false;
  if (x > coastX(z) - .4) return false;
  const onBridge = x > bridge.x - bridge.length / 2 && x < bridge.x + bridge.length / 2
    && Math.abs(z - bridge.z) < bridge.width / 2 - bridge.clearance;
  if (distanceToLine(x, z, river) < riverClearance(x) && !onBridge) return false;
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
  throw new Error("No walkable position is available in the world.");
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
    x: Number.isFinite(saved?.x) ? clamp(saved.x, worldBounds.minX, worldBounds.maxX) : -4,
    z: Number.isFinite(saved?.z) ? clamp(saved.z, worldBounds.minZ, worldBounds.maxZ) : 5,
    palette: paletteNames.includes(palette) ? palette : "fern",
    traces: Array.isArray(saved?.traces) ? saved.traces.filter((item) => Number.isInteger(item) && item >= 0 && item < sites.length).slice(-30) : [],
    quality: saved?.quality === "low" ? "low" : "high",
    waypoint: Number.isInteger(saved?.waypoint) && saved.waypoint >= 0 && saved.waypoint < places.length ? saved.waypoint : null,
    improvements: sites.map((_, index) => Array.isArray(saved?.improvements) && saved.improvements[index] === true),
    economy: readEconomy(saved?.economy),
    warehouse: readWarehouse(saved?.warehouse),
  };
}
