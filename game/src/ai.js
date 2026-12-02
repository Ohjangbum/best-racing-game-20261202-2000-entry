// The racing-line driver: it steers the AI rivals and the autopilot.
// It looks ahead to a point on its preferred line, steers toward it,
// and brakes for each corner to the speed that corner allows. Both
// outputs are hard-limited to the [-1, 1] range the car expects, so a
// big speed error can never ask for more than full throttle or brake.

function clamp01(v) {
  return v < -1 ? -1 : v > 1 ? 1 : v;
}

function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

export function driveAI(car, track) {
  // The car's whole speed, not just the part along its nose: when the
  // tail is sliding the forward reading understates how fast the car
  // is really travelling, and braking off that number arrives late.
  const speed = Math.hypot(car.vx, car.vy);

  // Aim at a point ahead on the car's own line, which sits off the
  // centreline by its line offset.
  const look = 50 + speed * 0.35;
  const target = track.pointAt(car.s + look);
  const nx = -Math.sin(target.angle);
  const ny = Math.cos(target.angle);
  const tx = target.x + nx * car.line;
  const ty = target.y + ny * car.line;
  const want = Math.atan2(ty - car.y, tx - car.x);
  const diff = wrapAngle(want - car.angle);
  const steer = clamp01(diff * 3.2);

  // Brake for the sharpest bend 150 to 300 pixels ahead, as the car
  // itself will meet it on its own line: the inside of a bend is
  // tighter than the centreline, the outside gentler. The speed is the
  // car's own steering rate times 0.9 divided by that curvature, never
  // below 120, and never above its top speed times its pace. A car
  // with no line offset drives the centreline, so line defaults to 0.
  const line = Number.isFinite(car.line) ? car.line : 0;
  const worst = track.maxEffectiveCurvature(car.s + 150, car.s + 300, line);
  let targetSpeed = car.spec.steerRate * 0.9 / Math.max(0.0001, worst);
  if (targetSpeed < 120) targetSpeed = 120;
  const cap = car.spec.topSpeed * car.pace;
  if (targetSpeed > cap) targetSpeed = cap;

  let throttle;
  if (Math.abs(diff) > 1.15) {
    // Pointing the wrong way: back up and turn around.
    throttle = -0.6;
  } else {
    throttle = clamp01((targetSpeed - speed) * 0.05);
  }
  return { throttle, steer };
}
