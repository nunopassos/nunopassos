import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { SAVE_KEY, districts, river, riverClearance, bridge, roads, houses, buildings, trees, peaks, snowTrees, forestTrees, coastalTrees, coast, coastX, mapBounds, mapPosition, mountainHeight, areas, stall, marketCrate, groveBasin, gardenPlots, well, signposts, sites, places, distanceToLine, isWalkable, recoverPosition, locationStatus, readProgress } from "./world.js";
import { GROW_MS, TRADES, WAREHOUSE_ITEMS, plotState, plant, harvest, trade, unlockWarehouse, transferWarehouse } from "./economy.js";
import "./style.css";

const $ = (selector) => document.querySelector(selector);
const clamp = THREE.MathUtils.clamp;
const palettes = { fern: 0x527c70, blue: 0x6b7896, rose: 0xa17776, moss: 0x89935b };

const progress = readProgress(localStorage);
function save() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ x: player.position.x, z: player.position.z, palette: progress.palette, traces: progress.traces, quality: progress.quality, waypoint: progress.waypoint, improvements: progress.improvements, economy: progress.economy, warehouse: progress.warehouse }));
  } catch (error) {
    console.warn("Wanderlight memories could not be saved.", error);
    toast("Your browser could not save this visit.");
  }
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xb7d4be);
scene.fog = new THREE.Fog(0xb7d4be, 38, 82);
const camera = new THREE.OrthographicCamera(-12, 12, 8, -8, 0.1, 120);
let renderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "low-power" });
} catch (error) {
  $("#loading").textContent = "This village needs WebGL. Please enable graphics acceleration and reload.";
  throw error;
}
renderer.setPixelRatio(1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.domElement.setAttribute("aria-hidden", "true");
$("#world").append(renderer.domElement);
scene.add(new THREE.HemisphereLight(0xffefd0, 0x708c6a, 2.1));
const sun = new THREE.DirectionalLight(0xffe6b2, 1.8);
sun.position.set(-12, 25, 16);
scene.add(sun);

const staticParts = new Map();
const boxGeometry = new THREE.BoxGeometry(1, 1, 1);
const peakGeometry = new THREE.ConeGeometry(1, 1, 4).rotateY(Math.PI / 4);
const materials = new Map();
materials.set(0xd8e9e9, new THREE.MeshBasicMaterial({ color: 0xd8e9e9 }));
materials.set(0xe4efea, new THREE.MeshBasicMaterial({ color: 0xe4efea, side: THREE.DoubleSide }));
materials.set(0xe6f0ed, new THREE.MeshBasicMaterial({ color: 0xe6f0ed, side: THREE.DoubleSide }));
materials.set(0xb5c9c4, new THREE.MeshBasicMaterial({ color: 0xb5c9c4 }));
materials.set(0x71868b, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
function mountainMesh() {
  const base = [[-.5,0,-.4],[-.12,0,-.5],[.4,0,-.48],[.5,0,0],[.4,0,.5],[-.15,0,.5],[-.5,0,.3]];
  const middle = [[-.34,.38,-.23],[-.13,.53,-.30],[.23,.37,-.31],[.34,.42,0],[.26,.32,.28],[-.14,.45,.32],[-.32,.32,.18]];
  const high = [[-.17,1,-.08],[.20,.76,.14]];
  const sides = [0,0,1,1,1,0,0], faces = [];
  for (let i = 0; i < base.length; i++) {
    const j = (i + 1) % base.length;
    faces.push([base[i], middle[i], base[j]], [base[j], middle[i], middle[j]], [middle[i], high[sides[i]], middle[j]]);
    if (sides[i] !== sides[j]) faces.push([middle[j], high[sides[i]], high[sides[j]]]);
  }
  const rockPositions = [], rockColors = [], capPositions = [];
  const tones = [new THREE.Color(0x6f8790), new THREE.Color(0x849ca3), new THREE.Color(0x5d7782), new THREE.Color(0x91a7a9)];
  for (const [index, face] of faces.entries()) {
    for (const point of face) { rockPositions.push(...point); rockColors.push(...tones[index % tones.length].toArray()); }
    const clipped = [];
    for (let i = 0; i < face.length; i++) {
      const a = face[i], b = face[(i + 1) % face.length], insideA = a[1] >= .6, insideB = b[1] >= .6;
      if (insideA) clipped.push(a);
      if (insideA !== insideB) {
        const t = (.6 - a[1]) / (b[1] - a[1]);
        clipped.push(a.map((value, axis) => value + (b[axis] - value) * t));
      }
    }
    for (let i = 1; i < clipped.length - 1; i++) {
      for (const point of [clipped[0], clipped[i], clipped[i + 1]]) capPositions.push(point[0] * 1.01, point[1] + .006, point[2] * 1.01);
    }
  }
  const make = (positions) => {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    return geometry;
  };
  const rock = make(rockPositions); rock.setAttribute("color", new THREE.Float32BufferAttribute(rockColors, 3));
  return [rock, make(capPositions)];
}
const [mountainRock, mountainSnow] = mountainMesh();
function material(color) {
  if (!materials.has(color)) materials.set(color, new THREE.MeshLambertMaterial({ color }));
  return materials.get(color);
}
function part(geometry, color, x, y, z, sx = 1, sy = 1, sz = 1, rz = 0) {
  const matrix = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, rz)), new THREE.Vector3(sx, sy, sz));
  const copy = geometry.clone().applyMatrix4(matrix);
  if (!staticParts.has(color)) staticParts.set(color, []);
  staticParts.get(color).push(copy);
}
function box(color, x, y, z, sx, sy, sz, rz = 0) { part(boxGeometry, color, x, y, z, sx, sy, sz, rz); }
function ground(color, x, z, sx, sz, y = 0.02) { box(color, x, y, z, sx, 0.035, sz); }
function coastalBand(start, end, color, y) {
  const positions = [], uvs = [], indices = [];
  for (const [x, z] of coast) {
    positions.push(x + start, y, z, x + end, y, z);
    uvs.push(0, z, 1, z);
  }
  for (let i = 0; i < coast.length - 1; i++) {
    const a = i * 2;
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices); geometry.computeVertexNormals();
  part(geometry, color, 0, 0, 0);
  geometry.dispose();
}
function strip(points, width, color, y, followMountain = false, widthAtX = () => 1) {
  for (let i = 0; i < points.length - 1; i++) {
    const [x1, z1] = points[i], [x2, z2] = points[i + 1];
    const dx = x2 - x1, dz = z2 - z1, length = Math.hypot(dx, dz);
    const pieces = followMountain && Math.min(x1, x2) < -31 ? Math.ceil(length / .75) : 1;
    for (let j = 0; j < pieces; j++) {
      const t = (j + .5) / pieces, x = x1 + dx * t, z = z1 + dz * t;
      const mesh = new THREE.Mesh(boxGeometry, material(color));
      mesh.position.set(x, y + (followMountain ? mountainHeight(x) : 0), z);
      if (pieces > 1) {
        const slope = (mountainHeight(x + .01) - mountainHeight(x - .01)) / .02;
        const up = new THREE.Vector3(-slope, 1, 0).normalize();
        const forward = new THREE.Vector3(dx, slope * dx, dz).normalize();
        const right = new THREE.Vector3().crossVectors(up, forward).normalize();
        mesh.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, forward));
        mesh.scale.set(width * widthAtX(x), .04, Math.hypot(dx, slope * dx, dz) / pieces + .2);
      } else {
        mesh.scale.set(width * widthAtX(x), .04, length + width * .65);
        mesh.rotation.y = Math.atan2(dx, dz);
      }
      mesh.updateMatrix();
      const copy = boxGeometry.clone().applyMatrix4(mesh.matrix);
      if (!staticParts.has(color)) staticParts.set(color, []);
      staticParts.get(color).push(copy);
    }
  }
}
function seeded(seed) { return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }; }
const random = seeded(132);
function roadDistance(x, z) { return Math.min(...roads.map(({ points, width }) => distanceToLine(x, z, points) - width / 2)); }
function tree(x, z, scale = 1, autumn = false, orchard = false) {
  ground(0x63805b, x + .2, z + .25, 2.5 * scale, 1.8 * scale, .045);
  box(0x73523b, x, 0.85 * scale, z, .48 * scale, 1.7 * scale, .48 * scale);
  const colors = autumn ? [0xa1a65d, 0xc3b66b, 0x87975b] : [0x527d59, 0x6c9767, 0x426b50];
  box(colors[2], x, 2.05 * scale, z, 2.1 * scale, 1.15 * scale, 1.8 * scale);
  box(colors[0], x - .24 * scale, 2.65 * scale, z, 2.05 * scale, 1.05 * scale, 1.7 * scale);
  box(colors[1], x - .35 * scale, 3.2 * scale, z - .12 * scale, 1.35 * scale, .5 * scale, 1.25 * scale);
  box(colors[1], x + .65 * scale, 2.55 * scale, z + .1 * scale, .55 * scale, .45 * scale, 1.25 * scale);
  if (orchard) for (const [dx, dy, dz] of [[-.7,2.35,.92],[.3,2.7,.9],[.9,2.35,.65],[-.65,3,.6]]) {
    box(0xc87861, x + dx * scale, dy * scale, z + dz * scale, .23 * scale, .23 * scale, .15 * scale);
  }
}
function buildingPainter({ x, z, width, depth }) {
  const sx = width / 4.5, sz = depth / 3.5;
  return (color, dx, y, dz, w, h, d, rotation = 0) => box(color, x + dx * sx, y, z + dz * sz, w * sx, h, d * sz, rotation);
}
function house(building) {
  const { x, z, width, depth, roof, door } = building, paint = buildingPainter(building);
  ground(0x76805c, x + .3, z + .35, width + .7, depth + .8, .05);
  paint(0x8c8063, 0, .25, 0, 4.5, .5, 3.5);
  paint(0xe4c99b, 0, 1.65, 0, 4.2, 2.8, 3.2);
  paint(0x705543, 0, .65, 1.64, .85, 1.3, .12);
  paint(0xc89160, .28, .65, 1.73, .07, .08, .08);
  for (const offset of [-1.25, 1.25]) {
    paint(0x705a46, offset, 1.75, 1.64, .85, .95, .12);
    paint(0xf1ce7b, offset, 1.76, 1.72, .6, .7, .07);
    paint(0x8b684c, offset, 1.76, 1.77, .08, .74, .05);
    paint(0xb27457, offset, 1.15, 1.8, 1.05, .18, .35);
    for (let j = -1; j <= 1; j++) paint(j === 0 ? 0xf0c7a2 : 0xe7d59e, offset + j * .28, 1.3, 1.8, .13, .14, .14);
  }
  const angle = Math.atan2(1.35, 2.35), slope = Math.hypot(2.35, 1.35);
  paint(roof, -1.12, 3.55, 0, slope, .24, 3.9, angle);
  paint(roof, 1.12, 3.55, 0, slope, .24, 3.9, -angle);
  paint(0x6d493e, 0, 4.21, 0, .22, .2, 4);
  paint(0x9d735b, 1.1, 4.1, -.8, .55, 1.2, .55);
  paint(0x755545, 1.1, 4.72, -.8, .7, .18, .7);
  box(0xc5ae86, door.x, .12, door.z - .55, 1.25, .16, .9);
}
function publicBuilding(building) {
  const { x, z, width, depth, kind, door } = building, paint = buildingPainter(building);
  const warehouse = kind === "warehouse";
  ground(0x76805c, x, z, width + .7, depth + .6, .05);
  paint(0x8c8063, 0, .25, 0, 4.5, .5, 3.5);
  paint(warehouse ? 0xb48b60 : 0xe4cfad, 0, 1.6, 0, 4.3, 2.7, 3.3);
  const angle = Math.atan2(1.15, 2.35), slope = Math.hypot(2.35, 1.15);
  const roof = warehouse ? 0x805847 : 0x5c8176;
  paint(roof, -1.12, 3.35, 0, slope, .24, 3.9, angle);
  paint(roof, 1.12, 3.35, 0, slope, .24, 3.9, -angle);
  paint(0x644d3e, 0, 3.92, 0, .2, .2, 4);
  paint(0x654b3e, 0, .75, 1.68, warehouse ? 1.35 : .95, 1.5, .12);
  paint(0xc9a56d, .3, .7, 1.76, .09, .09, .06);
  for (const dx of [-1.4, 1.4]) {
    paint(0x705543, dx, 1.75, 1.68, .75, .85, .12);
    paint(warehouse ? 0x8a674c : 0x89b8aa, dx, 1.75, 1.76, .55, .65, .05);
    if (warehouse) paint(0xc39c70, dx, 1.75, 1.8, .65, .09, .06);
    else paint(0xe4c477, dx, 1.75, 1.8, .08, .68, .06);
  }
  paint(0x654b3e, 0, 2.6, 1.73, 1.75, .5, .15);
  if (warehouse) {
    for (const dx of [-.48, 0, .48]) paint(0xe6c78e, dx, 2.62, 1.82, .25, .25, .04);
  } else {
    paint(0xe7d2a3, 0, 2.6, 1.82, 1.45, .32, .04);
    for (const [dx, color] of [[-.42,0xd18c72],[0,0x83a795],[.42,0xe0b75e]]) paint(color, dx, 2.6, 1.86, .28, .22, .04);
  }
  ground(0xc5ae86, door.x, door.z - .55, 1.3, .9, .12);
}
function lantern(x, z) {
  box(0x5c5140, x, .8, z, .14, 1.6, .14);
  box(0x745a42, x, 1.65, z, .48, .55, .48);
  box(0xf6d88c, x, 1.67, z + .25, .3, .35, .05);
  box(0x574b3b, x, 1.98, z, .6, .14, .6);
}

// The mountain slope shares its height with the player and the water and paths.
ground(0x92ad78, 0, -3, 130, 66, -.12);
ground(0xadc2a8, -27, -3, 8, 66, -.065);
ground(0xc5d7cf, -31, -3, 4, 66, -.04);
const snowGround = new THREE.PlaneGeometry(34, 66, 34, 1);
snowGround.rotateX(-Math.PI / 2);
const snowPositions = snowGround.getAttribute("position");
for (let i = 0; i < snowPositions.count; i++) {
  snowPositions.setY(i, mountainHeight(snowPositions.getX(i) - 48) + .02);
}
snowGround.computeVertexNormals();
part(snowGround, 0xd8e9e9, -48, 0, -3);
snowGround.dispose();
for (const [x, z, width, depth] of [[-45,-2,3,2],[-51,5,4,2],[-43,7,3,2],[-57,3,3,2],[-36,0,3,2],[-51,-14,2,2],[-40,-14,3,2]]) {
  const points = [[-1,0],[-.65,-.7],[.25,-1],[1,-.35],[.75,.65],[-.3,1]], positions = [];
  for (let i = 0; i < points.length; i++) {
    for (const [px, pz] of [[0,0], points[i], points[(i + 1) % points.length]]) {
      const sx = x + px * width, sz = z + pz * depth;
      positions.push(sx, mountainHeight(sx) + .045, sz);
    }
  }
  const drift = new THREE.BufferGeometry();
  drift.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  drift.computeVertexNormals(); part(drift, 0xe6f0ed, 0, 0, 0); drift.dispose();
}
ground(0xb7bf8b, 26, -3, 8, 66, -.065);
ground(0xdac994, 31, -3, 4, 66, -.045);
ground(0xead8a4, 48, -3, 30, 66, -.035);
coastalBand(0, 22, 0x68b4b1, .075);
coastalBand(0, 2.4, 0x8bc9bb, .09);
coastalBand(.1, .28, 0xc3e0cf, .105);
for (const [z, length] of [[-30,2],[-21,1.3],[-13,2.2],[-3,1.5],[7,2.3],[15,1.3],[26,1.9]]) {
  ground(0xb8ded0, coastX(z) + 1.3, z, .18, length, .12);
  ground(0x9bd4cb, coastX(z) + 4, z + 1.4, 1.4, .14, .10);
}
for (const [x, z, width, depth] of [[-30,-26,4,2],[-29,-16,3,2],[-30,-5,4,2],[-29,6,3,2],[-30,17,5,3],[-29,26,2,2]]) {
  ground(0xd8e9e9, x, z, width, depth, -.005);
}
for (let i = 0; i < 420; i++) {
  const x = random() * 48 - 24, z = random() * 48 - 24;
  if (distanceToLine(x, z, river) < 3.7 || roadDistance(x, z) < .8 || places.slice(3).some((place) => Math.hypot(x - place.x, z - place.z) < 4.3)) continue;
  ground(i % 3 ? 0x9db880 : 0x87a570, x, z, .35 + random() * .8, .16 + random() * .35, -.075);
}
const riverWidth = (x) => riverClearance(x) / 2.65;
strip(river, 6.5, 0x6c8c70, -.045, true, riverWidth);
strip(river, 5.1, 0x87aa8b, -.015, true, riverWidth);
strip(river, 4.2, 0x69aaa7, .005, true, riverWidth);
strip(river, 3.1, 0x7dbfba, .025, true, riverWidth);
for (let i = 0; i < 26; i++) {
  const z = -23 + i * 1.8, x = 3.5 + Math.sin(z * .23) * .5 + (random() - .5) * 2;
  ground(i % 3 ? 0xa9d2c2 : 0x8bc8bd, x, z, .4 + random() * .9, .06, .06);
}
for (const { points, width, terrain } of roads) {
  if (terrain) {
    const color = terrain === "snow" ? 0xb5c9c4 : terrain === "forest" ? 0xb7ad86 : 0xd5bd8d;
    strip(points, width, color, .08, terrain === "snow");
  } else {
    strip(points, width + .4, 0xa39a71, .06);
    strip(points, width + .15, 0xcbb88d, .085);
    strip(points, width, 0xdccba2, .11);
  }
}
for (let i = 0; i < 95; i++) {
  const { points: path, width, terrain } = roads[i % roads.length], a = path[Math.floor(random() * (path.length - 1))], b = path[path.indexOf(a) + 1], t = random();
  const x = a[0] + (b[0] - a[0]) * t + (random() - .5) * width * .7, z = a[1] + (b[1] - a[1]) * t + (random() - .5) * width * .7;
  if (!terrain && distanceToLine(x, z, river) > 3.5) ground(i % 2 ? 0xc9b58e : 0xe9d9b1, x, z, .12 + random() * .23, .1 + random() * .16, .14);
}
for (const { x, z, size, height } of peaks) {
  const y = mountainHeight(x);
  part(mountainRock, 0x71868b, x, y - .35, z, size, height, size);
  part(mountainSnow, 0xe4efea, x, y - .35, z, size, height, size);
}
for (const { x, z, scale } of snowTrees) {
  const y = mountainHeight(x);
  box(0x715b4b, x, y + .65 * scale, z, .4 * scale, 1.3 * scale, .4 * scale);
  for (let tier = 0; tier < 3; tier++) {
    const radius = (1.3 - tier * .22) * scale, base = y + (1.2 + tier * .6) * scale, h = 1.35 * scale;
    part(peakGeometry, tier % 2 ? 0x52796a : 0x426b5f, x, base + h / 2, z, radius, h, radius);
    part(peakGeometry, 0xdce9dd, x, base + h * .84, z, radius * .34, h * .34, radius * .34);
  }
}
for (const { x, z, scale } of forestTrees) {
  const y = mountainHeight(x);
  box(0x715b4b, x, y + .65 * scale, z, .4 * scale, 1.3 * scale, .4 * scale);
  for (let tier = 0; tier < 3; tier++) {
    const radius = (1.3 - tier * .22) * scale, base = y + (1.2 + tier * .6) * scale, h = 1.35 * scale;
    part(peakGeometry, tier % 2 ? 0x52796a : 0x426b5f, x, base + h / 2, z, radius, h, radius);
  }
}
for (const { x, z, scale } of coastalTrees) {
  box(0x8b684b, x, 1.1 * scale, z, .42 * scale, 2.2 * scale, .42 * scale);
  box(0x4d755a, x + .4 * scale, 2.45 * scale, z, 2.5 * scale, .75 * scale, 1.8 * scale);
  box(0x668d62, x + .65 * scale, 2.9 * scale, z - .15 * scale, 1.9 * scale, .45 * scale, 1.4 * scale);
}
for (const [x, z] of [[32,-12],[35,-19],[40,-12],[44,-16],[51,-18],[55,-14],[33,12],[39,13],[42,18],[49,17],[53,12],[55,15],[50,24],[55,24]]) {
  for (const [dx, dz, h] of [[-.2,0,.35],[.08,.12,.55],[.24,-.1,.4]]) box(0x8caa78, x + dx, h / 2, z + dz, .09, h, .09);
}
for (const [x, z, width, depth] of [[34,-10,5,.25],[40,-18,6,.3],[47,-11,5,.25],[34,19,6,.3],[43,22,5,.25],[51,12,4,.2]]) {
  ground(0xd7c18e, x, z, width, depth, .015);
  ground(0xf0dfb2, x - .2, z - .22, width * .75, .12, .035);
}
for (const [x, z] of [[45,23],[48,24],[51,23],[54,24]]) {
  for (const [dx, dz, h] of [[-.18,0,.65],[.08,.1,.9],[.22,-.1,.75]]) box(0x7d9d70, x + dx, h / 2, z + dz, .07, h, .07);
}
// A striped beach parasol and towel mark a quiet place to stop.
box(0x9d7956, 47, 1.1, 0, .14, 2.2, .14);
for (let i = 0; i < 5; i++) box(i % 2 ? 0xf1dfb5 : 0xd18870, 46 + i * .5, 2.25, 0, .5, .18, 2.2);
ground(0xd58e76, 48, 1.5, 1.7, 1.1, .05);
ground(0xf2e5c4, 48, 1.5, 1.35, .12, .08);
// Timber deck and low railings make the crossing read as a bridge.
box(0x75543d, bridge.x, .18, bridge.z, bridge.length, .34, bridge.width);
for (let x = -.1; x < 7; x += .5) box(x % 1 < .5 ? 0xc59665 : 0xb88759, x, .38, 1, .46, .1, 2.9);
for (const z of [-.65, 2.65]) {
  box(0x76513a, 3.4, .9, z, 7.7, .14, .14);
  for (let x = -.2; x < 7.2; x += 1.2) box(0x76513a, x, .65, z, .16, .8, .16);
}
// A paved square, small covered market, three tilled beds and a quiet grove.
ground(0x9a9d7c, areas.square.x, areas.square.z, areas.square.width, areas.square.depth, .16);
ground(0xc9bea0, areas.square.x, areas.square.z, areas.square.width - .5, areas.square.depth - .5, .19);
for (let x = areas.square.x - 3; x <= areas.square.x + 3; x += 1) for (let z = areas.square.z - 2.5; z <= areas.square.z + 2.5; z += 1) {
  ground((Math.round(x + z) % 3) ? 0xd8ceb0 : 0xcbbd9e, x, z, .92, .92, .215);
}
for (const x of [stall.x - 1.5, stall.x + 1.5]) for (const z of [stall.z - .75, stall.z + .75]) box(0x73513a, x, 1.25, z, .16, 2.5, .16);
box(0x916345, stall.x, 1.05, stall.z, stall.width, .3, stall.depth);
for (let i = 0; i < 7; i++) box(i % 2 ? 0xe7d6a5 : 0xc47a64, stall.x - 1.5 + i * .5, 2.55, stall.z, .5, .18, 2);
for (let i = 0; i < 4; i++) box(i % 2 ? 0xe5cc92 : 0x9cb077, stall.x - 1.1 + i * .7, 1.29, stall.z, .45, .2, .5);
box(0x795b43, marketCrate.x, .35, marketCrate.z, marketCrate.width, .7, marketCrate.depth);
box(0xc9ab77, marketCrate.x, .75, marketCrate.z, .85, .12, .65);
ground(0x819970, areas.garden.x, areas.garden.z, areas.garden.width, areas.garden.depth, .13);
for (const plot of gardenPlots) {
  ground(0x805b40, plot.x, plot.z, 1.25, 3.4, .19);
  for (let z = plot.z - 1.3; z <= plot.z + 1.3; z += .5) ground(0x9e7750, plot.x, z, 1.1, .08, .23);
}
ground(0x839b7d, areas.grove.x, areas.grove.z, areas.grove.width, areas.grove.depth, .13);
ground(0xc9d2ac, areas.green.x, areas.green.z, areas.green.width, areas.green.depth, .10);
ground(0xd9d8b8, areas.green.x, areas.green.z, areas.green.width - .4, areas.green.depth - .4, .105);
ground(0xc6c7a8, areas.grove.x, areas.grove.z, 5.2, 5.2, .17);
ground(0xe0ddc0, areas.grove.x, areas.grove.z, 4.6, 4.6, .20);
for (const [dx, dz] of [[-2.2,-1.8],[2.2,-1.8],[-2.2,1.8],[2.2,1.8]]) {
  const x = areas.grove.x + dx, z = areas.grove.z + dz;
  box(0x969b84, x, .48, z, .55, .9, .55);
  box(0xc8ccb0, x, .96, z, .65, .12, .65);
}
box(0x9b9e86, groveBasin.x, .32, groveBasin.z, groveBasin.width, .6, groveBasin.depth);
box(0x87b8ac, groveBasin.x, .64, groveBasin.z, 1.35, .08, 1.35);
for (const dx of [-.8, .8]) {
  box(0xeee2ba, areas.grove.x + dx, .22, areas.grove.z + 2.3, .18, .4, .18);
  box(0xf4d785, areas.grove.x + dx, .45, areas.grove.z + 2.3, .11, .13, .11);
}
houses.forEach(house);
buildings.forEach(publicBuilding);
// The well is a visual anchor at the meeting of the village paths.
box(0x9b947b, well.x, .36, well.z, 1.55, .7, 1.4);
box(0x6a9185, well.x, .73, well.z, 1.05, .08, .9);
for (const dx of [-.65, .65]) box(0x705440, well.x + dx, 1.28, well.z, .14, 2.4, .14);
box(0x986047, well.x, 2.48, well.z, 1.85, .2, 1.35);
for (const [x, z] of [[-1, 3.5], [-10, 1], [8, 3.5], [12, -1], [-15, 4]]) lantern(x, z);
for (const { x, z, color } of signposts) {
  const y = mountainHeight(x);
  box(0x76513a, x, y + .85, z, .18, 1.7, .18);
  box(0x76513a, x, y + 1.6, z, 1.05, .48, .16);
  box(color, x, y + 1.6, z + .1, .75, .24, .05);
}
trees.forEach(({ x, z, scale, autumn, orchard }) => tree(x, z, scale, autumn, orchard));
function villager(x, z, coat, hair, skin, accent) {
  ground(0x708962, x + .08, z + .08, 1.15, .8, .045);
  box(0x4d483e, x - .2, .2, z, .26, .4, .33);
  box(0x4d483e, x + .2, .2, z, .26, .4, .33);
  box(coat, x, .82, z, .8, .85, .45);
  box(coat, x - .5, .82, z, .22, .7, .35);
  box(coat, x + .5, .82, z, .22, .7, .35);
  box(accent, x, .69, z + .24, .48, .37, .06);
  box(skin, x, 1.52, z, .68, .58, .52);
  box(hair, x, 1.87, z, .77, .2, .62);
  box(hair, x, 1.58, z - .25, .75, .4, .12);
  box(0x493d36, x - .15, 1.55, z + .27, .06, .06, .04);
  box(0x493d36, x + .15, 1.55, z + .27, .06, .06, .04);
}
villager(-8.5, 5.8, 0xab7164, 0x6a5246, 0xe7bd99, 0xf0d4aa);
villager(-.8, 5.4, 0x71819a, 0x443c36, 0xc8926d, 0xd5c59d);
villager(12.8, 3.8, 0x92975d, 0x685044, 0xe0b28a, 0xe7c991);
villager(-19, 2.2, 0x866c81, 0x5c4940, 0xd5a57f, 0xe2c88f);
for (let i = 0; i < 110; i++) {
  const x = random() * 45 - 22.5, z = random() * 45 - 22.5;
  if (distanceToLine(x, z, river) < 3.5 || roadDistance(x, z) < .8 || houses.some((h) => Math.hypot(h.x - x, h.z - z) < 3.4) || places.slice(3).some((place) => Math.hypot(x - place.x, z - place.z) < 4.3)) continue;
  const color = [0xede0aa, 0xe7a997, 0xd5d697][i % 3];
  box(0x678e62, x, .15, z, .06, .3, .06);
  box(color, x, .32, z, .18, .12, .18);
}
const batches = new Map(), batchMaterials = new Map();
for (const [color, parts] of staticParts) {
  const sourceMaterial = material(color);
  const materialKey = `${sourceMaterial.type}:${sourceMaterial.side}`;
  if (!batchMaterials.has(materialKey)) {
    const options = { vertexColors: true, side: sourceMaterial.side };
    batchMaterials.set(materialKey, sourceMaterial.isMeshBasicMaterial
      ? new THREE.MeshBasicMaterial(options) : new THREE.MeshLambertMaterial(options));
  }
  for (const piece of parts) {
    const geometry = piece.index ? piece.toNonIndexed() : piece;
    if (geometry !== piece) piece.dispose();
    geometry.deleteAttribute("uv");
    const position = geometry.getAttribute("position"), existing = geometry.getAttribute("color");
    const colors = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      colors[i * 3] = sourceMaterial.color.r * (existing ? existing.getX(i) : 1);
      colors[i * 3 + 1] = sourceMaterial.color.g * (existing ? existing.getY(i) : 1);
      colors[i * 3 + 2] = sourceMaterial.color.b * (existing ? existing.getZ(i) : 1);
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geometry.computeBoundingBox();
    const center = geometry.boundingBox.getCenter(new THREE.Vector3());
    const key = `${materialKey}:${Math.floor(center.x / 16)}:${Math.floor(center.z / 16)}`;
    if (!batches.has(key)) batches.set(key, { material: batchMaterials.get(materialKey), parts: [] });
    batches.get(key).parts.push(geometry);
  }
}
for (const batch of batches.values()) {
  const geometry = mergeGeometries(batch.parts);
  batch.parts.forEach((piece) => piece.dispose());
  scene.add(new THREE.Mesh(geometry, batch.material));
}
batches.clear();
staticParts.clear();

function dynamicBox(parent, color, x, y, z, sx, sy, sz) {
  const mesh = new THREE.Mesh(boxGeometry, material(color));
  mesh.position.set(x, y, z); mesh.scale.set(sx, sy, sz); parent.add(mesh); return mesh;
}
function makeImprovement(index) {
  const group = new THREE.Group(), parts = new Map();
  function add(color, x, y, z, sx, sy, sz) {
    const matrix = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(sx, sy, sz));
    if (!parts.has(color)) parts.set(color, []);
    parts.get(color).push(boxGeometry.clone().applyMatrix4(matrix));
  }
  if (index === 0) {
    add(0x88664a, -5.5, .18, 7.4, 2.8, .36, 1.25);
    add(0x644d3e, -5.5, .39, 7.4, 2.5, .09, 1);
    for (let i = 0; i < 7; i++) {
      const x = -6.5 + (i % 4) * .65, z = 7.1 + Math.floor(i / 4) * .55;
      add(0x678e62, x, .61, z, .09, .4, .09);
      add(i % 2 ? 0xf3b5a2 : 0xf0dc9f, x, .85, z, .27, .18, .27);
    }
  } else if (index === 1) {
    for (let i = 0; i < 8; i++) {
      const x = .35 + i * .85;
      add(i % 2 ? 0xe8c98c : 0xc98270, x, .78, -.55, .46, .42, .08);
    }
  } else {
    add(0x74543d, 13.7, .4, 7.6, 2.5, .18, .75);
    add(0x936a49, 13.7, .95, 7.3, 2.5, .65, .15);
    add(0x5d493a, 12.75, .2, 7.6, .18, .4, .55);
    add(0x5d493a, 14.65, .2, 7.6, .18, .4, .55);
  }
  for (const [color, geometries] of parts) {
    const geometry = mergeGeometries(geometries);
    geometries.forEach((piece) => piece.dispose());
    group.add(new THREE.Mesh(geometry, material(color)));
  }
  group.visible = progress.improvements[index];
  scene.add(group);
  return group;
}
const improvements = sites.map((_, index) => makeImprovement(index));
const crops = gardenPlots.map(({ x, z: plotZ }) => {
  const growing = new THREE.Group(), ready = new THREE.Group();
  for (const z of [plotZ - 1, plotZ, plotZ + 1]) {
    dynamicBox(growing, 0x5c9557, x, .39, z, .15, .35, .15);
    dynamicBox(growing, 0x8dbb69, x, .56, z, .55, .13, .22);
    dynamicBox(ready, 0xe9d5a3, x, .37, z, .48, .3, .48);
    dynamicBox(ready, 0x679853, x, .59, z, .52, .2, .22);
  }
  scene.add(growing, ready);
  return { growing, ready };
});
const player = new THREE.Group();
const start = recoverPosition(progress.x, progress.z);
player.position.set(start.x, mountainHeight(start.x), start.z);
scene.add(player);
const leftFoot = dynamicBox(player, 0x473f38, -.2, .22, 0, .28, .44, .35);
const rightFoot = dynamicBox(player, 0x473f38, .2, .22, 0, .28, .44, .35);
dynamicBox(player, palettes[progress.palette], 0, .85, 0, .86, .95, .48);
dynamicBox(player, 0xe2bc7b, 0, .79, .255, .18, .55, .05);
dynamicBox(player, 0xe4b98e, 0, 1.58, 0, .72, .66, .55);
dynamicBox(player, 0x493d36, 0, 1.95, 0, .82, .26, .65);
dynamicBox(player, 0x493d36, 0, 1.72, -.28, .8, .4, .16);
dynamicBox(player, 0x493d36, -.17, 1.6, .29, .07, .07, .05);
dynamicBox(player, 0x493d36, .17, 1.6, .29, .07, .07, .05);
const shadow = new THREE.Mesh(new THREE.CircleGeometry(.65, 8), new THREE.MeshBasicMaterial({ color: 0x425d49, transparent: true, opacity: .3, depthWrite: false }));
shadow.rotation.x = -Math.PI / 2; shadow.position.y = .16; player.add(shadow);
function addTrace(index, occurrence) {
  const site = sites[index], group = new THREE.Group();
  group.position.set(site.x + 1 + (occurrence % 3) * .25, .15, site.z + .7 + Math.floor(occurrence / 3) * .2);
  dynamicBox(group, site.kind === "light" ? 0x785943 : 0x678e62, 0, .18, 0, .1, .36, .1);
  dynamicBox(group, site.kind === "light" ? 0xf2d68c : 0xf3b5a2, 0, .42, 0, .25, .18, .25);
  scene.add(group);
}
progress.traces.forEach((index, i) => addTrace(index, progress.traces.slice(0, i).filter((value) => value === index).length));

const keys = new Set(), touch = new Set();
let zoom = 1, last = 0, saveTimer = 0, hudTimer = 0, near = null, toastTimer, walkTime = 0, frameRequest = null;
let selectedSite = progress.waypoint ?? 0, panelKind = "bag", panelOrigin = null, cropTimer;
let cropStates = [];
const cameraTarget = new THREE.Vector3(player.position.x, player.position.y, player.position.z);
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
function wake() {
  if (frameRequest === null && !document.hidden) frameRequest = requestAnimationFrame(frame);
}
function resize() {
  const width = innerWidth, height = innerHeight;
  const divisor = progress.quality === "low" ? 4 : 2.5;
  renderer.setSize(Math.max(1, Math.round(width / divisor)), Math.max(1, Math.round(height / divisor)), false);
  const span = (width < 700 ? 18 : 20) / zoom, aspect = width / height;
  camera.left = -span * aspect / 2; camera.right = span * aspect / 2;
  camera.top = span / 2; camera.bottom = -span / 2; camera.updateProjectionMatrix();
  wake();
}
function toast(message, duration = 2800) {
  const el = $("#toast"); el.textContent = message; el.classList.add("visible");
  clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove("visible"), duration);
}
function interact() {
  updateHud();
  if (near === null) { toast("Visit a marked place to interact."); return; }
  if (near >= sites.length) { interactPlace(near, $("#interact-button")); return; }
  const count = progress.traces.filter((item) => item === near).length;
  if (progress.traces.length >= 30) { toast("This little village has room for 30 memories."); return; }
  progress.traces.push(near); addTrace(near, count); save(); updateHud(); toast("A little memory now rests here."); wake();
}
function atSite(index) {
  return index !== null && index < sites.length && atPlace(index);
}
function atPlace(index) {
  return Number.isInteger(index) && places[index] && Math.hypot(player.position.x - places[index].x, player.position.z - places[index].z) < 2.8;
}
function shapeSite(index) {
  if (!atSite(index)) { toast("Visit this spot to make a change."); updateHud(); return; }
  progress.improvements[index] = !progress.improvements[index];
  improvements[index].visible = progress.improvements[index];
  save(); updateHud(); wake();
  toast(progress.improvements[index] ? `${sites[index].improvement} is in place.` : `${sites[index].improvement} has been put away.`);
}
function talkTo(index) {
  if (!atSite(index)) { toast("Visit this spot to talk with its neighbor."); updateHud(); return; }
  toast(sites[index].dialogue, index === 0 ? 16000 : 6000);
}
function setPanel(kind, origin = null) {
  const panel = $("#village-panel");
  if (kind === null) {
    panel.hidden = true;
    $("#warehouse-code").value = "";
    $("#bag-toggle").setAttribute("aria-expanded", "false");
    const target = panelOrigin;
    (target?.isConnected && target.getClientRects().length ? target : $("#bag-toggle")).focus();
    return;
  }
  if (!$("#map-content").hidden) setMapOpen(false, false);
  panelKind = kind;
  panelOrigin = origin || $("#bag-toggle");
  panel.hidden = false;
  $("#bag-toggle").setAttribute("aria-expanded", "true");
  $("#panel-message").textContent = "";
  updatePanel();
  $("#panel-close").focus();
}
function interactPlace(index, origin) {
  if (!atPlace(index)) { toast("Visit this place to interact."); updateHud(); return; }
  const kind = places[index].kind;
  if (kind === "grove" || kind === "mountain" || kind === "beach" || kind === "spring" || kind === "forest") {
    toast(kind === "grove" ? "The grove is yours to sit with for a while, in whatever way feels right." : places[index].reflection, 6000);
    return;
  }
  if (["market", "farm", "warehouse", "gallery"].includes(kind)) {
    if (!$("#map-content").hidden) setMapOpen(false, false);
    setPanel(kind, origin);
  }
}
function updatePanel() {
  const { inventory, plots } = progress.economy;
  for (const item of ["seeds", "turnips", "coins"]) $(`#inventory-${item}`).textContent = inventory[item];
  $("#panel-title").textContent = ({ farm: "The garden", market: "Market square", warehouse: "Village warehouse", gallery: "Little gallery" })[panelKind] || "Your bag";
  $("#inventory").hidden = panelKind === "gallery" || (panelKind === "warehouse" && !progress.warehouse.unlocked);
  $("#bag-info").hidden = panelKind !== "bag";
  $("#farm-section").hidden = panelKind !== "farm";
  $("#market-section").hidden = panelKind !== "market";
  $("#warehouse-section").hidden = panelKind !== "warehouse";
  $("#gallery-section").hidden = panelKind !== "gallery";
  $("#warehouse-lock").hidden = progress.warehouse.unlocked;
  $("#warehouse-storage").hidden = !progress.warehouse.unlocked;
  const index = places.findIndex((place) => place.kind === panelKind);
  const local = index >= 0 && atPlace(index);
  $("#panel-local-help").textContent = index < 0 ? "" : local ? "You're close enough to use this place." : "Return to this place to use these actions.";
  $("#plot-list").querySelectorAll("button").forEach((button, i) => {
    const state = plotState(plots[i]);
    button.textContent = `Plot ${i + 1} · ${state === "empty" ? "Empty — plant 1 seed" : state === "growing" ? "Growing — not ready yet" : "Ready — harvest 1 turnip"}`;
    button.disabled = !local;
  });
  $("#trade-list").querySelectorAll("button").forEach((button) => { button.disabled = !local; });
  $("#warehouse-lock button").disabled = !local;
  $("#warehouse-code").disabled = !local;
  $("#warehouse-items").querySelectorAll("[data-warehouse-item]").forEach((row) => {
    const item = row.dataset.warehouseItem;
    const count = progress.warehouse.inventory[item];
    row.querySelector("strong").textContent = `${count} ${count === 1 ? item.slice(0, -1) : item}`;
    row.querySelectorAll("button").forEach((button) => { button.disabled = !local; });
  });
}
const warehouseIndex = places.findIndex((place) => place.kind === "warehouse");
WAREHOUSE_ITEMS.forEach((item) => {
  const row = document.createElement("div");
  row.className = "warehouse-row"; row.dataset.warehouseItem = item;
  const count = document.createElement("strong"); row.append(count);
  for (const direction of ["store", "withdraw"]) {
    const button = document.createElement("button");
    button.type = "button"; button.textContent = direction === "store" ? "STORE 1" : "TAKE 1";
    button.setAttribute("aria-label", `${direction === "store" ? "Store" : "Withdraw"} 1 ${item === "seeds" ? "seed" : item === "turnips" ? "turnip" : "coin"}`);
    button.addEventListener("click", () => {
      if (!atPlace(warehouseIndex)) { $("#panel-message").textContent = "Return to the warehouse to transfer supplies."; updatePanel(); return; }
      const result = transferWarehouse(progress.economy, progress.warehouse, item, direction);
      $("#panel-message").textContent = result.message;
      if (result.ok) { save(); updateMap(); }
      updatePanel();
    });
    row.append(button);
  }
  $("#warehouse-items").append(row);
});
$("#warehouse-lock").addEventListener("submit", (event) => {
  event.preventDefault();
  if (!atPlace(warehouseIndex)) { $("#panel-message").textContent = "Return to the warehouse to unlock it."; updatePanel(); return; }
  const result = unlockWarehouse(progress.warehouse, $("#warehouse-code").value);
  $("#warehouse-code").value = "";
  $("#panel-message").textContent = result.message;
  if (result.ok) { save(); updateMap(); updatePanel(); $("#warehouse-items button").focus(); }
});
function performEconomy(action, index) {
  const placeIndex = action === "trade" ? 3 : 4;
  if (!atPlace(placeIndex)) {
    $("#panel-message").textContent = "Return to this place to use these actions.";
    updatePanel();
    return;
  }
  const result = action === "trade" ? trade(progress.economy, index)
    : action === "plant" ? plant(progress.economy, index) : harvest(progress.economy, index);
  $("#panel-message").textContent = result.message;
  if (result.ok) { save(); refreshCrops(); updateHud(); }
  updatePanel();
}
progress.economy.plots.forEach((_, index) => {
  const button = document.createElement("button");
  button.type = "button";
  button.addEventListener("click", () => performEconomy(plotState(progress.economy.plots[index]) === "empty" ? "plant" : "harvest", index));
  $("#plot-list").append(button);
});
Object.entries(TRADES).forEach(([name, offer]) => {
  const button = document.createElement("button");
  button.type = "button"; button.textContent = offer.label;
  button.addEventListener("click", () => performEconomy("trade", name));
  $("#trade-list").append(button);
});
function refreshCrops() {
  clearTimeout(cropTimer);
  const now = Date.now(), states = progress.economy.plots.map((time) => plotState(time, now));
  const changed = states.some((state, index) => state !== cropStates[index]);
  crops.forEach(({ growing, ready }, index) => {
    growing.visible = states[index] === "growing";
    ready.visible = states[index] === "ready";
  });
  cropStates = states;
  if (changed) { updatePanel(); updateMap(); wake(); }
  if (!document.hidden) {
    const next = progress.economy.plots.filter((time, index) => states[index] === "growing").map((time) => time + GROW_MS - now);
    if (next.length) cropTimer = setTimeout(refreshCrops, Math.max(1, Math.min(...next) + 1));
  }
}
let mapBackground;
function createMapBackground(w, h) {
  const ctx = document.createElement("canvas").getContext("2d");
  ctx.canvas.width = w; ctx.canvas.height = h;
  const pos = (x, z) => { const point = mapPosition(x, z); return [point.x * w, point.y * h]; };
  ctx.fillStyle = "#a9bd8f"; ctx.fillRect(0, 0, w, h);
  for (const [index, color] of ["#d9e7df", "#9eb995", "#b6c999", "#b4caa2", "#e7d6a5"].entries()) {
    const [left] = pos(districts[index].minX, 0), [right] = pos(districts[index].maxX, 0);
    ctx.fillStyle = color; ctx.fillRect(index === 0 ? 0 : left, 0, index === districts.length - 1 ? w - left : right - (index === 0 ? 0 : left), h);
  }
  function line(points, color, width) {
    ctx.beginPath(); points.forEach(([x, z], i) => { const [px, py] = pos(x, z); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
    ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.stroke();
  }
  const unit = w / (mapBounds.maxX - mapBounds.minX);
  for (const [color, width] of [["#7f9e7d", 6.5], ["#70b0aa", 4.2]]) {
    for (let i = 1; i < river.length; i++) {
      const a = river[i - 1], b = river[i], steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]));
      for (let j = 0; j < steps; j++) {
        const point = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
        const from = point(j / steps), to = point((j + 1) / steps);
        line([from, to], color, width * unit * riverWidth((from[0] + to[0]) / 2));
      }
    }
  }
  ctx.beginPath();
  coast.forEach(([x, z], i) => { const [px, py] = pos(x, z); if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py); });
  ctx.lineTo(w, h); ctx.lineTo(w, 0); ctx.closePath(); ctx.fillStyle = "#83c2b9"; ctx.fill();
  ctx.fillStyle = "#91a9a0";
  peaks.forEach(({ x, z, size }) => {
    const [px, py] = pos(x, z); ctx.fillRect(px - size * unit / 2, py - size * unit / 2, size * unit, size * unit);
  });
  for (const [group, color] of [[forestTrees, "#668e6d"], [snowTrees, "#5e8272"], [coastalTrees, "#759768"], [trees, "#678e59"]]) {
    ctx.fillStyle = color;
    group.forEach(({ x, z, scale }) => {
      const [px, py] = pos(x, z); ctx.beginPath(); ctx.arc(px, py, scale * unit, 0, Math.PI * 2); ctx.fill();
    });
  }
  for (const [area, color] of [[areas.square, "#cbbd9e"], [areas.garden, "#9d7654"], [areas.grove, "#dedcbd"], [areas.green, "#d9d8b8"]]) {
    const [x, y] = pos(area.x, area.z), width = area.width * unit, height = area.depth * unit;
    ctx.fillStyle = color; ctx.fillRect(x - width / 2, y - height / 2, width, height);
  }
  roads.forEach(({ points, width }) => line(points, "#d5c59d", width * unit));
  ctx.fillStyle = "#986d54"; houses.forEach(({ x, z, width: houseWidth, depth }) => {
    const [px, py] = pos(x, z), width = houseWidth * unit, height = depth * unit;
    ctx.fillRect(px - width / 2, py - height / 2, width, height);
  });
  buildings.forEach(({ x, z, width, depth, kind }) => {
    const [px, py] = pos(x, z);
    ctx.fillStyle = kind === "warehouse" ? "#8c674d" : "#5c8176";
    ctx.fillRect(px - width * unit / 2, py - depth * unit / 2, width * unit, depth * unit);
  });
  for (const [object, color] of [[stall, "#a67153"], [marketCrate, "#795b43"], [groveBasin, "#8da696"]]) {
    const [x, y] = pos(object.x, object.z), width = object.width * unit, height = object.depth * unit;
    ctx.fillStyle = color; ctx.fillRect(x - width / 2, y - height / 2, width, height);
  }
  line([[bridge.x - bridge.length / 2, bridge.z], [bridge.x + bridge.length / 2, bridge.z]], "#9a704e", bridge.width * unit);
  return ctx.canvas;
}
function drawMap() {
  const display = $("#minimap").getContext("2d"), w = display.canvas.width, h = display.canvas.height;
  mapBackground ||= createMapBackground(w, h);
  display.clearRect(0, 0, w, h);
  display.drawImage(mapBackground, 0, 0);
  const pos = (x, z) => { const point = mapPosition(x, z); return [point.x * w, point.y * h]; };
  if (progress.waypoint !== null) {
    const [x, y] = pos(places[progress.waypoint].x, places[progress.waypoint].z);
    display.strokeStyle = "#f3d16f"; display.lineWidth = 5; display.beginPath(); display.arc(x, y, 18, 0, Math.PI * 2); display.stroke();
  }
  const [x, y] = pos(player.position.x, player.position.z); display.fillStyle = "#bd5f49"; display.strokeStyle = "#fff8de"; display.lineWidth = 3; display.beginPath(); display.arc(x, y, 7, 0, Math.PI * 2); display.fill(); display.stroke();
  const playerMapPosition = mapPosition(player.position.x, player.position.z);
  $("#map-player").style.left = `${playerMapPosition.x * 100}%`;
  $("#map-player").style.top = `${playerMapPosition.y * 100}%`;
}
function formatDistance(status) {
  return status.distance < 2.8 ? "You're here" : `${Math.round(status.distance)} units ${status.direction} · straight line`;
}
function updateMap() {
  const site = places[selectedSite];
  const status = locationStatus(player.position.x, player.position.z, selectedSite, progress.traces);
  $("#location-name").textContent = site.name;
  $("#location-note").textContent = site.note;
  $("#location-distance").textContent = formatDistance(status);
  const quietSite = selectedSite < sites.length, local = atPlace(selectedSite);
  $("#map-shape").hidden = !quietSite;
  $("#map-talk").hidden = !quietSite;
  $("#map-place").hidden = quietSite;
  if (quietSite) {
    $("#location-traces").textContent = status.traces === 0 ? `No ${site.kind === "flower" ? "flowers" : "lights"} left here yet` : `${status.traces} ${site.kind}${status.traces === 1 ? "" : "s"} left here`;
    $("#location-resident").textContent = `Neighbor here: ${site.resident}`;
    $("#location-improvement").textContent = `${site.improvement}: ${progress.improvements[selectedSite] ? "in place" : "not in place"}`;
    $("#map-shape").textContent = progress.improvements[selectedSite] ? site.remove : site.make;
    $("#map-talk").textContent = `Talk to ${site.resident}`;
    $("#map-shape").disabled = !local;
    $("#map-talk").disabled = !local;
    $("#map-local-help").textContent = local ? "You're close enough to chat or make a reversible change." : "Visit this spot to make changes or talk to its neighbor.";
  } else {
    const states = progress.economy.plots.map((time) => plotState(time));
    $("#location-traces").textContent = site.kind === "farm" ? `${states.filter((state) => state === "ready").length} ready · ${states.filter((state) => state === "growing").length} growing · ${states.filter((state) => state === "empty").length} empty`
      : site.kind === "market" ? `Your bag: ${progress.economy.inventory.coins} coins · ${progress.economy.inventory.turnips} turnips`
      : site.kind === "grove" ? "A peaceful place for quiet reflection"
      : site.kind === "mountain" ? "Snowy trails near the river's source"
      : site.kind === "spring" ? "The mountain stream flows down toward the village"
      : site.kind === "forest" ? "A sheltered clearing among the foothill pines"
      : site.kind === "warehouse" ? (progress.warehouse.unlocked ? "Open · supplies are saved in this browser" : "Locked · ask Mara by the well for the clue")
      : site.kind === "gallery" ? "Three original illustrated views"
      : "A sunny shore where the river meets the sea";
    $("#location-resident").textContent = site.kind === "market" ? "Buy, sell or barter at the stall" : site.kind === "farm" ? "Turnips grow in 30 seconds"
      : site.kind === "grove" ? "No particular faith or practice is required" : "A place to explore and pause";
    $("#location-improvement").textContent = site.kind === "farm" ? `Seeds in your bag: ${progress.economy.inventory.seeds}` : "";
    $("#map-place").textContent = site.action;
    $("#map-place").disabled = !local;
    $("#map-local-help").textContent = local ? "You're close enough to interact here." : "Visit this place to interact. The map doesn't move you there.";
  }
  $("#waypoint-toggle").textContent = progress.waypoint === selectedSite ? "CLEAR WAYPOINT" : "SET WAYPOINT";
  $("#waypoint-toggle").setAttribute("aria-label", `${progress.waypoint === selectedSite ? "Clear waypoint for" : "Set waypoint to"} ${site.name}`);
  document.querySelectorAll("[data-site]").forEach((button) => button.setAttribute("aria-pressed", String(Number(button.dataset.site) === selectedSite)));
  if (!$("#map-content").hidden) drawMap();
  const hint = $("#waypoint-hint");
  hint.hidden = progress.waypoint === null;
  if (progress.waypoint !== null) {
    const destination = places[progress.waypoint];
    const waypoint = locationStatus(player.position.x, player.position.z, progress.waypoint, progress.traces);
    hint.textContent = `WAYPOINT · ${destination.name} · ${formatDistance(waypoint)}`;
  }
}
function selectSite(index) {
  selectedSite = index;
  updateMap();
  $("#map-announcement").textContent = `${places[index].name}. ${$("#location-distance").textContent}. ${$("#location-traces").textContent}.`;
}
function setMapOpen(open, restoreFocus = true) {
  if (open && !$("#village-panel").hidden) setPanel(null);
  $("#map-content").hidden = !open;
  $(".map-card").classList.toggle("is-open", open);
  $("#map-toggle").setAttribute("aria-expanded", String(open));
  $("#map-toggle").textContent = open ? "CLOSE" : "OPEN MAP";
  updateMap();
  if (!open && restoreFocus) $("#map-toggle").focus();
}
places.forEach((site, index) => {
  const marker = document.createElement("button");
  marker.type = "button"; marker.className = "map-marker"; marker.dataset.site = String(index);
  const point = mapPosition(site.x, site.z);
  marker.style.left = `${point.x * 100}%`;
  marker.style.top = `${point.y * 100}%`;
  marker.setAttribute("aria-label", `Select ${site.name} on map`);
  const number = document.createElement("span"); number.textContent = String(index + 1); marker.append(number);
  marker.addEventListener("click", () => selectSite(index));
  $("#map-markers").append(marker);
  const button = document.createElement("button");
  button.type = "button"; button.dataset.site = String(index); button.textContent = site.name;
  button.addEventListener("click", () => selectSite(index));
  $("#location-list").append(button);
});
$("#district-legend").textContent = districts.map((zone) => zone.name).join(" → ");
$("#waypoint-toggle").addEventListener("click", () => {
  progress.waypoint = progress.waypoint === selectedSite ? null : selectedSite;
  save(); updateMap();
  $("#map-announcement").textContent = progress.waypoint === null ? "Waypoint cleared." : `Waypoint set to ${places[selectedSite].name}.`;
});
$("#map-shape").addEventListener("click", () => shapeSite(selectedSite));
$("#map-talk").addEventListener("click", () => talkTo(selectedSite));
$("#map-place").addEventListener("click", () => interactPlace(selectedSite, $("#map-toggle")));
$("#near-trace").addEventListener("click", interact);
$("#near-shape").addEventListener("click", () => { updateHud(); shapeSite(near); });
$("#near-talk").addEventListener("click", () => { updateHud(); talkTo(near); });
$("#near-place").addEventListener("click", () => { updateHud(); interactPlace(near, $("#near-place")); });
$("#bag-toggle").addEventListener("click", () => setPanel($("#village-panel").hidden ? "bag" : null, $("#bag-toggle")));
$("#panel-close").addEventListener("click", () => setPanel(null));
function updateHud() {
  let distance = Infinity; near = null;
  places.forEach((site, index) => {
    const d = Math.hypot(player.position.x - site.x, player.position.z - site.z);
    if (d < distance) { distance = d; near = index; }
  });
  const closest = places[near];
  const region = districts.find((zone) => player.position.x >= zone.minX && player.position.x <= zone.maxX)?.name ?? "Mossbell Village";
  $("#nearest-name").textContent = distance < 7 ? closest.name : region;
  $("#nearest-note").textContent = distance < 7 ? closest.note : "The world is yours to wander";
  if (distance >= 2.8) near = null;
  $("#near-actions").hidden = near === null;
  if (near !== null) {
    const quietSite = near < sites.length;
    $("#near-trace").hidden = !quietSite;
    $("#near-shape").hidden = !quietSite;
    $("#near-talk").hidden = !quietSite;
    $("#near-place").hidden = quietSite;
    $("#near-trace").textContent = `${closest.action} · E`;
    if (quietSite) {
      $("#near-shape").textContent = `${progress.improvements[near] ? closest.remove : closest.make} · R`;
      $("#near-talk").textContent = `Talk to ${closest.resident} · T`;
    } else $("#near-place").textContent = `${closest.action} · E`;
  }
  if (!$("#village-panel").hidden) updatePanel();
  updateMap();
}
function frame(time) {
  frameRequest = null;
  const dt = last ? Math.min((time - last) / 1000, .05) : 0; last = time;
  const pressed = (key, direction) => keys.has(key) || touch.has(direction);
  const horizontal = Number(pressed("d", "right") || keys.has("arrowright")) - Number(pressed("a", "left") || keys.has("arrowleft"));
  const vertical = Number(pressed("s", "down") || keys.has("arrowdown")) - Number(pressed("w", "up") || keys.has("arrowup"));
  if (horizontal || vertical) {
    const length = Math.hypot(horizontal, vertical);
    const speed = (keys.has("shift") || touch.has("faster") ? 5.8 : 3.6) * dt / length;
    // Screen-space directions follow the fixed camera's ground-plane axes.
    const dx = (horizontal * .81 + vertical * .59) * speed;
    const dz = (-horizontal * .59 + vertical * .81) * speed;
    if (isWalkable(player.position.x + dx, player.position.z)) player.position.x += dx;
    if (isWalkable(player.position.x, player.position.z + dz)) player.position.z += dz;
    player.rotation.y = Math.atan2(dx, dz);
    walkTime += dt * 12;
    leftFoot.position.z = Math.sin(walkTime) * .17;
    rightFoot.position.z = -leftFoot.position.z;
    saveTimer += dt;
    if (saveTimer > 2) { save(); saveTimer = 0; }
  } else { leftFoot.position.z = 0; rightFoot.position.z = 0; }
  const onBridge = Math.abs(player.position.x - bridge.x) < bridge.length / 2
    && Math.abs(player.position.z - bridge.z) < bridge.width / 2 - bridge.clearance;
  const targetHeight = mountainHeight(player.position.x) + (onBridge ? .43 : 0);
  player.position.y += (targetHeight - player.position.y) * (1 - Math.exp(-14 * dt));
  const follow = reducedMotion.matches ? 1 : 1 - Math.exp(-5 * dt);
  cameraTarget.lerp(player.position, follow);
  camera.position.set(cameraTarget.x + 16, cameraTarget.y + 23, cameraTarget.z + 22);
  camera.lookAt(cameraTarget.x, cameraTarget.y + .6, cameraTarget.z);
  hudTimer += dt;
  if (hudTimer > .2) { updateHud(); hudTimer = 0; }
  renderer.render(scene, camera);
  if (horizontal || vertical || cameraTarget.distanceTo(player.position) > .005 || Math.abs(player.position.y - targetHeight) > .005) wake();
  else { last = 0; updateHud(); }
}

addEventListener("resize", resize);
addEventListener("keydown", (event) => {
  const key = event.key.toLowerCase();
  if (key === "escape" && !$("#village-panel").hidden) { event.preventDefault(); setPanel(null); return; }
  if (key === "escape" && !$("#map-content").hidden) { event.preventDefault(); setMapOpen(false); return; }
  if (event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement) return;
  if (key === "m" && !event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey) {
    event.preventDefault(); setMapOpen($("#map-content").hidden); return;
  }
  if (key === "b" && !event.repeat && !event.altKey && !event.ctrlKey && !event.metaKey) {
    event.preventDefault(); setPanel($("#village-panel").hidden ? "bag" : null, $("#bag-toggle")); return;
  }
  if (["e", "r", "t"].includes(key) && event.target instanceof HTMLButtonElement && event.target.closest("#map-content, #village-panel")) return;
  if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", "shift", "e", "r", "t"].includes(key)) {
    event.preventDefault(); keys.add(key); wake();
    if (key === "e" && !event.repeat) interact();
    if (key === "r" && !event.repeat) { updateHud(); shapeSite(near); }
    if (key === "t" && !event.repeat) { updateHud(); talkTo(near); }
  }
});
addEventListener("keyup", (event) => {
  if (keys.delete(event.key.toLowerCase())) { save(); wake(); }
});
addEventListener("blur", () => { keys.clear(); touch.clear(); save(); wake(); });
document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    keys.clear(); touch.clear(); save();
    clearTimeout(cropTimer);
    if (frameRequest !== null) cancelAnimationFrame(frameRequest);
    frameRequest = null;
  } else { refreshCrops(); wake(); }
  last = 0;
});
document.querySelectorAll("[data-move], #wander-button").forEach((button) => {
  const direction = button.dataset.move || "faster";
  button.addEventListener("pointerdown", (event) => { event.preventDefault(); button.setPointerCapture(event.pointerId); touch.add(direction); wake(); });
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) button.addEventListener(type, () => { touch.delete(direction); save(); wake(); });
});
$("#interact-button").addEventListener("click", interact);
$("#guide-toggle").addEventListener("click", () => {
  const button = $("#guide-toggle"), expanded = button.getAttribute("aria-expanded") !== "true";
  button.setAttribute("aria-expanded", String(expanded));
  button.textContent = expanded ? "CLOSE" : "ABOUT";
  $(".guide-panel").classList.toggle("is-expanded", expanded);
});
$("#map-toggle").addEventListener("click", () => setMapOpen($("#map-content").hidden));
$("#quality").addEventListener("click", () => {
  progress.quality = progress.quality === "high" ? "low" : "high";
  $("#quality").textContent = `DETAIL: ${progress.quality.toUpperCase()}`; resize(); save();
});
for (const [selector, direction] of [["#zoom-in", 1], ["#zoom-out", -1]]) $(selector).addEventListener("click", () => { zoom = clamp(zoom + direction * .15, .7, 1.45); resize(); });
renderer.domElement.addEventListener("webglcontextlost", (event) => { event.preventDefault(); $("#loading").textContent = "Graphics were interrupted. Please reload to return to the village."; $("#loading").classList.remove("is-gone"); });
$("#quality").textContent = `DETAIL: ${progress.quality.toUpperCase()}`;
resize(); updateHud(); refreshCrops(); $("#loading").classList.add("is-gone");
if (start.moved) { save(); toast("Your previous position was obstructed, so you were placed nearby.", 6000); }
wake();
