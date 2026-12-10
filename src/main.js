import * as THREE from "three";
import "./style.css";

const WORLD_LIMIT = 48;
const MAP_RANGE = 56;
const DISCOVERY_RADIUS = 4;
const EXPLORE_CELL_SIZE = 4;
const EXPLORE_GRID_SIZE = Math.ceil((MAP_RANGE * 2) / EXPLORE_CELL_SIZE);
const PROGRESS_KEY = "wanderlight-progress-v1";
const MIN_CAMERA_DISTANCE = 4.7;
const MAX_CAMERA_DISTANCE = 16;
const qualityToggle = document.querySelector("#quality-toggle");
const lowPowerDevice =
  (navigator.deviceMemory && navigator.deviceMemory <= 4) ||
  (navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) ||
  window.matchMedia("(pointer: coarse)").matches;
let lowQuality = lowPowerDevice;
let qualityLevel = lowPowerDevice ? 2 : 0;
let forcedLowQuality = false;
let displayRefreshRate = 60;
let targetFrameRate = lowPowerDevice ? 30 : 60;
let frameTimeAverage = 1000 / targetFrameRate;
let qualityPressureTime = 0;
let qualityRecoveryTime = 0;
let qualityProbeTime = 0;
let lastInteractionTime = performance.now();
const adaptiveInstances = [];
let elapsedTime = 0;

function beginGpuFrameTimer() {
  if (!gpuTimerExtension || pendingGpuTimerQueries.length >= 4) return null;
  const query = renderingContext.createQuery();
  renderingContext.beginQuery(gpuTimerExtension.TIME_ELAPSED_EXT, query);
  return query;
}

function endGpuFrameTimer(query) {
  if (!query) return;
  renderingContext.endQuery(gpuTimerExtension.TIME_ELAPSED_EXT);
  pendingGpuTimerQueries.push(query);
}

function readGpuFrameTime() {
  if (!gpuTimerExtension) return 0;
  const disjoint = renderingContext.getParameter(gpuTimerExtension.GPU_DISJOINT_EXT);
  let latestFrameTime = 0;
  for (let index = pendingGpuTimerQueries.length - 1; index >= 0; index -= 1) {
    const query = pendingGpuTimerQueries[index];
    if (!renderingContext.getQueryParameter(query, renderingContext.QUERY_RESULT_AVAILABLE)) continue;
    const elapsedNanoseconds = renderingContext.getQueryParameter(query, renderingContext.QUERY_RESULT);
    if (!disjoint) latestFrameTime = Math.max(latestFrameTime, elapsedNanoseconds / 1e6);
    renderingContext.deleteQuery(query);
    pendingGpuTimerQueries.splice(index, 1);
  }
  return latestFrameTime;
}
const scene = new THREE.Scene();
scene.background = new THREE.Color("#d9d8c4");
scene.fog = new THREE.Fog("#d9d8c4", 56, 142);

const camera = new THREE.PerspectiveCamera(46, 1, 0.1, 220);
const renderer = new THREE.WebGLRenderer({
  canvas: document.querySelector("#world"),
  antialias: !lowPowerDevice,
  powerPreference: lowPowerDevice ? "low-power" : "high-performance",
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowQuality ? 1 : 1.5));
const renderingContext = renderer.getContext();
const gpuTimerExtension = renderingContext.getExtension("EXT_disjoint_timer_query_webgl2");
const pendingGpuTimerQueries = [];
renderer.shadowMap.enabled = !lowQuality;
renderer.shadowMap.autoUpdate = false;
renderer.shadowMap.needsUpdate = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.08;

const hemisphereLight = new THREE.HemisphereLight("#fff1d8", "#586d5a", 1.8);
scene.add(hemisphereLight);
const sunlight = new THREE.DirectionalLight("#ffe0a6", 2.85);
sunlight.position.set(-32, 54, 24);
sunlight.castShadow = !lowQuality;
sunlight.shadow.mapSize.set(lowQuality ? 512 : 1024, lowQuality ? 512 : 1024);
sunlight.shadow.camera.left = -72;
sunlight.shadow.camera.right = 72;
sunlight.shadow.camera.top = 72;
sunlight.shadow.camera.bottom = -72;
sunlight.shadow.normalBias = 0.035;
scene.add(sunlight);

const skyUniforms = {
  horizonColor: { value: new THREE.Color("#d9d8c4") },
  zenithColor: { value: new THREE.Color("#a8c0c5") },
  sunDirection: { value: new THREE.Vector3(-0.4, 0.8, 0.3).normalize() },
  sunColor: { value: new THREE.Color("#ffd39a") },
};
const sky = new THREE.Mesh(
  new THREE.SphereGeometry(180, 32, 16),
  new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: skyUniforms,
    vertexShader: `
      varying vec3 vWorldDirection;
      void main() {
        vec4 worldPosition = modelMatrix * vec4(position, 1.0);
        vWorldDirection = normalize(worldPosition.xyz - cameraPosition);
        gl_Position = projectionMatrix * viewMatrix * worldPosition;
      }
    `,
    fragmentShader: `
      uniform vec3 horizonColor;
      uniform vec3 zenithColor;
      uniform vec3 sunDirection;
      uniform vec3 sunColor;
      varying vec3 vWorldDirection;
      void main() {
        vec3 direction = normalize(vWorldDirection);
        float height = smoothstep(-0.08, 0.82, direction.y);
        float sun = max(dot(direction, normalize(sunDirection)), 0.0);
        vec3 color = mix(horizonColor, zenithColor, height);
        color += sunColor * (pow(sun, 180.0) * 2.4 + pow(sun, 12.0) * 0.2);
        gl_FragColor = vec4(color, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  }),
);
sky.frustumCulled = false;
sky.renderOrder = -1;
scene.add(sky);

function registerAdaptiveInstances(mesh, mediumDensity = 0.75, lowDensity = 0.5) {
  adaptiveInstances.push({ mesh, fullCount: mesh.count, mediumDensity, lowDensity });
  return mesh;
}

const materials = {
  wood: new THREE.MeshStandardMaterial({ color: "#795c42", roughness: 1 }),
  paleWood: new THREE.MeshStandardMaterial({ color: "#bb9568", roughness: 1 }),
  roof: new THREE.MeshStandardMaterial({ color: "#a65e46", roughness: 1, flatShading: true }),
  mossRoof: new THREE.MeshStandardMaterial({ color: "#71866a", roughness: 1, flatShading: true }),
  plaster: new THREE.MeshStandardMaterial({ color: "#d9c8a4", roughness: 1, flatShading: true }),
  brick: new THREE.MeshStandardMaterial({ color: "#9b795c", roughness: 1, flatShading: true }),
  window: new THREE.MeshStandardMaterial({
    color: "#f3ca79",
    emissive: "#d89443",
    emissiveIntensity: 0.26,
    roughness: 0.6,
  }),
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
  { name: "Mossbell Village", subtitle: "A fireside gathering beneath the eaves", x: -20, z: -4, kind: "village", icon: "⌂", color: "#e5b678" },
  { name: "Sunspine Obelisk", subtitle: "Where the hills catch fire", x: 22, z: -25, kind: "obelisk", icon: "◇", color: "#f0c77e" },
  { name: "Glassmere Pool", subtitle: "A mirror tucked in the pines", x: 27, z: 12, kind: "pool", icon: "◌", color: "#86d2ca" },
  { name: "Northwind Lookout", subtitle: "Take in the whole wide world", x: -27, z: -29, kind: "lookout", icon: "△", color: "#e6ce9e" },
  { name: "Willowroot Shrine", subtitle: "Something old and gentle", x: -32, z: 29, kind: "shrine", icon: "✳", color: "#d0bca1" },
  { name: "Driftwatch Arch", subtitle: "An open door to nowhere", x: 8, z: 37, kind: "arch", icon: "⌒", color: "#e2d3b5" },
  { name: "Elderhush Ruins", subtitle: "A quiet court reclaimed by the green", x: 17, z: 30, kind: "ruins", icon: "⌑", color: "#c5c6a7" },
];

function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "null");
    if (!saved || saved.version !== 1) return { visited: [], explored: [], moments: [], position: null };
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
    const moments = Array.isArray(saved.moments)
      ? saved.moments
          .filter((moment) => moment && Number.isFinite(moment.x) && Number.isFinite(moment.z))
          .slice(-48)
          .map((moment) => ({
            x: THREE.MathUtils.clamp(moment.x, -WORLD_LIMIT, WORLD_LIMIT),
            z: THREE.MathUtils.clamp(moment.z, -WORLD_LIMIT, WORLD_LIMIT),
          }))
      : [];
    return { visited, explored, moments, position };
  } catch (error) {
    console.warn("Wanderlight progress could not be loaded.", error);
    return { visited: [], explored: [], moments: [], position: null };
  }
}

const savedProgress = loadProgress();
const visited = new Set(savedProgress.visited);
const exploredCells = new Set(savedProgress.explored);
const moments = [...savedProgress.moments];

const paths = [
  [[-5, 11], [-12, 7], [-22, 4], [-32, 0]],
  [[-5, 11], [-10, 3], [-14, -3], [-20, -4]],
  [[-5, 11], [1, 5], [12, -6], [22, -25]],
  [[-5, 11], [7, 13], [17, 15], [24, 14], [29, 11], [27, 12]],
  [[-5, 11], [-10, -1], [-7, -9], [-19, -15], [-27, -29]],
  [[-5, 11], [-14, 17], [-23, 25], [-32, 29]],
  [[-5, 11], [0, 20], [5, 30], [8, 37]],
  [[8, 37], [12, 34], [17, 30]],
];
const riverPath = [
  [42, -46], [38, -35], [39, -27], [35, -19], [34, -12], [29, -7],
  [28, 0], [30, 5], [27, 12], [25, 21], [23, 31], [20, 45],
];

function terrainHeight(x, z) {
  const rolling =
    Math.sin(x * 0.095) * 0.72 +
    Math.cos(z * 0.085) * 0.82 +
    Math.sin((x + z) * 0.052) * 1.1 +
    Math.cos((x - z) * 0.041) * 0.56 +
    Math.sin(x * 0.31 + z * 0.17) * Math.cos(z * 0.27 - x * 0.12) * 0.19;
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
  const low = new THREE.Color("#8fa47a");
  const meadow = new THREE.Color("#718d68");
  const high = new THREE.Color("#a0a788");
  const rock = new THREE.Color("#c1b397");
  const pineZone = new THREE.Color("#5f7c66");
  const goldenZone = new THREE.Color("#b89461");
  const glassZone = new THREE.Color("#72a89f");
  for (let i = 0; i < positions.count; i += 1) {
    const x = positions.getX(i);
    const z = positions.getZ(i);
    const y = terrainHeight(x, z);
    positions.setY(i, y);
    const tint = new THREE.Color();
    if (y < -0.3) tint.copy(low).lerp(meadow, THREE.MathUtils.smoothstep(y, -2.2, 0.4));
    else if (y < 3.8) tint.copy(meadow).lerp(high, THREE.MathUtils.smoothstep(y, 1.1, 4.3));
    else tint.copy(high).lerp(rock, THREE.MathUtils.smoothstep(y, 4, 8));
    const forest = (1 - THREE.MathUtils.smoothstep(x, -28, -10)) * 0.52;
    const golden = THREE.MathUtils.smoothstep(z, 14, 30) *
      (1 - THREE.MathUtils.smoothstep(z, 35, 48)) *
      (1 - THREE.MathUtils.smoothstep(Math.abs(x), 12, 31)) * 0.68;
    const glass = THREE.MathUtils.smoothstep(x, 15, 34) *
      (1 - THREE.MathUtils.smoothstep(z, 25, 42)) * 0.58;
    tint.lerp(pineZone, forest);
    tint.lerp(goldenZone, golden);
    tint.lerp(glassZone, glass);
    const slope =
      Math.abs(terrainHeight(x + 0.35, z) - terrainHeight(x - 0.35, z)) +
      Math.abs(terrainHeight(x, z + 0.35) - terrainHeight(x, z - 0.35));
    const exposedRock = THREE.MathUtils.smoothstep(y, 2.8, 8.5) *
      THREE.MathUtils.smoothstep(slope, 0.3, 1.5) * 0.54;
    tint.lerp(rock, exposedRock);
    const variation = 0.95 +
      0.035 * Math.sin(x * 0.7 + z * 0.19) * Math.cos(z * 0.48) +
      0.018 * Math.sin(x * 0.24 - z * 0.17);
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

const memoryTraces = new THREE.Group();
scene.add(memoryTraces);
const memoryTraceVisuals = [];
function addMemoryTrace(x, z) {
  const trace = new THREE.Group();
  trace.position.set(x, terrainHeight(x, z) + 0.06, z);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.34, 0.035, 5, 20),
    new THREE.MeshBasicMaterial({ color: "#eacb8c", transparent: true, opacity: 0.48 }),
  );
  ring.rotation.x = Math.PI / 2;
  trace.add(ring);
  const petalMaterial = new THREE.MeshBasicMaterial({ color: "#f0d7a1" });
  for (let index = 0; index < 4; index += 1) {
    const angle = (index / 4) * Math.PI * 2;
    const petal = new THREE.Mesh(new THREE.IcosahedronGeometry(0.1, 0), petalMaterial);
    petal.position.set(Math.cos(angle) * 0.18, 0.09, Math.sin(angle) * 0.18);
    petal.scale.set(1, 0.45, 1);
    trace.add(petal);
  }
  memoryTraces.add(trace);
  memoryTraceVisuals.push(trace);
}
function removeOldestMemoryTrace() {
  const trace = memoryTraceVisuals.shift();
  if (!trace) return;
  memoryTraces.remove(trace);
  const geometries = new Set();
  const materials = new Set();
  trace.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    if (object.material) materials.add(object.material);
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
}
moments.forEach(({ x, z }) => addMemoryTrace(x, z));

function addPath(points) {
  const curve = new THREE.CatmullRomCurve3(
    points.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    "catmullrom",
    0.25,
  );
  const pathLength = points.slice(1).reduce(
    (length, [x, z], index) => length + Math.hypot(x - points[index][0], z - points[index][1]),
    0,
  );
  const steps = Math.max(12, Math.ceil(pathLength * 2));
  const vertices = [];
  const indices = [];
  for (let step = 0; step <= steps; step += 1) {
    const point = curve.getPoint(step / steps);
    const tangent = curve.getTangent(step / steps);
    const nx = -tangent.z;
    const nz = tangent.x;
    for (const side of [-1, 1]) {
      const x = point.x + nx * 0.4 * side;
      const z = point.z + nz * 0.4 * side;
      vertices.push(x, terrainHeight(x, z) + 0.065, z);
    }
    if (step > 0) {
      const vertex = step * 2;
      indices.push(vertex - 2, vertex, vertex - 1, vertex - 1, vertex, vertex + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  scene.add(new THREE.Mesh(
    geometry,
    new THREE.MeshStandardMaterial({ color: "#b7a176", roughness: 1, side: THREE.DoubleSide }),
  ));
}
paths.forEach(addPath);

const worldObstacles = [];

function addRiver() {
  const curve = new THREE.CatmullRomCurve3(
    riverPath.map(([x, z]) => new THREE.Vector3(x, 0, z)),
    false,
    "catmullrom",
    0.42,
  );
  const samples = 150;
  const crossSections = [-1, -0.5, 0, 0.5, 1];
  const vertices = [];
  const colors = [];
  const indices = [];
  for (let index = 0; index <= samples; index += 1) {
    const t = index / samples;
    const point = curve.getPoint(t);
    const tangent = curve.getTangent(t);
    const halfWidth = 1.48 + Math.sin(t * Math.PI) * 0.48 + Math.sin(t * 27) * 0.12;
    const nx = -tangent.z;
    const nz = tangent.x;
    for (const side of crossSections) {
      const x = point.x + nx * halfWidth * side;
      const z = point.z + nz * halfWidth * side;
      vertices.push(x, terrainHeight(x, z) + 0.11, z);
      const shore = Math.abs(side);
      const color = new THREE.Color("#438d8a").lerp("#a5d7c8", shore * shore * 0.82);
      colors.push(color.r, color.g, color.b);
    }
    if (index > 0) {
      for (let side = 0; side < crossSections.length - 1; side += 1) {
        const previous = (index - 1) * crossSections.length + side;
        const current = index * crossSections.length + side;
        indices.push(previous, current, previous + 1, previous + 1, current, current + 1);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  const waterMaterial = new THREE.MeshStandardMaterial({
    color: "#ffffff",
    vertexColors: true,
    roughness: 0.2,
    metalness: 0.14,
    transparent: true,
    opacity: 0.94,
    side: THREE.DoubleSide,
  });
  waterMaterial.onBeforeCompile = (shader) => {
    shader.uniforms.uFlowTime = { value: 0 };
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vRiverPosition;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRiverPosition = position.xz;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float uFlowTime;\nvarying vec2 vRiverPosition;")
      .replace(
        "#include <output_fragment>",
        `
          float facing = 1.0 - abs(dot(normalize(normal), normalize(vViewPosition)));
          float fresnel = pow(clamp(facing, 0.0, 1.0), 2.2);
          float rippleA = sin(vRiverPosition.x * 2.7 + vRiverPosition.y * 1.4 + uFlowTime * 0.8);
          float rippleB = sin(vRiverPosition.y * 3.2 - vRiverPosition.x * 1.1 - uFlowTime * 0.55);
          float glint = smoothstep(0.72, 0.98, rippleA * rippleB);
          outgoingLight = mix(outgoingLight, vec3(0.48, 0.76, 0.7), fresnel * 0.3);
          outgoingLight += vec3(0.14, 0.19, 0.15) * glint * 0.22;
          #include <output_fragment>
        `,
      );
    waterMaterial.userData.shader = shader;
  };
  const water = new THREE.Mesh(geometry, waterMaterial);
  water.userData.basePositions = Float32Array.from(vertices);
  water.name = "winding river";
  scene.add(water);

  const reeds = [];
  let seed = 32749;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let index = 3; index < samples; index += 2) {
    const t = index / samples;
    const point = curve.getPoint(t);
    const tangent = curve.getTangent(t);
    const nx = -tangent.z;
    const nz = tangent.x;
    for (const side of [-1, 1]) {
      if (random() < 0.26) continue;
      const offset = 2.35 + random() * 0.9;
      const x = point.x + nx * offset * side;
      const z = point.z + nz * offset * side;
      if (Math.hypot(x - 27.9, z - 10.1) < 4.2) continue;
      reeds.push({ x, z, size: 0.65 + random() * 0.65, angle: random() * Math.PI * 2 });
    }
  }
  const reedMesh = registerAdaptiveInstances(new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.13, 0.78, 4),
    new THREE.MeshStandardMaterial({ color: "#87996b", roughness: 1, flatShading: true }),
    reeds.length,
  ), 0.72, 0.48);
  const matrix = new THREE.Matrix4();
  reeds.forEach((reed, index) => {
    matrix.compose(
      new THREE.Vector3(reed.x, terrainHeight(reed.x, reed.z) + reed.size * 0.38, reed.z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, reed.angle, -0.15)),
      new THREE.Vector3(reed.size, reed.size, reed.size),
    );
    reedMesh.setMatrixAt(index, matrix);
    reedMesh.setColorAt(index, new THREE.Color().setHSL(0.24 + random() * 0.06, 0.24, 0.34 + random() * 0.12));
  });
  reedMesh.castShadow = false;
  scene.add(reedMesh);

  const bridge = new THREE.Group();
  bridge.position.set(27.9, terrainHeight(27.9, 10.1), 10.1);
  scene.add(bridge);
  for (let index = 0; index < 11; index += 1) {
    const x = -2.7 + index * 0.54;
    addMesh(bridge, new THREE.BoxGeometry(0.49, 0.18, 2.55), index % 3 === 0 ? materials.paleWood : materials.wood, [x, 0.55, 0]);
  }
  for (const x of [-3.05, 3.05]) {
    for (const z of [-1.17, 1.17]) {
      addMesh(bridge, new THREE.CylinderGeometry(0.15, 0.2, 1.05, 5), materials.darkStone, [x, 0.12, z]);
      addMesh(bridge, new THREE.CylinderGeometry(0.095, 0.11, 0.9, 5), materials.wood, [x, 1.07, z]);
    }
    addMesh(bridge, new THREE.BoxGeometry(0.28, 0.16, 2.55), materials.paleWood, [x, 1.48, 0]);
  }
  addMesh(bridge, new THREE.BoxGeometry(6.25, 0.15, 0.16), materials.wood, [0, 1.15, -1.14]);
  addMesh(bridge, new THREE.BoxGeometry(6.25, 0.15, 0.16), materials.wood, [0, 1.15, 1.14]);

  for (let index = 0; index < 25; index += 1) {
    const t = (index + 0.5) / 25;
    const point = curve.getPoint(t);
    const tangent = curve.getTangent(t);
    const side = index % 2 === 0 ? -1 : 1;
    const offset = 2 + random() * 0.7;
    const x = point.x - tangent.z * offset * side;
    const z = point.z + tangent.x * offset * side;
    if (Math.hypot(x - 27.9, z - 10.1) < 4.2) continue;
    const radius = 0.28 + random() * 0.3;
    addMesh(
      scene,
      new THREE.DodecahedronGeometry(radius, 0),
      index % 3 === 0 ? materials.cream : materials.stone,
      [x, terrainHeight(x, z) + radius * 0.48, z],
      [1.2, 0.75, 1],
      random() * Math.PI,
    );
  }
  return water;
}

const river = addRiver();

function addTrailLanterns() {
  let seed = 16427;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const sites = [];
  for (const path of paths) {
    const length = path.slice(1).reduce(
      (total, [x, z], index) => total + Math.hypot(x - path[index][0], z - path[index][1]),
      0,
    );
    const curve = new THREE.CatmullRomCurve3(
      path.map(([x, z]) => new THREE.Vector3(x, 0, z)),
      false,
      "catmullrom",
      0.25,
    );
    const samples = Math.max(3, Math.floor(length / 7));
    for (let index = 1; index < samples; index += 2) {
      const point = curve.getPoint(index / samples);
      const tangent = curve.getTangent(index / samples);
      const side = sites.length % 2 === 0 ? 1 : -1;
      const x = point.x - tangent.z * side * (1.05 + random() * 0.24);
      const z = point.z + tangent.x * side * (1.05 + random() * 0.24);
      if (landmarks.some((place) => Math.hypot(x - place.x, z - place.z) < 3.2)) continue;
      if (sites.some((site) => Math.hypot(x - site.x, z - site.z) < 5.2)) continue;
      sites.push({ x, z, lean: (random() - 0.5) * 0.12 });
    }
  }
  const posts = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.055, 0.075, 1.45, 5),
    materials.wood,
    sites.length,
  );
  const lanterns = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.19, 0),
    new THREE.MeshStandardMaterial({
      color: "#ffe0a2",
      emissive: "#d99945",
      emissiveIntensity: 0.9,
      roughness: 0.5,
    }),
    sites.length,
  );
  const matrix = new THREE.Matrix4();
  sites.forEach((site, index) => {
    const ground = terrainHeight(site.x, site.z);
    matrix.compose(
      new THREE.Vector3(site.x, ground + 0.72, site.z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, site.lean)),
      new THREE.Vector3(1, 1, 1),
    );
    posts.setMatrixAt(index, matrix);
    matrix.compose(
      new THREE.Vector3(site.x, ground + 1.55, site.z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), random() * Math.PI),
      new THREE.Vector3(1, 1, 1),
    );
    lanterns.setMatrixAt(index, matrix);
    lanterns.setColorAt(index, new THREE.Color().setHSL(0.1 + random() * 0.035, 0.62, 0.7));
  });
  posts.castShadow = true;
  lanterns.castShadow = false;
  scene.add(posts, lanterns);
}
addTrailLanterns();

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
    const closeToPath = paths.some((path) => distanceToPath(x, z, path) < 2.4);
    const closeToRiver = distanceToPath(x, z, riverPath) < 3.4;
    if (closeToPlace || closeToPath || Math.hypot(x + 5, z - 11) < 8) continue;
    if (closeToRiver) continue;
    const size = 0.68 + random() * 0.72;
    worldObstacles.push({ x, z, radius: size * 0.42 });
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
  const trunkMesh = registerAdaptiveInstances(new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.13, 0.21, 1.8, 5),
    materials.wood,
    trunks.length,
  ), 0.78, 0.56);
  const crownMesh = registerAdaptiveInstances(new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.93, 2.05, 6),
    materials.leaf,
    crowns.length,
  ), 0.78, 0.56);
  const upperMesh = registerAdaptiveInstances(new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.68, 1.65, 6),
    materials.leaf,
    secondCrowns.length,
  ), 0.78, 0.56);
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

function distanceToPath(x, z, path) {
  let closest = Infinity;
  for (let index = 0; index < path.length - 1; index += 1) {
    const [x1, z1] = path[index];
    const [x2, z2] = path[index + 1];
    const dx = x2 - x1;
    const dz = z2 - z1;
    const t = THREE.MathUtils.clamp(((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz), 0, 1);
    closest = Math.min(closest, Math.hypot(x - (x1 + dx * t), z - (z1 + dz * t)));
  }
  return closest;
}

function isClearOfPlaces(x, z, margin = 4) {
  return !landmarks.some((place) => Math.hypot(x - place.x, z - place.z) < margin) &&
    !paths.some((path) => distanceToPath(x, z, path) < 1.8) &&
    distanceToPath(x, z, riverPath) > 3.4 &&
    Math.hypot(x + 5, z - 11) > 7;
}

function addBroadleafGroves() {
  let seed = 19871;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const groveCenters = [[-40, -8], [5, -40], [39, 31]];
  const trees = [];
  for (let index = 0; index < 142; index += 1) {
    const grove = index % 3 === 0 ? null : groveCenters[Math.floor(random() * groveCenters.length)];
    const x = grove ? grove[0] + (random() * 2 - 1) * 10 : (random() * 2 - 1) * 47;
    const z = grove ? grove[1] + (random() * 2 - 1) * 9 : (random() * 2 - 1) * 47;
    if (!isClearOfPlaces(x, z, 5)) continue;
    const size = 0.72 + random() * 0.64;
    worldObstacles.push({ x, z, radius: size * 0.48 });
    trees.push({ x, z, size, hue: random() });
  }
  const trunks = registerAdaptiveInstances(new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.13, 0.2, 1.45, 5),
    materials.wood,
    trees.length,
  ), 0.78, 0.56);
  const crowns = registerAdaptiveInstances(new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(1, 1),
    materials.leaf,
    trees.length,
  ), 0.78, 0.56);
  const upperCrowns = registerAdaptiveInstances(new THREE.InstancedMesh(
    new THREE.IcosahedronGeometry(0.72, 1),
    materials.leaf,
    trees.length,
  ), 0.78, 0.56);
  const matrix = new THREE.Matrix4();
  trees.forEach((tree, index) => {
    const y = terrainHeight(tree.x, tree.z);
    matrix.compose(
      new THREE.Vector3(tree.x, y + tree.size * 0.72, tree.z),
      new THREE.Quaternion(),
      new THREE.Vector3(tree.size, tree.size, tree.size),
    );
    trunks.setMatrixAt(index, matrix);
    matrix.compose(
      new THREE.Vector3(tree.x, y + 1.8 * tree.size, tree.z),
      new THREE.Quaternion(),
      new THREE.Vector3(tree.size * 1.05, tree.size * 1.15, tree.size),
    );
    crowns.setMatrixAt(index, matrix);
    matrix.compose(
      new THREE.Vector3(tree.x + 0.24 * tree.size, y + 2.45 * tree.size, tree.z),
      new THREE.Quaternion(),
      new THREE.Vector3(tree.size * 0.7, tree.size * 0.75, tree.size * 0.7),
    );
    upperCrowns.setMatrixAt(index, matrix);
    const foliage = new THREE.Color().setHSL(0.27 + tree.hue * 0.06, 0.32, 0.34 + tree.hue * 0.08);
    crowns.setColorAt(index, foliage);
    upperCrowns.setColorAt(index, foliage.clone().multiplyScalar(1.16));
  });
  trunks.castShadow = true;
  crowns.castShadow = true;
  upperCrowns.castShadow = true;
  trunks.instanceMatrix.needsUpdate = true;
  crowns.instanceMatrix.needsUpdate = true;
  upperCrowns.instanceMatrix.needsUpdate = true;
  if (crowns.instanceColor) crowns.instanceColor.needsUpdate = true;
  if (upperCrowns.instanceColor) upperCrowns.instanceColor.needsUpdate = true;
  scene.add(trunks, crowns, upperCrowns);

  const fernCount = 250;
  const ferns = registerAdaptiveInstances(new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.14, 0.72, 4),
    new THREE.MeshStandardMaterial({ color: "#69845d", roughness: 1, flatShading: true }),
    fernCount * 3,
  ), 0.65, 0.4);
  const mushrooms = registerAdaptiveInstances(new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.15, 0),
    new THREE.MeshStandardMaterial({ color: "#d8b27e", roughness: 0.9, flatShading: true }),
    70,
  ), 0.75, 0.5);
  for (let index = 0; index < fernCount; index += 1) {
    const grove = groveCenters[Math.floor(random() * groveCenters.length)];
    const x = grove[0] + (random() * 2 - 1) * 11;
    const z = grove[1] + (random() * 2 - 1) * 10;
    const size = 0.55 + random() * 0.72;
    const hue = 0.24 + random() * 0.07;
    for (let frond = 0; frond < 3; frond += 1) {
      const angle = (frond / 3) * Math.PI * 2 + random() * 0.35;
      matrix.compose(
        new THREE.Vector3(
          x + Math.cos(angle) * size * 0.16,
          terrainHeight(x, z) + size * 0.36,
          z + Math.sin(angle) * size * 0.16,
        ),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.2, angle, Math.cos(angle) * 0.16)),
        new THREE.Vector3(size * 0.62, size, size * 0.62),
      );
      const instance = index * 3 + frond;
      ferns.setMatrixAt(instance, matrix);
      ferns.setColorAt(instance, new THREE.Color().setHSL(hue, 0.3, 0.31 + random() * 0.12));
    }
  }
  for (let index = 0; index < 70; index += 1) {
    const grove = groveCenters[Math.floor(random() * groveCenters.length)];
    const x = grove[0] + (random() * 2 - 1) * 10;
    const z = grove[1] + (random() * 2 - 1) * 9;
    const size = 0.5 + random() * 0.55;
    matrix.compose(
      new THREE.Vector3(x, terrainHeight(x, z) + 0.18 * size, z),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0, random() * Math.PI, 0)),
      new THREE.Vector3(size, size * 0.7, size),
    );
    mushrooms.setMatrixAt(index, matrix);
    mushrooms.setColorAt(index, new THREE.Color().setHSL(0.08 + random() * 0.06, 0.44, 0.48 + random() * 0.12));
  }
  ferns.castShadow = false;
  mushrooms.castShadow = false;
  scene.add(ferns, mushrooms);
}
addBroadleafGroves();

function addDistantHills() {
  let seed = 3217;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const ridgeColors = ["#718982", "#7d9287", "#899a8d"].map((color) =>
    new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true }),
  );
  for (let index = 0; index < 16; index += 1) {
    const angle = (index / 16) * Math.PI * 2 + (random() - 0.5) * 0.12;
    const radius = 59 + random() * 5;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const height = 13 + random() * 13;
    const hill = new THREE.Mesh(
      new THREE.ConeGeometry(9 + random() * 5, height, 6 + Math.floor(random() * 3)),
      ridgeColors[index % ridgeColors.length],
    );
    hill.position.set(x, terrainHeight(x, z) + height * 0.46, z);
    hill.rotation.y = random() * Math.PI;
    hill.scale.x = 1.1 + random() * 0.7;
    hill.castShadow = false;
    hill.receiveShadow = false;
    scene.add(hill);
  }
}
addDistantHills();

function addWorldBoundary() {
  const stones = [];
  for (let distance = -45; distance <= 45; distance += 5) {
    stones.push([distance, -45], [distance, 45], [-45, distance], [45, distance]);
  }
  const mesh = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.72, 0),
    new THREE.MeshStandardMaterial({ color: "#b1a98e", roughness: 1, flatShading: true }),
    stones.length,
  );
  const matrix = new THREE.Matrix4();
  stones.forEach(([x, z], index) => {
    const height = 0.7 + (index % 4) * 0.13;
    matrix.compose(
      new THREE.Vector3(x, terrainHeight(x, z) + height * 0.45, z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), index * 0.73),
      new THREE.Vector3(0.82 + (index % 3) * 0.12, height, 0.82),
    );
    mesh.setMatrixAt(index, matrix);
    worldObstacles.push({ x, z, radius: 0.58 });
  });
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.instanceMatrix.needsUpdate = true;
  scene.add(mesh);
}
addWorldBoundary();

function addMeadowDetails() {
  let seed = 51071;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const grass = [];
  const blossoms = [];
  for (let index = 0; index < 360; index += 1) {
    const x = (random() * 2 - 1) * 46;
    const z = (random() * 2 - 1) * 46;
    if (!isClearOfPlaces(x, z, 3.5)) continue;
    const size = 0.25 + random() * 0.3;
    grass.push({ x, z, size, rotation: random() * Math.PI * 2, hue: random() });
    if (index % 3 === 0) blossoms.push({ x: x + (random() - 0.5) * 0.5, z: z + (random() - 0.5) * 0.5, size });
  }
  const blades = registerAdaptiveInstances(new THREE.InstancedMesh(
    new THREE.ConeGeometry(0.18, 0.68, 4),
    materials.leaf,
    grass.length,
  ), 0.72, 0.48);
  const matrix = new THREE.Matrix4();
  const quaternion = new THREE.Quaternion();
  grass.forEach((detail, index) => {
    const tilt = new THREE.Euler((random() - 0.5) * 0.45, detail.rotation, (random() - 0.5) * 0.45);
    quaternion.setFromEuler(tilt);
    matrix.compose(
      new THREE.Vector3(detail.x, terrainHeight(detail.x, detail.z) + detail.size * 0.5, detail.z),
      quaternion,
      new THREE.Vector3(detail.size, detail.size, detail.size),
    );
    blades.setMatrixAt(index, matrix);
    blades.setColorAt(index, new THREE.Color().setHSL(0.25 + detail.hue * 0.08, 0.3, 0.36 + detail.hue * 0.12));
  });
  blades.castShadow = false;
  blades.instanceMatrix.needsUpdate = true;
  if (blades.instanceColor) blades.instanceColor.needsUpdate = true;
  scene.add(blades);

  const flowerMesh = registerAdaptiveInstances(new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.18, 0),
    materials.gold,
    blossoms.length,
  ), 0.78, 0.55);
  blossoms.forEach((flower, index) => {
    matrix.compose(
      new THREE.Vector3(flower.x, terrainHeight(flower.x, flower.z) + flower.size * 1.05, flower.z),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), random() * Math.PI * 2),
      new THREE.Vector3(flower.size * 1.45, flower.size * 1.25, flower.size * 1.45),
    );
    flowerMesh.setMatrixAt(index, matrix);
    const hue = [0.09, 0.78, 0.94, 0.53][index % 4] + (random() - 0.5) * 0.025;
    flowerMesh.setColorAt(index, new THREE.Color().setHSL(hue, 0.62, 0.68));
  });
  flowerMesh.castShadow = false;
  flowerMesh.instanceMatrix.needsUpdate = true;
  if (flowerMesh.instanceColor) flowerMesh.instanceColor.needsUpdate = true;
  scene.add(flowerMesh);
}
addMeadowDetails();

const clouds = [];
const cloudMaterials = [];
function addClouds() {
  let seed = 7729;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const cloudMaterial = new THREE.MeshBasicMaterial({
    color: "#f4edda",
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  cloudMaterials.push(cloudMaterial);
  for (let index = 0; index < 9; index += 1) {
    const cloud = new THREE.Group();
    cloud.position.set((random() * 2 - 1) * 55, 17 + random() * 9, (random() * 2 - 1) * 55);
    cloud.scale.setScalar(1.4 + random() * 1.5);
    for (let puff = 0; puff < 4; puff += 1) {
      const sphere = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), cloudMaterial);
      sphere.position.set((puff - 1.5) * 0.9, random() * 0.45, (random() - 0.5) * 0.8);
      sphere.scale.set(1.45 + random() * 0.35, 0.58 + random() * 0.26, 0.82 + random() * 0.3);
      cloud.add(sphere);
    }
    cloud.userData.drift = 0.12 + random() * 0.12;
    clouds.push(cloud);
    scene.add(cloud);
  }
}
addClouds();

const dayCycleSeconds = 240;
const daySkyStops = [
  { at: 0, color: "#16243b" },
  { at: 0.2, color: "#253b53" },
  { at: 0.25, color: "#d18c77" },
  { at: 0.32, color: "#d9d8c4" },
  { at: 0.68, color: "#d9d8c4" },
  { at: 0.75, color: "#d99b76" },
  { at: 0.82, color: "#26364d" },
  { at: 1, color: "#16243b" },
].map((stop) => ({ ...stop, color: new THREE.Color(stop.color) }));
const skyColor = new THREE.Color();
const daytimeZenith = new THREE.Color("#83aebc");
const nightZenith = new THREE.Color("#1a2945");
const rainZenith = new THREE.Color("#71869a");
const mistTint = new THREE.Color("#aebbb4");
const rainTint = new THREE.Color("#697c88");
const weatherSelect = document.querySelector("#weather-select");
const weatherStatus = document.querySelector("#weather-status");
const worldTime = document.querySelector("#world-time");
const worldPhase = document.querySelector("#world-phase");
const weatherOrder = ["clear", "mist", "rain"];
let weatherChoice = "auto";
let currentWeather = "clear";
let weatherTimer = 0;
const weatherLabels = {
  clear: "Clear skies",
  mist: "Soft valley mist",
  rain: "Passing rain",
};
const rainCount = 170;
const rainPositions = new Float32Array(rainCount * 6);
const rainGeometry = new THREE.BufferGeometry();
rainGeometry.setAttribute("position", new THREE.BufferAttribute(rainPositions, 3));
const rain = new THREE.LineSegments(
  rainGeometry,
  new THREE.LineBasicMaterial({ color: "#d5e5e7", transparent: true, opacity: 0.42, depthWrite: false }),
);
rain.visible = false;
rain.frustumCulled = false;
scene.add(rain);
let rainSeed = 5819;
const rainRandom = () => {
  rainSeed = (rainSeed * 16807) % 2147483647;
  return (rainSeed - 1) / 2147483646;
};
const rainDrops = Array.from({ length: rainCount }, () => ({
  x: (rainRandom() - 0.5) * 26,
  z: (rainRandom() - 0.5) * 26,
  phase: rainRandom() * 12,
  length: 0.55 + rainRandom() * 0.6,
}));

function setWeather(mode) {
  currentWeather = mode;
  weatherStatus.textContent = weatherLabels[mode];
  rain.visible = mode === "rain";
  weatherSelect.title = `${weatherSelect.options[weatherSelect.selectedIndex].text}: ${weatherLabels[mode]}`;
}

weatherSelect.addEventListener("change", () => {
  weatherChoice = weatherSelect.value;
  weatherTimer = 0;
  if (weatherChoice !== "auto") setWeather(weatherChoice);
  else setWeather("clear");
});
setWeather("clear");

function sampleSkyColor(phase, result) {
  for (let index = 0; index < daySkyStops.length - 1; index += 1) {
    const start = daySkyStops[index];
    const end = daySkyStops[index + 1];
    if (phase > end.at) continue;
    const mix = THREE.MathUtils.smoothstep((phase - start.at) / (end.at - start.at), 0, 1);
    return result.copy(start.color).lerp(end.color, mix);
  }
  return result.copy(daySkyStops[0].color);
}

let lastDisplayedMinute = -1;
function updateWorldEnvironment(delta) {
  const phase = (9 / 24 + elapsedTime / dayCycleSeconds) % 1;
  const minutesOfDay = Math.floor(phase * 24 * 60);
  const hour = Math.floor(minutesOfDay / 60);
  const minute = minutesOfDay % 60;
  if (minutesOfDay !== lastDisplayedMinute) {
    worldTime.textContent = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
    worldPhase.textContent = hour < 5 || hour >= 20
      ? "NIGHT"
      : hour < 7
        ? "DAWN"
        : hour < 11
          ? "MORNING"
          : hour < 16
            ? "DAYLIGHT"
            : hour < 19
              ? "GOLDEN HOUR"
              : "DUSK";
    lastDisplayedMinute = minutesOfDay;
  }

  weatherTimer += delta;
  if (weatherChoice === "auto" && weatherTimer >= 38) {
    weatherTimer = 0;
    const nextWeather = weatherOrder[(weatherOrder.indexOf(currentWeather) + 1) % weatherOrder.length];
    setWeather(nextWeather);
  }

  const sunAngle = phase * Math.PI * 2 - Math.PI / 2;
  const sunHeight = Math.sin(sunAngle);
  const daylight = THREE.MathUtils.smoothstep(sunHeight, -0.22, 0.36);
  sampleSkyColor(phase, skyColor);
  const weatherBlend = currentWeather === "mist" ? 0.38 : currentWeather === "rain" ? 0.32 : 0;
  const weatherTint = currentWeather === "mist" ? mistTint : rainTint;
  skyColor.lerp(weatherTint, weatherBlend);
  scene.background.copy(skyColor);
  scene.fog.color.copy(skyColor);
  skyUniforms.horizonColor.value.copy(skyColor);
  skyUniforms.zenithColor.value.copy(daytimeZenith).lerp(nightZenith, 1 - daylight);
  if (currentWeather === "rain") skyUniforms.zenithColor.value.lerp(rainZenith, 0.7);
  skyUniforms.sunDirection.value.copy(sunlight.position).normalize();
  skyUniforms.sunColor.value.copy(sunlight.color).multiplyScalar(0.65 + daylight * 0.8);
  scene.fog.near = currentWeather === "mist" ? 10 : currentWeather === "rain" ? 36 : 56;
  scene.fog.far = currentWeather === "mist" ? 72 : currentWeather === "rain" ? 112 : 142;
  sunlight.position.set(Math.cos(sunAngle) * 55, sunHeight * 64, 24);
  sunlight.color.set(currentWeather === "rain" ? "#b6c4d2" : "#ffe0a6");
  sunlight.intensity = (0.18 + daylight * 2.67) * (currentWeather === "rain" ? 0.72 : currentWeather === "mist" ? 0.86 : 1);
  hemisphereLight.color.set(daylight > 0.25 ? "#fff1d8" : "#8498ba");
  hemisphereLight.groundColor.set(daylight > 0.25 ? "#586d5a" : "#33485a");
  hemisphereLight.intensity = 0.48 + daylight * 1.32;
  cloudMaterials.forEach((material) => {
    material.color.set(daylight > 0.25 ? "#f4edda" : "#7989a4");
    material.opacity = (0.18 + daylight * 0.44) * (currentWeather === "rain" ? 0.78 : 1);
  });
  fireflies.material.opacity = 0.24 + (1 - daylight) * (0.42 + (Math.sin(elapsedTime * 2.3) + 1) * 0.1);

  const waterPositions = river.geometry.attributes.position;
  const basePositions = river.userData.basePositions;
  for (let index = 0; index < waterPositions.count; index += 1) {
    const x = basePositions[index * 3];
    const z = basePositions[index * 3 + 2];
    waterPositions.setY(
      index,
      basePositions[index * 3 + 1] +
        Math.sin(elapsedTime * 1.7 + x * 0.35 + z * 0.22) * 0.022 +
        Math.sin(elapsedTime * 1.13 + z * 0.48 - x * 0.16) * 0.012,
    );
  }
  waterPositions.needsUpdate = true;
  const riverShader = river.material.userData.shader;
  if (riverShader) riverShader.uniforms.uFlowTime.value = elapsedTime;

  rain.visible = currentWeather === "rain";
  if (rain.visible) {
    const activeRainCount = Math.ceil(rainCount * qualityPresets[qualityLevel].rain);
    for (let index = 0; index < activeRainCount; index += 1) {
      const drop = rainDrops[index];
      const fall = (elapsedTime * 15 + drop.phase) % 12;
      const x = position.x + drop.x;
      const z = position.z + drop.z;
      const top = position.y + 11 - fall;
      const vertex = index * 6;
      rainPositions[vertex] = x;
      rainPositions[vertex + 1] = top;
      rainPositions[vertex + 2] = z;
      rainPositions[vertex + 3] = x - 0.13;
      rainPositions[vertex + 4] = top - drop.length;
      rainPositions[vertex + 5] = z - 0.05;
    }
    rainGeometry.attributes.position.needsUpdate = true;
  }
}

const fireflyCount = 34;
const fireflyBasePositions = [];
const fireflyPositions = new Float32Array(fireflyCount * 3);
const fireflyGeometry = new THREE.BufferGeometry();
let fireflySeed = 9181;
const fireflyRandom = () => {
  fireflySeed = (fireflySeed * 16807) % 2147483647;
  return (fireflySeed - 1) / 2147483646;
};
for (let index = 0; index < fireflyCount; index += 1) {
  const place = index % 2 === 0 ? landmarks[0] : landmarks[2];
  const x = place.x + (fireflyRandom() - 0.5) * 15;
  const z = place.z + (fireflyRandom() - 0.5) * 15;
  const y = terrainHeight(x, z) + 0.6 + fireflyRandom() * 2;
  fireflyBasePositions.push({ x, y, z, phase: fireflyRandom() * Math.PI * 2 });
  fireflyPositions.set([x, y, z], index * 3);
}
fireflyGeometry.setAttribute("position", new THREE.BufferAttribute(fireflyPositions, 3));
const fireflies = new THREE.Points(
  fireflyGeometry,
  new THREE.PointsMaterial({
    color: "#f8dfa0",
    size: 0.18,
    transparent: true,
    opacity: 0.78,
    depthWrite: false,
    sizeAttenuation: true,
  }),
);
scene.add(fireflies);

const qualityPresets = [
  { pixelRatio: 1.65, shadowSize: 1024, rain: 1, fireflies: 1 },
  { pixelRatio: 1.2, shadowSize: 768, rain: 0.7, fireflies: 0.76 },
  { pixelRatio: 0.75, shadowSize: 0, rain: 0.42, fireflies: 0.5 },
];
const qualityNames = ["HIGH", "BALANCED", "LOW"];

function applyQualityLevel(level) {
  qualityLevel = level;
  const preset = qualityPresets[level];
  lowQuality = level === 2;
  const devicePixelRatio = window.devicePixelRatio || 1;
  const pixelRatioCap = level === 2 && devicePixelRatio >= 2
    ? 0.85
    : preset.pixelRatio;
  renderer.setPixelRatio(Math.min(devicePixelRatio, pixelRatioCap));
  resize();
  renderer.shadowMap.enabled = preset.shadowSize > 0;
  renderer.shadowMap.needsUpdate = true;
  sunlight.castShadow = preset.shadowSize > 0;
  sunlight.shadow.mapSize.set(preset.shadowSize || 512, preset.shadowSize || 512);
  if (sunlight.shadow.map) {
    sunlight.shadow.map.dispose();
    sunlight.shadow.map = null;
  }
  adaptiveInstances.forEach(({ mesh, fullCount, mediumDensity, lowDensity }) => {
    const density = level === 0 ? 1 : level === 1 ? mediumDensity : lowDensity;
    mesh.count = Math.max(1, Math.floor(fullCount * density));
  });
  rainGeometry.setDrawRange(0, Math.ceil(rainCount * preset.rain) * 2);
  fireflyGeometry.setDrawRange(0, Math.ceil(fireflyCount * preset.fireflies));
  qualityToggle.setAttribute("aria-pressed", String(forcedLowQuality));
  qualityToggle.textContent = forcedLowQuality ? "LOW · ON" : `AUTO · ${qualityNames[level]}`;
  qualityToggle.title = forcedLowQuality
    ? "Low-power mode is on. Toggle to return to adaptive quality."
    : `Adaptive quality: ${qualityNames[level].toLowerCase()}. Display: ${displayRefreshRate} Hz. Toggle for low-power mode.`;
}

function setQualityMode(enabled, manual = true) {
  if (manual) forcedLowQuality = enabled;
  applyQualityLevel(forcedLowQuality ? 2 : enabled ? 2 : 0);
}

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
  place.arrivalRings = Array.from({ length: 3 }, (_, index) => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1, 0.075, 6, 32),
      new THREE.MeshBasicMaterial({
        color: place.color,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.16 + index * 0.035;
    ring.visible = false;
    root.add(ring);
    return ring;
  });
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
  } else if (place.kind === "village") {
    addMesh(root, new THREE.CylinderGeometry(4.3, 4.45, 0.14, 12), materials.stone, [0, 0.08, 0]);
    addMesh(root, new THREE.TorusGeometry(4.05, 0.08, 5, 24), materials.gold, [0, 0.17, 0]).rotation.x = Math.PI / 2;
    for (const [index, [x, z]] of [[-6, -5], [-6, 5.5], [6, -5], [6, 5.5], [0, 10]].entries()) {
      const ground = terrainHeight(place.x + x, place.z + z) - root.position.y;
      const house = new THREE.Group();
      house.position.set(x, ground, z);
      root.add(house);
      const wall = index % 2 === 0 ? materials.plaster : materials.brick;
      const roofMaterial = index % 2 === 0 ? materials.roof : materials.mossRoof;
      addMesh(house, new THREE.BoxGeometry(3.55, 2.45, 3.15), wall, [0, 1.3, 0]);
      const roof = addMesh(house, new THREE.ConeGeometry(2.75, 1.85, 4), roofMaterial, [0, 3.32, 0]);
      roof.rotation.y = Math.PI / 4;
      addMesh(house, new THREE.BoxGeometry(0.72, 1.55, 0.14), materials.wood, [0, 0.86, -1.62]);
      for (const windowX of [-1.05, 1.05]) {
        addMesh(house, new THREE.BoxGeometry(0.48, 0.55, 0.12), materials.window, [windowX, 1.56, -1.64]);
        addMesh(house, new THREE.BoxGeometry(0.65, 0.1, 0.18), materials.paleWood, [windowX, 1.56, -1.72]);
        addMesh(house, new THREE.BoxGeometry(0.1, 0.65, 0.18), materials.paleWood, [windowX, 1.56, -1.72]);
      }
      addMesh(house, new THREE.BoxGeometry(0.5, 1.2, 0.48), materials.brick, [1.05, 3.35, 0.5]);
      addMesh(house, new THREE.BoxGeometry(0.68, 0.14, 0.62), materials.stone, [1.05, 4.02, 0.5]);
      worldObstacles.push({ x: place.x + x, z: place.z + z, radius: 2 });
    }
    addMesh(root, new THREE.CylinderGeometry(0.94, 1.08, 0.38, 8), materials.darkStone, [0, 0.32, 0]);
    addMesh(root, new THREE.DodecahedronGeometry(0.36, 0), materials.gold, [0, 0.78, 0]);
    for (const [x, z, angle] of [[-2.5, 0, 0], [2.5, 0, 0], [0, 2.5, Math.PI / 2]]) {
      addMesh(root, new THREE.BoxGeometry(1.7, 0.18, 0.46), materials.wood, [x, 0.47, z], [1, 1, 1], angle);
      addMesh(root, new THREE.BoxGeometry(1.7, 0.12, 0.15), materials.paleWood, [x, 0.82, z], [1, 1, 1], angle);
    }
    const gatheringLantern = new THREE.PointLight("#ffc978", 1.5, 11, 2);
    gatheringLantern.position.set(0, 2, 0);
    root.add(gatheringLantern);
    createLantern(root, -3.4, 0, -3.3);
    createLantern(root, 3.4, 0, 3.3);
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
  } else if (place.kind === "ruins") {
    addMesh(root, new THREE.CylinderGeometry(6.7, 7.1, 0.22, 12), materials.darkStone, [0, 0.12, 0]);
    addMesh(root, new THREE.CylinderGeometry(4.2, 4.6, 0.12, 12), materials.stone, [0, 0.28, 0]);
    for (const [x, z, height] of [
      [-2.25, -1.2, 4.8], [2.25, -1.2, 4.8],
      [-5, -4.3, 3.4], [5, -4.3, 2.5],
      [-5, 3.9, 2.3], [4.9, 4, 4.1],
    ]) {
      addMesh(root, new THREE.CylinderGeometry(0.43, 0.58, height, 6), materials.cream, [x, height / 2 + 0.32, z]);
      addMesh(root, new THREE.CylinderGeometry(0.62, 0.68, 0.26, 6), materials.stone, [x, height + 0.42, z]);
      worldObstacles.push({ x: place.x + x, z: place.z + z, radius: 0.78 });
    }
    addMesh(root, new THREE.BoxGeometry(5.2, 0.62, 0.82), materials.cream, [0, 5.18, -1.2]);
    addMesh(root, new THREE.BoxGeometry(2.2, 0.52, 0.76), materials.stone, [-3.4, 3.52, -4.3], [1, 1, 1], -0.2);
    addMesh(root, new THREE.BoxGeometry(2.4, 0.46, 0.75), materials.cream, [3.7, 2.7, 4]);
    addMesh(root, new THREE.CylinderGeometry(0.45, 0.58, 1.05, 6), materials.stone, [-3.15, 0.82, 0.5], [1, 1, 1], Math.PI / 2);
    addMesh(root, new THREE.IcosahedronGeometry(0.48, 0), materials.gold, [0, 0.82, 0]);
    createLantern(root, 0, 0, -3.1);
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

function triggerArrival(place) {
  place.arrivalRings.forEach((ring, index) => {
    ring.visible = true;
    ring.scale.setScalar(0.7 + index * 0.28);
    ring.material.opacity = 0.48 - index * 0.08;
    ring.userData.age = -index * 0.12;
  });
  showToast(`${place.name} · remembered in your atlas`);
}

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
const skin = new THREE.MeshStandardMaterial({ color: "#d99f79", roughness: 0.9, flatShading: true });
const outfit = new THREE.MeshStandardMaterial({ color: "#bd684a", roughness: 1, flatShading: true });
const trousers = new THREE.MeshStandardMaterial({ color: "#344b48", roughness: 1, flatShading: true });
const hatMaterial = new THREE.MeshStandardMaterial({ color: "#e5bd79", roughness: 1, flatShading: true });
const scarfMaterial = new THREE.MeshStandardMaterial({
  color: "#f0ca78",
  roughness: 0.8,
  emissive: "#76502b",
  emissiveIntensity: 0.16,
  flatShading: true,
});
const backpackMaterial = new THREE.MeshStandardMaterial({ color: "#53776a", roughness: 1, flatShading: true });
const bootMaterial = new THREE.MeshStandardMaterial({ color: "#423e36", roughness: 1, flatShading: true });
const darkFace = new THREE.MeshStandardMaterial({ color: "#403c35", roughness: 1 });
const faceGlow = new THREE.MeshStandardMaterial({
  color: "#f3d9a1",
  emissive: "#e4a857",
  emissiveIntensity: 0.45,
  roughness: 0.55,
});
const bodyRig = new THREE.Group();
character.add(bodyRig);

addMesh(bodyRig, new THREE.ConeGeometry(0.57, 1.18, 6), backpackMaterial, [0, 1.22, 0.22], [1, 1, 0.72]);
addMesh(bodyRig, new THREE.CylinderGeometry(0.35, 0.53, 0.94, 6), outfit, [0, 1.31, 0]);
addMesh(bodyRig, new THREE.BoxGeometry(0.16, 0.52, 0.18), scarfMaterial, [0.32, 1.46, -0.12], [1, 1, 1], -0.52);
addMesh(bodyRig, new THREE.BoxGeometry(0.1, 0.1, 0.12), hatMaterial, [0.18, 1.18, -0.31]);
addMesh(bodyRig, new THREE.SphereGeometry(0.35, 8, 6), skin, [0, 2.02, -0.01]);
addMesh(bodyRig, new THREE.CylinderGeometry(0.56, 0.56, 0.1, 8), hatMaterial, [0, 2.3, -0.01]);
addMesh(bodyRig, new THREE.CylinderGeometry(0.3, 0.38, 0.38, 6), hatMaterial, [0, 2.52, 0.01]);
const hatFeather = addMesh(
  bodyRig,
  new THREE.ConeGeometry(0.12, 0.72, 5),
  outfit,
  [0.32, 2.9, 0.08],
  [0.8, 1, 0.7],
  0.1,
);
hatFeather.rotation.z = -0.42;
addMesh(bodyRig, new THREE.SphereGeometry(0.045, 5, 4), darkFace, [-0.12, 2.03, -0.34]);
addMesh(bodyRig, new THREE.SphereGeometry(0.045, 5, 4), darkFace, [0.12, 2.03, -0.34]);
addMesh(bodyRig, new THREE.SphereGeometry(0.055, 6, 4), faceGlow, [0, 1.78, -0.39]);
addMesh(bodyRig, new THREE.DodecahedronGeometry(0.14, 0), faceGlow, [0, 1.72, 0.47]);

const cape = addMesh(bodyRig, new THREE.ConeGeometry(0.55, 0.9, 5), outfit, [0, 0.98, 0.38]);
cape.rotation.z = Math.PI;
cape.rotation.x = -0.08;

const legs = [];
for (const side of [-1, 1]) {
  const leg = new THREE.Group();
  leg.position.set(side * 0.2, 0.84, 0);
  bodyRig.add(leg);
  addMesh(leg, new THREE.CylinderGeometry(0.14, 0.16, 0.48, 5), trousers, [0, -0.1, 0]);
  addMesh(leg, new THREE.BoxGeometry(0.28, 0.17, 0.4), bootMaterial, [0, -0.37, -0.09]);
  legs.push(leg);
}

const arms = [];
for (const side of [-1, 1]) {
  const arm = new THREE.Group();
  arm.position.set(side * 0.42, 1.63, 0);
  bodyRig.add(arm);
  addMesh(arm, new THREE.CylinderGeometry(0.13, 0.15, 0.57, 5), outfit, [0, -0.22, 0]);
  addMesh(arm, new THREE.DodecahedronGeometry(0.16, 0), skin, [0, -0.51, -0.02]);
  arms.push(arm);
}
character.scale.setScalar(1.03);
const shadow = new THREE.Mesh(
  new THREE.CircleGeometry(0.64, 16),
  new THREE.MeshBasicMaterial({ color: "#263d36", transparent: true, opacity: 0.22, depthWrite: false }),
);
shadow.rotation.x = -Math.PI / 2;
shadow.position.y = 0.06;
scene.add(shadow);
const playerHalo = new THREE.Mesh(
  new THREE.RingGeometry(0.62, 0.77, 32),
  new THREE.MeshBasicMaterial({ color: "#f1d08e", transparent: true, opacity: 0.64, side: THREE.DoubleSide }),
);
playerHalo.rotation.x = -Math.PI / 2;
playerHalo.position.y = 0.09;
scene.add(playerHalo);

const spawn = savedProgress.position || { x: -5, z: 11 };
const position = new THREE.Vector3(spawn.x, terrainHeight(spawn.x, spawn.z), spawn.z);
player.position.copy(position);

const obstacleRadii = landmarks
  .filter((place) => !["pool", "village", "ruins"].includes(place.kind))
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
let resting = false;
let jumpHeight = 0;
let jumpVelocity = 0;
let travelSpeed = 0;
const movementVelocity = new THREE.Vector2();
let desiredFacingYaw = 0;
let yaw = 0;
let pitch = 0.32;
let cameraDistance = 9.2;
let targetCameraDistance = cameraDistance;
let mapZoom = 1;
const mapCenter = { x: 0, z: 0 };
let dragging = false;
let movedPointer = false;
let pinchActive = false;
let pinchDistance = null;
const activePointers = new Map();
let lastPointer = { x: 0, y: 0 };
let dragOrigin = { x: 0, y: 0 };
let toastTimer;
const raycaster = new THREE.Raycaster();
const pointer = new THREE.Vector2();
const landmarkButtons = new Map();
const minimap = document.querySelector("#minimap");
const mapContext = minimap.getContext("2d");
const mapCard = document.querySelector(".map-card");
const atlasToggle = document.querySelector("#atlas-toggle");
const waypointClear = document.querySelector("#clear-waypoint");
const restToggle = document.querySelector("#rest-toggle");
let lastSavedPosition = { x: position.x, z: position.z };
let saveTimer = 0;
let lastExploredGridCell = null;
let ambientAudio;
const cameraLookTarget = new THREE.Vector3();
const desiredCameraPosition = new THREE.Vector3();
const lookAtTarget = new THREE.Vector3();
let cameraReady = false;

function saveProgress() {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify({
      version: 1,
      visited: [...visited],
      explored: [...exploredCells],
      moments: moments.slice(-48),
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
  landmarks.forEach((place) => {
    const button = document.createElement("button");
    button.className = "landmark-button";
    button.type = "button";
    button.innerHTML = `<span class="landmark-icon" style="--place-color:${place.color}">${place.icon}</span><span class="landmark-copy"><strong>${place.name}</strong><small>${place.subtitle}</small></span><span class="landmark-arrow" aria-hidden="true">↗</span>`;
    button.addEventListener("click", () => setDestination(place.x, place.z));
    list.append(button);
    landmarkButtons.set(place.name, button);
  });
}
makeLandmarkList();

const guidePanel = document.querySelector(".guide-panel");
const guideToggle = document.querySelector("#guide-toggle");
guideToggle.addEventListener("click", () => {
  const expanded = guidePanel.classList.toggle("is-expanded");
  guideToggle.setAttribute("aria-expanded", String(expanded));
  guideToggle.textContent = expanded ? "CLOSE PLACES" : "PLACES +";
});

function setDestination(x, z) {
  resting = false;
  updateRestToggle();
  target.x = THREE.MathUtils.clamp(x, -WORLD_LIMIT, WORLD_LIMIT);
  target.z = THREE.MathUtils.clamp(z, -WORLD_LIMIT, WORLD_LIMIT);
  destinationRing.position.set(target.x, terrainHeight(target.x, target.z) + 0.12, target.z);
  destinationRing.visible = true;
  waypointClear.hidden = false;
  showToast("A quiet route is marked on your atlas");
}

function updateRestToggle() {
  restToggle.setAttribute("aria-pressed", String(resting));
  restToggle.textContent = resting ? "WANDER ON · E" : "REST HERE · E";
}

function toggleRest() {
  resting = !resting;
  if (resting) {
    target.x = null;
    target.z = null;
    destinationRing.visible = false;
    waypointClear.hidden = true;
    movementVelocity.set(0, 0);
    travelSpeed = 0;
    if (!moments.some((moment) => Math.hypot(moment.x - position.x, moment.z - position.z) < 3.5)) {
      if (moments.length >= 48) {
        moments.shift();
        removeOldestMemoryTrace();
      }
      moments.push({ x: position.x, z: position.z });
      addMemoryTrace(position.x, position.z);
      saveProgress();
    }
    showToast("A small moment stays in your atlas");
  } else {
    showToast("The path is yours again");
  }
  updateRestToggle();
}
restToggle.addEventListener("click", toggleRest);
updateRestToggle();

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

function mapWorldToPixel(x, z) {
  const size = minimap.width;
  const range = MAP_RANGE / mapZoom;
  const scale = size / (range * 2);
  return {
    x: size / 2 + (x - mapCenter.x) * scale,
    y: size / 2 + (z - mapCenter.z) * scale,
  };
}

function mapPixelToWorld(x, y) {
  const range = MAP_RANGE / mapZoom;
  const scale = (range * 2) / minimap.width;
  return {
    x: mapCenter.x + (x - minimap.width / 2) * scale,
    z: mapCenter.z + (y - minimap.height / 2) * scale,
  };
}

function updateMap() {
  const size = minimap.width;
  const center = size / 2;
  const scale = size / ((MAP_RANGE / mapZoom) * 2);
  const pixel = mapWorldToPixel;
  mapContext.clearRect(0, 0, size, size);
  mapContext.fillStyle = "#e9e3cb";
  mapContext.fillRect(0, 0, size, size);

  for (const [x, z, rx, rz, color] of [
    [-34, -8, 25, 34, "rgba(87, 119, 91, .2)"],
    [6, -34, 29, 19, "rgba(118, 144, 117, .16)"],
    [1, 33, 25, 18, "rgba(207, 165, 104, .2)"],
    [34, 20, 19, 25, "rgba(94, 157, 151, .17)"],
  ]) {
    const point = pixel(x, z);
    mapContext.beginPath();
    mapContext.ellipse(point.x, point.y, rx * scale, rz * scale, 0, 0, Math.PI * 2);
    mapContext.fillStyle = color;
    mapContext.fill();
  }

  mapContext.strokeStyle = "rgba(90, 119, 88, .16)";
  mapContext.lineWidth = 1;
  for (let grid = -2; grid <= 2; grid += 1) {
    const x = pixel(mapCenter.x + grid * 20, mapCenter.z);
    const z = pixel(mapCenter.x, mapCenter.z + grid * 20);
    mapContext.beginPath();
    mapContext.moveTo(x.x, 0);
    mapContext.lineTo(x.x, size);
    mapContext.stroke();
    mapContext.beginPath();
    mapContext.moveTo(0, z.y);
    mapContext.lineTo(size, z.y);
    mapContext.stroke();
  }

  mapContext.save();
  mapContext.beginPath();
  mapContext.rect(0, 0, size, size);
  mapContext.clip();
  mapContext.lineCap = "round";
  mapContext.lineJoin = "round";
  for (const path of paths) {
    mapContext.beginPath();
    path.forEach(([x, z], index) => {
      const point = pixel(x, z);
      if (index === 0) mapContext.moveTo(point.x, point.y);
      else mapContext.lineTo(point.x, point.y);
    });
    mapContext.strokeStyle = "#b29e70";
    mapContext.lineWidth = Math.max(1.5, 3.2 * (mapZoom ** 0.25));
    mapContext.stroke();
    mapContext.strokeStyle = "rgba(255, 247, 220, .58)";
    mapContext.lineWidth = Math.max(0.7, 0.9 * scale / 3);
    mapContext.stroke();
  }
  mapContext.beginPath();
  riverPath.forEach(([x, z], index) => {
    const point = pixel(x, z);
    if (index === 0) mapContext.moveTo(point.x, point.y);
    else mapContext.lineTo(point.x, point.y);
  });
  mapContext.strokeStyle = "#65a5a2";
  mapContext.lineWidth = Math.max(2.4, 5.2 * (mapZoom ** 0.25));
  mapContext.stroke();
  mapContext.strokeStyle = "rgba(219, 246, 224, .72)";
  mapContext.lineWidth = Math.max(0.8, 1.4 * (mapZoom ** 0.25));
  mapContext.stroke();

  const cell = EXPLORE_CELL_SIZE * scale + 0.7;
  mapContext.fillStyle = "rgba(73, 111, 77, .12)";
  for (let index = 0; index < EXPLORE_GRID_SIZE ** 2; index += 1) {
    if (!exploredCells.has(index)) continue;
    const gridX = index % EXPLORE_GRID_SIZE;
    const gridZ = Math.floor(index / EXPLORE_GRID_SIZE);
    const point = pixel(-MAP_RANGE + gridX * EXPLORE_CELL_SIZE, -MAP_RANGE + gridZ * EXPLORE_CELL_SIZE);
    if (point.x + cell < 0 || point.x > size || point.y + cell < 0 || point.y > size) continue;
    mapContext.fillRect(point.x, point.y, cell, cell);
  }

  landmarks.forEach((place) => {
    const point = pixel(place.x, place.z);
    mapContext.save();
    mapContext.translate(point.x, point.y);
    mapContext.rotate(Math.PI / 4);
    mapContext.globalAlpha = visited.has(place.name) ? 1 : 0.58;
    mapContext.fillStyle = place.color;
    mapContext.fillRect(-4, -4, 8, 8);
    mapContext.strokeStyle = "#fff9e8";
    mapContext.lineWidth = 1.6;
    mapContext.strokeRect(-4, -4, 8, 8);
    mapContext.restore();
    if (visited.has(place.name) && mapCard.classList.contains("is-expanded")) {
      mapContext.font = "600 10px Avenir, sans-serif";
      mapContext.textBaseline = "middle";
      mapContext.fillStyle = "#344c3e";
      mapContext.fillText(place.name, point.x + 8, point.y - 7);
    }
  });

  const playerPoint = pixel(position.x, position.z);
  if (target.x !== null) {
    const targetPoint = pixel(target.x, target.z);
    mapContext.beginPath();
    mapContext.setLineDash([5, 5]);
    mapContext.moveTo(playerPoint.x, playerPoint.y);
    mapContext.lineTo(targetPoint.x, targetPoint.y);
    mapContext.strokeStyle = "#c9754e";
    mapContext.lineWidth = 2;
    mapContext.stroke();
    mapContext.setLineDash([]);
    mapContext.save();
    mapContext.translate(targetPoint.x, targetPoint.y);
    mapContext.rotate(Math.PI / 4);
    mapContext.fillStyle = "#d58b55";
    mapContext.fillRect(-5, -5, 10, 10);
    mapContext.restore();
  }

  mapContext.save();
  mapContext.translate(playerPoint.x, playerPoint.y);
  mapContext.rotate(-desiredFacingYaw);
  mapContext.beginPath();
  mapContext.moveTo(0, -9);
  mapContext.lineTo(6, 7);
  mapContext.lineTo(0, 4);
  mapContext.lineTo(-6, 7);
  mapContext.closePath();
  mapContext.fillStyle = "#bb6246";
  mapContext.fill();
  mapContext.strokeStyle = "#fff8e9";
  mapContext.lineWidth = 2;
  mapContext.stroke();
  mapContext.restore();
  mapContext.restore();
}
updateMap();

function changeMapZoom(amount) {
  mapZoom = THREE.MathUtils.clamp(mapZoom + amount, 1, 3);
  lastInteractionTime = performance.now();
  updateMap();
}

function clearWaypoint() {
  target.x = null;
  target.z = null;
  destinationRing.visible = false;
  waypointClear.hidden = true;
  updateMap();
  showToast("Waypoint cleared");
}

waypointClear.addEventListener("click", clearWaypoint);
document.querySelector("#map-zoom-in").addEventListener("click", () => changeMapZoom(0.35));
document.querySelector("#map-zoom-out").addEventListener("click", () => changeMapZoom(-0.35));
document.querySelector("#map-center").addEventListener("click", () => {
  mapCenter.x = position.x;
  mapCenter.z = position.z;
  updateMap();
});
atlasToggle.addEventListener("click", () => {
  const expanded = mapCard.classList.toggle("is-expanded");
  atlasToggle.setAttribute("aria-expanded", String(expanded));
  atlasToggle.textContent = expanded ? "CLOSE" : "EXPAND";
  updateMap();
});
minimap.addEventListener("click", (event) => {
  const bounds = minimap.getBoundingClientRect();
  const point = mapPixelToWorld(
    ((event.clientX - bounds.left) / bounds.width) * minimap.width,
    ((event.clientY - bounds.top) / bounds.height) * minimap.height,
  );
  if (Math.abs(point.x) > WORLD_LIMIT || Math.abs(point.z) > WORLD_LIMIT) {
    return;
  }
  setDestination(point.x, point.z);
  updateMap();
});
window.addEventListener("keydown", (event) => {
  if (event.code === "Escape" && mapCard.classList.contains("is-expanded")) {
    mapCard.classList.remove("is-expanded");
    atlasToggle.setAttribute("aria-expanded", "false");
    atlasToggle.textContent = "EXPAND";
    updateMap();
  }
});

function updateHud() {
  const nearest = landmarks
    .map((place) => ({ place, distance: Math.hypot(place.x - position.x, place.z - position.z) }))
    .sort((a, b) => a.distance - b.distance)[0];
  document.querySelector("#coordinates").textContent =
    `${Math.round(position.x).toString().padStart(2, "0")} · ${Math.round(position.z).toString().padStart(2, "0")}`;
  document.querySelector("#nearest-name").textContent = nearest.place.name;
  document.querySelector("#nearest-distance").textContent =
    nearest.distance < 2.5
      ? "Take your time here"
      : nearest.distance < 12
        ? "A little way along"
        : "Somewhere beyond the trees";
  landmarks.forEach((place) => {
    const distance = Math.hypot(place.x - position.x, place.z - position.z);
    const button = landmarkButtons.get(place.name);
    button.classList.toggle("is-near", distance < DISCOVERY_RADIUS);
    button.classList.toggle("is-remembered", visited.has(place.name));
    button.querySelector("small").textContent =
      visited.has(place.name) ? `Remembered · ${place.subtitle}` : place.subtitle;
    place.marker.visible = visited.has(place.name) || distance < 10;
  });
}
updateHud();

function handleMovement(delta) {
  let forward = 0;
  let strafe = 0;
  if (keys.has("KeyW") || keys.has("ArrowUp")) forward += 1;
  if (keys.has("KeyS") || keys.has("ArrowDown")) forward -= 1;
  if (keys.has("KeyD") || keys.has("ArrowRight")) strafe += 1;
  if (keys.has("KeyA") || keys.has("ArrowLeft")) strafe -= 1;
  if (resting && (forward || strafe)) {
    resting = false;
    updateRestToggle();
  }

  const desiredVelocity = new THREE.Vector2();
  if (forward || strafe) {
    target.x = null;
    target.z = null;
    destinationRing.visible = false;
    waypointClear.hidden = true;
    const length = Math.hypot(forward, strafe);
    forward /= length;
    strafe /= length;
    const speed = keys.has("ShiftLeft") || keys.has("ShiftRight") ? 7.3 : 4.4;
    const sin = Math.sin(yaw);
    const cos = Math.cos(yaw);
    desiredVelocity.set(
      (strafe * cos - forward * sin) * speed,
      (-forward * cos - strafe * sin) * speed,
    );
  } else if (target.x !== null) {
    const dx = target.x - position.x;
    const dz = target.z - position.z;
    const distance = Math.hypot(dx, dz);
    if (distance < 0.28) {
      target.x = null;
      target.z = null;
      destinationRing.visible = false;
      waypointClear.hidden = true;
    } else {
      const speed = Math.min(3.8, Math.max(0.9, distance * 2.4));
      desiredVelocity.set((dx / distance) * speed, (dz / distance) * speed);
    }
  }

  const acceleration = desiredVelocity.lengthSq() > movementVelocity.lengthSq() ? 9.5 : 12;
  movementVelocity.lerp(desiredVelocity, 1 - Math.exp(-acceleration * delta));
  movePlayer(movementVelocity.x * delta, movementVelocity.y * delta);
  travelSpeed = movementVelocity.length();
}

function movePlayer(dx, dz) {
  const startX = position.x;
  const startZ = position.z;
  const collides = (x, z) => obstacleRadii.some(
    (obstacle) => Math.hypot(x - obstacle.x, z - obstacle.z) < obstacle.radius,
  ) || worldObstacles.some(
    (obstacle) => Math.hypot(x - obstacle.x, z - obstacle.z) < obstacle.radius + 0.34,
  ) || (
    distanceToPath(x, z, riverPath) < 2.48 &&
    Math.hypot(x - 27.9, z - 10.1) > 3.35
  );
  const nextX = THREE.MathUtils.clamp(position.x + dx, -WORLD_LIMIT, WORLD_LIMIT);
  if (!collides(nextX, position.z)) position.x = nextX;
  const nextZ = THREE.MathUtils.clamp(position.z + dz, -WORLD_LIMIT, WORLD_LIMIT);
  if (!collides(position.x, nextZ)) position.z = nextZ;
  const movedX = position.x - startX;
  const movedZ = position.z - startZ;
  const actualDistance = Math.hypot(movedX, movedZ);
  if (actualDistance > 0.0001) {
    desiredFacingYaw = Math.atan2(-movedX, -movedZ);
  } else {
    movementVelocity.multiplyScalar(0.12);
  }
}

function startHop() {
  if (resting) {
    resting = false;
    updateRestToggle();
  }
  if (jumpHeight < 0.04 && jumpVelocity <= 0) jumpVelocity = 7.1;
}

function updateVisitState() {
  let discovered = false;
  landmarks.forEach((place) => {
    if (!visited.has(place.name) && Math.hypot(place.x - position.x, place.z - position.z) < DISCOVERY_RADIUS) {
      visited.add(place.name);
      landmarkButtons.get(place.name).classList.add("is-remembered");
      triggerArrival(place);
      discovered = true;
    }
  });
  if (discovered) saveProgress();
}

function handlePointerDown(event) {
  if (event.button !== 0) return;
  lastInteractionTime = performance.now();
  if (event.pointerType === "touch") {
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (activePointers.size >= 2) {
      pinchActive = true;
      movedPointer = true;
      dragging = false;
      const points = [...activePointers.values()];
      pinchDistance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      renderer.domElement.setPointerCapture(event.pointerId);
      return;
    }
  }
  dragging = true;
  movedPointer = false;
  lastPointer = { x: event.clientX, y: event.clientY };
  dragOrigin = { x: event.clientX, y: event.clientY };
  renderer.domElement.setPointerCapture(event.pointerId);
}

function handlePointerMove(event) {
  if (activePointers.has(event.pointerId)) {
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  }
  if (pinchActive && activePointers.size >= 2) {
    const points = [...activePointers.values()];
    const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
    if (pinchDistance && distance > 0) {
      targetCameraDistance = THREE.MathUtils.clamp(
        targetCameraDistance * (pinchDistance / distance),
        MIN_CAMERA_DISTANCE,
        MAX_CAMERA_DISTANCE,
      );
    }
    pinchDistance = distance;
    lastInteractionTime = performance.now();
    return;
  }
  if (!dragging) return;
  const dx = event.clientX - lastPointer.x;
  const dy = event.clientY - lastPointer.y;
  if (Math.hypot(event.clientX - dragOrigin.x, event.clientY - dragOrigin.y) > 5) movedPointer = true;
  if (movedPointer) {
    lastInteractionTime = performance.now();
    yaw -= dx * 0.005;
    pitch = THREE.MathUtils.clamp(pitch - dy * 0.004, -0.12, 0.82);
  }
  lastPointer = { x: event.clientX, y: event.clientY };
}

function handlePointerUp(event) {
  if (event.pointerType === "touch") activePointers.delete(event.pointerId);
  if (renderer.domElement.hasPointerCapture(event.pointerId)) {
    renderer.domElement.releasePointerCapture(event.pointerId);
  }
  if (pinchActive) {
    if (activePointers.size === 0) {
      pinchActive = false;
      pinchDistance = null;
      dragging = false;
    } else {
      const remainingPointer = activePointers.values().next().value;
      lastPointer = { ...remainingPointer };
      dragging = true;
    }
    lastInteractionTime = performance.now();
    return;
  }
  if (!dragging) return;
  lastInteractionTime = performance.now();
  dragging = false;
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
  if (event.target instanceof HTMLElement && event.target.closest("select, input, textarea")) return;
  lastInteractionTime = performance.now();
  if (event.code === "KeyE" && !event.repeat) {
    toggleRest();
    event.preventDefault();
    return;
  }
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(event.code)) event.preventDefault();
  if (event.code === "Space" && !event.repeat) startHop();
  keys.add(event.code);
});
window.addEventListener("keyup", (event) => {
  lastInteractionTime = performance.now();
  keys.delete(event.code);
});
window.addEventListener("blur", () => keys.clear());

function bindTouchMovement(button, code) {
  const release = (event) => {
    keys.delete(code);
    button.classList.remove("is-held");
    if (event && button.hasPointerCapture(event.pointerId)) button.releasePointerCapture(event.pointerId);
  };
  button.addEventListener("pointerdown", (event) => {
    event.preventDefault();
    lastInteractionTime = performance.now();
    keys.add(code);
    button.classList.add("is-held");
    button.setPointerCapture(event.pointerId);
  });
  button.addEventListener("pointerup", release);
  button.addEventListener("pointercancel", release);
  button.addEventListener("lostpointercapture", () => release());
  button.addEventListener("keydown", (event) => {
    if (event.code !== "Space" && event.code !== "Enter") return;
    event.preventDefault();
    lastInteractionTime = performance.now();
    keys.add(code);
    button.classList.add("is-held");
  });
  button.addEventListener("keyup", (event) => {
    if (event.code !== "Space" && event.code !== "Enter") return;
    lastInteractionTime = performance.now();
    keys.delete(code);
    button.classList.remove("is-held");
  });
}

document.querySelectorAll(".move-button").forEach((button) => {
  bindTouchMovement(button, button.dataset.move);
});
bindTouchMovement(document.querySelector("#sprint-control"), "ShiftLeft");
const hopControl = document.querySelector("#hop-control");
hopControl.addEventListener("pointerdown", (event) => {
  event.preventDefault();
  lastInteractionTime = performance.now();
  startHop();
  hopControl.classList.add("is-held");
  hopControl.setPointerCapture(event.pointerId);
});
const releaseHop = (event) => {
  hopControl.classList.remove("is-held");
  if (event && hopControl.hasPointerCapture(event.pointerId)) hopControl.releasePointerCapture(event.pointerId);
};
hopControl.addEventListener("pointerup", releaseHop);
hopControl.addEventListener("pointercancel", releaseHop);
hopControl.addEventListener("lostpointercapture", () => releaseHop());
hopControl.addEventListener("click", startHop);

renderer.domElement.addEventListener("pointerdown", handlePointerDown);
renderer.domElement.addEventListener("pointermove", handlePointerMove);
renderer.domElement.addEventListener("pointerup", handlePointerUp);
renderer.domElement.addEventListener("pointercancel", (event) => {
  activePointers.delete(event.pointerId);
  if (activePointers.size < 2) {
    pinchActive = false;
    pinchDistance = null;
  }
  dragging = false;
});
renderer.domElement.addEventListener("wheel", (event) => {
  event.preventDefault();
  targetCameraDistance = THREE.MathUtils.clamp(
    targetCameraDistance + event.deltaY * 0.008,
    MIN_CAMERA_DISTANCE,
    MAX_CAMERA_DISTANCE,
  );
  lastInteractionTime = performance.now();
}, { passive: false });

document.querySelector("#camera-zoom-in").addEventListener("click", () => {
  targetCameraDistance = Math.max(MIN_CAMERA_DISTANCE, targetCameraDistance - 1.2);
  lastInteractionTime = performance.now();
});
document.querySelector("#camera-zoom-out").addEventListener("click", () => {
  targetCameraDistance = Math.min(MAX_CAMERA_DISTANCE, targetCameraDistance + 1.2);
  lastInteractionTime = performance.now();
});
document.querySelector("#camera-reset").addEventListener("click", () => {
  yaw = 0;
  pitch = 0.32;
  targetCameraDistance = 9.2;
  lastInteractionTime = performance.now();
});

function resize() {
  const width = window.innerWidth;
  const height = window.innerHeight;
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}
window.addEventListener("resize", resize);
resize();

let frameHandle = null;
let lastFrameTimestamp = 0;
let environmentTimer = 0;
let effectsTimer = 0;
let hudTimer = 0;
let shadowTimer = 0;
let canvasVisible = true;
let refreshCalibrationStarted = false;
let refreshCalibrated = false;

function isInteractiveFrame(now) {
  const movementInput = ["KeyW", "KeyA", "KeyS", "KeyD", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"]
    .some((code) => keys.has(code));
  return dragging || movementInput || target.x !== null || jumpHeight > 0.04 ||
    now - lastInteractionTime < 3500;
}

function updateAdaptiveQuality(delta, interactive) {
  if (forcedLowQuality) return;
  if (qualityLevel === 2 && interactive) qualityProbeTime += delta;
  else qualityProbeTime = 0;
  const frameBudget = 1000 / targetFrameRate;
  if (frameTimeAverage > frameBudget * 1.08) qualityPressureTime += delta;
  else qualityPressureTime = 0;
  if (qualityPressureTime >= 1.8 && qualityLevel < 2) {
    applyQualityLevel(qualityLevel + 1);
    qualityPressureTime = 0;
    qualityRecoveryTime = 0;
    return;
  }
  if (!interactive) {
    qualityRecoveryTime = 0;
    return;
  }
  if (qualityLevel > 0 && frameTimeAverage < (1000 / 60) * 1.14) {
    qualityRecoveryTime += delta;
  } else {
    qualityRecoveryTime = 0;
  }
  if (qualityRecoveryTime >= 6) {
    applyQualityLevel(qualityLevel - 1);
    qualityPressureTime = 0;
    qualityRecoveryTime = 0;
    qualityProbeTime = 0;
  } else if (qualityLevel === 2 && frameTimeAverage > frameBudget * 1.08) {
    qualityProbeTime = 0;
  }
}

function scheduleFrame() {
  if (frameHandle !== null || document.hidden || !canvasVisible) return;
  frameHandle = requestAnimationFrame(animate);
}

function stopRendering() {
  if (frameHandle !== null) {
    cancelAnimationFrame(frameHandle);
    frameHandle = null;
  }
  lastFrameTimestamp = 0;
}

function calibrateDisplayRefreshRate() {
  if (refreshCalibrationStarted || refreshCalibrated || document.hidden || !canvasVisible) return;
  refreshCalibrationStarted = true;
  const intervals = [];
  let previous = null;
  const sample = () => {
    if (document.hidden || !canvasVisible) {
      refreshCalibrationStarted = false;
      return;
    }
    const now = performance.now();
    if (previous !== null) intervals.push(now - previous);
    previous = now;
    if (intervals.length < 24) {
      requestAnimationFrame(sample);
      return;
    }
    intervals.sort((a, b) => a - b);
    const median = intervals[Math.floor(intervals.length / 2)];
    displayRefreshRate = THREE.MathUtils.clamp(Math.round((1000 / median) / 5) * 5, 30, 60);
    refreshCalibrationStarted = false;
    refreshCalibrated = true;
    applyQualityLevel(qualityLevel);
    scheduleFrame();
    document.querySelector("#loading").classList.add("is-gone");
    showToast("Your little world is ready");
  };
  requestAnimationFrame(sample);
}

function animate(timestamp) {
  frameHandle = null;
  if (document.hidden || !canvasVisible) return;
  const interactive = isInteractiveFrame(timestamp);
  const qualityProbe = qualityLevel === 2 && !forcedLowQuality && interactive && qualityProbeTime >= 8;
  const requestedRate = interactive ? displayRefreshRate : Math.min(displayRefreshRate, 30);
  targetFrameRate = qualityLevel === 2 && !qualityProbe
    ? 30
    : Math.max(30, Math.min(60, requestedRate));
  const frameInterval = 1000 / targetFrameRate;
  if (lastFrameTimestamp && timestamp - lastFrameTimestamp < frameInterval - 1) {
    scheduleFrame();
    return;
  }
  const frameDuration = lastFrameTimestamp ? timestamp - lastFrameTimestamp : frameInterval;
  const delta = Math.min(frameDuration / 1000, 0.05);
  lastFrameTimestamp = timestamp;
  const frameStarted = performance.now();
  elapsedTime += delta;
  environmentTimer += delta;
  effectsTimer += delta;
  hudTimer += delta;
  shadowTimer += delta;
  if (environmentTimer >= 0.1) {
    updateWorldEnvironment(environmentTimer);
    environmentTimer = 0;
  }
  handleMovement(delta);
  if (jumpHeight > 0 || jumpVelocity > 0) {
    jumpHeight = Math.max(0, jumpHeight + jumpVelocity * delta);
    jumpVelocity -= 18 * delta;
    if (jumpHeight === 0) jumpVelocity = 0;
  }
  const groundHeight = terrainHeight(position.x, position.z);
  position.y = groundHeight + jumpHeight;
  updateVisitState();
  saveTimer += delta;
  if (
    saveTimer >= 3 &&
    Math.hypot(position.x - lastSavedPosition.x, position.z - lastSavedPosition.z) > 1.5
  ) {
    saveProgress();
    saveTimer = 0;
  }
  const moving = !resting && travelSpeed > 0.18;
  const jogging = moving && (keys.has("ShiftLeft") || keys.has("ShiftRight"));
  const facingDelta = Math.atan2(
    Math.sin(desiredFacingYaw - character.rotation.y),
    Math.cos(desiredFacingYaw - character.rotation.y),
  );
  const turning = !moving && Math.abs(facingDelta) > 0.08;
  const locomotionState = resting ? "rest" : jumpHeight > 0.08 ? "jump" : jogging ? "jog" : moving ? "walk" : turning ? "turn" : "idle";
  character.rotation.y += facingDelta * (1 - Math.exp(-delta * (moving ? 10 : 4)));
  const gait = elapsedTime * (locomotionState === "jog" ? 13 : 8.5);
  const stride = (locomotionState === "jog" ? 0.72 : 0.48) *
    THREE.MathUtils.clamp(travelSpeed / (jogging ? 7.3 : 4.4), 0, 1);
  legs.forEach((leg, index) => {
    const side = index === 0 ? 1 : -1;
    leg.rotation.x = resting ? 1.08 + (side < 0 ? -0.12 : 0.12) :
      moving ? Math.sin(gait + (side < 0 ? Math.PI : 0)) * stride : 0;
  });
  arms.forEach((arm, index) => {
    const side = index === 0 ? 1 : -1;
    arm.rotation.x = resting ? -0.34 :
      moving ? Math.sin(gait + (side < 0 ? Math.PI : 0) + Math.PI) * stride * 0.72 : 0;
    arm.rotation.z = locomotionState === "turn" ? Math.sign(facingDelta) * 0.1 : 0;
  });
  bodyRig.position.y = resting
    ? -0.2 + Math.sin(elapsedTime * 1.1) * 0.008
    : moving
    ? Math.abs(Math.sin(gait * 0.5)) * (jogging ? 0.09 : 0.045) *
      THREE.MathUtils.clamp(travelSpeed / (jogging ? 7.3 : 4.4), 0, 1)
    : Math.sin(elapsedTime * 1.7) * 0.018;
  bodyRig.rotation.z = moving ? Math.sin(gait) * 0.025 : 0;
  bodyRig.rotation.x = resting ? 0.1 : locomotionState === "jump" ? -0.07 : jogging ? -0.035 : 0;
  character.position.y = jumpHeight + (resting ? -0.2 : 0);
  player.position.set(position.x, groundHeight, position.z);
  shadow.position.set(position.x, groundHeight + 0.07, position.z);
  shadow.scale.setScalar(1 + jumpHeight * 0.1);
  shadow.material.opacity = jumpHeight > 0.05 ? 0.12 : moving ? 0.16 : 0.22;
  playerHalo.position.set(position.x, groundHeight + 0.09, position.z);
  playerHalo.scale.setScalar(1 + Math.sin(elapsedTime * 2.4) * 0.04);
  playerHalo.material.opacity = moving ? 0.76 : 0.58;

  lookAtTarget.set(position.x, position.y + 1.42, position.z);
  cameraDistance += (targetCameraDistance - cameraDistance) * (1 - Math.exp(-delta * 5.5));
  desiredCameraPosition.set(
    lookAtTarget.x + Math.sin(yaw) * Math.cos(pitch) * cameraDistance,
    lookAtTarget.y + Math.sin(pitch) * cameraDistance + 0.75,
    lookAtTarget.z + Math.cos(yaw) * Math.cos(pitch) * cameraDistance,
  );
  const cameraOffset = desiredCameraPosition.clone().sub(lookAtTarget);
  const cameraLength = cameraOffset.length();
  const cameraDirection = cameraOffset.normalize();
  let safeCameraLength = cameraLength;
  for (let sample = 1; sample <= 6; sample += 1) {
    const fraction = sample / 6;
    const x = lookAtTarget.x + cameraDirection.x * cameraLength * fraction;
    const y = lookAtTarget.y + cameraDirection.y * cameraLength * fraction;
    const z = lookAtTarget.z + cameraDirection.z * cameraLength * fraction;
    if (y < terrainHeight(x, z) + 1.15) {
      safeCameraLength = Math.max(MIN_CAMERA_DISTANCE, cameraLength * fraction - 0.55);
      break;
    }
    if (sample >= 2 && worldObstacles.some(
      (obstacle) => Math.hypot(x - obstacle.x, z - obstacle.z) < obstacle.radius + 0.48,
    )) {
      safeCameraLength = Math.max(MIN_CAMERA_DISTANCE, cameraLength * fraction - 0.75);
      break;
    }
  }
  if (safeCameraLength < cameraLength) {
    desiredCameraPosition.copy(lookAtTarget).addScaledVector(cameraDirection, safeCameraLength);
  }
  if (!cameraReady) {
    camera.position.copy(desiredCameraPosition);
    cameraLookTarget.copy(lookAtTarget);
    cameraReady = true;
  } else {
    camera.position.lerp(desiredCameraPosition, 1 - Math.exp(-delta * 5.5));
    cameraLookTarget.lerp(lookAtTarget, 1 - Math.exp(-delta * 7.5));
  }
  camera.position.y = Math.max(camera.position.y, terrainHeight(camera.position.x, camera.position.z) + 1.35);
  camera.lookAt(cameraLookTarget);

  if (effectsTimer >= 0.1) {
    const effectsDelta = effectsTimer;
    effectsTimer = 0;
    landmarks.forEach((place, index) => {
      place.marker.position.y = terrainHeight(place.x, place.z) + 8.5 + Math.sin(elapsedTime * 1.4 + index) * 0.13;
      place.arrivalRings.forEach((ring) => {
        if (!ring.visible) return;
        ring.userData.age += effectsDelta;
        const progress = ring.userData.age / 1.45;
        if (progress >= 1) {
          ring.visible = false;
          return;
        }
        ring.scale.setScalar(0.7 + Math.max(0, progress) * 3.1);
        ring.material.opacity = Math.max(0, 0.48 * (1 - progress));
      });
    });
    clouds.forEach((cloud) => {
      cloud.position.x += cloud.userData.drift * effectsDelta;
      if (cloud.position.x > 62) cloud.position.x = -62;
    });
    const activeFireflies = Math.ceil(fireflyCount * qualityPresets[qualityLevel].fireflies);
    for (let index = 0; index < activeFireflies; index += 1) {
      const fly = fireflyBasePositions[index];
      fireflyPositions[index * 3 + 1] = fly.y + Math.sin(elapsedTime * 1.8 + fly.phase) * 0.34;
      fireflyPositions[index * 3] = fly.x + Math.sin(elapsedTime * 0.55 + fly.phase) * 0.48;
    }
    fireflyGeometry.attributes.position.needsUpdate = true;
    destinationRing.rotation.y += effectsDelta * 0.9;
  }
  if (hudTimer >= 0.25) {
    hudTimer = 0;
    revealNearbyMap();
    updateHud();
    updateMap();
  }
  if (!lowQuality && shadowTimer >= 0.5) {
    shadowTimer = 0;
    renderer.shadowMap.needsUpdate = true;
  }
  const gpuFrameTime = readGpuFrameTime();
  const gpuQuery = beginGpuFrameTimer();
  renderer.render(scene, camera);
  endGpuFrameTimer(gpuQuery);
  const frameWorkTime = performance.now() - frameStarted;
  frameTimeAverage = frameTimeAverage * 0.88 +
    Math.max(frameDuration, frameWorkTime, gpuFrameTime) * 0.12;
  updateAdaptiveQuality(delta, interactive);
  scheduleFrame();
}

qualityToggle.addEventListener("click", () => setQualityMode(!forcedLowQuality));
applyQualityLevel(qualityLevel);

document.addEventListener("visibilitychange", () => {
  if (document.hidden) {
    keys.clear();
    saveProgress();
    stopRendering();
  } else {
    if (refreshCalibrated) scheduleFrame();
    else calibrateDisplayRefreshRate();
  }
});

const canvasVisibilityObserver = new IntersectionObserver(([entry]) => {
  canvasVisible = entry.isIntersecting && entry.intersectionRatio > 0;
  if (canvasVisible) {
    if (refreshCalibrated) scheduleFrame();
    else calibrateDisplayRefreshRate();
  }
  else stopRendering();
});
canvasVisibilityObserver.observe(renderer.domElement);
calibrateDisplayRefreshRate();
window.addEventListener("pagehide", saveProgress);
