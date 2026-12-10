import Phaser from "phaser";
import "./style.css";

const TILE = 32;
const WORLD_WIDTH = 2240;
const WORLD_HEIGHT = 1600;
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
  { x: 1050, y: 1580 },
];

const landmarks = [
  { name: "Fernwake Meadow", note: "The flowers catch the morning sun", x: 400, y: 350 },
  { name: "Mossbell Village", note: "A few warm windows by the river", x: 800, y: 670 },
  { name: "Willowmere Bridge", note: "A quiet crossing over clear water", x: 1080, y: 625 },
  { name: "Bluebell Hollow", note: "A soft place beneath the old trees", x: 420, y: 1050 },
  { name: "Elderhush Ruins", note: "Stonework slowly returning to green", x: 1390, y: 970 },
  { name: "High Fern Lookout", note: "A long view over the valley", x: 1420, y: 300 },
  { name: "Hearthlight Orchard", note: "Old fruit trees lean into the sun", x: 1875, y: 370 },
  { name: "Reedwhisper Pool", note: "The reeds keep the water's quiet", x: 1840, y: 1260 },
  { name: "Foxglove Ridge", note: "A little hill above the southern path", x: 700, y: 1410 },
];

const keepPlaces = [
  { x: 600, y: 610, title: "Leave a flower", kind: "flower", message: "You left a little flower by the lantern." },
  { x: 840, y: 680, title: "Leave a flower", kind: "flower", message: "A quiet wish rests beside the old well." },
  { x: 1382, y: 981, title: "Leave a flower", kind: "flower", message: "A tiny bloom now grows among the ruins." },
  { x: 910, y: 720, title: "Warm the doorstep", kind: "home", message: "A little warmth stays by the village door." },
  { x: 1420, y: 315, title: "Rest at the lookout", kind: "rest", message: "You left a soft place to pause above the valley." },
  { x: 1850, y: 420, title: "Leave an orchard light", kind: "light", message: "A small light glows beneath the old trees." },
  { x: 1810, y: 1300, title: "Remember the pool", kind: "memory", message: "A quiet memory rests beside the reeds." },
  { x: 610, y: 1250, title: "Rest on the ridge", kind: "rest", message: "The ridge keeps a little room for resting." },
];

const paths = [
  [{ x: 330, y: 680 }, { x: 525, y: 640 }, { x: 690, y: 640 }, { x: 810, y: 680 }, { x: 925, y: 700 }],
  [{ x: 690, y: 640 }, { x: 770, y: 555 }, { x: 900, y: 540 }, { x: 1018, y: 590 }, { x: 1080, y: 625 }, { x: 1170, y: 660 }],
  [{ x: 1080, y: 625 }, { x: 1200, y: 735 }, { x: 1280, y: 840 }, { x: 1380, y: 950 }],
  [{ x: 690, y: 640 }, { x: 610, y: 500 }, { x: 510, y: 430 }, { x: 420, y: 350 }],
  [{ x: 690, y: 640 }, { x: 560, y: 795 }, { x: 485, y: 930 }, { x: 420, y: 1050 }],
  [{ x: 1170, y: 660 }, { x: 1290, y: 515 }, { x: 1370, y: 395 }, { x: 1420, y: 300 }],
  [{ x: 1420, y: 300 }, { x: 1550, y: 250 }, { x: 1690, y: 265 }, { x: 1795, y: 330 }, { x: 1875, y: 370 }],
  [{ x: 1380, y: 950 }, { x: 1510, y: 1005 }, { x: 1640, y: 1080 }, { x: 1770, y: 1170 }, { x: 1840, y: 1260 }],
  [{ x: 420, y: 1050 }, { x: 460, y: 1190 }, { x: 560, y: 1310 }, { x: 700, y: 1410 }, { x: 835, y: 1490 }],
];

const buildings = [
  { x: 760, y: 632, key: "cottage", radius: 32 },
  { x: 875, y: 622, key: "cottage-moss", radius: 31 },
  { x: 817, y: 748, key: "cottage", radius: 31 },
  { x: 1770, y: 455, key: "cottage-moss", radius: 31 },
  { x: 1940, y: 490, key: "cottage", radius: 32 },
];

const interactions = keepPlaces;
const visitedPlaces = new Set();
const rememberedTraces = [];
const obstacles = [];
const touchInput = { up: false, down: false, left: false, right: false, stroll: false };
const characterPalettes = [
  { id: "fern", coat: "#466c62", highlight: "#527c70", trim: "#e1c077", hair: "#493d36", skin: "#e4b98e", trousers: "#473f38" },
  { id: "blue", coat: "#4b5e79", highlight: "#6b7896", trim: "#e4cf91", hair: "#584b43", skin: "#e4b98e", trousers: "#484653" },
  { id: "rose", coat: "#805c64", highlight: "#a17776", trim: "#edce8f", hair: "#58463b", skin: "#e4b98e", trousers: "#554640" },
  { id: "moss", coat: "#697248", highlight: "#89935b", trim: "#e5c986", hair: "#433e35", skin: "#e4b98e", trousers: "#4b493c" },
];
const traceKinds = new Set(["flower", "rest", "light", "memory", "home"]);
const defaultIdentity = { name: "", palette: "fern", mood: "long-way" };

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

function addCharacterTexture(scene, key, palette) {
  const texture = scene.textures.addCanvas(key, makePlayerCanvas(palette));
  texture.remove("__BASE");
  for (let row = 0; row < 4; row += 1) {
    for (let frame = 0; frame < 3; frame += 1) {
      texture.add(row * 3 + frame, 0, frame * 24, row * 32, 24, 32);
    }
  }
}

function makeWildlifeCanvas(kind) {
  const canvas = document.createElement("canvas");
  canvas.width = 48;
  canvas.height = 24;
  const context = canvas.getContext("2d");
  for (let frame = 0; frame < 2; frame += 1) {
    const offset = frame * 24;
    if (kind === "bird") {
      context.fillStyle = "rgba(35, 51, 40, .25)";
      context.fillRect(offset + 4, 17, 15, 2);
      context.fillStyle = "#526a58";
      context.fillRect(offset + 6, 9 + frame, 11, 6);
      context.fillRect(offset + 14, 7, 6, 6);
      context.fillStyle = "#7b9270";
      context.fillRect(offset + 8, 8 + frame, 7, 5);
      context.fillStyle = "#d39b63";
      context.fillRect(offset + 19, 9, 3, 2);
      context.fillRect(offset + 9, 15, 2, 3);
      context.fillRect(offset + 15, 15, 2, 3);
    } else {
      context.fillStyle = "rgba(35, 51, 40, .22)";
      context.fillRect(offset + 3, 19, 17, 2);
      context.fillStyle = "#d8d1b6";
      context.fillRect(offset + 5, 11 - frame, 12, 8);
      context.fillRect(offset + 13, 8 - frame, 7, 7);
      context.fillRect(offset + 14, 3 - frame, 3, 8);
      context.fillRect(offset + 18, 5 - frame, 2, 7);
      context.fillStyle = "#f0e8d2";
      context.fillRect(offset + 5, 12 - frame, 5, 5);
      context.fillStyle = "#9e745a";
      context.fillRect(offset + 18, 10 - frame, 1, 1);
      context.fillRect(offset + 2, 12 - frame, 4, 4);
    }
  }
  return canvas;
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
      const inMeadow = Math.hypot(x - 420, y - 350) < 225 ||
        Math.hypot(x - 420, y - 1050) < 180 ||
        Math.hypot(x - 1875, y - 370) < 170 ||
        Math.hypot(x - 1840, y - 1260) < 170 ||
        Math.hypot(x - 700, y - 1410) < 145;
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
  drawBench(context, 1420, 315);
  drawBench(context, 1850, 420);
  drawBench(context, 1810, 1300);
  drawOrchard(context, random);
  return canvas;
}

function drawBench(context, x, y) {
  context.fillStyle = "rgba(45, 59, 41, .2)";
  context.fillRect(x - 17, y + 5, 36, 7);
  context.fillStyle = "#735c40";
  context.fillRect(x - 15, y - 4, 30, 5);
  context.fillStyle = "#b08a5b";
  context.fillRect(x - 14, y - 7, 28, 4);
  context.fillRect(x - 12, y + 1, 3, 8);
  context.fillRect(x + 9, y + 1, 3, 8);
}

function drawOrchard(context, random) {
  const fruit = ["#c86d4d", "#e0ae5b", "#d67b53"];
  for (let index = 0; index < 85; index += 1) {
    const x = 1700 + random() * 360;
    const y = 235 + random() * 300;
    if (paths.some((path) => distanceFromPath(x, y, path) < 46)) continue;
    if (Math.hypot(x - 1875, y - 370) < 48) continue;
    context.fillStyle = fruit[index % fruit.length];
    context.fillRect(Math.round(x / 4) * 4, Math.round(y / 4) * 4, 3, 3);
    context.fillStyle = "#6f8b58";
    context.fillRect(Math.round(x / 4) * 4 + 1, Math.round(y / 4) * 4 - 2, 1, 2);
  }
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
    : variant === 2
      ? ["#4c6947", "#668454", "#81985d", "#a3a568"]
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
  if (variant === 2) {
    context.fillStyle = "#d87555";
    context.fillRect(13, 30, 3, 3);
    context.fillRect(30, 21, 3, 3);
    context.fillStyle = "#e6bd68";
    context.fillRect(22, 35, 3, 3);
  }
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

function makePlayerCanvas(palette = characterPalettes[0]) {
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
      pixel(frame, row, 8, 6, 9, 9, palette.skin);
      pixel(frame, row, 7, 5, 11, 7, palette.hair);
      pixel(frame, row, 9, 3, 8, 5, palette.hair);
      pixel(frame, row, 7, 9, 3, 5, palette.hair);
      pixel(frame, row, 15, 9, 3, 4, palette.hair);
      if (row === 0) {
        pixel(frame, row, 10, 10, 1, 1, "#493d36");
        pixel(frame, row, 15, 10, 1, 1, "#493d36");
      } else if (row === 1 || row === 2) {
        const eyeX = row === 1 ? 15 : 8;
        pixel(frame, row, eyeX, 10, 1, 1, "#493d36");
      }
      pixel(frame, row, 7, 14, 11, 10, palette.coat);
      pixel(frame, row, 7, 15, 11, 3, palette.highlight);
      pixel(frame, row, 6, 16, 2, 6, palette.skin);
      pixel(frame, row, 17, 16, 2, 6, palette.skin);
      pixel(frame, row, 8, 21, 9, 3, palette.trim);
      pixel(frame, row, 8 + (row === 1 ? 1 : 0), 23 + step, 4, 5 - Math.abs(step), palette.trousers);
      pixel(frame, row, 13 + (row === 2 ? -1 : 0), 23 - step, 4, 5 + Math.abs(step), palette.trousers);
      pixel(frame, row, 7, 28 + Math.max(0, step), 6, 2, "#c79669");
      pixel(frame, row, 13, 28 + Math.max(0, -step), 6, 2, "#c79669");
      pixel(frame, row, 8, 14, 9, 2, palette.trim);
    }
  }
  return canvas;
}

function readProgress() {
  try {
    const value = JSON.parse(localStorage.getItem(SAVE_KEY) || "null");
    if (!value || ![1, 2].includes(value.version)) {
      return { x: 690, y: 670, visited: [], traces: [], identity: { ...defaultIdentity } };
    }
    const visited = Array.isArray(value.visited)
      ? value.visited.filter((name) => landmarks.some((place) => place.name === name))
      : [];
    const savedTraces = Array.isArray(value.traces) ? value.traces : [];
    const legacyFlowers = Array.isArray(value.flowers)
      ? value.flowers.map((flower) => ({ ...flower, kind: "flower" }))
      : [];
    const traces = [...legacyFlowers, ...savedTraces]
      .filter((trace) =>
        trace &&
        traceKinds.has(trace.kind) &&
        Number.isFinite(trace.x) &&
        Number.isFinite(trace.y) &&
        trace.x >= 0 &&
        trace.x <= WORLD_WIDTH &&
        trace.y >= 0 &&
        trace.y <= WORLD_HEIGHT,
      )
      .map(({ x, y, kind }) => ({ x, y, kind }))
      .slice(-40);
    const savedIdentity = value.identity && typeof value.identity === "object" ? value.identity : {};
    const palette = characterPalettes.some((option) => option.id === savedIdentity.palette)
      ? savedIdentity.palette
      : defaultIdentity.palette;
    const identity = {
      name: typeof savedIdentity.name === "string" ? savedIdentity.name.trim().slice(0, 16) : "",
      palette,
      mood: ["long-way", "bird-friend", "river-listener"].includes(savedIdentity.mood)
        ? savedIdentity.mood
        : defaultIdentity.mood,
    };
    return {
      x: Number.isFinite(value.x) ? Phaser.Math.Clamp(value.x, 40, WORLD_WIDTH - 40) : 690,
      y: Number.isFinite(value.y) ? Phaser.Math.Clamp(value.y, 150, WORLD_HEIGHT - 40) : 670,
      visited,
      traces,
      identity,
    };
  } catch (error) {
    console.warn("Wanderlight memories could not be loaded.", error);
    return { x: 690, y: 670, visited: [], traces: [], identity: { ...defaultIdentity } };
  }
}

const progress = readProgress();
for (const place of progress.visited) visitedPlaces.add(place);
for (const trace of progress.traces) rememberedTraces.push(trace);

function saveProgress(x, y) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      version: 2,
      x: Math.round(x),
      y: Math.round(y),
      visited: [...visitedPlaces],
      traces: rememberedTraces.slice(-40),
      identity: progress.identity,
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
    this.environmentClock = 0;
    this.lastMapPosition = { x: -1, y: -1 };
    this.currentInteraction = null;
    this.traceObjects = [];
    this.audioContext = null;
    this.audioGain = null;
    this.audioEnabled = false;
  }

  create() {
    const groundCanvas = drawGroundCanvas();
    addCanvasTexture(this, "valley-ground", groundCanvas);
    this.add.image(0, 0, "valley-ground").setOrigin(0).setDepth(-1000);
    this.createLandmarks();
    this.createTrees();
    this.createKeepsakes();
    this.createCharacter();
    this.createAmbientLife();
    this.createWaterGlints();
    this.createAtmosphere();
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
    window.addEventListener("pagehide", this.saveOnExit, { once: true });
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
    addCanvasTexture(this, "tree-orchard", makeTreeCanvas(2));
    const random = randomGenerator(92317);
    const treeImages = [];
    for (let y = 100; y < WORLD_HEIGHT - 80; y += 61) {
      for (let x = 40; x < WORLD_WIDTH - 40; x += 67) {
        const jitterX = x + (random() - 0.5) * 37;
        const jitterY = y + (random() - 0.5) * 32;
        const inOrchard = Math.hypot(jitterX - 1875, jitterY - 370) < 225;
        const grove = inOrchard
          ? 0.2
          : jitterX < 690 && jitterY < 850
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
          Math.hypot(jitterX - 420, jitterY - 1050) < 120 ||
          Math.hypot(jitterX - 1875, jitterY - 370) < 85 ||
          Math.hypot(jitterX - 1840, jitterY - 1260) < 95 ||
          Math.hypot(jitterX - 700, jitterY - 1410) < 80;
        const nearPath = paths.some((path) => distanceFromPath(jitterX, jitterY, path) < 48);
        if (inVillage || inMeadow || nearPath || distanceFromRiver(jitterX, jitterY) < 72) continue;
        if (buildings.some((building) => Math.hypot(building.x - jitterX, building.y - jitterY) < 85)) continue;
        const key = inOrchard
          ? "tree-orchard"
          : random() < 0.48
            ? "tree-fern"
            : "tree-willow";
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
    this.traceObjects = rememberedTraces.map((trace) => ({
      trace,
      object: this.drawKeepsake(trace, false),
    }));
  }

  drawKeepsake(trace, animate = true) {
    const { x, y, kind } = trace;
    const bloom = this.add.graphics().setDepth(y + 1);
    if (kind === "flower") {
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
    } else if (kind === "light") {
      bloom.fillStyle(0x554634, 1);
      bloom.fillRect(x - 2, y - 7, 4, 13);
      bloom.fillStyle(0x9d7850, 1);
      bloom.fillRect(x - 5, y - 11, 10, 8);
      bloom.fillStyle(0xf4d184, 1);
      bloom.fillRect(x - 2, y - 9, 4, 4);
      bloom.fillStyle(0x738a58, 1);
      bloom.fillRect(x - 6, y + 5, 12, 2);
    } else if (kind === "rest") {
      bloom.fillStyle(0x6a5540, 1);
      bloom.fillRect(x - 7, y + 2, 15, 3);
      bloom.fillRect(x - 6, y - 3, 3, 8);
      bloom.fillRect(x + 5, y - 3, 3, 8);
      bloom.fillStyle(0xd7c59a, 1);
      bloom.fillRect(x - 5, y - 2, 11, 4);
      bloom.fillStyle(0xe4c783, 1);
      bloom.fillRect(x - 4, y - 5, 6, 3);
    } else if (kind === "home") {
      bloom.fillStyle(0x8c6846, 1);
      bloom.fillRect(x - 7, y - 6, 14, 11);
      bloom.fillRect(x - 9, y - 8, 18, 3);
      bloom.fillStyle(0xf2d89a, 1);
      bloom.fillRect(x - 4, y - 3, 3, 4);
      bloom.fillRect(x + 2, y - 3, 3, 4);
      bloom.fillStyle(0x4e704a, 1);
      bloom.fillRect(x - 2, y + 3, 4, 3);
    } else {
      bloom.fillStyle(0x607a68, 1);
      bloom.fillRect(x - 7, y + 2, 5, 3);
      bloom.fillRect(x + 2, y - 1, 5, 3);
      bloom.fillStyle(0xd9d3b9, 1);
      bloom.fillRect(x - 4, y - 4, 4, 3);
      bloom.fillRect(x + 1, y - 7, 4, 3);
      bloom.fillStyle(0xd8bd79, 1);
      bloom.fillRect(x - 1, y - 1, 2, 2);
    }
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
    return bloom;
  }

  createCharacter() {
    for (const palette of characterPalettes) {
      addCharacterTexture(this, `wanderer-${palette.id}`, palette);
    }
    const palette = characterPalettes.find((option) => option.id === progress.identity.palette) || characterPalettes[0];
    this.player = this.add.image(progress.x, progress.y, `wanderer-${palette.id}`, 0)
      .setOrigin(0.5, 0.8)
      .setDepth(progress.y + 12);
    this.player.setScale(1.05);
    this.syncIdentityControls();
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

  createAmbientLife() {
    for (const kind of ["bird", "rabbit"]) {
      const texture = this.textures.addCanvas(`wildlife-${kind}`, makeWildlifeCanvas(kind));
      texture.remove("__BASE");
      texture.add(0, 0, 0, 0, 24, 24);
      texture.add(1, 0, 24, 0, 24, 24);
    }

    const villagers = [
      { x: 810, y: 680, palette: characterPalettes[1], radiusX: 44, radiusY: 15 },
      { x: 900, y: 700, palette: characterPalettes[2], radiusX: 28, radiusY: 12 },
      { x: 770, y: 730, palette: characterPalettes[3], radiusX: 34, radiusY: 10 },
    ];
    for (const villager of villagers) {
      addCharacterTexture(this, `villager-${villager.palette.id}`, villager.palette);
    }

    const life = [
      { kind: "bird", x: 430, y: 380, radiusX: 52, radiusY: 27, speed: 0.00055 },
      { kind: "bird", x: 510, y: 300, radiusX: 39, radiusY: 22, speed: 0.00042 },
      { kind: "bird", x: 1870, y: 310, radiusX: 58, radiusY: 30, speed: 0.00048 },
      { kind: "bird", x: 710, y: 1390, radiusX: 45, radiusY: 20, speed: 0.00052 },
      { kind: "rabbit", x: 515, y: 1080, radiusX: 25, radiusY: 10, speed: 0.00024 },
      { kind: "rabbit", x: 1940, y: 1265, radiusX: 32, radiusY: 12, speed: 0.0002 },
      { kind: "rabbit", x: 1790, y: 390, radiusX: 26, radiusY: 9, speed: 0.00023 },
      ...villagers.map((villager) => ({
        ...villager,
        kind: "villager",
        speed: 0.00022,
      })),
    ];

    this.ambientLife = life.map((creature, index) => {
      const key = creature.kind === "villager"
        ? `villager-${creature.palette.id}`
        : `wildlife-${creature.kind}`;
      const sprite = this.add.image(creature.x, creature.y, key, 0)
        .setOrigin(0.5, creature.kind === "villager" ? 0.8 : 0.75)
        .setDepth(creature.y + 20);
      sprite.setScale(creature.kind === "villager" ? 0.86 : 0.8);
      return {
        ...creature,
        sprite,
        phase: index * 1.73,
        previousX: creature.x,
        previousY: creature.y,
      };
    });
  }

  updateAmbientLife(time) {
    for (const creature of this.ambientLife) {
      const angle = time * creature.speed + creature.phase;
      const x = creature.x + Math.cos(angle) * creature.radiusX;
      const hop = creature.kind === "rabbit" ? Math.abs(Math.sin(angle * 2.4)) * 4 : 0;
      const y = creature.y + Math.sin(angle * 0.72) * creature.radiusY - hop;
      creature.sprite.setPosition(x, y).setDepth(y + 20);
      if (creature.kind === "villager") {
        const dx = x - creature.previousX;
        const dy = y - creature.previousY;
        const facing = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 1 : 2) : (dy < 0 ? 3 : 0);
        const frame = Math.floor(time / 260 + creature.phase) % 3;
        creature.sprite.setFrame(facing * 3 + frame);
        creature.previousX = x;
        creature.previousY = y;
      } else {
        creature.sprite.setFrame(Math.floor(time / (creature.kind === "bird" ? 360 : 560) + creature.phase) % 2);
      }
    }
  }

  createAtmosphere() {
    this.atmosphere = this.add.graphics()
      .setScrollFactor(0)
      .setDepth(2000)
      .setBlendMode(Phaser.BlendModes.MULTIPLY);
    this.weatherLayer = this.add.graphics().setScrollFactor(0).setDepth(2001);
    this.weatherLabel = document.querySelector("#weather-readout");
    this.weatherText = "";
  }

  updateAtmosphere(time) {
    const phase = time / 180000 * Math.PI * 2 + Math.PI / 2;
    const daylight = 0.5 + 0.5 * Math.sin(phase);
    const night = 1 - daylight;
    const dusk = 1 - Math.min(1, Math.abs(daylight - 0.5) * 2);
    const red = Math.round(255 + (145 - 255) * night);
    const green = Math.round(250 + (164 - 250) * night);
    const blue = Math.round(224 + (198 - 224) * night);
    const tint = (red << 16) | (green << 8) | blue;
    const width = this.scale.gameSize.width;
    const height = this.scale.gameSize.height;
    this.atmosphere.clear();
    this.atmosphere.fillStyle(tint, night * 0.16 + dusk * 0.025);
    this.atmosphere.fillRect(0, 0, width, height);

    const weatherIndex = Math.floor(time / 52000) % 4;
    const weather = ["A LITTLE BREEZE", "SOFT MIST", "GENTLE RAIN", "A LITTLE BREEZE"][weatherIndex];
    this.weatherLayer.clear();
    if (weatherIndex === 2) {
      this.weatherLayer.lineStyle(1, 0xd9e6d6, 0.19);
      for (let index = 0; index < 24; index += 1) {
        const x = (index * 97 + time * 0.035) % width;
        const y = (index * 137 + time * 0.12) % height;
        this.weatherLayer.lineBetween(x, y, x - 4, y + 9);
      }
    } else if (night > 0.62) {
      this.weatherLayer.fillStyle(0xf0dda0, 0.65);
      for (let index = 0; index < 14; index += 1) {
        const x = (index * 113 + time * (0.008 + index % 3 * 0.002)) % width;
        const y = (index * 79 + Math.sin(time / 480 + index) * 15 + height * 0.18) % height;
        this.weatherLayer.fillRect(x, y, 2, 2);
      }
    } else if (weatherIndex === 1) {
      this.weatherLayer.fillStyle(0xe4e7d2, 0.035);
      this.weatherLayer.fillRect(0, height * 0.7, width, height * 0.3);
    }

    const label = `${weather} · ${night > 0.65 ? "EVENING LIGHT" : daylight < 0.32 ? "EARLY LIGHT" : "DAYLIGHT"}`;
    if (label !== this.weatherText) {
      this.weatherText = label;
      this.weatherLabel.textContent = label;
    }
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
    document.querySelector("#customize-toggle").addEventListener("click", () => {
      const panel = document.querySelector("#customize-panel");
      panel.hidden = !panel.hidden;
      document.querySelector("#customize-toggle").setAttribute("aria-expanded", String(!panel.hidden));
      if (!panel.hidden) document.querySelector("#identity-name").focus();
    });
    document.querySelectorAll("[data-palette]").forEach((button) => {
      button.addEventListener("click", () => {
        document.querySelector("#identity-palette").value = button.dataset.palette;
        this.updateIdentity(true);
      });
    });
    document.querySelector("#identity-name").addEventListener("input", () => this.updateIdentity());
    document.querySelector("#identity-mood").addEventListener("change", () => this.updateIdentity(true));
    document.querySelector("#undo-trace").addEventListener("click", () => this.undoLastTrace());
    document.querySelector("#sound-toggle").addEventListener("click", () => this.toggleAmbientSound());
    document.querySelector("#map-toggle").addEventListener("click", () => {
      const card = document.querySelector(".map-card");
      const collapsed = card.classList.toggle("is-collapsed");
      document.querySelector("#map-content").hidden = collapsed;
      document.querySelector("#map-toggle").textContent = collapsed ? "+" : "−";
      document.querySelector("#map-toggle").setAttribute("aria-expanded", String(!collapsed));
    });
  }

  syncIdentityControls() {
    document.querySelector("#identity-name").value = progress.identity.name;
    document.querySelector("#identity-palette").value = progress.identity.palette;
    document.querySelector("#identity-mood").value = progress.identity.mood;
    this.updateIdentityLabel();
  }

  updateIdentityLabel() {
    const palette = characterPalettes.find((option) => option.id === progress.identity.palette) || characterPalettes[0];
    document.querySelector("#wanderer-label").textContent = progress.identity.name || "Your wanderer";
    document.querySelector("#identity-note").textContent = {
      "long-way": "Let the long way be its own reward.",
      "bird-friend": "There is always time to listen for wings.",
      "river-listener": "The water has its own unhurried stories.",
    }[progress.identity.mood];
    document.querySelectorAll("[data-palette]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.palette === palette.id));
    });
    const undoButton = document.querySelector("#undo-trace");
    if (undoButton) undoButton.disabled = rememberedTraces.length === 0;
  }

  updateIdentity(showToast = false) {
    const name = document.querySelector("#identity-name").value.trim().slice(0, 16);
    const palette = document.querySelector("#identity-palette").value;
    const mood = document.querySelector("#identity-mood").value;
    const selectedPalette = characterPalettes.some((option) => option.id === palette) ? palette : defaultIdentity.palette;
    progress.identity = {
      name,
      palette: selectedPalette,
      mood: ["long-way", "bird-friend", "river-listener"].includes(mood) ? mood : defaultIdentity.mood,
    };
    if (this.player && this.player.texture.key !== `wanderer-${selectedPalette}`) {
      this.player.setTexture(`wanderer-${selectedPalette}`, this.facing * 3);
    }
    this.updateIdentityLabel();
    if (this.player) saveProgress(this.player.x, this.player.y);
    if (showToast) this.showToast("A little more of you, wherever the path goes.");
  }

  undoLastTrace() {
    const trace = rememberedTraces.pop();
    const visual = this.traceObjects.pop();
    if (!trace || !visual) return;
    visual.object.destroy();
    saveProgress(this.player.x, this.player.y);
    this.updateIdentityLabel();
    this.showToast("Your last little trace has been lifted away.");
  }

  async toggleAmbientSound() {
    const button = document.querySelector("#sound-toggle");
    const AudioContextType = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextType) {
      this.showToast("Ambient sound is not available in this browser.");
      return;
    }

    try {
      if (!this.audioContext) {
        this.audioContext = new AudioContextType();
        const buffer = this.audioContext.createBuffer(1, this.audioContext.sampleRate * 2, this.audioContext.sampleRate);
        const samples = buffer.getChannelData(0);
        const random = randomGenerator(93472);
        for (let index = 0; index < samples.length; index += 1) {
          samples[index] = (random() * 2 - 1) * 0.36;
        }
        const source = this.audioContext.createBufferSource();
        const lowPass = this.audioContext.createBiquadFilter();
        const highPass = this.audioContext.createBiquadFilter();
        this.audioGain = this.audioContext.createGain();
        source.buffer = buffer;
        source.loop = true;
        lowPass.type = "lowpass";
        lowPass.frequency.value = 620;
        highPass.type = "highpass";
        highPass.frequency.value = 130;
        this.audioGain.gain.value = 0;
        source.connect(lowPass).connect(highPass).connect(this.audioGain).connect(this.audioContext.destination);
        source.start();
      }

      await this.audioContext.resume();
      this.audioEnabled = !this.audioEnabled;
      this.audioGain.gain.setTargetAtTime(this.audioEnabled ? 0.035 : 0, this.audioContext.currentTime, 0.45);
      button.textContent = this.audioEnabled ? "SOUND ON" : "SOUND OFF";
      button.setAttribute("aria-pressed", String(this.audioEnabled));
    } catch (error) {
      console.warn("Wanderlight ambient sound could not be started.", error);
      this.showToast("Ambient sound could not start on this device.");
      button.textContent = "SOUND OFF";
      button.setAttribute("aria-pressed", "false");
      this.audioEnabled = false;
    }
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
      : this.player.x > 1650
        ? "THE EASTERN FIELDS"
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
    const { x, y, kind, message } = this.currentInteraction;
    const nearbyTraces = rememberedTraces.filter((trace) => Math.hypot(trace.x - x, trace.y - y) < 28).length;
    const trace = {
      x: Math.round(x + 20 + (nearbyTraces % 3 - 1) * 12),
      y: Math.round(y + 7 + Math.floor(nearbyTraces / 3) * 8),
      kind,
    };
    rememberedTraces.push(trace);
    if (rememberedTraces.length > 40) {
      rememberedTraces.shift();
      const oldest = this.traceObjects.shift();
      oldest?.object.destroy();
    }
    const object = this.drawKeepsake(trace);
    this.traceObjects.push({ trace, object });
    saveProgress(this.player.x, this.player.y);
    this.updateIdentityLabel();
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
    for (let index = 0; index < 22; index += 1) {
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
    this.updateAmbientLife(_time);
    this.environmentClock += delta;
    if (this.environmentClock > 100) {
      this.environmentClock = 0;
      this.updateAtmosphere(_time);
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
