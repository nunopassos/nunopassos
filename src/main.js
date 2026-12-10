import * as THREE from "three";
import "./style.css";

const WORLD_LIMIT = 48;
const MAP_RANGE = 56;
const DISCOVERY_RADIUS = 4;
const EXPLORE_CELL_SIZE = 4;
const EXPLORE_GRID_SIZE = Math.ceil((MAP_RANGE * 2) / EXPLORE_CELL_SIZE);
const PROGRESS_KEY = "wanderlight-progress-v1";
const clock = new THREE.Clock();
const scene = new THREE.Scene();
scene.background = new THREE.Color("#c7d9d4");
scene.fog = new THREE.Fog("#c7d9d4", 62, 148);

const camera = new THREE.PerspectiveCamera(48, 1, 0.1, 220);
const renderer = new THREE.WebGLRenderer({
  canvas: document.querySelector("#world"),
  antialias: true,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

scene.add(new THREE.HemisphereLight("#e7f5e9", "#62745d", 2.0));
const sunlight = new THREE.DirectionalLight("#fff1d2", 3.1);
sunlight.position.set(-32, 54, 24);
sunlight.castShadow = true;
sunlight.shadow.mapSize.set(2048, 2048);
sunlight.shadow.camera.left = -72;
sunlight.shadow.camera.right = 72;
sunlight.shadow.camera.top = 72;
sunlight.shadow.camera.bottom = -72;
sunlight.shadow.normalBias = 0.035;
scene.add(sunlight);

const materials = {
  wood: new THREE.MeshStandardMaterial({ color: "#795c42", roughness: 1 }),
  paleWood: new THREE.MeshStandardMaterial({ color: "#bb9568", roughness: 1 }),
  stone: new THREE.MeshStandardMaterial({ color: "#88948a", roughness: 1, flatShading: true }),
  darkStone: new THREE.MeshStandardMaterial({ color: "#596d62", roughness: 1, flatShading: true }),
  cream: new THREE.MeshStandardMaterial({ color: "#f1e4c8", roughness: 1 }),
  gold: new THREE.MeshStandardMaterial({ color: "#efbe6b", roughness: 0.72, metalness: 0.08 }),
  water: new THREE.MeshStandardMaterial({
    color: "#83c6bd",
    roughness: 0.3,
    metalness: 0.04,
    transparent: true,
    opacity: 0.84,
  }),
  leaf: new THREE.MeshStandardMaterial({ color: "#567c5b", roughness: 1, flatShading: true }),
};

const landmarks = [
  { name: "Fernwake Camp", subtitle: "A warm little welcome", x: -12, z: 7, kind: "camp", icon: "⌂", color: "#f0bd73" },
  { name: "Sunspine Obelisk", subtitle: "Where the hills catch fire", x: 22, z: -25, kind: "obelisk", icon: "◇", color: "#f0c77e" },
  { name: "Glassmere Pool", subtitle: "A mirror tucked in the pines", x: 27, z: 12, kind: "pool", icon: "◌", color: "#86d2ca" },
  { name: "Northwind Lookout", subtitle: "Take in the whole wide world", x: -27, z: -29, kind: "lookout", icon: "△", color: "#e6ce9e" },
  { name: "Willowroot Shrine", subtitle: "Something old and gentle", x: -32, z: 29, kind: "shrine", icon: "✳", color: "#d0bca1" },
  { name: "Driftwatch Arch", subtitle: "An open door to nowhere", x: 8, z: 37, kind: "arch", icon: "⌒", color: "#e2d3b5" },
];

function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "null");
    if (!saved || saved.version !== 1) return { visited: [], explored: [], position: null };
    const validNames = new Set(landmarks.map((place) => place.name));
    const visited = Array.isArray(saved.visited)
      ? saved.visited.filter((name) => validNames.has(name))
      : [];
    const explored = Array.isArray(saved.explored)
      ? saved.explored.filter((index) => Number.isInteger(index) && index >= 0 && index < EXPLORE_GRID_SIZE ** 2)
      : [];
    const position = saved.position &&
      Number.isFinite(saved.position.x) &&
      Number.isFinite(saved.position.z)
      ? {
          x: THREE.MathUtils.clamp(saved.position.x, -WORLD_LIMIT, WORLD_LIMIT),
          z: THREE.MathUtils.clamp(saved.position.z, -WORLD_LIMIT, WORLD_LIMIT),
        }
      : null;
    return { visited, explored, position };
  } catch (error) {
    console.warn("Wanderlight progress could not be loaded.", error);
    return { visited: [], explored: [], position: null };
  }
}

const savedProgress = loadProgress();
const visited = new Set(savedProgress.visited);
const exploredCells = new Set(savedProgress.explored);

const paths = [
  [[-5, 11], [-12, 7], [-22, 4], [-32, 0]],
  [[-5, 11], [1, 5], [12, -6], [22, -25]],
  [[-5, 11], [7, 13], [17, 15], [27, 12]],
  [[-5, 11], [-10, -1], [-19, -15], [-27, -29]],
  [[-5, 11], [-14, 17], [-23, 25], [-32, 29]],
  [[-5, 11], [0, 20], [5, 30], [8, 37]],
];

function terrainHeight(x, z) {
  const rolling =
    Math.sin(x * 0.095) * 0.72 +
    Math.cos(z * 0.085) * 0.82 +
    Math.sin((x + z) * 0.052) * 1.1 +
    Math.cos((x - z) * 0.041) * 0.56;
  const hills = [
    [-31, -24, 5.8, 13],
    [25, -31, 7.5, 15],
    [35, 25, 4.5, 12],
    [-38, 35, 5.3, 14],
  ].reduce((sum, [hx, hz, height, spread]) => {
    const distance = (x - hx) ** 2 + (z - hz) ** 2;
    return sum + height * Math.exp(-distance / (spread * spread));
  }, 0);
  return rolling + hills;
}

function makeTerrain() {
  const geometry = new THREE.PlaneGeometry(136, 136, 136, 136);
  geometry.rotateX(-Math.PI / 2);
  const positions = geometry.attributes.position;
  const colors = [];
  const low = new THREE.Color("#aeb891");
  const meadow = new THREE.Color("#78936e");
  const high = new THREE.Color("#a9ad91");
  const rock = new THREE.Color("#c1bba4");
  for (let i = 0; i < positions.count; i += 1) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    const y = terrainHeight(x, z);
    positions.setY(i, y);
    const tint = new THREE.Color();
    if (y < -0.3) tint.copy(low).lerp(meadow, THREE.MathUtils.smoothstep(y, -2.2, 0.4));
    else if (y < 3.8) tint.copy(meadow).lerp(high, THREE.MathUtils.smoothstep(y, 1.1, 4.3));
    else tint.copy(high).lerp(rock, THREE.MathUtils.smoothstep(y, 4, 8));
    const variation = 0.96 + 0.035 * Math.sin(x * 0.7 + z * 0.19) * Math.cos(z * 0.48);
    tint.multiplyScalar(variation);
    colors.push(tint.r, tint.g, tint.b);
  }
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }),
  );
  mesh.receiveShadow = true;
  mesh.name = "procedural meadow";
  scene.add(mesh);
  return mesh;
}

const terrain = makeTerrain();

function addMesh(parent, geometry, material, position, scale = [1, 1, 1], rotationY = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  mesh.rotation.y = rotationY;
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addPath(points) {
  const vertices = [];
  const indices = [];
  const halfWidth = 0.88;
  let vertex = 0;
  for (let segment = 0; segment < points.length - 1; segment += 1) {
    const [x1, z1] = points[segment];
    const [x2, z2] = points[segment + 1];
    const length = Math.hypot(x2 - x1, z2 - z1);
    const steps = Math.max(2, Math.ceil(length / 1.8));
    const nx = -(z2 - z1) / length;
    const nz = (x2 - x1) / length;
    for (let step = 0; step <= steps; step += 1) {
      if (segment > 0 && step === 0) continue;
      const t = step / steps;
      const x = THREE.MathUtils.lerp(x1, x2, t);
      const z = THREE.MathUtils.lerp(z1, z2, t);
      for (const side of [-1, 1]) {
        const px = x + nx * halfWidth * side;
        const pz = z + nz * halfWidth * side;
        vertices.push(px, terrainHeight(px, pz) + 0.065, pz);
      }
      if (vertex > 0) {
        indices.push(vertex - 2, vertex, vertex - 1, vertex - 1, vertex, vertex + 1);
      }
      vertex += 2;
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  scene.add(new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ color: "#c5b58d", roughness: 1, side: THREE.DoubleSide }),
  ));
}
paths.forEach(addPath);

function addPines() {
  let seed = 79413;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const trunks = [];
  const crowns = [];
  const secondCrowns = [];
  for (let i = 0; i < 290; i += 1) {
    const x = (random() * 2 - 1) * 49;
    const z = (random() * 2 - 1) * 49;
    const closeToPlace = landmarks.some((place) => Math.hypot(x - place.x, z - place.z) < 5.5);
    const closeToPath = paths.some((path) => path.some(([px, pz]) => Math.hypot(x - px, z - pz) < 2.5));
    if (closeToPlace || closeToPath || Math.hypot(x + 5, z - 11) < 8) continue;
    const size = 0.68 + random() * 0.72;
    const y = terrainHeight(x, z);
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(x, y, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), random() * Math.PI * 2),
      new THREE.Vector3(size, size, size),
    );
    trunks.push(matrix);
    crowns.push(new THREE.Matrix4().compose(
      new THREE.Vector3(x, y + 1.55 * size, z),
      new THREE.Quaternion(),
      new THREE.Vector3(size, size, size),
    ));
    secondCrowns.push(new THREE.Matrix4().compose(
      new THREE.Vector3(x, y + 2.15 * size, z),
      new THREE.Quaternion(),
      new THREE.Vector3(size * 0.72, size * 0.72, size * 0.72),
    ));
  }
  const trunkMesh = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.13, 0.21, 1.8, 5),
    materials.wood,
    trunks.length,
  );
  const crownMesh = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.93, 2.05, 6),
    materials.leaf,
    crowns.length,
  );
  const upperMesh = new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.68, 1.65, 6),
    materials.leaf,
    secondCrowns.length,
  );
  trunkMesh.castShadow = true;
  crownMesh.castShadow = true;
  upperMesh.castShadow = true;
  trunks.forEach((matrix, index) => {
    const trunkPosition = new THREE.Vector3().setFromMatrixPosition(matrix);
    const scale = matrix.getMaxScaleOnAxis();
    matrix.compose(
      new THREE.Vector3(trunkPosition.x, trunkPosition.y + 0.9 * scale, trunkPosition.z),
      new THREE.Quaternion(),
      new THREE.Vector3(scale, scale, scale),
    );
    trunkMesh.setMatrixAt(index, matrix);
    crownMesh.setMatrixAt(index, crowns[index]);
    upperMesh.setMatrixAt(index, secondCrowns[index]);
    const green = new THREE.Color().setHSL(0.27 + random() * 0.045, 0.24 + random() * 0.1, 0.31 + random() * 0.07);
    crownMesh.setColorAt(index, green);
    upperMesh.setColorAt(index, green.clone().multiplyScalar(1.05));
  });
  scene.add(trunkMesh, crownMesh, upperMesh);
}
addPines();

function createLantern(parent, x, y, z) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  parent.add(group);
  addMesh(group, new THREE.CylinderGeometry(0.045, 0.06, 1.15, 5), materials.wood, [0, 0.57, 0]);
  addMesh(group, new THREE.BoxGeometry(0.36, 0.36, 0.36), materials.gold, [0, 1.2, 0]);
  addMesh(group, new THREE.ConeGeometry(0.28, 0.22, 5), materials.wood, [0, 1.49, 0]);
  const light = new THREE.PointLight("#ffc978", 1.8, 7, 2);
  light.position.set(0, 1.2, 0);
  group.add(light);
}

function buildLandmark(place) {
  const root = new THREE.Group();
  root.position.set(place.x, terrainHeight(place.x, place.z), place.z);
  scene.add(root);
  const y = 0;

  if (place.kind === "camp") {
    addMesh(root, new THREE.CylinderGeometry(0.12, 0.15, 3.5, 6), materials.wood, [-2, 1.7, 0], [1, 1, 1], -0.13);
    addMesh(root, new THREE.CylinderGeometry(0.12, 0.15, 3.5, 6), materials.wood, [2, 1.7, 0], [1, 1, 1], 0.13);
    const roof = addMesh(root, new THREE.ConeGeometry(3.2, 2.8, 4), materials.cream, [0, 3.3, 0]);
    roof.rotation.y = Math.PI / 4;
    addMesh(root, new THREE.BoxGeometry(4.7, 0.22, 0.24), materials.wood, [0, 2.2, 0]);
    addMesh(root, new THREE.CylinderGeometry(1.1, 1.2, 0.38, 7), materials.darkStone, [4.1, 0.18, 1.4]);
    addMesh(root, new THREE.SphereGeometry(0.46, 8, 6), materials.gold, [4.1, 0.62, 1.4]);
    createLantern(root, -4.1, 0, 0.6);
  } else if (place.kind === "obelisk") {
    addMesh(root, new THREE.CylinderGeometry(1.5, 2.1, 0.7, 7), materials.darkStone, [0, 0.34, 0]);
    addMesh(root, new THREE.CylinderGeometry(0.62, 0.98, 5.7, 5), materials.gold, [0, 3.3, 0], [1, 1, 1], 0.16);
    addMesh(root, new THREE.ConeGeometry(0.62, 1.6, 5), materials.cream, [0, 6.95, 0], [1, 1, 1], 0.16);
    addMesh(root, new THREE.TorusGeometry(1.28, 0.07, 6, 24), materials.gold, [0, 3.6, 0]);
    root.children[root.children.length - 1].rotation.x = Math.PI / 2;
  } else if (place.kind === "pool") {
    const pool = addMesh(root, new THREE.CircleGeometry(5.5, 12), materials.water, [0, 0.14, 0]);
    pool.rotation.x = -Math.PI / 2;
    const rim = addMesh(root, new THREE.TorusGeometry(5.5, 0.28, 5, 12), materials.stone, [0, 0.18, 0]);
    rim.rotation.x = Math.PI / 2;
    for (let i = 0; i < 5; i += 1) {
      const angle = i * Math.PI * 0.4;
      addMesh(root, new THREE.DodecahedronGeometry(0.6 + (i % 2) * 0.25, 0), materials.darkStone,
        [Math.cos(angle) * 6.3, 0.35, Math.sin(angle) * 6.3]);
    }
    addMesh(root, new THREE.IcosahedronGeometry(0.36, 0), materials.cream, [1.4, 0.25, -1.6]);
  } else if (place.kind === "lookout") {
    addMesh(root, new THREE.CylinderGeometry(1.8, 2.3, 0.75, 7), materials.darkStone, [0, 0.38, 0]);
    addMesh(root, new THREE.CylinderGeometry(1.2, 1.7, 0.35, 7), materials.paleWood, [0, 0.92, 0]);
    for (let i = 0; i < 5; i += 1) {
      const angle = (i / 5) * Math.PI * 2;
      addMesh(root, new THREE.CylinderGeometry(0.1, 0.14, 2.2, 5),
        materials.paleWood, [Math.cos(angle) * 1.05, 2.15, Math.sin(angle) * 1.05]);
    }
    addMesh(root, new THREE.ConeGeometry(2.2, 1.4, 5), materials.cream, [0, 3.85, 0]);
    addMesh(root, new THREE.CylinderGeometry(0.055, 0.055, 3, 5), materials.wood, [0, 1.15, 1.7], [1, 1, 1], Math.PI / 2);
    createLantern(root, -1.9, 0, 0.3);
  } else if (place.kind === "shrine") {
    addMesh(root, new THREE.CylinderGeometry(2.1, 2.6, 0.5, 8), materials.darkStone, [0, 0.25, 0]);
    addMesh(root, new THREE.CylinderGeometry(1.55, 1.8, 0.25, 8), materials.stone, [0, 0.62, 0]);
    addMesh(root, new THREE.TorusGeometry(1.2, 0.16, 5, 7), materials.cream, [0, 1.6, 0]);
    root.children[root.children.length - 1].rotation.x = Math.PI / 2;
    addMesh(root, new THREE.IcosahedronGeometry(0.5, 0), materials.gold, [0, 1.7, 0]);
    for (const [x, z] of [[-2.8, -1], [2.8, -0.5], [-1.8, 2.5], [1.8, 2.6]]) {
      addMesh(root, new THREE.DodecahedronGeometry(0.75, 0), materials.stone, [x, 0.55, z]);
    }
  } else {
    for (const x of [-2.4, 2.4]) {
      addMesh(root, new THREE.CylinderGeometry(0.42, 0.6, 5.5, 6), materials.cream, [x, 2.75, 0]);
      addMesh(root, new THREE.CylinderGeometry(0.58, 0.62, 0.35, 6), materials.gold, [x, 4.8, 0]);
    }
    addMesh(root, new THREE.BoxGeometry(5.7, 0.45, 0.62), materials.cream, [0, 5.35, 0]);
    addMesh(root, new THREE.BoxGeometry(0.52, 1.2, 0.66), materials.gold, [0, 5.35, 0]);
    addMesh(root, new THREE.DodecahedronGeometry(0.55, 0), materials.gold, [0, 6.1, 0]);
  }

  const marker = makeMarker(place);
  marker.position.set(place.x, terrainHeight(place.x, place.z) + 8.5, place.z);
  scene.add(marker);
  place.marker = marker;
  place.root = root;
}
landmarks.forEach(buildLandmark);

function makeMarker(place) {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 112;
  const context = canvas.getContext("2d");
  context.fillStyle = "rgba(25, 43, 38, .82)";
  context.beginPath();
  context.roundRect(3, 3, 506, 106, 28);
  context.fill();
  context.fillStyle = place.color;
  context.beginPath();
  context.arc(55, 56, 13, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#f7f3e8";
  context.font = "600 34px 'Avenir Next', Avenir, sans-serif";
  context.textBaseline = "middle";
  context.fillText(place.name, 88, 57);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false }));
  sprite.scale.set(8.5, 1.86, 1);
  return sprite;
}

const player = new THREE.Group();
const character = new THREE.Group();
player.add(character);
scene.add(player);
const skin = new THREE.MeshStandardMaterial({ color: "#e8bb91", roughness: 0.9 });
const outfit = new THREE.MeshStandardMaterial({ color: "#b86f54", roughness: 1, flatShading: true });
const trousers = new THREE.MeshStandardMaterial({ color: "#344b48", roughness: 1, flatShading: true });
const hatMaterial = new THREE.MeshStandardMaterial({ color: "#e5bd79", roughness: 1, flatShading: true });
addMesh(character, new THREE.CapsuleGeometry(0.42, 0.7, 3, 6), outfit, [0, 1.15, 0]);
addMesh(character, new THREE.SphereGeometry(0.36, 8, 6), skin, [0, 1.92, 0]);
addMesh(character, new THREE.CylinderGeometry(0.4, 0.45, 0.14, 7), hatMaterial, [0, 2.2, 0]);
addMesh(character, new THREE.ConeGeometry(0.32, 0.5, 6), hatMaterial, [0, 2.48, 0]);
addMesh(character, new THREE.BoxGeometry(0.13, 0.58, 0.17), trousers, [-0.19, 0.55, 0]);
addMesh(character, new THREE.BoxGeometry(0.13, 0.58, 0.17), trousers, [0.19, 0.55, 0]);
addMesh(character, new THREE.BoxGeometry(0.16, 0.57, 0.16), outfit, [-0.49, 1.1, 0]);
addMesh(character, new THREE.BoxGeometry(0.16, 0.57, 0.16), outfit, [0.49, 1.1, 0]);
const face = new THREE.MeshStandardMaterial({ color: "#413c35", roughness: 1 });
addMesh(character, new THREE.SphereGeometry(0.045, 5, 4), face, [-0.12, 1.95, -0.31]);
addMesh(character, new THREE.SphereGeometry(0.045, 5, 4), face, [0.12, 1.95, -0.31]);
const shadow = new THREE.Mesh(
  new THREE.CircleGeometry(0.64, 16),
  new THREE.MeshBasicMaterial({ color: "#263d36", transparent: true, opacity: 0.22, depthWrite: false }),
);
shadow.rotation.x = -Math.PI / 2;
shadow.position.y = 0.06;
scene.add(shadow);

const spawn = savedProgress.position || { x: -5, z: 11 };
const position = new THREE.Vector3(spawn.x, terrainHeight(spawn.x, spawn.z), spawn.z);
player.position.copy(position);

const obstacleRadii = landmarks
  .filter((place) => place.kind !== "pool")
  .map((place) => ({ x: place.x, z: place.z, radius: place.kind === "camp" ? 3.4 : 3.1 }));

const destinationRing = new THREE.Mesh(
  new THREE.RingGeometry(0.4, 0.58, 24),
  new THREE.MeshBasicMaterial({ color: "#f2ca87", side: THREE.DoubleSide, transparent: true, opacity: 0.9 }),
);
destinationRing.rotation.x = -Math.PI / 2;
destinationRing.visible = false;
scene.add(destinationRing);

const keys = new Set();
const target = { x: null, z: null };
let yaw = 0;
let pitch = 0.32;
let dragging = false;
let movedPointer = false;
let lastPointer = { x: 0, y: 0 };
let dragOrigin = { x: 0, y: 0 };
let toastTimer;
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const landmarkButtons = new Map();
const minimap = document.querySelector("#minimap");
const mapContext = minimap.getContext("2d");
let lastSavedPosition = { x: position.x, z: position.z };
let saveTimer = 0;
let lastExploredGridCell = null;
let ambientAudio;

function saveProgress() {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({
      version: 1,
      visited: [...visited],
      explored: [...exploredCells],
      position: { x: position.x, z: position.z },
    }));
    lastSavedPosition = { x: position.x, z: position.z };
  } catch (error) {
    console.warn("Wanderlight progress could not be saved.", error);
  }
}

function revealNearbyMap() {
  const gridX = Math.floor((position.x + MAP_RANGE) / EXPLORE_CELL_SIZE);
  const gridZ = Math.floor((position.z + MAP_RANGE) / EXPLORE_CELL_SIZE);
  const gridCell = gridZ * EXPLORE_GRID_SIZE + gridX;
  if (gridCell === lastExploredGridCell) return;
  lastExploredGridCell = gridCell;
  const radius = Math.ceil(10 / EXPLORE_CELL_SIZE);
  let changed = false;
  for (let z = Math.max(0, gridZ - radius); z <= Math.min(EXPLORE_GRID_SIZE - 1, gridZ + radius); z += 1) {
    for (let x = Math.max(0, gridX - radius); x <= Math.min(EXPLORE_GRID_SIZE - 1, gridX + radius); x += 1) {
      const worldX = -MAP_RANGE + (x + 0.5) * EXPLORE_CELL_SIZE;
      const worldZ = -MAP_RANGE + (z + 0.5) * EXPLORE_CELL_SIZE;
      if (Math.hypot(worldX - position.x, worldZ - position.z) > 10) continue;
      const index = z * EXPLORE_GRID_SIZE + x;
      if (!exploredCells.has(index)) {
        exploredCells.add(index);
        changed = true;
      }
    }
  }
  if (changed) saveProgress();
}

function makeLandmarkList() {
  const list = document.querySelector("#landmark-list");
  landmarks.forEach((place, index) => {
    const button = document.createElement("button");
    button.className = "landmark-button";
    button.type = "button";
    button.innerHTML = `<span class="landmark-icon" style="--place-color:${place.color}">${place.icon}</span><span class="landmark-copy"><strong>${visited.has(place.name) ? place.name : "Uncharted wonder"}</strong><small>${visited.has(place.name) ? place.subtitle : "Keep wandering to uncover it"}</small></span><span class="landmark-arrow" aria-hidden="true">↗</span>`;
    button.disabled = !visited.has(place.name);
    button.addEventListener("click", () => setDestination(place.x, place.z));
    list.append(button);
    landmarkButtons.set(place.name, button);
    place.index = index + 1;
  });
}
makeLandmarkList();

function setDestination(x, z) {
  target.x = THREE.MathUtils.clamp(x, -WORLD_LIMIT, WORLD_LIMIT);
  target.z = THREE.MathUtils.clamp(z, -WORLD_LIMIT, WORLD_LIMIT);
  destinationRing.position.set(target.x, terrainHeight(target.x, target.z) + 0.12, target.z);
  destinationRing.visible = true;
  showToast("Your next little adventure awaits");
}

function showToast(message) {
  const toast = document.querySelector("#toast");
  toast.textContent = message;
  toast.classList.add("visible");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("visible"), 2200);
}

function createAmbientAudio() {
  const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextConstructor) return null;

  const context = new AudioContextConstructor();
  const master = context.createGain();
  master.gain.value = 0;
  master.connect(context.destination);

  for (const [frequency, waveform, volume] of [
    [110, "sine", 0.22],
    [164.81, "triangle", 0.1],
  ]) {
    const oscillator = context.createOscillator();
    const voice = context.createGain();
    oscillator.type = waveform;
    oscillator.frequency.value = frequency;
    voice.gain.value = volume;
    oscillator.connect(voice);
    voice.connect(master);
    oscillator.start();
  }

  const noiseBuffer = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
  const noiseData = noiseBuffer.getChannelData(0);
  for (let i = 0; i < noiseData.length; i += 1) noiseData[i] = Math.random() * 2 - 1;
  const noise = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const wind = context.createGain();
  noise.buffer = noiseBuffer;
  noise.loop = true;
  filter.type = "lowpass";
  filter.frequency.value = 480;
  wind.gain.value = 0.08;
  noise.connect(filter);
  filter.connect(wind);
  wind.connect(master);
  noise.start();

  return { context, master };
}

async function toggleAmbientAudio() {
  const button = document.querySelector("#audio-toggle");
  try {
    if (!ambientAudio) ambientAudio = createAmbientAudio();
    if (!ambientAudio) {
      showToast("Ambient sound is not available in this browser");
      return;
    }

    const enabled = button.getAttribute("aria-pressed") !== "true";
    await ambientAudio.context.resume();
    ambientAudio.master.gain.cancelScheduledValues(ambientAudio.context.currentTime);
    ambientAudio.master.gain.setTargetAtTime(
      enabled ? 0.3 : 0,
      ambientAudio.context.currentTime,
      0.5,
    );
    button.setAttribute("aria-pressed", String(enabled));
    button.textContent = enabled ? "♫ SOUND ON" : "♫ SOUND OFF";
  } catch (error) {
    console.warn("Wanderlight ambient sound could not be started.", error);
    showToast("Ambient sound could not be started");
  }
}

document.querySelector("#audio-toggle").addEventListener("click", toggleAmbientAudio);

function updateMap() {
  const size = minimap.width;
  const center = size / 2;
  const scale = size / (MAP_RANGE * 2);
  mapContext.clearRect(0, 0, size, size);
  mapContext.fillStyle = "#dce4cf";
  mapContext.fillRect(0, 0, size, size);
  mapContext.strokeStyle = "rgba(90, 119, 88, .14)";
  mapContext.lineWidth = 1;
  for (let grid = -2; grid <= 2; grid += 1) {
    mapContext.beginPath();
    mapContext.moveTo(center + grid * 20 * scale, 0);
    mapContext.lineTo(center + grid * 20 * scale, size);
    mapContext.stroke();
    mapContext.beginPath();
    mapContext.moveTo(0, center + grid * 20 * scale);
    mapContext.lineTo(size, center + grid * 20 * scale);
    mapContext.stroke();
  }
  mapContext.lineCap = "round";
  mapContext.lineJoin = "round";
  for (const path of paths) {
    mapContext.beginPath();
    path.forEach(([x, z], index) => {
      const px = center + x * scale;
      const py = center + z * scale;
      if (index === 0) mapContext.moveTo(px, py);
      else mapContext.lineTo(px, py);
    });
    mapContext.strokeStyle = "#c5b486";
    mapContext.lineWidth = 3.2;
    mapContext.stroke();
  }
  for (let index = 0; index < EXPLORE_GRID_SIZE ** 2; index += 1) {
    if (exploredCells.has(index)) continue;
    const gridX = index % EXPLORE_GRID_SIZE;
    const gridZ = Math.floor(index / EXPLORE_GRID_SIZE);
    const worldX = -MAP_RANGE + gridX * EXPLORE_CELL_SIZE;
    const worldZ = -MAP_RANGE + gridZ * EXPLORE_CELL_SIZE;
    const x = center + worldX * scale;
    const y = center + worldZ * scale;
    const cell = EXPLORE_CELL_SIZE * scale + 0.5;
    mapContext.fillStyle = "rgba(39, 57, 48, .94)";
    mapContext.fillRect(x, y, cell, cell);
  }
  landmarks.filter((place) => visited.has(place.name)).forEach((place) => {
    const x = center + place.x * scale;
    const y = center + place.z * scale;
    mapContext.beginPath();
    mapContext.fillStyle = place.color;
    mapContext.arc(x, y, 4.3, 0, Math.PI * 2);
    mapContext.fill();
    mapContext.strokeStyle = "#f8f5e9";
    mapContext.lineWidth = 1.5;
    mapContext.stroke();
  });
  const px = center + position.x * scale;
  const pz = center + position.z * scale;
  mapContext.beginPath();
  mapContext.fillStyle = "#c96f50";
  mapContext.arc(px, pz, 6, 0, Math.PI * 2);
  mapContext.fill();
  mapContext.strokeStyle = "#fff8e9";
  mapContext.lineWidth = 2.5;
  mapContext.stroke();
}

function updateHud() {
  const nearest = landmarks
    .map((place) => ({ place, distance: Math.hypot(place.x - position.x, place.z - position.z) }))
    .sort((a, b) => a.distance - b.distance)[0];
  document.querySelector("#coordinates").textContent =
    `${Math.round(position.x).toString().padStart(2, "0")} · ${Math.round(position.z).toString().padStart(2, "0")}`;
  document.querySelector("#nearest-name").textContent =
    visited.has(nearest.place.name) ? nearest.place.name : "A hidden wonder";
  document.querySelector("#nearest-distance").textContent =
    visited.has(nearest.place.name) && nearest.distance < 2.5
      ? "You made it. Take a moment."
      : `${Math.round(nearest.distance)} steps ${visited.has(nearest.place.name) ? "away" : "to discover"}`;
  document.querySelector("#found-count").textContent = `${visited.size} / ${landmarks.length}`;
  landmarks.forEach((place) => {
    const distance = Math.hypot(place.x - position.x, place.z - position.z);
    const button = landmarkButtons.get(place.name);
    button.classList.toggle("is-near", distance < DISCOVERY_RADIUS && !visited.has(place.name));
    button.classList.toggle("is-found", visited.has(place.name));
    button.disabled = !visited.has(place.name);
    button.querySelector("strong").textContent = visited.has(place.name) ? place.name : "Uncharted wonder";
    button.querySelector("small").textContent =
      visited.has(place.name) ? place.subtitle : "Keep wandering to uncover it";
    place.marker.visible = visited.has(place.name) || distance < 10;
  });
}

function handleMovement(delta) {
  let forward = 0;
  let strafe = 0;
  if (keys.has("KeyW") || keys.has("ArrowUp")) forward += 1;
  if (keys.has("KeyS") || keys.has("ArrowDown")) forward -= 1;
  if (keys.has("KeyD") || keys.has("ArrowRight")) strafe += 1;
  if (keys.has("KeyA") || keys.has("ArrowLeft")) strafe -= 1;

  if (forward || strafe) {
    target.x = null;
    target.z = null;
    destinationRing.visible = false;
    const length = Math.hypot(forward, strafe);
    forward /= length;
    strafe /= length;
    const speed = keys.has("ShiftLeft") || keys.has("ShiftRight") ? 8.1 : 5.2;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    const dx = (strafe * cos - forward * sin) * speed * delta;
    const dz = (-forward * cos - strafe * sin) * speed * delta;
    movePlayer(dx, dz);
  } else if (target.x !== null) {
    const dx = target.x - position.x;
    const dz = target.z - position.z;
    const distance = Math.hypot(dx, dz);
    if (distance < 0.55) {
      target.x = null;
      target.z = null;
      destinationRing.visible = false;
    } else {
      const step = Math.min(distance, 4.4 * delta);
      movePlayer((dx / distance) * step, (dz / distance) * step);
    }
  }
}

function movePlayer(dx, dz) {
  const collides = (x, z) => obstacleRadii.some(
    (obstacle) => Math.hypot(x - obstacle.x, z - obstacle.z) < obstacle.radius,
  );
  const nextX = THREE.MathUtils.clamp(position.x + dx, -WORLD_LIMIT, WORLD_LIMIT);
  if (!collides(nextX, position.z)) position.x = nextX;
  const nextZ = THREE.MathUtils.clamp(position.z + dz, -WORLD_LIMIT, WORLD_LIMIT);
  if (!collides(position.x, nextZ)) position.z = nextZ;
  position.y = terrainHeight(position.x, position.z);
  if (Math.abs(dx) + Math.abs(dz) > 0.0001) {
    character.rotation.y = Math.atan2(dx, dz);
  }
}

function updateVisitState() {
  let discovered = false;
  landmarks.forEach((place) => {
    if (!visited.has(place.name) && Math.hypot(place.x - position.x, place.z - position.z) < DISCOVERY_RADIUS) {
      visited.add(place.name);
      landmarkButtons.get(place.name).classList.add("is-found");
      showToast(`Found ${place.name}`);
      discovered = true;
    }
  });
  if (discovered) saveProgress();
}

function handlePointerDown(event) {
  if (event.button !== 0) return;
  dragging = true;
  movedPointer = false;
  lastPointer = { x: event.clientX, y: event.clientY };
  dragOrigin = { x: event.clientX, y: event.clientY };
  renderer.domElement.setPointerCapture(event.pointerId);
}

function handlePointerMove(event) {
  if (!dragging) return;
  const dx = event.clientX - lastPointer.x;
  const dy = event.clientY - lastPointer.y;
  if (Math.hypot(event.clientX - dragOrigin.x, event.clientY - dragOrigin.y) > 5) movedPointer = true;
  if (movedPointer) {
    yaw -= dx * 0.005;
    pitch = THREE.MathUtils.clamp(pitch - dy * 0.004, -0.12, 0.82);
  }
  lastPointer = { x: event.clientX, y: event.clientY };
}

function handlePointerUp(event) {
  if (!dragging) return;
  dragging = false;
  if (renderer.domElement.hasPointerCapture(event.pointerId)) {
    renderer.domElement.releasePointerCapture(event.pointerId);
  }
  if (!movedPointer) {
    const bounds = renderer.domElement.getBoundingClientRect();
    pointer.x = ((event.clientX - bounds.left) / bounds.width) * 2 - 1;
    pointer.y = -((event.clientY - bounds.top) / bounds.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hit = raycaster.intersectObject(terrain, false)[0];
    if (hit && Math.abs(hit.point.x) <= WORLD_LIMIT && Math.abs(hit.point.z) <= WORLD_LIMIT) {
      setDestination(hit.point.x, hit.point.z);
    }
  }
}

window.addEventListener("keydown", (event) => {
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) event.preventDefault();
  keys.add(event.code);
});
window.addEventListener("keyup", (event) => keys.delete(event.code));
window.addEventListener("blur", () => keys.clear());
renderer.domElement.addEventListener("pointerdown", handlePointerDown);
renderer.domElement.addEventListener("pointermove", handlePointerMove);
renderer.domElement.addEventListener("pointerup", handlePointerUp);
renderer.domElement.addEventListener("pointercancel", () => { dragging = false; });

function resize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}
window.addEventListener("resize", resize);
resize();

function animate() {
  requestAnimationFrame(animate);
  const delta = Math.min(clock.getDelta(), 0.05);
  handleMovement(delta);
  revealNearbyMap();
  updateVisitState();
  saveTimer += delta;
  if (
    saveTimer >= 3 &&
    Math.hypot(position.x - lastSavedPosition.x, position.z - lastSavedPosition.z) > 1.5
  ) {
    saveProgress();
    saveTimer = 0;
  }
  const walking = keys.size > 0 || target.x !== null;
  character.position.y = walking ? Math.sin(clock.elapsedTime * 10) * 0.055 : 0;
  player.position.set(position.x, position.y, position.z);
  shadow.position.set(position.x, position.y + 0.07, position.z);
  shadow.material.opacity = walking ? 0.16 : 0.22;

  const lookAt = new THREE.Vector3(position.x, position.y + 1.25, position.z);
  const distance = 10.5;
  camera.position.set(
    lookAt.x + Math.sin(yaw) * Math.cos(pitch) * distance,
    lookAt.y + Math.sin(pitch) * distance + 1.2,
    lookAt.z + Math.cos(yaw) * Math.cos(pitch) * distance,
  );
  camera.lookAt(lookAt);

  landmarks.forEach((place, index) => {
    place.marker.position.y = terrainHeight(place.x, place.z) + 8.5 + Math.sin(clock.elapsedTime * 1.4 + index) * 0.13;
  });
  destinationRing.rotation.z += delta * 0.9;
  updateHud();
  updateMap();
  renderer.render(scene, camera);
}

animate();
window.addEventListener("pagehide", saveProgress);
document.querySelector("#loading").classList.add("is-gone");
showToast("Your little world is ready");
