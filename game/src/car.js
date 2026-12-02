// One car's physics: arcade top-down driving with a real feel for speed.
// A car has a heading, a forward speed and a sideways slide: steering at
// speed throws the tail out (drift), the slide decays with grip, and grass
// drags the car down. The wall stops it with a scrape, never a bounce.
import { DRAG, HALF_WIDTH, OFF_TRACK, WALL_MARGIN } from './config.js';
import { TRACK_LENGTH, pointAt, project } from './track.js';

/** A car's body size, in pixels. */
export const CAR_LENGTH = 36;
export const CAR_WIDTH = 20;

export function createCar(spec, color, dark, number, name) {
  return {
    spec, color, dark, number, name,
    x: 0, y: 0, angle: 0,
    /** Forward speed along the heading, px/s (negative = reversing). */
    speed: 0,
    /** Sideways slide velocity, px/s, in world space. */
    slideX: 0, slideY: 0,
    /** Unwrapped distance along the track from the start line (may be < 0). */
    dist: 0, prevDist: 0,
    /** Total distance travelled along the track (for ranking). */
    progress: 0,
    lap: 1, gateCount: 0, lapStart: 0,
    finished: false, finishTime: 0,
    offTrack: false, drifting: false, scraping: false,
    lapTimes: [],
    /** Counts drifting steps; smoke is emitted every 3rd one (see world.js). */
    smokeTick: 0,
  };
}

/** Place a car on the grid: `behind` px before the start line, `lateral`
 *  px to the side of the centreline. */
export function placeOnGrid(car, startDist, behind, lateral) {
  const p = pointAt(startDist - behind);
  car.x = p.x + -p.ty * lateral;
  car.y = p.y + p.tx * lateral;
  car.angle = Math.atan2(p.ty, p.tx);
  car.speed = 0;
  car.slideX = 0;
  car.slideY = 0;
  car.dist = startDist - behind;
  car.prevDist = car.dist;
  car.progress = car.dist - startDist;
  car.lap = 1;
  car.gateCount = 0;
  car.lapStart = 0;
  car.finished = false;
  car.finishTime = 0;
  car.lapTimes = [];
}

/**
 * One fixed step. `drive` is { throttle 0..1, brake 0..1, steer -1..1 }.
 * Returns flags: 1 = drifting, 2 = off-track, 4 = scraping the wall.
 */
export function stepCar(car, drive, dt) {
  let flags = 0;
  const proj = project(car.x, car.y);
  const offTrack = Math.abs(proj.lateral) > HALF_WIDTH;
  car.offTrack = offTrack;
  const topSpeed = offTrack ? OFF_TRACK.topSpeed : car.spec.topSpeed;
  const accel = offTrack ? OFF_TRACK.accel : car.spec.accel;

  // Engine and brakes.
  if (drive.throttle > 0) car.speed += accel * drive.throttle * dt;
  if (drive.brake > 0) {
    if (car.speed > 5) car.speed -= car.spec.brake * drive.brake * dt;
    else car.speed -= car.spec.reverseAccel * drive.brake * dt;
  }
  // Drag, heavier on grass.
  const drag = offTrack ? DRAG + OFF_TRACK.drag : DRAG;
  car.speed -= car.speed * drag * dt;
  const maxReverse = -160;
  if (car.speed > topSpeed) car.speed = topSpeed;
  if (car.speed < maxReverse) car.speed = maxReverse;
  // Runtime guard: a bad drive input must never leave a car with a
  // non-finite speed (it would freeze the whole race state).
  if (!Number.isFinite(car.speed)) car.speed = 0;

  // Steering: needs some speed, full lock only near top speed; drifting
  // throws the tail out, which the slide below shows as a skid. Steering
  // authority is 0 at a standstill, so the car cannot rotate on the spot.
  const authority = Math.min(1, Math.max(0, Math.abs(car.speed) / 150));
  const steerAmount = drive.steer * car.spec.steerRate * authority * dt;
  car.angle += steerAmount * Math.sign(car.speed || 1);
  const drifting = Math.abs(drive.steer) > 0.6 && Math.abs(car.speed) > 300;
  car.drifting = drifting;
  if (drifting) flags |= 1;
  if (offTrack) flags |= 2;

  // Velocity: forward speed along the heading plus a sideways slide that
  // decays with grip (slowly while drifting, so the tail hangs out).
  const fx = Math.cos(car.angle);
  const fy = Math.sin(car.angle);
  if (drifting) {
    const slidePush = -drive.steer * Math.abs(car.speed) * 0.55 * dt;
    car.slideX += -fy * slidePush;
    car.slideY += fx * slidePush;
  }
  const grip = drifting ? car.spec.driftGrip : car.spec.grip;
  const decay = Math.exp(-grip * dt);
  car.slideX *= decay;
  car.slideY *= decay;
  car.x += (fx * car.speed + car.slideX) * dt;
  car.y += (fy * car.speed + car.slideY) * dt;

  // The wall: push the car back inside by the penetration depth only,
  // along the track normal — never teleport it to the edge point, or a
  // car sliding along a curving wall gets pulled backwards and pins
  // itself. The velocity into the wall is dropped and the heading snaps
  // to the wall's direction, so the car scrapes on at speed; the first
  // touch costs speed through the velocity projection, and sliding on
  // the grass edge caps the speed at the off-track limit. Steering away
  // leaves the wall at once.
  const after = project(car.x, car.y);
  const limit = HALF_WIDTH + WALL_MARGIN;
  if (Math.abs(after.lateral) > limit) {
    const penetration = Math.abs(after.lateral) - limit;
    const sign = Math.sign(after.lateral);
    const p = pointAt(after.dist);
    // Normal to the track at the contact point: (-ty, tx).
    car.x -= -p.ty * sign * penetration;
    car.y -= p.tx * sign * penetration;
    const vx = Math.cos(car.angle) * car.speed + car.slideX;
    const vy = Math.sin(car.angle) * car.speed + car.slideY;
    const along = vx * p.tx + vy * p.ty;
    // Keep only the along-wall part of the velocity: hitting the wall at
    // an angle costs speed by itself, and sliding on the grass edge caps
    // the speed at the off-track limit. (No extra per-touch factor: wall
    // contact flickers step to step, and a per-touch factor would drain
    // the speed to a crawl even on a gentle scrape.)
    car.speed = along;
    car.slideX = 0;
    car.slideY = 0;
    car.angle = along >= 0 ? Math.atan2(p.ty, p.tx) : Math.atan2(-p.ty, -p.tx);
    car.scraping = true;
    flags |= 4;
  } else {
    car.scraping = false;
  }

  // Unwrapped distance along the track, for laps and ranking. The wrapped
  // distance jumps by a whole lap at the start line; correct for that.
  const delta = after.dist - car.prevDist;
  car.prevDist = after.dist;
  let step = delta;
  if (step < -TRACK_LENGTH / 2) step += TRACK_LENGTH;
  if (step > TRACK_LENGTH / 2) step -= TRACK_LENGTH;
  car.progress += step;
  car.dist = after.dist;
  return flags;
}
