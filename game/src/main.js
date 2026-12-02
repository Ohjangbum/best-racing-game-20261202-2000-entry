// Ember Circuit — the entry point. A fixed-step loop drives the world,
// the renderer draws it, and the flat race state is published on the
// window for tests and screenshots. Query parameters: ?seed=N for the
// race seed, ?autopilot=1 to hand the player's car to the AI driver,
// ?shot=start|play|end to stage a screenshot scene.

import { CANVAS_W, CANVAS_H, STEP_DT } from './config.js';
import { createWorld } from './world.js';
import { drawWorld, titleCardAt } from './render.js';
import { createInput } from './input.js';
import { applyShot } from './shots.js';

const params = new URLSearchParams(location.search);
// A seed that is not a number falls back to the default, so a bad
// query string can never poison the race.
const seedRaw = Number(params.get('seed'));
const seed = Number.isFinite(seedRaw) ? seedRaw : 20261203;
const autopilot = params.get('autopilot') === '1';
const shot = params.get('shot');

const canvas = document.getElementById('game');
canvas.width = CANVAS_W;
canvas.height = CANVAS_H;
const ctx = canvas.getContext('2d');

const world = createWorld(seed, 0);
const input = createInput(canvas);

// Best lap and total time persist between visits, when storage allows.
try {
  const lap = localStorage.getItem('ember-circuit-best-lap');
  if (lap !== null) {
    world.bestStored = {
      lap: Number(lap),
      total: Number(localStorage.getItem('ember-circuit-best-total') || 0),
    };
  }
} catch (e) {
  // Storage is unavailable: best times simply are not kept.
}
world.onFinish = (result) => {
  try {
    if (result.bestLap === null) return;
    const prev = Number(localStorage.getItem('ember-circuit-best-lap') || Infinity);
    if (result.bestLap < prev) {
      localStorage.setItem('ember-circuit-best-lap', String(result.bestLap));
      localStorage.setItem('ember-circuit-best-total', String(result.totalTime));
    }
  } catch (e) {
    // Storage is unavailable: nothing to save.
  }
};

if (shot === 'start' || shot === 'play' || shot === 'end') {
  applyShot(world, shot);
}

// Screen changes from keys and clicks, once per press.
function handleScreens() {
  if (input.consumePause()) {
    if (world.phase === 'racing' || world.phase === 'countdown') {
      world.paused = !world.paused;
    }
  }
  if (world.screen === 'title') {
    if (input.consumeLeft()) world.selectedCar = (world.selectedCar + 2) % 3;
    if (input.consumeRight()) world.selectedCar = (world.selectedCar + 1) % 3;
  }
  const click = input.consumeClick();
  if (click && world.screen === 'title') {
    const card = titleCardAt(click.x, click.y);
    if (card >= 0) {
      world.selectedCar = card;
      world.startRace();
      return;
    }
  }
  if (!input.consumeConfirm()) return;
  if (world.screen === 'title') {
    world.startRace();
  } else if (world.screen === 'results') {
    world.toTitle();
  }
}

let last = performance.now();
let acc = 0;
let paints = 0;

function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 0.1) dt = 0.1;
  if (dt < 0) dt = 0;

  handleScreens();

  acc += dt;
  let steps = 0;
  while (acc >= STEP_DT && steps < 12) {
    const auto = autopilot || shot === 'play' || shot === 'end';
    world.update(STEP_DT, input.axes(), auto);
    acc -= STEP_DT;
    steps++;
  }
  if (steps >= 12) acc = 0; // a long frame drops time rather than spiralling

  drawWorld(ctx, world);

  // The flat race state, for tests, screenshots and debugging.
  window.__ember = world.getState();
  if (shot) {
    paints++;
    if (paints >= 2) window.__emberShotReady = true;
  }
}

requestAnimationFrame(frame);
