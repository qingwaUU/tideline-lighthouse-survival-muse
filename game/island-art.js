'use strict';

// Tideline — all canvas drawing: sea, islands, lighthouse, shelter, creatures,
// the survivor, and the rescue boat. Game state comes from survival.js.

// Small drawing helpers. `context` defaults to the main canvas context.
function fill(path, color, context = ctx) {
  context.fillStyle = color;
  context.fill(path);
}

function oval(x, y, rx, ry, color, context = ctx) {
  context.beginPath();
  context.ellipse(x, y, rx, ry, 0, 0, TAU);
  context.fillStyle = color;
  context.fill();
}

function line(points, color, width = 1, context = ctx) {
  context.beginPath();
  points.forEach(([x, y], i) => (i ? context.lineTo(x, y) : context.moveTo(x, y)));
  context.strokeStyle = color;
  context.lineWidth = width;
  context.lineCap = 'round';
  context.lineJoin = 'round';
  context.stroke();
}

function polygon(points, color, context = ctx) {
  context.beginPath();
  points.forEach(([x, y], i) => (i ? context.lineTo(x, y) : context.moveTo(x, y)));
  context.closePath();
  context.fillStyle = color;
  context.fill();
}

function glow(x, y, radius, color) {
  const light = ctx.createRadialGradient(x, y, 2, x, y, radius);
  light.addColorStop(0, color);
  light.addColorStop(1, 'transparent');
  oval(x, y, radius, radius, light);
}

// Pre-rendered ground: shaded island bodies with speckled grass and rocks,
// drawn once so the per-frame pass stays cheap. The seed is fixed, so the
// terrain looks identical on every load.
function terrainLayer() {
  const layer = document.createElement('canvas');
  layer.width = W;
  layer.height = H;
  const brush = layer.getContext('2d');
  const rng = random(189);
  for (const island of islands) {
    const bluff = coastPath(island, 0.94);
    fill(coastPath(island, 0.96, 4, 13), '#302f2e', brush);
    fill(coastPath(island, 0.94, 1, 9), '#7f6c49', brush);
    const ground = brush.createLinearGradient(
      island.x - island.rx, island.y - island.ry,
      island.x + island.rx, island.y + island.ry,
    );
    ground.addColorStop(0, '#a0a76b');
    ground.addColorStop(0.4, '#728756');
    ground.addColorStop(1, '#344f3d');
    fill(bluff, ground, brush);
    brush.save();
    brush.clip(bluff);
    const speckles = ['#d8cd841d', '#182f2b33', '#b7be7b44', '#59694955', '#f2df9917'];
    for (let j = 0; j < 3900; j++) {
      const x = island.x + (rng() * 2.1 - 1.05) * island.rx;
      const y = island.y + (rng() * 2.1 - 1.05) * island.ry;
      oval(x, y, 1 + rng() * 5, 0.35 + rng() * 1.4, speckles[j % speckles.length], brush);
    }
    for (let j = 0; j < 85; j++) {
      const x = island.x + (rng() * 2 - 1) * island.rx;
      const y = island.y + (rng() * 2 - 1) * island.ry;
      if (distance({ x, y }, tower) < 80 || distance({ x, y }, camp) < 56
        || resources.some(([a, b]) => Math.hypot(a - x, b - y) < 27)) continue;
      const size = 2 + rng() * 8;
      if (j % 5 === 0) {
        polygon([[x - size, y], [x - size * 0.5, y - size * 0.6], [x + size * 0.3, y - size * 0.8],
          [x + size, y], [x + size * 0.3, y + size * 0.35]], '#4e5b50', brush);
        line([[x - size, y], [x - size * 0.5, y - size * 0.6], [x + size * 0.3, y - size * 0.8]], '#a4a389', 1, brush);
      } else {
        line([[x - 4, y - 4], [x, y], [x + 1, y - 8], [x + 2, y], [x + 7, y - 4]], '#405e42', 1, brush);
      }
    }
    brush.strokeStyle = '#dfcf8260';
    brush.lineWidth = 2;
    brush.stroke(bluff);
    brush.restore();
  }
  return layer;
}

const terrain = terrainLayer();
const rng = random(71);
const waves = Array.from({ length: 1000 }, () => [rng() * W, rng() * H, 3 + rng() * 28, rng() * TAU]);
// Pines: [x, y, size]. Hand-placed so they frame the paths, not block them.
const trees = [
  [628, 326, 37], [602, 352, 28], [654, 310, 32], [825, 293, 28], [854, 310, 38],
  [886, 337, 28], [918, 382, 36], [943, 410, 27], [605, 539, 25], [563, 523, 35],
  [610, 598, 25], [671, 612, 30], [729, 618, 36], [787, 619, 30], [917, 513, 26],
  [930, 491, 31], [1136, 383, 31], [1159, 404, 30], [1108, 378, 26], [1154, 522, 24],
  [277, 451, 25], [305, 438, 29], [361, 528, 26], [578, 401, 25],
];

function sea(time) {
  const bg = ctx.createLinearGradient(0, 60, 1390, 760);
  bg.addColorStop(0, '#133c46');
  bg.addColorStop(0.58, '#225b61');
  bg.addColorStop(1, '#122f3e');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  for (const [x, y, size, phase] of waves) {
    const swell = Math.sin(time * 0.65 + phase + y * 0.057);
    const opacity = 0.028 + (swell + 1) * 0.043;
    line([[x + swell * 7, y], [x + size * 0.52, y - 1], [x + size, y]],
      'rgba(160,224,213,' + opacity + ')', size > 21 ? 1.2 : 0.65);
  }
  // The western shoal: sand at low tide, submerged at high tide.
  const t = tide();
  oval(473, 482, 98, 34 - t * 9, t < 0.58 ? '#aaa879' : '#4b8b83');
  oval(484, 483, 94, 24, t < 0.58 ? '#bdb384' : '#55918a');
  for (const island of islands) {
    const rim = 1.13 - t * 0.11;
    fill(coastPath(island, rim + 0.08), '#45918c42');
    fill(coastPath(island, rim + 0.035), '#65b8a557');
    const shoreline = coastPath(island, rim);
    fill(shoreline, t < 0.58 ? '#bbac7c' : '#649c88');
    ctx.strokeStyle = t < 0.58 ? '#c9e6c8a0' : '#b1e3d5a0';
    ctx.lineWidth = 2.3;
    ctx.stroke(shoreline);
    ctx.strokeStyle = '#d0ffee50';
    ctx.lineWidth = 1;
    ctx.stroke(coastPath(island, rim + 0.022 + 0.011 * Math.sin(time + island.seed)));
  }
  ctx.drawImage(terrain, 0, 0);
}

function pine(x, y, size) {
  oval(x + 11, y + 3, size * 0.49, size * 0.17, '#102d2955');
  line([[x, y + 3], [x, y - size * 0.7]], '#514237', 4);
  for (let i = 0; i < 3; i++) {
    const top = y - size * (1.52 - i * 0.24);
    const bottom = top + size * 0.82;
    const r = size * (0.31 + i * 0.11);
    polygon([[x, top], [x + r, bottom], [x, bottom - 2], [x - r, bottom]],
      ['#41634d', '#315443', '#264a3e'][i]);
    polygon([[x, top], [x - 1, bottom - 3], [x - r, bottom]],
      ['#628869', '#547859', '#426749'][i]);
    line([[x - r * 0.70, bottom - 2], [x - 7, bottom - 7]], '#8aa77766', 1);
  }
}

// Stepping stones between the main island and the east lookout.
function rockCauseway() {
  for (let x = 930; x <= 1024; x += 14) {
    const y = 444 + Math.sin(x) * 4;
    oval(x + 1, y + 4, 12, 10, '#1e484b');
    polygon([[x - 12, y + 1], [x - 8, y - 7], [x + 6, y - 9], [x + 12, y - 3],
      [x + 11, y + 6], [x - 6, y + 8]], '#7e8e7d');
    line([[x - 11, y], [x - 7, y - 6], [x + 4, y - 8]], '#b2bb9d', 2);
  }
}

function plankBridge() {
  if (!state.bridge) {
    // Not built yet: a small flag marks the crossing.
    line([[518, 466], [518, 493]], '#bf9566', 3);
    polygon([[518, 465], [534, 470], [518, 476]], '#f4c16b');
    return;
  }
  line([[397, 468], [535, 468]], '#302b27', 6);
  line([[397, 498], [535, 498]], '#302b27', 6);
  for (let x = 400; x <= 530; x += 8) {
    const y = Math.sin(x * 27) * 2;
    line([[x, 468 + y], [x, 496 + y]], x % 3 ? '#b58151' : '#e1ab70', 6);
    line([[x - 2, 471 + y], [x - 2, 493 + y]], '#f7c48c77');
  }
  for (const x of [403, 444, 487, 528]) {
    oval(x, 467, 4.5, 5, '#4a3730');
    oval(x, 497, 4.5, 5, '#4a3730');
  }
}

function wreck() {
  const x = 311;
  const y = 472;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.29);
  oval(3, 1, 60, 25, '#283f37');
  polygon([[-65, -10], [-33, -23], [30, -20], [64, -3], [49, 16], [-29, 21], [-53, 13]], '#684f3e');
  polygon([[-57, -8], [-29, -18], [27, -16], [53, -4], [39, 11], [-26, 14], [-44, 9]], '#3c3b32');
  for (let j = -39; j < 50; j += 11) line([[j, -13], [j + 6, 12]], '#a78152', 3);
  line([[-64, -10], [-33, -23], [30, -20], [64, -3]], '#d4a46b', 2.5);
  line([[-48, 15], [-26, 20], [48, 15], [59, 2]], '#a2764f', 3);
  line([[8, 0], [3, -40], [-12, -58]], '#b58a62', 4);
  polygon([[5, -38], [-27, -31], [-13, -57]], '#d7c1a1');
  line([[-33, -3], [-43, 32]], '#8a6448', 5);
  ctx.restore();
}

function shelter() {
  if (!state.camp) {
    // Not built yet: a dashed outline marks the shelter plot.
    ctx.setLineDash([4, 4]);
    line([[camp.x - 23, camp.y + 11], [camp.x - 23, camp.y - 11], [camp.x + 23, camp.y - 11],
      [camp.x + 23, camp.y + 11], [camp.x - 23, camp.y + 11]], '#f7d697', 1.4);
    ctx.setLineDash([]);
    return;
  }
  const { x, y } = camp;
  oval(x + 9, y + 8, 45, 18, '#1d2f2d85');
  polygon([[x - 39, y + 9], [x + 3, y + 12], [x - 10, y - 32]], '#cab17a');
  polygon([[x + 3, y + 12], [x + 29, y + 2], [x + 10, y - 38], [x - 10, y - 32]], '#8e794c');
  line([[x - 39, y + 9], [x - 10, y - 32], [x + 3, y + 12]], '#ecd49f', 2);
  polygon([[x - 23, y + 9], [x - 11, y - 11], [x - 2, y + 11]], '#46403b');
  // Campfire: stone ring, flickering flame, rising embers.
  glow(x + 43, y + 14, 52, '#ffd48882');
  oval(x + 44, y + 16, 16, 9, '#54463b');
  for (let i = 0; i < 7; i++) {
    oval(x + 44 + 13 * Math.cos((i / 7) * TAU), y + 16 + 6 * Math.sin((i / 7) * TAU), 3.2, 2.4, '#c6b9a0');
  }
  const flicker = Math.sin(state.time * 16) * 4;
  polygon([[x + 34, y + 15], [x + 40, y + 1], [x + 42, y + 6], [x + 46, y - 11 + flicker],
    [x + 54, y + 10], [x + 50, y + 17]], '#ee8b50');
  polygon([[x + 40, y + 15], [x + 46, y + 3], [x + 49, y + 13], [x + 47, y + 17]], '#ffe197');
  for (let i = 0; i < 8; i++) {
    const v = (state.time * 15 + i * 9) % 55;
    oval(x + 44 + Math.sin(i * 8 + v * 0.11) * v * 0.27, y + 9 - v, 1.8 - v * 0.022, 1.2, '#ffd58aca');
  }
}

// The lighthouse. `beam` draws the rotating light cone over the night scene.
function lighthouse(beam = false) {
  const { x, y } = tower;
  if (beam) {
    const angle = state.time * 0.72;
    const beamLight = ctx.createRadialGradient(x, y - 99, 0, x, y - 99, 690);
    beamLight.addColorStop(0, '#ffe5a7af');
    beamLight.addColorStop(0.52, '#ffe4a040');
    beamLight.addColorStop(1, '#ffe4a000');
    ctx.beginPath();
    ctx.moveTo(x, y - 99);
    ctx.arc(x, y - 99, 690, angle - 0.15, angle + 0.15);
    ctx.closePath();
    ctx.fillStyle = beamLight;
    ctx.fill();
    glow(x, y - 99, 97, '#ffcf7580');
    return;
  }
  oval(x + 12, y + 12, 52, 17, '#2639338a');
  oval(x, y + 3, 37, 18, '#8b8970');
  polygon([[x - 26, y + 3], [x + 23, y + 3], [x + 16, y - 87], [x - 15, y - 87]], '#e3d5a9');
  polygon([[x + 8, y + 2], [x + 23, y + 3], [x + 16, y - 87], [x + 3, y - 87]], '#ab9e84');
  polygon([[x - 21, y - 40], [x + 20, y - 41], [x + 18, y - 61], [x - 19, y - 61]], '#a85f50');
  polygon([[x + 4, y - 41], [x + 20, y - 41], [x + 18, y - 61], [x + 3, y - 61]], '#7e4e46');
  polygon([[x - 8, y + 2], [x + 7, y + 2], [x + 7, y - 15], [x, y - 21], [x - 8, y - 15]], '#3a4a47');
  line([[x - 4, y - 67], [x - 4, y - 73]], '#495c59', 5);
  ctx.fillStyle = state.lit ? '#ffdc8f' : '#7b9893';
  ctx.fillRect(x - 15, y - 106, 31, 19);
  for (const cross of [-14, -5, 5, 15]) line([[x + cross, y - 107], [x + cross, y - 86]], '#333f42', 2);
  line([[x - 23, y - 86], [x + 22, y - 86]], '#293f44', 4);
  polygon([[x - 21, y - 106], [x, y - 124], [x + 21, y - 106]], '#9f5a4c');
  line([[x - 21, y - 106], [x, y - 124], [x + 21, y - 106]], '#d89674', 2);
  line([[x, y - 124], [x, y - 134]], '#ebc693', 2);
}

// One pickup on the ground: driftwood bundle, berry bush, or beacon part.
// A small floating diamond marks it so it reads at a glance.
function supplies(item) {
  const { x, y, type } = item;
  const color = { wood: '#f2c481', food: '#f4a790', parts: '#b4faf0' }[type];
  oval(x, y + 4, 14, 6, '#142d2bc2');
  if (type === 'wood') {
    for (let i = 0; i < 3; i++) {
      const a = x - 9 + 4 * i;
      line([[a, y + 3], [a + 9, y - 6]], '#73503b', 5);
      line([[a, y + 2], [a + 9, y - 7]], '#d09d64', 2);
    }
  } else if (type === 'food') {
    oval(x, y, 10, 6, '#335540');
    for (const [a, b] of [[-5, 0], [0, -5], [6, 0], [0, 2]]) oval(x + a, y + b, 3.1, 2.8, color);
  } else {
    glow(x, y - 3, 24, '#78ecd675');
    polygon([[x - 10, y + 4], [x + 9, y + 4], [x + 8, y - 8], [x - 10, y - 8]], '#527a75');
    line([[x - 10, y - 9], [x + 8, y - 9], [x + 9, y + 3]], color, 2);
    line([[x - 2, y - 6], [x - 2, y + 1]], '#eff7d9', 2);
  }
  const bob = Math.sin(state.time * 2.5 + x) * 2;
  polygon([[x, y - 26 + bob], [x + 4, y - 22 + bob], [x, y - 18 + bob], [x - 4, y - 22 + bob]], color);
}

function survivor() {
  const { x, y, heading } = state.player;
  const bob = (state.goal || keys.size) ? Math.sin(state.time * 22) * 2 : 0;
  const wet = surface(x, y) === 'water';
  if (wet) {
    ctx.beginPath();
    ctx.ellipse(x, y + 2, 16 + Math.sin(state.time * 12) * 2, 6, 0, 0, TAU);
    ctx.strokeStyle = '#bce6dee0';
    ctx.stroke();
  }
  oval(x + 3, y + 4, 13, 6, '#122c2cb5');
  glow(x + heading * 10, y - 7, 28, '#ffd38479');
  line([[x - 4, y - 3], [x - 6, y + 3 + bob]], '#233238', 4);
  line([[x + 4, y - 3], [x + 5, y + 3 - bob]], '#233238', 4);
  polygon([[x - 8, y - 3], [x + 8, y - 3], [x + 6, y - 15 + bob], [x - 6, y - 15 + bob]],
    state.hit > 0.28 ? '#eb8b76' : '#d99a4f');
  oval(x, y - 17 + bob, 7, 7, '#e5b769');
  oval(x + heading * 3, y - 16 + bob, 4, 4, '#6d5143');
  line([[x - heading * 6, y - 13], [x - heading * 6, y - 6]], '#4d5949', 4);
  line([[x + heading * 10, y - 12], [x + heading * 13, y - 7]], '#d99a4f', 3);
  oval(x + heading * 13, y - 5, 3, 3, '#ffe9ab');
  polygon([[x - 5, y - 34], [x + 5, y - 34], [x, y - 28]], '#f9df9d');
}

// Night creature: a low purple hulk with glowing eyes, scuttling on legs.
function beast(creature) {
  const { x, y, phase } = creature;
  const bob = Math.sin(state.time * 7 + phase) * 2;
  oval(x, y + 4, 25, 9, '#111c31aa');
  for (let i = 0; i < 4; i++) {
    const gap = i * 8 - 12;
    line([[x + gap, y - 6 + bob], [x + gap - 5, y + 4],
      [x + gap - 10, y + 6 + Math.sin(state.time * 9 + i) * 2]], '#2b263d', 4);
  }
  polygon([[x - 24, y - 3], [x - 12, y - 16 + bob], [x + 7, y - 17 + bob],
    [x + 22, y - 6], [x + 19, y + 4], [x - 13, y + 4]], '#3a2b43');
  line([[x - 16, y - 12 + bob], [x - 8, y - 17 + bob], [x + 5, y - 18 + bob]], '#ac7b90', 2);
  glow(x + 13, y - 5, 17, '#ff637579');
  oval(x + 7, y - 6, 2.4, 2.3, '#ffd18d');
  oval(x + 15, y - 6, 2.4, 2.3, '#ffa891');
}

function label(x, y, title, detail) {
  ctx.textAlign = 'center';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#122f34b5';
  ctx.font = 'bold 16px Georgia, serif';
  ctx.strokeText(title, x, y);
  ctx.fillStyle = '#f3e7c1';
  ctx.fillText(title, x, y);
  ctx.font = '11px system-ui, sans-serif';
  ctx.letterSpacing = '1.5px';
  ctx.strokeText(detail, x, y + 16);
  ctx.fillStyle = '#dbded0';
  ctx.fillText(detail, x, y + 16);
  ctx.letterSpacing = '0px';
}

// The rescue boat sails in from the east as `state.rescue` counts up.
function boat() {
  const progress = clamp(state.rescue / RESCUE_WINDOW, 0, 1);
  const x = 1370 - progress * 440;
  const y = 585 + progress * 70;
  const wake = ctx.createLinearGradient(x, y, x + 105, y + 3);
  wake.addColorStop(0, '#a8ece2a0');
  wake.addColorStop(1, '#a8ece200');
  line([[x, y], [x + 35, y + 9], [x + 110, y + 18]], wake, 3);
  line([[x, y], [x + 35, y - 8], [x + 110, y - 14]], wake, 3);
  polygon([[x - 30, y], [x - 14, y - 11], [x + 24, y - 10], [x + 30, y + 1],
    [x + 20, y + 10], [x - 11, y + 9]], '#b27355');
  polygon([[x - 25, y], [x - 10, y - 7], [x + 23, y - 7], [x + 25, y + 4], [x - 11, y + 6]], '#c8bf9e');
  polygon([[x - 9, y - 3], [x + 13, y - 3], [x + 13, y - 16], [x - 4, y - 16]], '#d8d9b6');
  line([[x + 4, y - 14], [x + 4, y - 26]], '#b7c4ae', 2);
  glow(x - 8, y - 6, 35, '#ffd58393');
}

// One full frame, back to front: sea, structures, trees, tower, night, beam,
// boat, shelter, pickups, creatures, player, labels, vignette, compass.
function render() {
  const night = darkness();
  sea(state.time);
  rockCauseway();
  plankBridge();
  wreck();
  for (const [x, y, size] of trees) pine(x, y, size);
  lighthouse();
  if (night > 0) {
    ctx.fillStyle = 'rgba(12,18,50,' + night * 0.54 + ')';
    ctx.fillRect(0, 0, W, H);
    const fog = ctx.createLinearGradient(0, 500, 0, 800);
    fog.addColorStop(0, 'transparent');
    fog.addColorStop(1, 'rgba(117,130,170,' + night * 0.21 + ')');
    ctx.fillStyle = fog;
    ctx.fillRect(0, 490, W, 300);
  }
  if (state.lit) {
    lighthouse(true);
    oval(tower.x, tower.y - 96, 12, 7, '#ffdfa0');
    if (state.rescue > 0) boat();
  }
  shelter();
  for (const item of state.collected) if (!item.taken) supplies(item);
  if (night > 0.25) state.creatures.forEach(beast);
  if (state.goal) {
    ctx.beginPath();
    ctx.arc(state.goal.x, state.goal.y, 8 + Math.sin(state.time * 5) * 2, 0, TAU);
    ctx.strokeStyle = '#f1dc9cb0';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  survivor();
  label(325, 605, 'The Wreck', 'BEACON PART');
  label(791, 197, 'Cape Vesper', 'LIGHTHOUSE');
  label(1084, 597, 'East Lookout', 'BEACON PART');
  const shade = ctx.createRadialGradient(W * 0.5, H * 0.52, H * 0.34, W * 0.5, H * 0.52, W * 0.57);
  shade.addColorStop(0, 'transparent');
  shade.addColorStop(1, '#071620a8');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, W, H);
  // Compass rose, bottom right.
  ctx.save();
  ctx.translate(W - 95, H - 76);
  oval(0, 0, 33, 33, '#173540ad');
  ctx.beginPath();
  ctx.arc(0, 0, 31, 0, TAU);
  ctx.strokeStyle = '#9fb2a878';
  ctx.stroke();
  polygon([[0, -23], [6, 8], [0, 4], [-6, 8]], '#f0c37d');
  ctx.textAlign = 'center';
  ctx.fillStyle = '#f3e4bc';
  ctx.font = 'bold 11px Georgia, serif';
  ctx.fillText('N', 0, 24);
  ctx.restore();
}
