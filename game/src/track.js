// The circuit: a closed Catmull-Rom spline through the control points in
// config.js, sampled densely so every lookup is a table walk. The track never
// moves, so the samples, tangents and cumulative lengths are built once.
import { CONTROL_POINTS, HALF_WIDTH } from './config.js';

/** Samples per spline segment: 13 points give ~620 samples around the loop. */
const SAMPLES_PER_SEGMENT = 48;

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

function buildSamples() {
  const points = CONTROL_POINTS;
  const n = points.length;
  const xs = [];
  const ys = [];
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k += 1) {
      const t = k / SAMPLES_PER_SEGMENT;
      xs.push(catmullRom(p0[0], p1[0], p2[0], p3[0], t));
      ys.push(catmullRom(p0[1], p1[1], p2[1], p3[1], t));
    }
  }
  return { xs, ys };
}

/** Build the track table: samples, unit tangents, cumulative length. */
function buildTrack() {
  const { xs, ys } = buildSamples();
  const count = xs.length;
  const tx = new Array(count);
  const ty = new Array(count);
  const cum = new Array(count + 1);
  cum[0] = 0;
  for (let i = 0; i < count; i += 1) {
    const j = (i + 1) % count;
    const dx = xs[j] - xs[i];
    const dy = ys[j] - ys[i];
    const len = Math.hypot(dx, dy) || 1;
    tx[i] = dx / len;
    ty[i] = dy / len;
    cum[i + 1] = cum[i] + len;
  }
  const length = cum[count];
  return { xs, ys, tx, ty, cum, count, length };
}

const track = buildTrack();

/** The track's total centreline length, in pixels. */
export const TRACK_LENGTH = track.length;

/** Distance along the track of the start/finish line: the sample nearest the
 *  middle of the top straight. */
export const START_DIST = (() => {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < track.count; i += 1) {
    const d = (track.xs[i] - 480) ** 2 + (track.ys[i] - 135) ** 2;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  return track.cum[best];
})();

function wrap(d) {
  let v = d % track.length;
  if (v < 0) v += track.length;
  return v;
}

/** Centreline point and tangent at distance `d` along the track (wraps). */
export function pointAt(d) {
  const dist = wrap(d);
  let lo = 0;
  let hi = track.count;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (track.cum[mid + 1] <= dist) lo = mid + 1;
    else hi = mid;
  }
  const i = Math.min(lo, track.count - 1);
  const j = (i + 1) % track.count;
  const segLen = track.cum[i + 1] - track.cum[i] || 1;
  const f = (dist - track.cum[i]) / segLen;
  return {
    x: track.xs[i] + (track.xs[j] - track.xs[i]) * f,
    y: track.ys[i] + (track.ys[j] - track.ys[i]) * f,
    tx: track.tx[i],
    ty: track.ty[i],
    index: i,
  };
}

/**
 * Nearest point on the centreline to (x, y). Returns the distance along the
 * track, the signed lateral offset (positive = left of the direction of
 * travel), and the sample index. A coarse pass every 4th sample, then a
 * local refine, keeps it cheap enough to call for every car every step.
 */
export function project(x, y) {
  let best = 0;
  let bestD = Infinity;
  for (let i = 0; i < track.count; i += 4) {
    const dx = track.xs[i] - x;
    const dy = track.ys[i] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  for (let k = -6; k <= 6; k += 1) {
    const i = (best + k + track.count) % track.count;
    const dx = track.xs[i] - x;
    const dy = track.ys[i] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  const sx = track.xs[best];
  const sy = track.ys[best];
  const tx = track.tx[best];
  const ty = track.ty[best];
  const along = (x - sx) * tx + (y - sy) * ty;
  const lateral = (x - sx) * -ty + (y - sy) * tx;
  return { dist: track.cum[best] + along, lateral, index: best };
}

/** True when (x, y) is off the asphalt (|lateral| past the half-width). */
export function isOffTrack(x, y) {
  return Math.abs(project(x, y).lateral) > HALF_WIDTH;
}

/** Signed curvature at a distance along the track (radians per pixel),
 *  from the tangent a little ahead minus the tangent a little behind. */
export function curvatureAt(d) {
  const a = pointAt(d - 40);
  const b = pointAt(d + 40);
  const angA = Math.atan2(a.ty, a.tx);
  const angB = Math.atan2(b.ty, b.tx);
  let diff = angB - angA;
  while (diff > Math.PI) diff -= 2 * Math.PI;
  while (diff < -Math.PI) diff += 2 * Math.PI;
  return diff / 80;
}

/** The track's samples, for the renderer (asphalt ribbon, edges, dashes). */
export function samples() {
  return track;
}
