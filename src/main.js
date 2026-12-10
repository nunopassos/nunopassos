import Phaser from "phaser";
import "./style.css";

const TILE = 32;
const WORLD_WIDTH = 1792;
const WORLD_HEIGHT = 1344;
const SAVE_KEY = "wanderlight-valley-v1";
const RIVER_WIDTH = 40;
const riverPoints = [
  { x: 1100, y: -70 },
  { x: 1090, y: 180 },
  { x: 1160, y: 365 },
  { x: 1080, y: 520 },
  { x: 1040, y: 650 },
  { x: 1090, y: 800 },
  { x: 1010, y: 960 },
  { x: 940, y: 1110 },
  { x: 980, y: 1420 },
];

const landmarks = [
  { name: "Fernwake Meadow", note: "The flowers catch the morning sun", x: 400, y: 350 },
  { name: "Mossbell Village", note: "A few warm windows by the river", x: 800, y: 670 },
  { name: "Willowmere Bridge", note: "A quiet crossing over clear water", x: 1080, y: 625 },
  { name: "Bluebell Hollow", note: "A soft place beneath the old trees", x: 420, y: 1050 },
  { name: "Elderhush Ruins", note: "Stonework slowly returning to green", x: 1390, y: 970 },
  { name: "High Fern Lookout", note: "A long view over the valley", x: 1420, y: 300 },
];

const keepPlaces = [
  { x: 600, y: 610, title: "Trail lantern", message: "You left a little flower by the lantern." },
  { x: 840, y: 680, title: "Village well", message: "A quiet wish rests beside the old well." },
  { x: 1382, y: 981, title: "Moss-covered stone", message: "A tiny bloom now grows among the ruins." },
];

const paths = [
  [{ x: 330, y: 680 }, { x: 525, y: 640 }, { x: 690, y: 640 }, { x: 810, y: 680 }, { x: 925, y: 700 }],
  [{ x: 690, y: 640 }, { x: 770, y: 555 }, { x: 900, y: 540 }, { x: 1018, y: 590 }, { x: 1080, y: 625 }, { x: 1170, y: 660 }],
  [{ x: 1080, y: 625 }, { x: 1200, y: 735 }, { x: 1280, y: 840 }, { x: 1380, y: 950 }],
  [{ x: 690, y: 640 }, { x: 610, y: 500 }, { x: 510, y: 430 }, { x: 420, y: 350 }],
  [{ x: 690, y: 640 }, { x: 560, y: 795 }, { x: 485, y: 930 }, { x: 420, y: 1050 }],
  [{ x: 1170, y: 660 }, { x: 1290, y: 515 }, { x: 1370, y: 395 }, { x: 1420, y: 300 }],
];

const buildings = [
  { x: 760, y: 632, key: "cottage", radius: 32 },
  { x: 875, y: 622, key: "cottage-moss", radius: 31 },
  { x: 817, y: 748, key: "cottage", radius: 31 },
];

const interactions = keepPlaces;
const visitedPlaces = new Set();
const rememberedFlowers = [];
const obstacles = [];
const touchInput = { up: false, down: false, left: false, right: false, stroll: false };

function randomGenerator(seed) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

function distanceBetween(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function distanceToSegment(point, start, end) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared === 0
    ? 0
    : Phaser.Math.Clamp(((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared, 0, 1);
  return Math.hypot(point.x - (start.x + t * dx), point.y - (start.y + t * dy));
}

function distanceFromRiver(x, y) {
  const point = { x, y };
  let distance = Number.POSITIVE_INFINITY;
  for (let index = 0; index < riverPoints.length - 1; index += 1) {
    distance = Math.min(distance, distanceToSegment(point, riverPoints[index], riverPoints[index + 1]));
  }
  return distance;
}

function distanceFromPath(x, y, path) {
  const point = { x, y };
  let distance = Number.POSITIVE_INFINITY;
  for (let index = 0; index < path.length - 1; index += 1) {
    distance = Math.min(distance, distanceToSegment(point, path[index], path[index + 1]));
  }
  return distance;
}

function drawCurvedPath(context, points) {
  context.beginPath();
  context.moveTo(points[0].x, points[0].y);
  for (let index = 1; index < points.length - 1; index += 1) {
    const midpointX = (points[index].x + points[index + 1].x) / 2;
    const midpointY = (points[index].y + points[index + 1].y) / 2;
    context.quadraticCurveTo(points[index].x, points[index].y, midpointX, midpointY);
  }
  const last = points[points.length - 1];
  context.lineTo(last.x, last.y);
}

function addCanvasTexture(scene, key, canvas) {
  scene.textures.addCanvas(key, canvas);
}

function drawGroundCanvas() {
  const canvas = document.createElement("canvas");
  canvas.width = WORLD_WIDTH;
  canvas.height = WORLD_HEIGHT;
  const context = canvas.getContext("2d");
  const random = randomGenerator(48192);
  const grass = ["#88a96e", "#8dac72", "#84a469", "#91ad72", "#86a66b"];

  context.fillStyle = "#83a268";
  context.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  for (let y = 0; y < WORLD_HEIGHT; y += TILE) {
    for (let x = 0; x < WORLD_WIDTH; x += TILE) {
      let shade = grass[Math.floor(random() * grass.length)];
      const inMeadow = Math.hypot(x - 420, y - 350) < 225 || Math.hypot(x - 420, y - 1050) < 180;
      if (inMeadow && random() < 0.62) shade = random() < 0.5 ? "#91ad73" : "#8eaa6e";
      if (x > 1450 && y > 780 && random() < 0.24) shade = "#789362";
      context.fillStyle = shade;
      context.fillRect(x, y, TILE, TILE);
      if (random() < 0.58) {
        context.fillStyle = random() < 0.5 ? "rgba(54, 83, 55, .13)" : "rgba(205, 200, 132, .16)";
        context.fillRect(x + Math.floor(random() * 24), y + Math.floor(random() * 24), 3 + random() * 5, 3);
      }
      if (random() < 0.31) {
        context.fillStyle = "#516e4d";
        const tuftX = x + 5 + Math.floor(random() * 20);
        const tuftY = y + 6 + Math.floor(random() * 18);
        context.fillRect(tuftX, tuftY, 2, 5);
        context.fillRect(tuftX + 3, tuftY + 2, 2, 4);
      }
    }
  }

  context.fillStyle = "#809269";
  context.beginPath();
  context.moveTo(0, 0);
  context.lineTo(WORLD_WIDTH, 0);
  context.lineTo(WORLD_WIDTH, 78);
  context.lineTo(1520, 140);
  context.lineTo(1330, 89);
  context.lineTo(1150, 155);
  context.lineTo(960, 82);
  context.lineTo(790, 145);
  context.lineTo(605, 83);
  context.lineTo(420, 148);
  context.lineTo(245, 90);
  context.lineTo(0, 153);
  context.closePath();
  context.fill();
  context.fillStyle = "rgba(211, 199, 144, .2)";
  for (let index = 0; index < 19; index += 1) {
    const x = index * 98 - 20;
    const y = 75 + Math.floor(random() * 46);
    context.fillRect(x, y, 34 + Math.floor(random() * 38), 4);
  }

  context.lineCap = "round";
  context.lineJoin = "round";
  drawCurvedPath(context, riverPoints);
  context.strokeStyle = "#6e8d6a";
  context.lineWidth = 120;
  context.stroke();
  drawCurvedPath(context, riverPoints);
  context.strokeStyle = "#6e9a91";
  context.lineWidth = 98;
  context.stroke();
  drawCurvedPath(context, riverPoints);
  context.strokeStyle = "#619a95";
  context.lineWidth = 82;
  context.stroke();
  drawCurvedPath(context, riverPoints);
  context.strokeStyle = "#75b5a6";
  context.lineWidth = 68;
  context.stroke();
  drawCurvedPath(context, riverPoints);
  context.strokeStyle = "rgba(188, 220, 167, .42)";
  context.lineWidth = 3;
  context.setLineDash([12, 21]);
  context.stroke();
  context.setLineDash([]);

  for (const path of paths) {
    drawCurvedPath(context, path);
    context.strokeStyle = "rgba(83, 84, 55, .26)";
    context.lineWidth = 42;
    context.stroke();
    drawCurvedPath(context, path);
    context.strokeStyle = "#b5a879";
    context.lineWidth = 34;
    context.stroke();
    drawCurvedPath(context, path);
    context.strokeStyle = "#c8b98c";
    context.lineWidth = 25;
    context.stroke();
    context.strokeStyle = "rgba(236, 220, 173, .35)";
    context.lineWidth = 2;
    context.setLineDash([3, 10]);
    context.stroke();
    context.setLineDash([]);
  }

  drawBridge(context);
  drawFlowerBeds(context, random);
  drawLantern(context, 600, 610);
  drawWell(context, 840, 680);
  drawRuins(context, 1390, 970);
  drawSign(context, 1095, 658);
  return canvas;
}

function drawBridge(context) {
  context.fillStyle = "rgba(43, 61, 49, .28)";
  context.fillRect(1006, 604, 151, 42);
  context.fillStyle = "#74583f";
  context.fillRect(1003, 599, 151, 39);
  context.fillStyle = "#ab8254";
  context.fillRect(1006, 601, 145, 33);
  for (let index = 0; index < 8; index += 1) {
    const y = 603 + index * 4;
    context.fillStyle = index % 2 ? "#c39a66" : "#9d764e";
    context.fillRect(1008, y, 142, 2);
    context.fillStyle = "rgba(63, 54, 41, .32)";
    context.fillRect(1008, y + 2, 142, 1);
  }
  context.fillStyle = "#65523a";
  for (const x of [1010, 1146]) {
    context.fillRect(x, 595, 4, 9);
    context.fillRect(x, 634, 4, 9);
  }
  context.fillStyle = "#d4b77a";
  context.fillRect(1013, 596, 132, 2);
  context.fillRect(1013, 639, 132, 2);
}

function drawFlowerBeds(context, random) {
  const clearings = [
    { x: 420, y: 350, radius: 170 },
    { x: 420, y: 1050, radius: 145 },
    { x: 605, y: 835, radius: 80 },
    { x: 1480, y: 430, radius: 85 },
  ];
  const colors = ["#f3d37e", "#e7c4c0", "#efe1a4", "#c5d391", "#f0e2c7"];
  for (let index = 0; index < 560; index += 1) {
    const x = random() * WORLD_WIDTH;
    const y = random() * WORLD_HEIGHT;
    const clearing = clearings.find((place) => Math.hypot(place.x - x, place.y - y) < place.radius);
    if (!clearing || distanceFromRiver(x, y) < 65) continue;
    if (paths.some((path) => distanceFromPath(x, y, path) < 47)) continue;
    const size = random() < 0.23 ? 3 : 2;
    context.fillStyle = colors[Math.floor(random() * colors.length)];
    context.fillRect(Math.round(x / 4) * 4, Math.round(y / 4) * 4, size, size);
    if (size === 3) {
      context.fillStyle = "#6e8c5c";
      context.fillRect(Math.round(x / 4) * 4, Math.round(y / 4) * 4 + 3, 2, 3);
    }
  }
}

function drawLantern(context, x, y) {
  context.fillStyle = "rgba(249, 202, 111, .14)";
  context.fillRect(x - 20, y - 32, 40, 40);
  context.fillStyle = "#594a39";
  context.fillRect(x - 2, y - 15, 4, 20);
  context.fillStyle = "#73533a";
  context.fillRect(x - 6, y - 20, 12, 8);
  context.fillStyle = "#f4d184";
  context.fillRect(x - 3, y - 18, 6, 5);
  context.fillStyle = "#3e563f";
  context.fillRect(x - 7, y + 4, 14, 3);
}

function drawWell(context, x, y) {
  context.fillStyle = "rgba(49, 62, 45, .2)";
  context.fillRect(x - 20, y - 9, 40, 25);
  context.fillStyle = "#65765c";
  context.fillRect(x - 14, y - 11, 28, 18);
  context.fillStyle = "#9caa85";
  context.fillRect(x - 11, y - 9, 22, 14);
  context.fillStyle = "#527a76";
  context.fillRect(x - 8, y - 6, 16, 8);
  context.fillStyle = "#725b41";
  context.fillRect(x - 13, y - 17, 3, 8);
  context.fillRect(x + 10, y - 17, 3, 8);
  context.fillStyle = "#bc9660";
  context.fillRect(x - 15, y - 18, 31, 3);
}

function drawRuins(context, x, y) {
  context.fillStyle = "rgba(48, 62, 46, .22)";
  context.fillRect(x - 60, y - 19, 122, 42);
  context.fillStyle = "#65745d";
  for (const [stoneX, stoneY, width, height] of [
    [-50, -19, 25, 16], [-23, -15, 20, 12], [0, -21, 28, 17], [30, -15, 23, 12], [48, -19, 14, 17],
    [-43, 2, 18, 12], [-11, 4, 29, 11], [25, 2, 24, 13],
  ]) {
    context.fillRect(x + stoneX, y + stoneY, width, height);
    context.fillStyle = "#91a17e";
    context.fillRect(x + stoneX + 3, y + stoneY + 2, Math.max(5, width - 9), 3);
    context.fillStyle = "#65745d";
  }
  context.fillStyle = "#71905e";
  context.fillRect(x - 39, y - 1, 9, 4);
  context.fillRect(x + 11, y - 14, 12, 4);
  context.fillStyle = "#d5ca91";
  context.fillRect(x - 4, y - 1, 3, 3);
}

function drawSign(context, x, y) {
  context.fillStyle = "#5c4936";
  context.fillRect(x - 2, y - 18, 4, 23);
  context.fillStyle = "#a17b4d";
  context.fillRect(x - 15, y - 22, 30, 11);
  context.fillStyle = "#d1b27b";
  context.fillRect(x - 12, y - 20, 24, 2);
  context.fillStyle = "#596844";
  context.fillRect(x - 8, y - 16, 14, 2);
}

function makeTreeCanvas(variant) {
  const canvas = document.createElement("canvas");
  canvas.width = 48;
  canvas.height = 64;
  const context = canvas.getContext("2d");
  const crowns = variant === 0
    ? ["#3e6349", "#507952", "#60875a", "#759660"]
    : ["#42664c", "#587c51", "#6a8857", "#809763"];
  context.fillStyle = "rgba(34, 52, 39, .2)";
  context.fillRect(7, 49, 36, 8);
  context.fillStyle = "#684e38";
  context.fillRect(19, 36, 11, 20);
  context.fillStyle = "#95734a";
  context.fillRect(22, 38, 4, 14);
  context.fillStyle = crowns[0];
  context.fillRect(10, 20, 29, 25);
  context.fillRect(15, 11, 20, 37);
  context.fillRect(6, 23, 36, 18);
  context.fillStyle = crowns[1];
  context.fillRect(12, 16, 23, 27);
  context.fillRect(7, 25, 35, 13);
  context.fillStyle = crowns[2];
  context.fillRect(14, 13, 16, 17);
  context.fillRect(10, 22, 13, 12);
  context.fillStyle = crowns[3];
  context.fillRect(15, 15, 8, 7);
  context.fillRect(11, 25, 5, 5);
  context.fillStyle = "rgba(35, 69, 48, .55)";
  context.fillRect(31, 26, 7, 10);
  context.fillRect(26, 39, 8, 4);
  return canvas;
}

function makeCottageCanvas(mossRoof = false) {
  const canvas = document.createElement("canvas");
  canvas.width = 80;
  canvas.height = 72;
  const context = canvas.getContext("2d");
  context.fillStyle = "rgba(40, 57, 42, .24)";
  context.fillRect(8, 47, 66, 17);
  context.fillStyle = "#d9c397";
  context.fillRect(14, 26, 54, 35);
  context.fillStyle = "#ac8d62";
  context.fillRect(19, 30, 42, 30);
  context.fillStyle = "#dbc69b";
  context.fillRect(23, 32, 34, 28);
  context.fillStyle = mossRoof ? "#667e55" : "#a85f47";
  context.fillRect(8, 18, 65, 16);
  context.fillRect(14, 10, 52, 10);
  context.fillRect(20, 4, 40, 8);
  context.fillRect(24, 0, 30, 6);
  context.fillStyle = mossRoof ? "#80946a" : "#c17a56";
  context.fillRect(18, 16, 43, 4);
  context.fillRect(13, 27, 55, 3);
  context.fillStyle = "#6b5940";
  context.fillRect(37, 43, 12, 18);
  context.fillStyle = "#8c6846";
  context.fillRect(38, 44, 9, 17);
  context.fillStyle = "#edcf83";
  context.fillRect(20, 38, 9, 10);
  context.fillRect(56, 38, 8, 10);
  context.fillStyle = "#f2d89a";
  context.fillRect(22, 40, 5, 6);
  context.fillRect(58, 40, 4, 6);
  context.fillStyle = "#6e5038";
  context.fillRect(19, 35, 11, 2);
  context.fillRect(55, 35, 10, 2);
  return canvas;
}

function makePlayerCanvas() {
  const frameWidth = 24;
  const frameHeight = 32;
  const canvas = document.createElement("canvas");
  canvas.width = frameWidth * 3;
  canvas.height = frameHeight * 4;
  const context = canvas.getContext("2d");
  const pixel = (frame, row, x, y, width, height, color) => {
    context.fillStyle = color;
    context.fillRect(frame * frameWidth + x, row * frameHeight + y, width, height);
  };

  for (let row = 0; row < 4; row += 1) {
    for (let frame = 0; frame < 3; frame += 1) {
      const step = frame === 1 ? 2 : frame === 2 ? -1 : 0;
      pixel(frame, row, 5, 27, 14, 3, "rgba(36, 49, 39, .35)");
      pixel(frame, row, 8, 6, 9, 9, "#e4b98e");
      pixel(frame, row, 7, 5, 11, 7, "#493d36");
      pixel(frame, row, 9, 3, 8, 5, "#55463d");
      pixel(frame, row, 7, 9, 3, 5, "#5a4638");
      pixel(frame, row, 15, 9, 3, 4, "#5a4638");
      if (row === 0) {
        pixel(frame, row, 10, 10, 1, 1, "#493d36");
        pixel(frame, row, 15, 10, 1, 1, "#493d36");
      } else if (row === 1 || row === 2) {
        const eyeX = row === 1 ? 15 : 8;
        pixel(frame, row, eyeX, 10, 1, 1, "#493d36");
      }
      pixel(frame, row, 7, 14, 11, 10, "#466c62");
      pixel(frame, row, 7, 15, 11, 3, "#527c70");
      pixel(frame, row, 6, 16, 2, 6, "#e0b48a");
      pixel(frame, row, 17, 16, 2, 6, "#e0b48a");
      pixel(frame, row, 8, 21, 9, 3, "#c98f64");
      pixel(frame, row, 8 + (row === 1 ? 1 : 0), 23 + step, 4, 5 - Math.abs(step), "#473f38");
      pixel(frame, row, 13 + (row === 2 ? -1 : 0), 23 - step, 4, 5 + Math.abs(step), "#55483b");
      pixel(frame, row, 7, 28 + Math.max(0, step), 6, 2, "#c79669");
      pixel(frame, row, 13, 28 + Math.max(0, -step), 6, 2, "#c79669");
      pixel(frame, row, 8, 14, 9, 2, "#e1c077");
    }
  }
  return canvas;
}

function readProgress() {
  try {
    const value = JSON.parse(localStorage.getItem(SAVE_KEY) || "null");
    if (!value || value.version !== 1) return { x: 690, y: 670, visited: [], flowers: [] };
    const visited = Array.isArray(value.visited)
      ? value.visited.filter((name) => landmarks.some((place) => place.name === name))
      : [];
    const flowers = Array.isArray(value.flowers)
      ? value.flowers.filter((flower) =>
          flower &&
          Number.isFinite(flower.x) &&
          Number.isFinite(flower.y) &&
          flower.x >= 0 &&
          flower.x <= WORLD_WIDTH &&
          flower.y >= 0 &&
          flower.y <= WORLD_HEIGHT,
        ).slice(-24)
      : [];
    return {
      x: Number.isFinite(value.x) ? Phaser.Math.Clamp(value.x, 40, WORLD_WIDTH - 40) : 690,
      y: Number.isFinite(value.y) ? Phaser.Math.Clamp(value.y, 150, WORLD_HEIGHT - 40) : 670,
      visited,
      flowers,
    };
  } catch (error) {
    console.warn("Wanderlight memories could not be loaded.", error);
    return { x: 690, y: 670, visited: [], flowers: [] };
  }
}

const progress = readProgress();
for (const place of progress.visited) visitedPlaces.add(place);
for (const flower of progress.flowers) rememberedFlowers.push(flower);

function saveProgress(x, y) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      version: 1,
      x: Math.round(x),
      y: Math.round(y),
      visited: [...visitedPlaces],
      flowers: rememberedFlowers.slice(-24),
    }));
  } catch (error) {
    console.warn("Wanderlight memories could not be saved.", error);
  }
}

function nearestLandmark(x, y) {
  let nearest = landmarks[0];
  let distance = Number.POSITIVE_INFINITY;
  for (const place of landmarks) {
    const candidate = Math.hypot(place.x - x, place.y - y);
    if (candidate < distance) {
      nearest = place;
      distance = candidate;
    }
  }
  return { place: nearest, distance };
}

function renderMap(context, x, y) {
  const width = context.canvas.width;
  const height = context.canvas.height;
  const scaleX = width / WORLD_WIDTH;
  const scaleY = height / WORLD_HEIGHT;
  context.clearRect(0, 0, width, height);
  context.fillStyle = "#a6b782";
  context.fillRect(0, 0, width, height);

  context.fillStyle = "rgba(71, 95, 63, .22)";
  context.fillRect(0, 0, width, 18);
  context.lineCap = "round";
  context.lineJoin = "round";
  context.beginPath();
  riverPoints.forEach((point, index) => {
    const px = point.x * scaleX;
    const py = point.y * scaleY;
    if (index === 0) context.moveTo(px, py);
    else context.lineTo(px, py);
  });
  context.strokeStyle = "#72aaa0";
  context.lineWidth = 10;
  context.stroke();
  context.strokeStyle = "#91c5b0";
  context.lineWidth = 6;
  context.stroke();

  for (const path of paths) {
    context.beginPath();
    path.forEach((point, index) => {
      const px = point.x * scaleX;
      const py = point.y * scaleY;
      if (index === 0) context.moveTo(px, py);
      else context.lineTo(px, py);
    });
    context.strokeStyle = "#c6b88d";
    context.lineWidth = 2.4;
    context.stroke();
  }

  for (const place of landmarks) {
    const known = visitedPlaces.has(place.name);
    const px = place.x * scaleX;
    const py = place.y * scaleY;
    context.beginPath();
    context.arc(px, py, known ? 3.2 : 2.4, 0, Math.PI * 2);
    context.fillStyle = known ? "#d28a55" : "#7f8e6e";
    context.fill();
    if (known) {
      context.strokeStyle = "rgba(249, 239, 211, .9)";
      context.lineWidth = 1;
      context.stroke();
    }
  }

  const playerX = x * scaleX;
  const playerY = y * scaleY;
  context.beginPath();
  context.arc(playerX, playerY, 4.5, 0, Math.PI * 2);
  context.fillStyle = "#c4674c";
  context.fill();
  context.strokeStyle = "#fff4d8";
  context.lineWidth = 1.5;
  context.stroke();
}

class ValleyScene extends Phaser.Scene {
  constructor() {
    super("valley");
    this.facing = 0;
    this.walkClock = 0;
    this.saveClock = 0;
    this.mapClock = 0;
    this.toastClock = 0;
    this.waterClock = 0;
    this.lastMapPosition = { x: -1, y: -1 };
    this.currentInteraction = null;
  }

  create() {
    const groundCanvas = drawGroundCanvas();
    addCanvasTexture(this, "valley-ground", groundCanvas);
    this.add.image(0, 0, "valley-ground").setOrigin(0).setDepth(-1000);
    this.createLandmarks();
    this.createTrees();
    this.createKeepsakes();
    this.createCharacter();
    this.createWaterGlints();
    this.createControls();
    this.createMap();
    this.cameras.main.setBounds(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    this.cameras.main.startFollow(this.player, true, 0.1, 0.1);
    this.cameras.main.setZoom(window.innerWidth < 620 ? 0.82 : 1);
    this.scale.on("resize", (size) => {
      this.cameras.main.setZoom(size.width < 620 ? 0.82 : 1);
    });
    this.updateHud();
    this.drawMap(true);
    document.querySelector("#loading").classList.add("is-gone");
    window.addEventListener("pagehide", this.saveOnExit);
  }

  createLandmarks() {
    const cottageCanvas = makeCottageCanvas(false);
    const mossCottageCanvas = makeCottageCanvas(true);
    addCanvasTexture(this, "cottage", cottageCanvas);
    addCanvasTexture(this, "cottage-moss", mossCottageCanvas);

    for (const building of buildings) {
      this.add.image(building.x, building.y, building.key)
        .setOrigin(0.5, 0.84)
        .setDepth(building.y);
      obstacles.push({ x: building.x, y: building.y - 7, radius: building.radius });
    }

    const sign = this.add.graphics().setDepth(600);
    sign.fillStyle(0x5b4835, 1);
    sign.fillRect(1081, 643, 4, 22);
    sign.fillStyle(0xa17b4d, 1);
    sign.fillRect(1068, 640, 30, 12);
    sign.fillStyle(0xd1b27b, 1);
    sign.fillRect(1071, 642, 24, 2);
    sign.fillStyle(0x596844, 1);
    sign.fillRect(1075, 647, 14, 2);

    for (const place of landmarks) {
      const isSmallMarker = place.name !== "Mossbell Village" && place.name !== "Willowmere Bridge";
      const marker = this.add.graphics().setDepth(place.y + 2);
      marker.fillStyle(0x344c3a, 0.18);
      marker.fillEllipse(place.x, place.y + 7, 28, 8);
      marker.fillStyle(0xd5c08b, 1);
      marker.fillRect(place.x - 3, place.y - 14, 6, 13);
      marker.fillStyle(isSmallMarker ? 0xe7d59e : 0xe7bc77, 1);
      marker.fillRect(place.x - 7, place.y - 22, 14, 9);
      marker.fillStyle(0x657a56, 1);
      marker.fillRect(place.x - 4, place.y - 19, 8, 4);
    }

    for (const rock of [
      { x: 1520, y: 1040, size: 20 },
      { x: 1460, y: 1008, size: 14 },
      { x: 1320, y: 1002, size: 15 },
      { x: 1250, y: 318, size: 13 },
    ]) {
      const stone = this.add.graphics().setDepth(rock.y);
      stone.fillStyle(0x556b51, 1);
      stone.fillRect(rock.x - rock.size, rock.y - rock.size / 2, rock.size * 2, rock.size);
      stone.fillStyle(0x91a17e, 1);
      stone.fillRect(rock.x - rock.size / 2, rock.y - rock.size / 2, rock.size, 4);
      obstacles.push({ x: rock.x, y: rock.y, radius: rock.size * 0.8 });
    }
  }

  createTrees() {
    addCanvasTexture(this, "tree-fern", makeTreeCanvas(0));
    addCanvasTexture(this, "tree-willow", makeTreeCanvas(1));
    const random = randomGenerator(92317);
    const treeImages = [];
    for (let y = 100; y < WORLD_HEIGHT - 80; y += 61) {
      for (let x = 40; x < WORLD_WIDTH - 40; x += 67) {
        const jitterX = x + (random() - 0.5) * 37;
        const jitterY = y + (random() - 0.5) * 32;
        const grove = jitterX < 690 && jitterY < 850
          ? 0.48
          : jitterX > 1320 && jitterY > 690
            ? 0.39
            : jitterX > 1250 && jitterY < 550
              ? 0.31
              : jitterY < 230
                ? 0.38
                : 0.12;
        if (random() > grove) continue;
        const inVillage = Math.hypot(jitterX - 820, jitterY - 675) < 155;
        const inMeadow = Math.hypot(jitterX - 420, jitterY - 350) < 145 ||
          Math.hypot(jitterX - 420, jitterY - 1050) < 120;
        const nearPath = paths.some((path) => distanceFromPath(jitterX, jitterY, path) < 48);
        if (inVillage || inMeadow || nearPath || distanceFromRiver(jitterX, jitterY) < 72) continue;
        if (buildings.some((building) => Math.hypot(building.x - jitterX, building.y - jitterY) < 85)) continue;
        const key = random() < 0.48 ? "tree-fern" : "tree-willow";
        const tree = this.add.image(jitterX, jitterY, key)
          .setOrigin(0.5, 0.86)
          .setDepth(jitterY);
        tree.setScale(0.84 + random() * 0.32);
        treeImages.push({ x: jitterX, y: jitterY, radius: 12 + tree.scaleX * 3 });
      }
    }
    obstacles.push(...treeImages);
  }

  createKeepsakes() {
    for (const flower of rememberedFlowers) this.drawKeepsake(flower.x, flower.y, false);
  }

  drawKeepsake(x, y, animate = true) {
    const bloom = this.add.graphics().setDepth(y + 1);
    bloom.fillStyle(0x4e704a, 1);
    bloom.fillRect(x - 1, y - 3, 2, 9);
    bloom.fillStyle(0x71915a, 1);
    bloom.fillRect(x - 5, y + 1, 4, 2);
    bloom.fillRect(x + 1, y + 3, 4, 2);
    bloom.fillStyle(animate ? 0xf0c77e : 0xe9c680, 1);
    bloom.fillRect(x - 4, y - 7, 3, 3);
    bloom.fillRect(x + 2, y - 7, 3, 3);
    bloom.fillRect(x - 1, y - 10, 3, 3);
    bloom.fillRect(x - 1, y - 4, 3, 3);
    bloom.fillStyle(0xf7e5aa, 1);
    bloom.fillRect(x, y - 6, 2, 2);
    if (animate) {
      this.tweens.add({
        targets: bloom,
        alpha: { from: 0.25, to: 1 },
        duration: 540,
        yoyo: true,
        repeat: 1,
        onComplete: () => bloom.setAlpha(1),
      });
    }
  }

  createCharacter() {
    const playerCanvas = makePlayerCanvas();
    const texture = this.textures.addCanvas("wanderer", playerCanvas);
    texture.remove("__BASE");
    for (let row = 0; row < 4; row += 1) {
      for (let frame = 0; frame < 3; frame += 1) {
        const index = row * 3 + frame;
        texture.add(index, 0, frame * 24, row * 32, 24, 32);
      }
    }
    this.player = this.add.image(progress.x, progress.y, "wanderer", 0)
      .setOrigin(0.5, 0.8)
      .setDepth(progress.y + 12);
    this.player.setScale(1.05);
    this.keys = this.input.keyboard.addKeys({
      up: "W",
      left: "A",
      down: "S",
      right: "D",
      arrowUp: "UP",
      arrowLeft: "LEFT",
      arrowDown: "DOWN",
      arrowRight: "RIGHT",
      stroll: "SHIFT",
      interact: "E",
    });
    this.input.keyboard.on("keydown-E", () => this.interact());
    this.input.keyboard.on("keydown-PLUS", () => this.adjustZoom(0.1));
    this.input.keyboard.on("keydown-MINUS", () => this.adjustZoom(-0.1));
    this.input.on("wheel", (_pointer, _objects, _dx, dy) => this.adjustZoom(dy < 0 ? 0.08 : -0.08));
    this.createPinchZoom();
  }

  createPinchZoom() {
    const canvas = this.game.canvas;
    const points = new Map();
    let previousDistance = 0;
    const measure = () => {
      if (points.size < 2) return 0;
      const [first, second] = [...points.values()];
      return Math.hypot(first.x - second.x, first.y - second.y);
    };
    const onDown = (event) => {
      if (event.pointerType !== "touch") return;
      points.set(event.pointerId, { x: event.clientX, y: event.clientY });
      previousDistance = measure();
    };
    const onMove = (event) => {
      if (!points.has(event.pointerId)) return;
      points.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const currentDistance = measure();
      if (previousDistance > 0 && currentDistance > 0) {
        this.adjustZoom((currentDistance - previousDistance) * 0.004);
      }
      previousDistance = currentDistance;
    };
    const onUp = (event) => {
      points.delete(event.pointerId);
      previousDistance = measure();
    };
    canvas.addEventListener("pointerdown", onDown);
    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("pointerup", onUp);
    canvas.addEventListener("pointercancel", onUp);
  }

  createWaterGlints() {
    this.waterGlints = this.add.graphics().setDepth(8);
  }

  createControls() {
    document.querySelectorAll("[data-move]").forEach((button) => {
      const direction = button.dataset.move;
      const setPressed = (pressed) => {
        touchInput[direction] = pressed;
        button.classList.toggle("is-pressed", pressed);
      };
      button.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        button.setPointerCapture(event.pointerId);
        setPressed(true);
      });
      button.addEventListener("pointerup", () => setPressed(false));
      button.addEventListener("pointercancel", () => setPressed(false));
      button.addEventListener("lostpointercapture", () => setPressed(false));
    });

    const wander = document.querySelector("#wander-button");
    const setStroll = (pressed) => {
      touchInput.stroll = pressed;
      wander.classList.toggle("is-pressed", pressed);
    };
    wander.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      wander.setPointerCapture(event.pointerId);
      setStroll(true);
    });
    wander.addEventListener("pointerup", () => setStroll(false));
    wander.addEventListener("pointercancel", () => setStroll(false));
    wander.addEventListener("lostpointercapture", () => setStroll(false));
    document.querySelector("#interact-button").addEventListener("click", () => this.interact());
    document.querySelector("#map-toggle").addEventListener("click", () => {
      const card = document.querySelector(".map-card");
      const collapsed = card.classList.toggle("is-collapsed");
      document.querySelector("#map-content").hidden = collapsed;
      document.querySelector("#map-toggle").textContent = collapsed ? "+" : "−";
      document.querySelector("#map-toggle").setAttribute("aria-expanded", String(!collapsed));
    });
  }

  createMap() {
    this.mapCanvas = document.querySelector("#minimap");
    this.mapContext = this.mapCanvas.getContext("2d");
    this.drawMap(true);
  }

  drawMap(force = false) {
    if (!this.player || !this.mapContext) return;
    const moved = Math.abs(this.player.x - this.lastMapPosition.x) + Math.abs(this.player.y - this.lastMapPosition.y);
    if (!force && moved < 4) return;
    renderMap(this.mapContext, this.player.x, this.player.y);
    this.lastMapPosition = { x: this.player.x, y: this.player.y };
  }

  adjustZoom(amount) {
    this.cameras.main.setZoom(Phaser.Math.Clamp(this.cameras.main.zoom + amount, 0.72, 1.4));
  }

  canMoveTo(x, y) {
    const body = { x, y };
    if (x < 28 || x > WORLD_WIDTH - 28 || y < 130 || y > WORLD_HEIGHT - 28) return false;
    const bridgeSafe = y > 592 && y < 652 && x > 960 && x < 1200;
    if (!bridgeSafe && distanceFromRiver(x, y) < RIVER_WIDTH + 8) return false;
    for (const obstacle of obstacles) {
      const minDistance = obstacle.radius + 8;
      if (Math.abs(obstacle.x - x) > minDistance || Math.abs(obstacle.y - y) > minDistance) continue;
      if (distanceBetween(body, obstacle) < minDistance) return false;
    }
    return true;
  }

  updateHud() {
    const { place, distance } = nearestLandmark(this.player.x, this.player.y);
    document.querySelector("#nearest-name").textContent = place.name;
    document.querySelector("#nearest-note").textContent = distance < 110 ? place.note : "The valley is yours to wander";
    const nearbyLabel = distance < 125
      ? place.name
      : this.player.x > 1190
        ? "THE PINEWOOD"
        : this.player.y > 820
          ? "SOUTH MEADOW"
          : "THE RIVER VALLEY";
    document.querySelector("#place-readout").textContent = nearbyLabel.toUpperCase();

    let current = null;
    let currentDistance = Number.POSITIVE_INFINITY;
    for (const site of interactions) {
      const candidate = Math.hypot(site.x - this.player.x, site.y - this.player.y);
      if (candidate < currentDistance) {
        current = site;
        currentDistance = candidate;
      }
    }
    this.currentInteraction = currentDistance < 68 ? current : null;
    const hint = document.querySelector("#interaction-hint");
    if (this.currentInteraction) {
      hint.innerHTML = `${this.currentInteraction.title} <kbd>E</kbd>`;
      hint.classList.add("visible");
    } else {
      hint.classList.remove("visible");
    }
  }

  interact() {
    if (!this.currentInteraction) return;
    const { x, y, message } = this.currentInteraction;
    const flower = { x: Math.round(x + 21), y: Math.round(y + 8) };
    rememberedFlowers.push(flower);
    if (rememberedFlowers.length > 24) rememberedFlowers.shift();
    this.drawKeepsake(flower.x, flower.y);
    saveProgress(this.player.x, this.player.y);
    this.showToast(message);
    document.querySelector("#interaction-hint").classList.remove("visible");
    this.currentInteraction = null;
  }

  showToast(message) {
    const toast = document.querySelector("#toast");
    toast.textContent = message;
    toast.classList.add("visible");
    this.toastClock = 2.8;
  }

  updateWaterGlints(time) {
    this.waterGlints.clear();
    const shimmer = 0.28 + Math.sin(time / 420) * 0.08;
    this.waterGlints.fillStyle(0xd3e2be, shimmer);
    for (let index = 0; index < 14; index += 1) {
      const pointIndex = (index * 7) % (riverPoints.length - 1);
      const start = riverPoints[pointIndex];
      const end = riverPoints[pointIndex + 1];
      const t = (time / 6800 + index * 0.117) % 1;
      const x = Phaser.Math.Linear(start.x, end.x, t) + Math.sin(time / 310 + index) * 8;
      const y = Phaser.Math.Linear(start.y, end.y, t);
      this.waterGlints.fillRect(x, y, 12 + (index % 3) * 4, 2);
    }
  }

  update(_time, delta) {
    if (!this.player || !this.keys) return;
    const left = this.keys.left.isDown || this.keys.arrowLeft.isDown || touchInput.left;
    const right = this.keys.right.isDown || this.keys.arrowRight.isDown || touchInput.right;
    const up = this.keys.up.isDown || this.keys.arrowUp.isDown || touchInput.up;
    const down = this.keys.down.isDown || this.keys.arrowDown.isDown || touchInput.down;
    let moveX = Number(right) - Number(left);
    let moveY = Number(down) - Number(up);
    const moving = moveX !== 0 || moveY !== 0;
    if (moving) {
      const length = Math.hypot(moveX, moveY);
      moveX /= length;
      moveY /= length;
      if (Math.abs(moveX) > Math.abs(moveY)) this.facing = moveX < 0 ? 1 : 2;
      else this.facing = moveY < 0 ? 3 : 0;
    }

    const strolling = this.keys.stroll.isDown || touchInput.stroll;
    const speed = strolling ? 178 : 130;
    const step = speed * Math.min(delta, 40) / 1000;
    const nextX = this.player.x + moveX * step;
    const nextY = this.player.y + moveY * step;
    if (this.canMoveTo(nextX, this.player.y)) this.player.x = nextX;
    if (this.canMoveTo(this.player.x, nextY)) this.player.y = nextY;
    this.player.setDepth(this.player.y + 12);

    if (moving) {
      this.walkClock += delta;
      const frame = Math.floor(this.walkClock / (strolling ? 112 : 148)) % 3;
      this.player.setFrame(this.facing * 3 + frame);
    } else {
      this.walkClock = 0;
      this.player.setFrame(this.facing * 3);
    }

    for (const place of landmarks) {
      if (!visitedPlaces.has(place.name) && Math.hypot(place.x - this.player.x, place.y - this.player.y) < 88) {
        visitedPlaces.add(place.name);
        saveProgress(this.player.x, this.player.y);
      }
    }

    this.mapClock += delta;
    if (this.mapClock > 120) {
      this.mapClock = 0;
      this.drawMap();
      this.updateHud();
    }
    this.waterClock += delta;
    if (this.waterClock > 80) {
      this.waterClock = 0;
      this.updateWaterGlints(_time);
    }
    this.saveClock += delta;
    if (this.saveClock > 2500) {
      this.saveClock = 0;
      saveProgress(this.player.x, this.player.y);
    }
    if (this.toastClock > 0) {
      this.toastClock -= delta / 1000;
      if (this.toastClock <= 0) document.querySelector("#toast").classList.remove("visible");
    }
  }

  saveOnExit = () => {
    if (this.player) saveProgress(this.player.x, this.player.y);
  };
}

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: "world",
  backgroundColor: "#829d67",
  pixelArt: true,
  roundPixels: true,
  antialias: false,
  scale: {
    mode: Phaser.Scale.RESIZE,
    width: window.innerWidth,
    height: window.innerHeight,
  },
  render: {
    pixelArt: true,
    antialias: false,
    roundPixels: true,
    powerPreference: "high-performance",
  },
  scene: ValleyScene,
});

window.addEventListener("beforeunload", () => game.destroy(true));
