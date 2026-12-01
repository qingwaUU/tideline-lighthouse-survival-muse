'use strict';

// Tideline — HUD and frame loop. Reads `state` (survival.js) every frame,
// mirrors it into the DOM, then draws the canvas (island-art.js).

function pad2(n) {
  return String(n).padStart(2, '0');
}

// The in-game clock: day 1 starts at 15:00; 224 time units make a full day.
// Night falls once the phase passes 62, and the day counter rolls at 140.
function clockText() {
  const minutes = (15 * 60 + Math.floor((state.time * 1440) / 224)) % 1440;
  const day = 1 + Math.floor((state.time + 140) / 224);
  return 'DAY ' + pad2(day) + ' / ' + pad2(Math.floor(minutes / 60)) + ':' + pad2(minutes % 60);
}

function updateHud() {
  const t = tide();
  const percent = Math.round(t * 100);
  const high = t >= 0.58;
  const rising = state.time % 176 < 88;
  ui.clock.textContent = clockText();
  ui.tideName.textContent = high ? 'High tide'
    : percent < 15 ? 'Low tide'
    : rising ? 'Rising tide' : 'Falling tide';
  ui.tideHint.textContent = high ? 'Shoals flooded. Use the bridge.' : 'The western shoal is open.';
  ui.tideValue.textContent = percent + '%';
  ui.tideBar.style.width = percent + '%';
  ui.health.style.width = state.hp + '%';
  ui.hunger.style.width = state.hunger + '%';
  ui.healthText.textContent = Math.ceil(state.hp);
  ui.hungerText.textContent = Math.ceil(state.hunger);
  for (const type of ['wood', 'food', 'parts']) ui[type].textContent = state[type];

  const rows = [
    [state.bridge, 'Build a bridge to the wreck'],
    [state.camp, 'Build a shelter'],
    [state.parts === 3, 'Find beacon parts · ' + state.parts + '/3'],
    [state.lit, !state.lit ? 'Repair the lighthouse'
      : state.time < FIRST_RESCUE_TIME ? 'Boat approaches after dark'
      : 'Rescue boat · ' + Math.max(0, Math.ceil(RESCUE_WINDOW - state.rescue)) + 's'],
  ];
  const summary = JSON.stringify(rows);
  if (ui.tasks.dataset.summary !== summary) {
    ui.tasks.dataset.summary = summary;
    ui.tasks.replaceChildren(...rows.map(([done, text]) => {
      const row = document.createElement('div');
      row.className = done ? 'task done' : 'task';
      row.textContent = text;
      return row;
    }));
  }

  // One-line hint: what E would do, shelter status, or drowning warning.
  const spot = nearest();
  ui.interaction.textContent = state.status !== 'playing' ? ''
    : spot ? 'E  ·  ' + actions[spot.type]
    : state.campWarmth > 0.4 ? 'Sheltered · Recovering by the fire'
    : surface(state.player.x, state.player.y) === 'water' ? 'In the water · Get back to land' : '';
  ui.toast.textContent = state.time < state.messageUntil ? state.message : '';
  ui.mission.textContent = state.lit ? 'Hold for rescue.' : 'Light the beacon.';
}

let previous = performance.now();
function frame(now) {
  update(clamp((now - previous) / 1000, 0, 0.05));
  previous = now;
  render();
  updateHud();
  requestAnimationFrame(frame);
}

// Start the loop once the page is ready; no font loading to wait on.
previous = performance.now();
requestAnimationFrame(frame);
