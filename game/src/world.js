// The race itself, with no drawing and no browser in it: the four cars, the
// countdown, laps through checkpoint gates (no lap skipping), positions, the
// timer, particles and skid marks. step() advances one fixed step.
import { AI_DRIVERS, LAPS, PLAYER_CARS, STEP } from './config.js';
import { START_DIST, TRACK_LENGTH } from './track.js';
import { CAR_LENGTH, CAR_WIDTH, createCar, placeOnGrid, stepCar } from './car.js';
import { driveAI } from './ai.js';

export const EVENT_FINISH = 1;
export const EVENT_LAP = 2;

const COUNTDOWN_SECONDS = 3.2;
/** Gates per lap: at 1/4, 1/2, 3/4 and the finish line. */
const GATES_PER_LAP = 4;

/** How many skid-mark segments are kept (old ones fade out). */
const MAX_SKIDS = 700;
/** How many particles are kept. */
const MAX_PARTICLES = 240;

function gridSlots() {
  // Two rows of two: the player starts last, so there is someone to chase.
  // The player's slot is a touch further back so it ranks P4, not tied P3.
  return [
    { behind: 60, lateral: -28 },
    { behind: 60, lateral: 28 },
    { behind: 135, lateral: -28 },
    { behind: 150, lateral: 28 },
  ];
}

export function createWorld(random, carIndex) {
  const spec = PLAYER_CARS[carIndex % PLAYER_CARS.length];
  const cars = [];
  const player = createCar(spec, spec.color, spec.dark, spec.number, 'YOU');
  cars.push(player);
  for (let i = 0; i < AI_DRIVERS.length; i += 1) {
    const d = AI_DRIVERS[i];
    cars.push(createCar(spec, d.color, d.dark, d.number, d.name));
  }
  const state = {
    cars, player, spec,
    phase: 'countdown', // countdown | race | finished
    countdown: COUNTDOWN_SECONDS,
    time: 0,
    bestLap: 0,
    results: null,
    particles: [],
    skids: [],
    seed: 0,
  };

  function reset() {
    const slots = gridSlots();
    // Rivals take the front rows, the player the back row.
    const order = [cars[1], cars[2], cars[3], cars[0]];
    for (let i = 0; i < order.length; i += 1) {
      placeOnGrid(order[i], START_DIST, slots[i].behind, slots[i].lateral);
    }
    state.phase = 'countdown';
    state.countdown = COUNTDOWN_SECONDS;
    state.time = 0;
    state.bestLap = 0;
    state.results = null;
    state.particles.length = 0;
    state.skids.length = 0;
  }

  function addParticle(x, y, vx, vy, life, kind, size) {
    if (state.particles.length >= MAX_PARTICLES) state.particles.shift();
    state.particles.push({ x, y, vx, vy, life, maxLife: life, kind, size });
  }

  function rearWheels(car) {
    const back = -CAR_LENGTH / 2 + 4;
    const side = CAR_WIDTH / 2;
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    return [
      { x: car.x + fx * back - fy * side, y: car.y + fy * back + fx * side },
      { x: car.x + fx * back + fy * side, y: car.y + fy * back - fx * side },
    ];
  }

  function emitEffects(car, flags, dt) {
    if (flags & 1) {
      // Drifting: smoke from the rear wheels, skid marks on the asphalt.
      // Smoke only every 3rd drifting step and smaller than before: at
      // 2 particles per step per car the corners filled with a solid white
      // cloud that hid the cars and the road (the old cars drifted ~90% of
      // every corner). Skids still mark every step — they are small dots.
      car.smokeTick += 1;
      for (const w of rearWheels(car)) {
        state.skids.push({ x: w.x, y: w.y, life: 22 });
        if (state.skids.length > MAX_SKIDS) state.skids.shift();
        if (car.smokeTick % 3 === 0) {
          addParticle(w.x, w.y, (random() - 0.5) * 30, (random() - 0.5) * 30, 0.55, 'smoke', 5 + random() * 4);
        }
      }
    }
    if (flags & 2) {
      // Off-track: dust kicked up behind the car.
      const fx = Math.cos(car.angle);
      const fy = Math.sin(car.angle);
      addParticle(
        car.x - fx * 20, car.y - fy * 20,
        -fx * 40 + (random() - 0.5) * 50, -fy * 40 + (random() - 0.5) * 50,
        0.9, 'dust', 8 + random() * 8,
      );
    }
    if (flags & 4) {
      // Scraping the wall: sparks.
      const fx = Math.cos(car.angle);
      const fy = Math.sin(car.angle);
      addParticle(
        car.x + fx * 16, car.y + fy * 16,
        (random() - 0.5) * 160, (random() - 0.5) * 160,
        0.3, 'spark', 3,
      );
    }
  }

  function updateParticles(dt) {
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const p = state.particles[i];
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.size += dt * 6;
      if (p.life <= 0) state.particles.splice(i, 1);
    }
    for (let i = state.skids.length - 1; i >= 0; i -= 1) {
      state.skids[i].life -= dt;
      if (state.skids[i].life <= 0) state.skids.splice(i, 1);
    }
  }

  /** Positions, best first: finished cars by finish time, then the rest by
   *  how far along the track they are. */
  function positions() {
    const done = cars.filter((c) => c.finished).sort((a, b) => a.finishTime - b.finishTime);
    const racing = cars.filter((c) => !c.finished).sort((a, b) => b.progress - a.progress);
    return [...done, ...racing];
  }

  function checkGates(car) {
    let events = 0;
    // Guard: a car placed before the start line has negative progress,
    // so the first gate is always ahead of it and never fires early.
    const nextGate = (car.gateCount + 1) * (TRACK_LENGTH / GATES_PER_LAP);
    if (car.progress >= nextGate) {
      car.gateCount += 1;
      if (car.gateCount % GATES_PER_LAP === 0) {
        // A lap completed. Each car keeps its own lap start, so an AI
        // finishing a lap first cannot corrupt the player's lap time.
        const lapTime = state.time - car.lapStart;
        car.lapStart = state.time;
        car.lapTimes.push(lapTime);
        if (car === state.player && (state.bestLap === 0 || lapTime < state.bestLap)) {
          state.bestLap = lapTime;
        }
        car.lap += 1;
        events |= EVENT_LAP;
      }
      if (car.gateCount === GATES_PER_LAP * LAPS) {
        car.finished = true;
        car.finishTime = state.time;
        events |= EVENT_FINISH;
      }
    }
    return events;
  }

  function finishRace() {
    state.phase = 'finished';
    const order = positions();
    state.results = {
      order: order.map((c) => ({
        name: c.name, number: c.number, color: c.color,
        time: c.finished ? c.finishTime : 0, finished: c.finished,
      })),
      playerPlace: order.indexOf(state.player) + 1,
      totalTime: state.time,
      bestLap: state.bestLap,
    };
  }

  /**
   * One fixed step. `drive` is the player's { throttle, brake, steer }.
   * During the countdown the cars hold still; after the finish the cars
   * keep cruising so the results screen sits over a live track.
   */
  function step(dt, drive) {
    let events = 0;
    if (state.phase === 'countdown') {
      state.countdown -= dt;
      if (state.countdown <= 0) {
        state.phase = 'race';
      }
      updateParticles(dt);
      return events;
    }
    state.time += dt;
    const racing = state.phase === 'race';
    for (let i = 0; i < cars.length; i += 1) {
      const car = cars[i];
      if (car.finished) {
        // A finished car cruises on, slower, so the track stays alive.
        const flags = stepCar(car, { throttle: 0.25, brake: 0, steer: 0 }, dt);
        void flags;
        continue;
      }
      let input;
      if (car === state.player) {
        input = racing ? drive : { throttle: 0, brake: 0, steer: 0 };
      } else {
        const d = AI_DRIVERS[i - 1];
        input = driveAI(car, d.pace, d.offset);
      }
      const flags = stepCar(car, input, dt);
      emitEffects(car, flags, dt);
      if (racing) events |= checkGates(car);
    }
    if (racing && state.player.finished) finishRace();
    updateParticles(dt);
    return events;
  }

  reset();
  return { state, reset, step, positions };
}
