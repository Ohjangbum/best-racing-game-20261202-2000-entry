// The race itself: cars on the grid, the countdown, laps and gates,
// positions, particles and skid marks, the results, and the attract
// mode that runs behind the title screen. This module knows nothing
// about the DOM; main.js owns the page, the keys and the saved times.

import { LAPS, PLAYER_CARS, AI_CARS, COUNTDOWN, STEP_DT } from './config.js';
import { buildTrack } from './track.js';
import { makeCar, stepCar, forwardSpeed } from './car.js';
import { driveAI } from './ai.js';
import { mulberry32, range } from './random.js';

// Quarter gates, as fractions of a lap. The finish line itself is the
// last gate of each lap; a lap only counts once all four were crossed
// in order, so cutting a corner cannot skip one.
const GATE_FRACTIONS = [0.25, 0.5, 0.75];

function crossedGate(a, b, g, length) {
  let bb = b;
  let gg = g;
  if (bb < a) bb += length;
  if (gg < a) gg += length;
  return a < gg && bb >= gg;
}

function crossedFinish(a, b, length) {
  return a > length * 0.8 && b < length * 0.2;
}

export function createWorld(seed, playerIndex) {
  // A bad car pick from a query string or a saved choice falls back to
  // the first car instead of crashing the grid.
  const safeIndex = Number.isInteger(playerIndex) && playerIndex >= 0 && playerIndex < PLAYER_CARS.length
    ? playerIndex
    : 0;
  const track = buildTrack();
  const rng = mulberry32(seed);
  const L = track.length;

  const world = {
    seed,
    track,
    rng,
    cars: [],
    player: null,
    selectedCar: safeIndex,
    screen: 'title', // title | race | results
    phase: 'attract', // attract | countdown | racing | done
    paused: false,
    raceTime: 0,
    countdownT: 0,
    particles: [],
    skids: [],
    standings: [],
    result: null,
    bestStored: null,
    shotMode: null,
    onFinish: null,
    decor: null,
  };

  // Trees and bushes, placed clear of the road, the grandstand and the
  // starting lights. Fixed for a seed, so the scene never reshuffles.
  function buildDecor() {
    const trees = [];
    const grandstand = { x: 250, y: 10, w: 220, h: 44 };
    let guard = 0;
    while (trees.length < 46 && guard++ < 900) {
      const x = range(rng, 24, 1256);
      const y = range(rng, 24, 696);
      const near = track.project(x, y);
      if (Math.abs(near.d) < 96) continue;
      if (x > grandstand.x - 26 && x < grandstand.x + grandstand.w + 26
        && y > grandstand.y - 26 && y < grandstand.y + grandstand.h + 26) continue;
      if (x > 520 && x < 760 && y > 200 && y < 320) continue; // starting lights
      trees.push({ x, y, r: range(rng, 9, 19), shade: rng() });
    }
    world.decor = { trees, grandstand };
  }

  // Put every car on the grid: rivals ahead, the player last.
  function placeGrid() {
    world.cars = [];
    const entries = AI_CARS.map((spec) => ({ spec, isPlayer: false, pace: spec.pace, line: spec.line }));
    entries.push({ spec: PLAYER_CARS[world.selectedCar], isPlayer: true, pace: 1, line: 0 });
    entries.forEach((entry, i) => {
      const car = makeCar(entry.spec, { isPlayer: entry.isPlayer, pace: entry.pace, line: entry.line });
      const s = L - 40 - i * 32;
      const pt = track.pointAt(s);
      const lat = i % 2 === 0 ? -26 : 26;
      const nx = -Math.sin(pt.angle);
      const ny = Math.cos(pt.angle);
      car.x = pt.x + nx * lat;
      car.y = pt.y + ny * lat;
      car.angle = pt.angle;
      car.s = s;
      car.prevS = s;
      car.prevSBefore = s;
      car.progress = s - L;
      car.rankProgress = car.progress;
      world.cars.push(car);
      if (car.isPlayer) world.player = car;
    });
    updateStandings();
  }

  // Spread the cars around the loop for the title screen backdrop.
  function placeAttract() {
    world.cars = [];
    const entries = AI_CARS.map((spec) => ({ spec, isPlayer: false, pace: spec.pace, line: spec.line }));
    entries.push({ spec: PLAYER_CARS[world.selectedCar], isPlayer: true, pace: 1, line: 0 });
    entries.forEach((entry, i) => {
      const car = makeCar(entry.spec, { isPlayer: entry.isPlayer, pace: entry.pace, line: entry.line });
      const s = (i * L) / 4 + 120;
      const pt = track.pointAt(s);
      const lat = i % 2 === 0 ? -20 : 20;
      const nx = -Math.sin(pt.angle);
      const ny = Math.cos(pt.angle);
      car.x = pt.x + nx * lat;
      car.y = pt.y + ny * lat;
      car.angle = pt.angle;
      car.s = s;
      car.prevS = s;
      car.prevSBefore = s;
      car.progress = 0;
      car.rankProgress = 0;
      // Rolling start so the backdrop is already moving.
      const v = 300;
      car.vx = Math.cos(pt.angle) * v;
      car.vy = Math.sin(pt.angle) * v;
      world.cars.push(car);
      if (car.isPlayer) world.player = car;
    });
    updateStandings();
  }

  function updateStandings() {
    world.standings = [...world.cars].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.rankProgress - a.rankProgress;
    });
  }

  function playerPlace() {
    return world.standings.indexOf(world.player) + 1;
  }

  function spawnSmoke(car) {
    const bx = Math.cos(car.angle);
    const by = Math.sin(car.angle);
    const rx = car.x - bx * 14;
    const ry = car.y - by * 14;
    world.particles.push({
      kind: 'smoke',
      x: rx + range(rng, -4, 4),
      y: ry + range(rng, -4, 4),
      vx: range(rng, -14, 14),
      vy: range(rng, -14, 14),
      size: range(rng, 5, 9),
      life: 0.55,
      maxLife: 0.55,
    });
  }

  function spawnSparks(car) {
    const bx = Math.cos(car.angle);
    const by = Math.sin(car.angle);
    const side = car.d > 0 ? 1 : -1;
    const ex = car.x - by * 10 * side;
    const ey = car.y + bx * 10 * side;
    for (let i = 0; i < 5; i++) {
      world.particles.push({
        kind: 'spark',
        x: ex,
        y: ey,
        vx: range(rng, -90, 90) - bx * 60,
        vy: range(rng, -90, 90) - by * 60,
        size: range(rng, 2, 4),
        life: range(rng, 0.18, 0.32),
        maxLife: 0.32,
      });
    }
  }

  function addSkids(car) {
    const bx = Math.cos(car.angle);
    const by = Math.sin(car.angle);
    const nx = -by;
    const ny = bx;
    const rx = car.x - bx * 13;
    const ry = car.y - by * 13;
    const left = { x: rx + nx * 8, y: ry + ny * 8 };
    const right = { x: rx - nx * 8, y: ry - ny * 8 };
    if (car.lastSkidL) {
      world.skids.push({ x1: car.lastSkidL.x, y1: car.lastSkidL.y, x2: left.x, y2: left.y });
      world.skids.push({ x1: car.lastSkidR.x, y1: car.lastSkidR.y, x2: right.x, y2: right.y });
      if (world.skids.length > 900) world.skids.splice(0, world.skids.length - 900);
    }
    car.lastSkidL = left;
    car.lastSkidR = right;
  }

  function afterCarStep(car, dt) {
    // Gates, in order. A quarter gate only counts when it is the next
    // one the car owes; the finish line only counts after all three.
    const a = car.prevSBefore;
    const b = car.s;
    if (car.nextGate < 3) {
      const gs = GATE_FRACTIONS[car.nextGate] * L;
      if (crossedGate(a, b, gs, L)) {
        car.nextGate++;
        car.gateCount++;
      }
    }
    if (crossedFinish(a, b, L) && car.nextGate === 3) {
      const lapTime = world.raceTime - car.lapStart;
      car.lapTimes.push(lapTime);
      if (car.bestLap === null || lapTime < car.bestLap) car.bestLap = lapTime;
      car.lapStart = world.raceTime;
      car.nextGate = 0;
      car.gateCount++;
      if (car.lap >= LAPS) {
        car.finished = true;
        car.finishTime = world.raceTime;
        car.rankProgress = car.progress;
      } else {
        car.lap++;
      }
    }

    // Smoke only on every third drifting step, per car.
    if (car.drifting) {
      car.smokeTick++;
      if (car.smokeTick % 3 === 0) spawnSmoke(car);
      addSkids(car);
    } else {
      car.lastSkidL = null;
      car.lastSkidR = null;
    }
    if (car.scraped) spawnSparks(car);
  }

  function stepRace(dt, playerAxes, autopilot) {
    world.raceTime += dt;
    for (const car of world.cars) {
      const input = car.isPlayer && !autopilot ? playerAxes : driveAI(car, track);
      stepCar(car, input, dt, track);
      afterCarStep(car, dt);
    }
    updateStandings();
    if (world.player.finished && world.phase === 'racing') {
      finishRace();
    }
  }

  function stepParticles(dt) {
    for (let i = world.particles.length - 1; i >= 0; i--) {
      const p = world.particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0) world.particles.splice(i, 1);
    }
  }

  function finishRace() {
    world.phase = 'done';
    world.screen = 'results';
    const rows = world.standings.map((car, i) => ({
      place: i + 1,
      name: car.isPlayer ? 'YOU' : car.name,
      number: car.number,
      color: car.color,
      time: car.finished ? car.finishTime : null,
    }));
    world.result = {
      place: playerPlace(),
      totalTime: world.player.finishTime,
      bestLap: world.player.bestLap,
      rows,
    };
    if (world.onFinish) world.onFinish(world.result);
  }

  function startRace() {
    placeGrid();
    world.particles = [];
    world.skids = [];
    world.raceTime = 0;
    world.countdownT = COUNTDOWN.lightTime * 3 + COUNTDOWN.goTime;
    world.phase = 'countdown';
    world.screen = 'race';
    world.paused = false;
    world.result = null;
  }

  function toTitle() {
    placeAttract();
    world.particles = [];
    world.skids = [];
    world.raceTime = 0;
    world.phase = 'attract';
    world.screen = 'title';
    world.paused = false;
    world.result = null;
  }

  // One fixed step. playerAxes is { throttle, steer } from the keys;
  // autopilot hands the player's car to the AI driver instead.
  function update(dt, playerAxes, autopilot) {
    if (world.paused) return;
    if (world.phase === 'attract') {
      for (const car of world.cars) {
        stepCar(car, driveAI(car, track), dt, track);
        if (car.drifting) {
          car.smokeTick++;
          if (car.smokeTick % 3 === 0) spawnSmoke(car);
          addSkids(car);
        } else {
          car.lastSkidL = null;
          car.lastSkidR = null;
        }
        if (car.scraped) spawnSparks(car);
      }
      stepParticles(dt);
      return;
    }
    if (world.phase === 'countdown') {
      world.countdownT -= dt;
      if (world.countdownT <= 0) {
        world.phase = 'racing';
        world.raceTime = 0;
        for (const car of world.cars) car.lapStart = 0;
      }
      stepParticles(dt);
      return;
    }
    if (world.phase === 'racing') {
      stepRace(dt, playerAxes, autopilot);
      stepParticles(dt);
      return;
    }
    if (world.phase === 'done') {
      // The field keeps circulating behind the results panel, and the
      // cars still racing get their laps counted so they can finish.
      // The clock keeps running so a late finisher gets its real time.
      world.raceTime += dt;
      for (const car of world.cars) {
        if (!car.finished) {
          stepCar(car, driveAI(car, track), dt, track);
          afterCarStep(car, dt);
          if (car.drifting) {
            car.smokeTick++;
            if (car.smokeTick % 3 === 0) spawnSmoke(car);
            addSkids(car);
          }
          if (car.scraped) spawnSparks(car);
        }
      }
      stepParticles(dt);
    }
  }

  // How many starting lights are lit right now: 0 to 3, or 'go'.
  function countdownState() {
    if (world.phase !== 'countdown') return world.phase === 'racing' && world.raceTime < 0.6 ? 'go' : 'off';
    const total = COUNTDOWN.lightTime * 3 + COUNTDOWN.goTime;
    const elapsed = total - world.countdownT;
    if (elapsed >= COUNTDOWN.lightTime * 3) return 'go';
    return Math.min(3, Math.floor(elapsed / COUNTDOWN.lightTime) + 1);
  }

  // The flat state main.js publishes on the window for tests and shots.
  function getState() {
    const p = world.player;
    return {
      screen: world.screen,
      phase: world.paused ? 'paused' : world.phase,
      lap: Math.min(p.lap, LAPS),
      speed: Math.round(forwardSpeed(p)),
      speedKmh: Math.round(forwardSpeed(p) * 0.45),
      place: playerPlace(),
      time: world.raceTime,
      finished: p.finished,
      playerX: p.x,
      playerY: p.y,
      playerAngle: p.angle,
      playerProgress: p.progress,
      playerS: p.s,
      playerD: p.d,
    };
  }

  buildDecor();
  placeAttract();

  // The methods are attached to the world itself, never to a copy, so
  // a caller reading world.cars always sees the current field.
  world.startRace = startRace;
  world.toTitle = toTitle;
  world.update = update;
  world.countdownState = countdownState;
  world.getState = getState;
  world.playerPlace = playerPlace;
  world.placeGrid = placeGrid;
  world.placeAttract = placeAttract;
  return world;
}
