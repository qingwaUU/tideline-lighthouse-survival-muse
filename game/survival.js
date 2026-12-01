'use strict';

// Tideline — core simulation: world layout, survival rules, input, update.
// Rendering lives in island-art.js and the HUD in game.js; the three scripts
// share the globals declared here (canvas, ctx, ui, state, tide, ...).

const canvas = document.querySelector('#map');
const ctx = canvas.getContext('2d');
const ui = Object.fromEntries(
  [...document.querySelectorAll('[id]')].map((el) => [el.id, el]),
);
const W = canvas.width;
const H = canvas.height;
const TAU = Math.PI * 2;

// A full day (daylight + night) lasts 224 time units; the tide turns over 176.
// The rescue boat can only be called after nightfall (time >= 91) and takes
// 18 seconds to reach the island once the beacon is lit.
const RESCUE_WINDOW = 18;
const FIRST_RESCUE_TIME = 91;

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const keys = new Set();

// Build sites and the lighthouse. The wreck island is reached across the
// western shoal (bridge site); the east lookout is joined by a rock causeway.
const crossing = { x: 510, y: 482, type: 'bridge' };
const camp = { x: 686, y: 516, type: 'camp' };
const tower = { x: 793, y: 337, type: 'tower' };

// Main island, wreck islet, east lookout. `seed` drives each coast's wobble.
const islands = [
  { x: 736, y: 442, rx: 252, ry: 207, seed: 1 },
  { x: 325, y: 483, rx: 104, ry: 90, seed: 3 },
  { x: 1080, y: 451, rx: 141, ry: 116, seed: 7 },
];

// Gatherables: [x, y, kind, units]. Wood comes in 3s, berries in 2s, parts in 1s.
const resources = [
  [597, 448, 'wood', 3], [644, 568, 'food', 2], [758, 556, 'wood', 3],
  [876, 385, 'food', 2], [844, 497, 'parts', 1], [324, 480, 'parts', 1],
  [282, 517, 'wood', 3], [1066, 417, 'parts', 1], [1123, 480, 'food', 2],
  [713, 382, 'wood', 3], [860, 575, 'food', 2],
];

const actions = {
  wood: 'Gather driftwood',
  food: 'Pick cloudberries',
  parts: 'Salvage beacon part',
  bridge: 'Build plank bridge · 3 wood',
  camp: 'Build shelter & fire · 3 wood',
  tower: 'Repair and light the beacon · 3 parts',
};

let state;
let audio;
let soundOn = false;

function reset() {
  keys.clear();
  // Fresh run: the survivor starts on the main island at low tide (time 0),
  // with full health and hunger and an empty pack.
  state = {
    player: { x: 651, y: 466, heading: 1 },
    time: 0, hp: 100, hunger: 100,
    wood: 0, food: 0, parts: 0,
    bridge: false, camp: false, lit: false,
    collected: resources.map(([x, y, type, units]) => ({ x, y, type, units, taken: false })),
    creatures: [
      { x: 925, y: 549, phase: 3 },
      { x: 356, y: 494, phase: 0 },
      { x: 1094, y: 482, phase: 2 },
    ],
    goal: null, status: 'playing', rescue: 0,
    message: '', messageUntil: 0, hit: 0, campWarmth: 0,
  };
  ui.overlay.hidden = true;
}
reset();

// Deterministic PRNG (LCG) used for coast shapes and terrain texture.
function random(seed) {
  let n = seed;
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}

// Wobbly coastline: a sum of low-frequency sines, so each island keeps a
// hand-drawn, non-elliptical edge that is stable across frames.
function coastRadius(angle, seed) {
  return 1
    + 0.057 * Math.sin(angle * 3 + seed)
    + 0.045 * Math.cos(angle * 5 + seed * 2)
    + 0.025 * Math.sin(angle * 11 + seed);
}

function onIsland(x, y, island, scale = 1) {
  const dx = (x - island.x) / island.rx;
  const dy = (y - island.y) / island.ry;
  return Math.hypot(dx, dy) <= coastRadius(Math.atan2(dy, dx), island.seed) * scale;
}

function coastPath(island, scale, offsetX = 0, offsetY = 0) {
  const path = new Path2D();
  for (let i = 0; i < 130; i++) {
    const angle = (i / 130) * TAU;
    const r = coastRadius(angle, island.seed) * scale;
    const x = island.x + Math.cos(angle) * island.rx * r + offsetX;
    const y = island.y + Math.sin(angle) * island.ry * r + offsetY;
    if (i === 0) path.moveTo(x, y);
    else path.lineTo(x, y);
  }
  path.closePath();
  return path;
}

// 0 at low tide, 1 at high tide, smooth cosine over 176 time units.
function tide() {
  return 0.5 - Math.cos((state.time / 176) * TAU) * 0.5;
}

// 0 in daylight, 1 in deep night. The day phase runs 0..62, night 62..198.
function darkness() {
  const phase = state.time % 224;
  return clamp(Math.min((phase - 62) / 32, (198 - phase) / 30), 0, 1);
}

// What the player stands on: built crossings, the causeway, dry island,
// the sandy shoal (only at low tide), or open water.
function surface(x, y) {
  const onBridge = x > 398 && x < 538 && Math.abs(y - 482) < 17 && state.bridge;
  const onCauseway = x > 935 && x < 1017 && Math.abs(y - 444) < 18;
  const onDryLand = islands.some((island) => onIsland(x, y, island, 0.93));
  if (onBridge || onCauseway || onDryLand) return 'land';
  const shoal = x > 385 && x < 551 && Math.abs(y - 482) < 34;
  const onSand = islands.some((island) => onIsland(x, y, island));
  if (tide() < 0.58 && (shoal || onSand)) return 'sand';
  return 'water';
}

// Nearest interactable within reach: a resource, the bridge site, the camp
// site, or the lighthouse. Build sites get a slightly larger reach.
function nearest() {
  const spots = state.collected.filter((item) => !item.taken);
  if (!state.bridge) spots.push(crossing);
  if (!state.camp) spots.push(camp);
  if (!state.lit) spots.push(tower);
  return spots.reduce((best, spot) => {
    const reach = spot === crossing ? 62 : 44;
    const gap = distance(state.player, spot);
    return gap <= reach && (!best || gap < distance(state.player, best)) ? spot : best;
  }, null);
}

function message(text) {
  state.message = text;
  state.messageUntil = state.time + 3.2;
}

// Tiny synth: a few soft oscillator notes. Silent unless sound is on.
function tone(notes, type = 'sine') {
  if (!soundOn) return;
  const now = audio.currentTime;
  notes.forEach((frequency, i) => {
    const note = audio.createOscillator();
    const volume = audio.createGain();
    const start = now + i * 0.085;
    note.type = type;
    note.frequency.value = frequency;
    volume.gain.setValueAtTime(0.001, start);
    volume.gain.exponentialRampToValueAtTime(0.07, start + 0.025);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 0.25);
    note.connect(volume).connect(audio.destination);
    note.start(start);
    note.stop(start + 0.26);
  });
}

function interact(spot = nearest()) {
  if (!spot || state.status !== 'playing') return;
  if (spot.units) {
    if (spot.taken) return;
    spot.taken = true;
    state[spot.type] += spot.units;
    const names = { wood: 'wood', food: 'cloudberries', parts: 'beacon part' };
    message('+' + spot.units + ' ' + names[spot.type]);
  } else if (spot === tower) {
    if (state.parts < 3) return message('Find all three beacon parts first.');
    state.lit = true;
    message('Signal sent. Stay alive until the rescue boat arrives.');
    tone([329, 440, 554, 660]);
    return;
  } else {
    if (state.wood < 3) return message('You need 3 wood.');
    state[spot.type] = true;
    state.wood -= 3;
    message(spot === crossing
      ? 'Bridge built. The wreck is reachable at any tide.'
      : 'Shelter built. Stay near the fire to recover.');
  }
  tone([330, 440]);
}

function eat() {
  if (!state.food) return message('No food in your pack.');
  if (state.hunger >= 99) return message('Save the berries for later.');
  state.food -= 1;
  state.hunger = Math.min(100, state.hunger + 34);
  tone([392, 490], 'triangle');
  message('Cloudberries restored hunger.');
}

function finish(won) {
  state.status = won ? 'won' : 'lost';
  state.goal = null;
  ui.endTag.textContent = won ? 'CAPE VESPER · RESCUED' : 'CAPE VESPER · SIGNAL LOST';
  ui.endTitle.textContent = won ? 'They saw your light.' : 'The sea took you.';
  ui.endText.textContent = won
    ? 'The rescue boat found the beacon. You are going home.'
    : 'Keep to the high ground at high tide. Gather wood for a shelter and carry berries for the night.';
  ui.overlay.hidden = false;
  tone(won ? [261, 329, 392, 523] : [196, 146, 98], 'triangle');
}

const directions = {
  KeyA: [-1, 0], ArrowLeft: [-1, 0],
  KeyD: [1, 0], ArrowRight: [1, 0],
  KeyW: [0, -1], ArrowUp: [0, -1],
  KeyS: [0, 1], ArrowDown: [0, 1],
};

window.addEventListener('keydown', (event) => {
  if (event.metaKey || event.ctrlKey || event.altKey) return;
  if (directions[event.code]) {
    event.preventDefault();
    keys.add(event.code);
    state.goal = null;
  }
  if (event.repeat) return;
  if (event.code === 'KeyR' && state.status !== 'playing') reset();
  if (state.status !== 'playing') return;
  if (event.code === 'KeyE') interact();
  if (event.code === 'KeyF') eat();
});
window.addEventListener('keyup', (event) => keys.delete(event.code));
window.addEventListener('blur', () => keys.clear());

ui.restart.addEventListener('click', reset);
ui.sound.addEventListener('click', () => {
  soundOn = !soundOn;
  ui.sound.textContent = 'SOUND ' + (soundOn ? 'ON' : 'OFF');
  ui.sound.setAttribute('aria-pressed', String(soundOn));
  if (soundOn) {
    audio ||= new AudioContext();
    audio.resume().then(() => tone([330, 440])).catch(() => {});
  }
});

// Click to walk: clicking a resource or build site walks over and uses it.
canvas.addEventListener('click', (event) => {
  if (state.status !== 'playing') return;
  const bounds = canvas.getBoundingClientRect();
  const click = {
    x: ((event.clientX - bounds.left) / bounds.width) * W,
    y: ((event.clientY - bounds.top) / bounds.height) * H,
  };
  const targets = [
    ...state.collected.filter((item) => !item.taken),
    ...(!state.bridge ? [crossing] : []),
    ...(!state.camp ? [camp] : []),
    ...(!state.lit ? [tower] : []),
  ];
  const spot = targets.find((item) => distance(item, click) < 23);
  state.goal = { ...(spot || click), spot };
});

// One simulation step: clock, movement, hunger, water, fire, creatures, rescue.
function update(dt) {
  if (state.status !== 'playing') return;
  state.time += dt;
  const player = state.player;

  let dx = 0;
  let dy = 0;
  for (const key of keys) {
    dx += directions[key][0];
    dy += directions[key][1];
  }
  if (state.goal) {
    dx = state.goal.x - player.x;
    dy = state.goal.y - player.y;
    if (Math.hypot(dx, dy) < (state.goal.spot ? 24 : 5)) {
      if (state.goal.spot) interact(state.goal.spot);
      state.goal = null;
      dx = 0;
      dy = 0;
    }
  }
  const length = Math.hypot(dx, dy);
  const ground = surface(player.x, player.y);
  if (length > 0) {
    const speed = ground === 'water' ? 78 : 145;
    const step = state.goal ? Math.min(length, dt * speed) : dt * speed;
    player.x = clamp(player.x + (dx / length) * step, 18, W - 18);
    player.y = clamp(player.y + (dy / length) * step, 31, H - 20);
    if (dx) player.heading = Math.sign(dx);
  }

  state.hunger = Math.max(0, state.hunger - dt * 0.69);
  if (!state.hunger) state.hp -= dt * 3.5;
  if (ground === 'water') state.hp -= dt * (tide() > 0.58 ? 12 : 8);

  const warm = state.camp && distance(player, camp) < 90;
  state.campWarmth = clamp(state.campWarmth + dt * (warm ? 1 : -2), 0, 1);
  if (warm && state.hunger > 15) state.hp = Math.min(100, state.hp + dt * 4);

  const night = darkness();
  state.hit = Math.max(0, state.hit - dt);
  state.creatures.forEach((creature, i) => {
    if (night < 0.25 || state.time % 224 < 76 + i * 4) return;
    const d = distance(player, creature);
    if (warm && d < 125) {
      // The fire drives them back.
      creature.x -= ((player.x - creature.x) / Math.max(1, d)) * dt * 48;
      creature.y -= ((player.y - creature.y) / Math.max(1, d)) * dt * 48;
    } else if (d > 12 && d < 470) {
      const speed = (i === 0 ? 67 : 55) * (0.6 + night * 0.4);
      creature.x += ((player.x - creature.x) / d) * dt * speed;
      creature.y += ((player.y - creature.y) / d) * dt * speed;
    }
    if (d < 27 && !warm) {
      state.hp -= dt * 18;
      if (state.hit === 0) {
        state.hit = 0.45;
        tone([86], 'triangle');
      }
    }
  });

  if (state.hp <= 0) {
    state.hp = 0;
    finish(false);
  } else if (state.lit && state.time >= FIRST_RESCUE_TIME) {
    state.rescue += dt;
    if (state.rescue >= RESCUE_WINDOW) finish(true);
  }
}
