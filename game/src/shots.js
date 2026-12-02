// Staged scenes for screenshots: the same race every time, driven by
// a fixed seed and the autopilot, so the three shots are reproducible.
// start: the grid at the finish line under the first starting light.
// play: mid-race, lap 2, in a corner at speed. end: the results panel
// after a full race.

import { STEP_DT } from './config.js';

// Step the world forward without any human input.
function runSim(world, seconds) {
  const steps = Math.round(seconds / STEP_DT);
  for (let i = 0; i < steps; i++) {
    world.update(STEP_DT, { throttle: 0, steer: 0 }, true);
  }
}

// Step until the player's car is in a corner on lap 2, or the cap runs out.
function runSimToCorner(world, maxSeconds) {
  const steps = Math.round(maxSeconds / STEP_DT);
  const L = world.track.length;
  for (let i = 0; i < steps; i++) {
    world.update(STEP_DT, { throttle: 0, steer: 0 }, true);
    const p = world.player;
    const frac = (((p.s % L) + L) % L) / L;
    const speed = Math.hypot(p.vx, p.vy);
    const inHairpin = frac > 0.5 && frac < 0.58;
    const inSweeper = frac > 0.76 && frac < 0.88;
    if (p.lap === 2 && speed > 250 && (inHairpin || inSweeper)) return;
  }
}

// Step until the player finishes, or the cap runs out.
function runSimToFinish(world, maxSeconds) {
  const steps = Math.round(maxSeconds / STEP_DT);
  for (let i = 0; i < steps; i++) {
    if (world.player.finished) return;
    world.update(STEP_DT, { throttle: 0, steer: 0 }, true);
  }
}

export function applyShot(world, shot) {
  world.shotMode = shot;
  // The player drives COMET in every staged scene.
  world.selectedCar = 0;
  if (shot === 'start') {
    world.startRace();
    // Hold the countdown a quarter of a second in: the first light is
    // lit, the grid is still, the race has not started.
    world.countdownT = 0.7 * 3 + 0.3 - 0.25;
    world.phase = 'countdown';
  } else if (shot === 'play') {
    world.startRace();
    world.phase = 'racing';
    world.raceTime = 0;
    for (const car of world.cars) car.lapStart = 0;
    runSimToCorner(world, 30);
  } else if (shot === 'end') {
    world.startRace();
    world.phase = 'racing';
    world.raceTime = 0;
    for (const car of world.cars) car.lapStart = 0;
    runSimToFinish(world, 120);
  }
}
