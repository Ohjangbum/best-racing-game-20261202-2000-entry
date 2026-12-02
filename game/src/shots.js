// The screenshot scenes behind ?shot=start|play|end. Each one plays the real
// rules forward from a fresh world, steered by the autopilot, so the frame is
// what a short race really looks like and the same seed always gives the
// same frame.
import { STEP } from './config.js';
import { driveAutopilot } from './ai.js';
import { SCREEN_PLAY, SCREEN_RESULTS } from './render.js';

const PLAY_SECONDS = 40;
const END_LIMIT_SECONDS = 600;

/** Step the world with the autopilot driving the player's car. */
function runFor(world, seconds) {
  const steps = Math.round(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    world.step(STEP, driveAutopilot(world.state.player));
  }
}

/**
 * Set `world` to the named scene (start, play or end; any other name is
 * start) and return the screen to draw over it.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    // Start: cars on the grid, one countdown light lit, LAP 1/5, 0 km/h.
    world.state.countdown = 1.6;
    return { screen: SCREEN_PLAY };
  }
  if (name === 'play') {
    // Race until lap 2 at speed, then a few more seconds for a corner with
    // drift smoke if one comes along.
    const maxSteps = Math.round(PLAY_SECONDS / STEP);
    let stepped = 0;
    while (stepped < maxSteps) {
      world.step(STEP, driveAutopilot(world.state.player));
      stepped += 1;
      const p = world.state.player;
      if (p.lap >= 2 && Math.abs(p.speed) > 350) break;
    }
    let extra = 0;
    while (extra < Math.round(6 / STEP)) {
      world.step(STEP, driveAutopilot(world.state.player));
      extra += 1;
      if (world.state.player.drifting) break;
    }
    return { screen: SCREEN_PLAY };
  }
  // End: race to the finish and show the results panel.
  const maxSteps = Math.round(END_LIMIT_SECONDS / STEP);
  let stepped = 0;
  while (stepped < maxSteps && world.state.phase !== 'finished') {
    world.step(STEP, driveAutopilot(world.state.player));
    stepped += 1;
  }
  if (world.state.phase !== 'finished') {
    console.warn('stageShot(end): autopilot did not finish within the limit');
  }
  return { screen: SCREEN_RESULTS };
}
