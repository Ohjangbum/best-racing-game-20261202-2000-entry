// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), and the
// renderer paints what is there. The game moves between four screens: title,
// play, paused and results.
//
// ?seed=N fixes the random pattern. ?shot=start|play|end (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot. ?autopilot=1 lets the AI drive the
// player's car (for headless verification) and exposes window.__race.
import { BEST_LAP_KEY, BEST_TOTAL_KEY, PLAYER_CARS, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld } from './world.js';
import { driveAutopilot } from './ai.js';
import { ACTION_CONFIRM, ACTION_LEFT, ACTION_PAUSE, ACTION_RIGHT, createInput } from './input.js';
import { createRenderer, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_RESULTS, SCREEN_TITLE } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const autopilot = params.get('autopilot') === '1';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed), 0);
const renderer = createRenderer(canvas);

function readBest(key) {
  try {
    return Number.parseFloat(window.localStorage.getItem(key) ?? '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(key, value) {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world, scene.screen, 0, readBest(BEST_LAP_KEY));
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let carIndex = 0;
  let bestLap = readBest(BEST_LAP_KEY);
  let bestTotal = readBest(BEST_TOTAL_KEY);
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startRace() {
    // Rebuild the world with the chosen car and start the countdown.
    const fresh = createWorld(createRandom(seed), carIndex);
    world.state = fresh.state;
    world.reset = fresh.reset;
    world.step = fresh.step;
    world.positions = fresh.positions;
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce(`Racing as ${PLAYER_CARS[carIndex].name}. 5 laps.`);
  }

  function showResults() {
    screen = SCREEN_RESULTS;
    const r = world.state.results;
    if (r && r.bestLap > 0 && (bestLap === 0 || r.bestLap < bestLap)) {
      bestLap = r.bestLap;
      saveBest(BEST_LAP_KEY, bestLap);
    }
    if (r && r.totalTime > 0 && (bestTotal === 0 || r.totalTime < bestTotal)) {
      bestTotal = r.totalTime;
      saveBest(BEST_TOTAL_KEY, bestTotal);
    }
    announce(`Race complete. You finished ${r ? r.playerPlace : '?'} of 4.`);
  }

  function handleActions() {
    const actions = input.takeActions();
    if (screen === SCREEN_TITLE) {
      if (actions & ACTION_LEFT) carIndex = (carIndex + PLAYER_CARS.length - 1) % PLAYER_CARS.length;
      if (actions & ACTION_RIGHT) carIndex = (carIndex + 1) % PLAYER_CARS.length;
      if (actions & ACTION_CONFIRM) startRace();
    } else if (screen === SCREEN_PLAY) {
      if (actions & ACTION_PAUSE) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      }
    } else if (screen === SCREEN_PAUSED) {
      if (actions & (ACTION_PAUSE | ACTION_CONFIRM)) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    } else if (screen === SCREEN_RESULTS) {
      if (actions & ACTION_CONFIRM) {
        screen = SCREEN_TITLE;
        announce('Ember Circuit. Choose a car and press Space to start.');
      }
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // Attract mode: the rivals circulate behind the title screen.
      world.step(STEP, driveAutopilot(world.state.player));
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    const drive = autopilot ? driveAutopilot(world.state.player) : input.drive();
    world.step(STEP, drive);
    if (world.state.phase === 'finished' && screen === SCREEN_PLAY) showResults();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    // Guard: a clock jump (debugger, sleep) must not dump a huge
    // accumulator into the loop; MAX_FRAME caps the catch-up above.
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world, screen, carIndex, bestLap);
    // What the headless verification reads.
    const order = world.positions();
    window.__race = {
      screen,
      phase: world.state.phase,
      lap: world.state.player.lap,
      speed: world.state.player.speed,
      place: order.indexOf(world.state.player) + 1,
      time: world.state.time,
      finished: world.state.phase === 'finished',
      playerX: world.state.player.x,
      playerY: world.state.player.y,
      playerAngle: world.state.player.angle,
    };
  }

  // Leaving the tab pauses a running game rather than letting the race run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Ember Circuit. Choose a car and press Space to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
