// One racing car: its state and one fixed physics step.
//
// The car keeps a velocity vector separate from its heading, so the tail
// can slide sideways while the nose points ahead — that slide is the
// drift. Each step: steer the heading, push the speed along it, let the
// sideways slide decay with the car's grip, move, then sort out the
// track: grass slows the car, and the wall pushes it back.

import { PHYSICS, OFFTRACK_D, WALL_D } from './config.js';

export function makeCar(spec, options) {
  const car = {
    spec,
    name: spec.name,
    number: spec.number,
    color: spec.color,
    dark: spec.dark,
    isPlayer: !!options.isPlayer,
    pace: options.pace ?? 1,
    line: options.line ?? 0,
    x: 0,
    y: 0,
    angle: 0,
    vx: 0,
    vy: 0,
    s: 0, // arc distance along the track
    d: 0, // signed sideways distance from the centreline
    prevS: 0,
    prevSBefore: 0, // arc distance before this step, for gate checks
    progress: 0, // unwrapped distance travelled, for ranking
    rankProgress: 0, // progress frozen at the finish line
    lap: 1,
    nextGate: 0, // 0..2 quarter gates, then 3 means the finish line
    lapStart: 0,
    lapTimes: [],
    bestLap: null,
    finished: false,
    finishTime: null,
    offTrack: false,
    drifting: false,
    driftRatio: 0,
    scraped: false,
    wallScrapes: 0,
    smokeTick: 0,
    gateCount: 0,
    lastSkidL: null,
    lastSkidR: null,
  };
  return car;
}

// Forward speed along the car's nose, in pixels per second.
export function forwardSpeed(car) {
  return car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
}

export function stepCar(car, input, dt, track) {
  // A bad step (a stalled frame handing over a zero or infinite dt)
  // must not corrupt the car: skip it and keep the last good state.
  if (!Number.isFinite(dt) || dt <= 0) return;
  if (!Number.isFinite(input.throttle) || !Number.isFinite(input.steer)) return;
  // Steering rotates the nose, and the velocity stays where it was:
  // the speed is decomposed into the NEW heading's frame, so a hard
  // turn leaves the tail sliding sideways while the nose points ahead
  // — that slide is the drift. Grip then pulls the slide back in.
  const speedMag = Math.hypot(car.vx, car.vy);
  const vFBefore = car.vx * Math.cos(car.angle) + car.vy * Math.sin(car.angle);
  // Steering needs motion: at a standstill the wheel does nothing,
  // and it reaches full bite once the car is rolling.
  const authority = Math.min(1, speedMag / PHYSICS.steerAuthoritySpeed);
  const dir = vFBefore >= 0 ? 1 : -1; // steering flips when reversing
  car.angle += input.steer * car.spec.steerRate * authority * dt * dir;
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  let vF = car.vx * fx + car.vy * fy;
  let vL = car.vx * -fy + car.vy * fx;

  // Engine, brakes and reverse.
  if (input.throttle > 0) {
    if (vF < car.spec.topSpeed) vF += PHYSICS.engineAccel * input.throttle * dt;
  } else if (input.throttle < 0) {
    if (vF > 10) {
      vF += PHYSICS.brakeAccel * input.throttle * dt;
    } else {
      vF += PHYSICS.reverseAccel * input.throttle * dt;
      if (vF < -PHYSICS.reverseMax) vF = -PHYSICS.reverseMax;
    }
  }

  // Drag, and much more of it on the grass, with a hard cap there too.
  vF -= vF * PHYSICS.drag * dt;
  if (car.offTrack) {
    vF -= vF * PHYSICS.offTrackDrag * dt;
    if (vF > PHYSICS.offTrackCap) {
      vF -= (vF - PHYSICS.offTrackCap) * Math.min(1, 8 * dt);
    }
  }

  // Grip eats the sideways slide. A grippy car holds its line; a loose
  // one keeps sliding, which is what makes the drift visible.
  vL -= vL * car.spec.grip * dt;
  car.driftRatio = Math.abs(vL) / Math.max(1, Math.hypot(vF, vL));
  car.drifting = car.driftRatio > 0.28 && Math.hypot(vF, vL) > 200;

  car.vx = fx * vF - fy * vL;
  car.vy = fy * vF + fx * vL;
  car.x += car.vx * dt;
  car.y += car.vy * dt;

  // Where is the car on the track now, and how far has it travelled?
  car.prevSBefore = car.prevS;
  const proj = track.project(car.x, car.y, car.s);
  let ds = proj.s - car.prevS;
  const half = track.length / 2;
  if (ds > half) ds -= track.length;
  if (ds < -half) ds += track.length;
  car.progress += ds;
  if (!car.finished) car.rankProgress = car.progress;
  car.prevS = proj.s;
  car.s = proj.s;
  car.d = proj.d;
  car.offTrack = Math.abs(proj.d) > OFFTRACK_D;

  // The wall: push the car back along the track normal by exactly the
  // depth it got in — never teleport it to the edge — keep only the
  // velocity running along the wall, and snap the nose to the wall's
  // direction. No extra speed penalty is applied here; the projection
  // itself and the grass cap are what a scrape costs.
  car.scraped = false;
  if (Math.abs(proj.d) > WALL_D) {
    const pen = Math.abs(proj.d) - WALL_D;
    const sign = proj.d > 0 ? 1 : -1;
    const nrmX = -Math.sin(proj.angle);
    const nrmY = Math.cos(proj.angle);
    car.x -= nrmX * sign * pen;
    car.y -= nrmY * sign * pen;
    let tx = Math.cos(proj.angle);
    let ty = Math.sin(proj.angle);
    if (car.vx * tx + car.vy * ty < 0) {
      tx = -tx;
      ty = -ty;
    }
    const vT = car.vx * tx + car.vy * ty;
    car.vx = tx * vT;
    car.vy = ty * vT;
    car.angle = Math.atan2(ty, tx);
    car.scraped = true;
    car.wallScrapes++;
    // Re-locate after the push so the sideways distance reads the wall.
    const p2 = track.project(car.x, car.y, car.s);
    car.s = p2.s;
    car.d = p2.d;
    car.prevS = p2.s;
  }
}
