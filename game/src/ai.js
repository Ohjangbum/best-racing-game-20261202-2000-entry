// The AI rivals: they drive the racing line. Each one aims at a point ahead
// on the centreline (further ahead the faster it goes), steers toward it, and
// brakes early for corners by reading the curvature ahead. Different paces
// and line offsets keep the field spread out but close.
import { curvatureAt, pointAt } from './track.js';

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Drive `car` like a rival: returns { throttle 0..1, brake 0..1, steer -1..1 }.
 * `pace` scales the car's top speed; `offset` shifts its line sideways.
 */
export function driveAI(car, pace, offset) {
  const speed = Math.abs(car.speed);
  // Aim a short way ahead: far enough to steer smoothly, close enough
  // that the aim point stays on this corner instead of across the next
  // fold of the track (the old 0.45 factor aimed 200+ px ahead, so on a
  // tight corner the car steered at a point on the far side and pointed
  // across the road instead of along it).
  const look = 50 + speed * 0.35;
  const target = pointAt(car.dist + look);
  // The aim point is shifted sideways by this driver's line offset.
  const aimX = target.x + -target.ty * offset;
  const aimY = target.y + target.tx * offset;
  const desired = Math.atan2(aimY - car.y, aimX - car.x);
  const steer = clamp(angleDiff(desired, car.angle) * 2.2, -1, 1);

  // Brake for corners by what the car can actually hold: a car turning
  // at yaw rate w can follow curvature k at speed w/k. The old flat
  // 300 px/s corner speed was faster than the cars could turn on the
  // tight corners (radius 46-80 px needs 2.7/0.0217 ≈ 124 px/s), so the
  // cars ran wide at full lock, drifting, on the outer edge. Read the
  // curvature 150 and 300 px ahead and slow to what it allows (10%
  // margin), never below 120 px/s so the car keeps racing.
  // Guard: a zero steerRate would divide by zero and freeze the car,
  // so treat it as "no corner speed limit" instead.
  const curveNear = Math.abs(curvatureAt(car.dist + 150));
  const curveFar = Math.abs(curvatureAt(car.dist + 300));
  const curve = Math.max(curveNear, curveFar);
  const curveSpeed = curve > 0.001 && car.spec.steerRate > 0
    ? (car.spec.steerRate * 0.9) / curve
    : Infinity;
  const targetSpeed = Math.min(car.spec.topSpeed * pace, Math.max(120, curveSpeed));
  const throttle = car.speed < targetSpeed ? 1 : 0;
  const brake = car.speed > targetSpeed + 40 ? 1 : 0;
  return { throttle, brake, steer };
}

/** The same driver, used for the player's car in autopilot and screenshots. */
export function driveAutopilot(car) {
  return driveAI(car, 1.0, 0);
}
