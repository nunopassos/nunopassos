import test from "node:test";
import assert from "node:assert/strict";
import { OLD_SAVE_KEY, SAVE_KEY, areas, houses, places, roads, distanceToLine, distanceToSegment, isWalkable, locationStatus, readProgress, recoverPosition } from "./world.js";

test("the river blocks wandering except across the bridge", () => {
  assert.equal(isWalkable(3, 8, []), false);
  assert.equal(isWalkable(3, 1, []), true);
  assert.equal(isWalkable(24, 1, []), false);
  assert.equal(isWalkable(-5, 5, [{ x: -5, z: 5, r: 1 }]), false);
  assert.equal(distanceToSegment(3, 4, [0, 0], [0, 0]), 5);
  assert.equal(isWalkable(-9.5, -3), false, "house corners are solid");
  assert.equal(isWalkable(-19, 2.25), false, "market stall is solid");
  assert.equal(isWalkable(15, -13), false, "grove basin is solid");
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
  const step = .25, min = -23, size = 185;
  const point = (index) => min + index * step;
  const publicGround = (x, z) => roads.some(({ points, width }) => distanceToLine(x, z, points) <= width / 2)
    || Object.values(areas).some((area) => Math.abs(x - area.x) <= area.width / 2 && Math.abs(z - area.z) <= area.depth / 2);
  const start = [Math.round((-18 - min) / step), Math.round((4 - min) / step)];
  const queue = [start], visited = new Set([start.join(",")]);
  const reached = [];
  for (let index = 0; index < queue.length; index++) {
    const [ix, iz] = queue[index], x = point(ix), z = point(iz);
    reached.push([x, z]);
    for (const [dx, dz] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nx = ix + dx, nz = iz + dz, key = `${nx},${nz}`;
      if (nx < 0 || nx >= size || nz < 0 || nz >= size || visited.has(key)) continue;
      if (!publicGround(point(nx), point(nz)) || !isWalkable(point(nx), point(nz))) continue;
      visited.add(key); queue.push([nx, nz]);
    }
  }
  for (const place of places) {
    assert.ok(reached.some(([x, z]) => Math.hypot(x - place.x, z - place.z) < 2.8), `${place.name} is not reachable from the square`);
  }
  for (const house of houses) {
    assert.ok(reached.some(([x, z]) => Math.hypot(x - house.x, z - (house.z + 1.64)) < 1.25), `Door at ${house.x}, ${house.z} is not reachable`);
  }
});

test("saved positions remain unchanged when safe and recover nearby when obstructed", () => {
  assert.deepEqual(recoverPosition(-18, 4), { x: -18, z: 4, moved: false });
  for (const [x, z] of [[10, 10], [13, 11], [-12, -5], [-19, 2.25], [15, -13], [3, 8]]) {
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
  assert.deepEqual(result, { x: -4, z: 5, palette: "rose", traces: [], quality: "high", waypoint: null, improvements: [false, false, false], economy: { inventory: { seeds: 3, turnips: 2, coins: 6 }, plots: [null, null, null] } });
  assert.equal(data.get(OLD_SAVE_KEY), old);
});

test("new saves are bounded and invalid trace and quality values are ignored", () => {
  const data = new Map([[SAVE_KEY, JSON.stringify({ x: 100, z: -100, traces: [0, 2, -1, 3, "1"], quality: "maximum", palette: "bad" })]]);
  assert.deepEqual(readProgress({ getItem: (key) => data.get(key) }), { x: 22, z: -22, palette: "fern", traces: [0, 2], quality: "high", waypoint: null, improvements: [false, false, false], economy: { inventory: { seeds: 3, turnips: 2, coins: 6 }, plots: [null, null, null] } });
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
  assert.equal(readProgress({ getItem: () => JSON.stringify({ waypoint: 6 }) }).waypoint, null);
});
