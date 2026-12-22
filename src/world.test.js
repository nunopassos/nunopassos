import test from "node:test";
import assert from "node:assert/strict";
import { OLD_SAVE_KEY, SAVE_KEY, areas, bridge, buildings, clearForScenery, coast, coastX, coastalTrees, districts, forestTrees, groveBasin, houses, mapBounds, mapPosition, mountainHeight, obstacles, peaks, places, river, riverClearance, roads, roadWidths, signposts, sightlines, snowTrees, trees, worldBounds, distanceToLine, distanceToSegment, isWalkable, locationStatus, readProgress, recoverPosition } from "./world.js";

test("the river blocks wandering except across the bridge", () => {
  assert.equal(isWalkable(3, 8, []), false);
  assert.equal(isWalkable(3, 1, []), true);
  assert.equal(isWalkable(worldBounds.maxX + 1, 1, []), false);
  assert.equal(isWalkable(-5, 5, [{ x: -5, z: 5, r: 1 }]), false);
  assert.equal(distanceToSegment(3, 4, [0, 0], [0, 0]), 5);
  assert.equal(isWalkable(-9.5, -3), false, "house corners are solid");
  assert.equal(isWalkable(-19, 2.25), false, "market stall is solid");
  assert.equal(isWalkable(groveBasin.x, groveBasin.z), false, "grove basin is solid");
});

test("distance to a polyline handles empty, single and multiple segments", () => {
  assert.equal(distanceToLine(1, 2, []), Infinity);
  assert.equal(distanceToLine(1, 2, [[0, 0]]), Infinity);
  assert.equal(distanceToLine(3, 4, [[0, 0], [0, 5], [5, 5]]), 1);
});

test("the public paths are clear across their width and connect places and doorsteps", () => {
  for (const { name, points, width } of roads) {
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1], [endX, endZ] = points[i], dx = endX - x, dz = endZ - z;
      const length = Math.hypot(dx, dz), steps = Math.ceil(length * 10);
      for (let step = 0; step <= steps; step++) for (const side of [-.35, 0, .35]) {
        const px = x + dx * step / steps - dz / length * width * side;
        const pz = z + dz * step / steps + dx / length * width * side;
        assert.ok(isWalkable(px, pz), `${name} is blocked near ${px.toFixed(2)}, ${pz.toFixed(2)}`);
      }
    }
  }
  const step = .25, minX = worldBounds.minX, minZ = worldBounds.minZ;
  const width = Math.round((worldBounds.maxX - minX) / step) + 1, height = Math.round((worldBounds.maxZ - minZ) / step) + 1;
  const xAt = (index) => minX + index * step, zAt = (index) => minZ + index * step;
  const publicGround = (x, z) => roads.some(({ points, width }) => distanceToLine(x, z, points) <= width / 2)
    || Object.values(areas).some((area) => Math.abs(x - area.x) <= area.width / 2 && Math.abs(z - area.z) <= area.depth / 2);
  const start = [Math.round((-18 - minX) / step), Math.round((4 - minZ) / step)];
  const queue = [start], visited = new Set([start.join(",")]);
  const reached = [];
  for (let index = 0; index < queue.length; index++) {
    const [ix, iz] = queue[index], x = xAt(ix), z = zAt(iz);
    reached.push([x, z]);
    for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nx = ix + dx, nz = iz + dz, key = `${nx},${nz}`;
      if (nx < 0 || nx >= width || nz < 0 || nz >= height || visited.has(key)) continue;
      if (!publicGround(xAt(nx), zAt(nz)) || !isWalkable(xAt(nx), zAt(nz))) continue;
      visited.add(key); queue.push([nx, nz]);
    }
  }
  for (const place of places) {
    assert.ok(reached.some(([x, z]) => Math.hypot(x - place.x, z - place.z) < 2.8), `${place.name} is not reachable from the square`);
  }
  for (const building of [...houses, ...buildings]) {
    assert.ok(isWalkable(building.door.x, building.door.z), `Frontage at ${building.x}, ${building.z} is obstructed`);
    assert.ok(reached.some(([x, z]) => Math.hypot(x - building.door.x, z - building.door.z) < .6), `Frontage at ${building.x}, ${building.z} is not connected`);
    assert.ok(roads.some((path) => distanceToLine(building.door.x, building.door.z, path.points) <= path.width / 2 + .65), `No road reaches ${building.x}, ${building.z}`);
  }
});

test("districts and road hierarchy form the intended west-to-east settlement", () => {
  assert.deepEqual(districts.map(({ id }) => id), ["alpine", "foothills", "working", "quiet", "coast"]);
  for (let i = 1; i < districts.length; i++) assert.equal(districts[i - 1].maxX, districts[i].minX);
  for (const path of roads) assert.equal(path.width, roadWidths[path.type], path.name);
  assert.equal(roadWidths.spine, 2.6);
  assert.equal(roadWidths.lane, 1.8);
  assert.ok([1.1, 1.2].includes(roadWidths.doorstep) && [1.1, 1.2].includes(roadWidths.spur));
  assert.ok(buildings[0].x < bridge.x && buildings[1].x > bridge.x);
  assert.ok(Math.hypot(buildings[0].x - areas.garden.x, buildings[0].z - areas.garden.z) < 6);
  assert.ok(buildings[1].z > areas.grove.z + 5);
  assert.ok(trees.some(({ x, z }) => Math.abs(x - areas.grove.x) < 3 && z > areas.grove.z && z < buildings[1].z));
});

test("scenery and wayfinding respect shared roads, water, footprints and sightlines", () => {
  const scenery = [
    ...trees.map((tree) => [tree, 1.1 * tree.scale]),
    ...forestTrees.map((tree) => [tree, 1.3 * tree.scale]),
    ...snowTrees.map((tree) => [tree, 1.3 * tree.scale]),
    ...coastalTrees.map((tree) => [tree, 1.3 * tree.scale]),
    ...peaks.map((peak) => [peak, peak.size / 2]),
  ];
  for (const [object, radius] of scenery) assert.ok(clearForScenery(object.x, object.z, radius), `Invalid scenery at ${object.x}, ${object.z}`);
  assert.equal(clearForScenery(...roads[0].points[2], 1), false);
  assert.equal(clearForScenery(...river[5], 1), false);
  assert.equal(clearForScenery(buildings[1].x, buildings[1].z, 1), false);
  assert.equal(clearForScenery(...sightlines[1][1], .1), false);
  for (const sign of signposts) assert.equal(isWalkable(sign.x, sign.z), false);
});

test("gallery relocation safely recovers a previously valid position without losing progress", () => {
  const saved = { x: buildings[1].x, z: buildings[1].z, traces: [0, 2], waypoint: 11,
    improvements: [true, false, true], economy: { inventory: { seeds: 4, turnips: 3, coins: 8 } },
    warehouse: { unlocked: true, inventory: { seeds: 2, turnips: 1, coins: 3 } } };
  const loaded = readProgress({ getItem: (key) => key === SAVE_KEY ? JSON.stringify(saved) : null });
  const recovered = recoverPosition(loaded.x, loaded.z);
  assert.ok(recovered.moved && isWalkable(recovered.x, recovered.z));
  assert.ok(Math.hypot(recovered.x - loaded.x, recovered.z - loaded.z) < 3);
  assert.deepEqual(loaded.traces, saved.traces);
  assert.equal(loaded.waypoint, 11);
  assert.deepEqual(loaded.improvements, saved.improvements);
  assert.deepEqual(loaded.warehouse, saved.warehouse);
  assert.deepEqual(loaded.economy.inventory, saved.economy.inventory);
});

test("saved positions remain unchanged when safe and recover nearby when obstructed", () => {
  assert.deepEqual(recoverPosition(-18, 4), { x: -18, z: 4, moved: false });
  for (const [x, z] of [[10, 10], [13, 11], [-12, -5], [-19, 2.25], [groveBasin.x, groveBasin.z], [3, 8]]) {
    assert.equal(isWalkable(x, z), false);
    const recovered = recoverPosition(x, z);
    assert.equal(recovered.moved, true);
    assert.ok(isWalkable(recovered.x, recovered.z));
    assert.ok(Math.hypot(recovered.x - x, recovered.z - z) < 3);
  }
});

test("the old save only supplies a valid palette and remains untouched", () => {
  const old = JSON.stringify({ version: 2, x: 1200, traces: [{ x: 1 }], identity: { palette: "rose" } });
  const data = new Map([[OLD_SAVE_KEY, old]]);
  const result = readProgress({ getItem: (key) => data.get(key) });
  assert.deepEqual(result, { x: -4, z: 5, palette: "rose", traces: [], quality: "high", waypoint: null, improvements: [false, false, false], economy: { inventory: { seeds: 3, turnips: 2, coins: 6 }, plots: [null, null, null] }, warehouse: { unlocked: false, inventory: { seeds: 0, turnips: 0, coins: 0 } } });
  assert.equal(data.get(OLD_SAVE_KEY), old);
});

test("new saves are bounded and invalid trace and quality values are ignored", () => {
  const data = new Map([[SAVE_KEY, JSON.stringify({ x: 100, z: -100, traces: [0, 2, -1, 3, "1"], quality: "maximum", palette: "bad" })]]);
  assert.deepEqual(readProgress({ getItem: (key) => data.get(key) }), { x: 62, z: -33, palette: "fern", traces: [0, 2], quality: "high", waypoint: null, improvements: [false, false, false], economy: { inventory: { seeds: 3, turnips: 2, coins: 6 }, plots: [null, null, null] }, warehouse: { unlocked: false, inventory: { seeds: 0, turnips: 0, coins: 0 } } });
});

test("village improvements load individually and ignore non-boolean values", () => {
  const saved = JSON.stringify({ improvements: [true, "true", false] });
  assert.deepEqual(readProgress({ getItem: (key) => key === SAVE_KEY ? saved : null }).improvements, [true, false, false]);
  assert.deepEqual(readProgress({ getItem: () => null }).improvements, [false, false, false]);
});

test("waypoints load only valid locations and location status reflects position and traces", () => {
  const storage = { getItem: (key) => key === SAVE_KEY ? JSON.stringify({ waypoint: 2, traces: [2, 0, 2] }) : null };
  const progress = readProgress(storage);
  assert.equal(progress.waypoint, 2);
  assert.deepEqual(locationStatus(5, 4, 2, progress.traces), { distance: 10, direction: "east", traces: 2 });
  assert.equal(locationStatus(15, 14, 2, []).direction, "north");
  assert.equal(readProgress({ getItem: () => JSON.stringify({ waypoint: places.length }) }).waypoint, null);
});

test("the river descends from the snow through the existing bridge to the sea", () => {
  assert.ok(mountainHeight(river[0][0]) > 0);
  assert.ok(river.at(-1)[0] > coastX(river.at(-1)[1]));
  assert.ok(distanceToLine(bridge.x, bridge.z, river) < 1);
  assert.ok(mountainHeight(-50) > mountainHeight(-40));
  assert.equal(mountainHeight(-30), 0);
  assert.ok(riverClearance(river[0][0]) < riverClearance(-35));
  for (const [x, z] of [[-50, -24.5], [3, 8], [46, 20]]) assert.equal(isWalkable(x, z, []), false);
  for (let i = 1; i < river.length; i++) {
    assert.ok(mountainHeight(river[i][0]) <= mountainHeight(river[i - 1][0]), `River rises at segment ${i}`);
  }
});

test("the curved coast shares its geometry with the walkable boundary", () => {
  for (let i = 1; i < coast.length; i++) {
    const [x0, z0] = coast[i - 1], [x1, z1] = coast[i], z = (z0 + z1) / 2;
    assert.equal(coastX(z), (x0 + x1) / 2);
    if (z >= worldBounds.minZ && z <= worldBounds.maxZ) {
      assert.equal(isWalkable(coastX(z) + .1, z, []), false);
      assert.equal(isWalkable(coastX(z) - .5, z, []), distanceToLine(coastX(z) - .5, z, river) >= 2.65);
      assert.equal(isWalkable(57, z, []), distanceToLine(57, z, river) >= 2.65);
    }
  }
});

test("map positions cover the shared bounds and region waypoints survive reload", () => {
  assert.deepEqual(mapPosition(mapBounds.minX, mapBounds.minZ), { x: 0, y: 0 });
  assert.deepEqual(mapPosition(mapBounds.maxX, mapBounds.maxZ), { x: 1, y: 1 });
  for (const index of [6, 7, 8, 9, 10, 11]) {
    const place = places[index], position = mapPosition(place.x, place.z);
    assert.ok(position.x > 0 && position.x < 1 && position.y > 0 && position.y < 1);
    const saved = { x: place.x, z: place.z, waypoint: index, improvements: [true, false, true], economy: { inventory: { seeds: 7, turnips: 3, coins: 9 }, plots: [null, null, null] } };
    const loaded = readProgress({ getItem: (key) => key === SAVE_KEY ? JSON.stringify(saved) : null });
    assert.equal(loaded.x, place.x);
    assert.equal(loaded.z, place.z);
    assert.equal(loaded.waypoint, index);
    assert.deepEqual(loaded.improvements, saved.improvements);
    assert.deepEqual(loaded.economy, saved.economy);
    assert.equal(recoverPosition(loaded.x, loaded.z).moved, false);
  }
});

test("the forest clearing connects the village and mountains and obstructed old positions recover", () => {
  const forest = places.find((place) => place.kind === "forest");
  assert.ok(forest.x < areas.square.x && forest.x > places[6].x);
  assert.ok(forestTrees.length > 10);
  const tree = forestTrees[0], recovered = recoverPosition(tree.x, tree.z);
  assert.equal(recovered.moved, true);
  assert.ok(isWalkable(recovered.x, recovered.z));
  assert.ok(Math.hypot(recovered.x - tree.x, recovered.z - tree.z) < 3);
});

test("new buildings recover previously walkable saved positions nearby", () => {
  const oldRiver = river.slice(6, 13);
  const oldObstacles = obstacles.filter((obstacle) => !buildings.some((building) => building.x === obstacle.x && building.z === obstacle.z));
  let displaced = 0;
  for (let x = -22; x <= 22; x += .5) for (let z = -22; z <= 22; z += .5) {
    const onBridge = x > bridge.x - bridge.length / 2 && x < bridge.x + bridge.length / 2
      && Math.abs(z - bridge.z) < bridge.width / 2 - bridge.clearance;
    const wasClear = (distanceToLine(x, z, oldRiver) >= 2.65 || onBridge)
      && !oldObstacles.some((item) => item.r !== undefined
        ? Math.hypot(x - item.x, z - item.z) < item.r + .4
        : Math.abs(x - item.x) < item.halfWidth + .4 && Math.abs(z - item.z) < item.halfDepth + .4);
    if (wasClear && !isWalkable(x, z)) {
      displaced++;
      assert.ok(buildings.some((building) => Math.abs(x - building.x) < building.width / 2 + .4 && Math.abs(z - building.z) < building.depth / 2 + .4));
      const recovered = recoverPosition(x, z);
      assert.ok(recovered.moved && isWalkable(recovered.x, recovered.z));
      assert.ok(Math.hypot(recovered.x - x, recovered.z - z) < 3);
    }
  }
  assert.ok(displaced > 0);
});
