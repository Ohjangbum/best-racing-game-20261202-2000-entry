// The circuit: a closed Catmull-Rom spline through the control points,
// sampled once into a dense table so every query below is a lookup plus
// a short interpolation. Distances along the track are measured in
// pixels of arc length from the start line (sample 0, control point 0).

import { CONTROL_POINTS } from './config.js';

const SAMPLES_PER_SEGMENT = 200;

// One Catmull-Rom segment, centripetal parameterisation: each knot is
// spaced by the square root of its chord length, which keeps the curve
// from overshooting or pinching where control points sit unevenly.
// p1 and p2 are the segment's ends; p0 and p3 are their neighbours.
function catmullRom(p0, p1, p2, p3, t) {
  const d01 = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
  const d12 = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]);
  const d23 = Math.hypot(p3[0] - p2[0], p3[1] - p2[1]);
  const t0 = 0;
  const t1 = t0 + Math.sqrt(d01);
  const t2 = t1 + Math.sqrt(d12);
  const t3 = t2 + Math.sqrt(d23);
  const tt = t1 + t * (t2 - t1);
  const lerp = (a, b, f) => a + (b - a) * f;
  const mix = (pa, pb, ta, tb) => [
    lerp(pa[0], pb[0], (tt - ta) / (tb - ta)),
    lerp(pa[1], pb[1], (tt - ta) / (tb - ta)),
  ];
  const a1 = mix(p0, p1, t0, t1);
  const a2 = mix(p1, p2, t1, t2);
  const a3 = mix(p2, p3, t2, t3);
  const b1 = mix(a1, a2, t0, t2);
  const b2 = mix(a2, a3, t1, t3);
  return mix(b1, b2, t1, t2);
}

function wrapAngle(a) {
  while (a > Math.PI) a -= 2 * Math.PI;
  while (a < -Math.PI) a += 2 * Math.PI;
  return a;
}

export function buildTrack() {
  const pts = CONTROL_POINTS;
  const n = pts.length;
  const count = n * SAMPLES_PER_SEGMENT;

  // Sample the loop. Sample i sits at arc position arc[i]; arc[count]
  // is the total length, so the table closes on itself.
  const xs = new Float64Array(count);
  const ys = new Float64Array(count);
  for (let i = 0; i < n; i++) {
    const p0 = pts[(i - 1 + n) % n];
    const p1 = pts[i];
    const p2 = pts[(i + 1) % n];
    const p3 = pts[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SEGMENT; k++) {
      const [x, y] = catmullRom(p0, p1, p2, p3, k / SAMPLES_PER_SEGMENT);
      const idx = i * SAMPLES_PER_SEGMENT + k;
      xs[idx] = x;
      ys[idx] = y;
    }
  }

  const arc = new Float64Array(count + 1);
  for (let i = 1; i <= count; i++) {
    const dx = xs[i % count] - xs[i - 1];
    const dy = ys[i % count] - ys[i - 1];
    arc[i] = arc[i - 1] + Math.hypot(dx, dy);
  }
  const length = arc[count];
  // A degenerate set of control points would make every distance below
  // divide by zero, so fail loudly here instead of silently producing
  // a track of length zero.
  if (!Number.isFinite(length) || length <= 0) {
    throw new Error('Ember Circuit: the track has no length — check the control points');
  }

  // Tangent angle at each sample, from its two neighbours.
  const ang = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const a = (i - 1 + count) % count;
    const b = (i + 1) % count;
    ang[i] = Math.atan2(ys[b] - ys[a], xs[b] - xs[a]);
  }

  // Table index for an arc distance. Samples sit about a pixel apart,
  // so the estimate lands within a sample or two, then we walk to it.
  function indexNear(d) {
    let i = Math.floor(((d % length) + length) % length / length * count);
    if (i < 0) i = 0;
    if (i >= count) i = count - 1;
    return i;
  }

  // The point on the centreline at arc distance d, with its tangent.
  function pointAt(d) {
    const w = ((d % length) + length) % length;
    let i = indexNear(w);
    while (i + 1 < count && arc[i + 1] < w) i++;
    while (i > 0 && arc[i] > w) i--;
    const next = (i + 1) % count;
    const span = (i + 1 < count ? arc[i + 1] : length) - arc[i];
    const f = span > 0 ? (w - arc[i]) / span : 0;
    const x = xs[i] + (xs[next] - xs[i]) * f;
    const y = ys[i] + (ys[next] - ys[i]) * f;
    let a = ang[i] + wrapAngle(ang[next] - ang[i]) * f;
    return { x, y, angle: a, s: w };
  }

  // Signed curvature at each sample: how fast the tangent turns per
  // pixel of arc, measured over the 32 pixels of road around the
  // sample — about a car's length. That is the scale a corner's radius
  // is felt at; measuring over two pixels would only catch sampling
  // kinks, not corners. Positive turns left, negative turns right.
  const curv = new Float64Array(count);
  for (let i = 0; i < count; i++) {
    const s0 = arc[i];
    const aMinus = pointAt(s0 - 16).angle;
    const aPlus = pointAt(s0 + 16).angle;
    curv[i] = wrapAngle(aPlus - aMinus) / 32;
  }

  // The closest point on the centreline to (x, y). hintS, when given,
  // is where the caller was last seen, so only a window around it is
  // scanned; otherwise the whole loop is scanned. The result is refined
  // by projecting onto the two segments beside the nearest sample, so a
  // point exactly on the centreline projects back to itself.
  // d is the signed sideways distance: positive is left of the
  // direction of travel.
  function project(x, y, hintS) {
    let best = -1;
    let bestD2 = Infinity;
    const scan = (from, to) => {
      for (let k = from; k < to; k++) {
        const i = ((k % count) + count) % count;
        const dx = xs[i] - x;
        const dy = ys[i] - y;
        const d2 = dx * dx + dy * dy;
        if (d2 < bestD2) {
          bestD2 = d2;
          best = i;
        }
      }
    };
    if (hintS === undefined || hintS === null || !Number.isFinite(hintS)) {
      scan(0, count);
    } else {
      const centre = indexNear(hintS);
      let half = 90;
      let atEdge = false;
      do {
        bestD2 = Infinity;
        best = -1;
        scan(centre - half, centre + half);
        const first = ((centre - half) % count + count) % count;
        const last = ((centre + half - 1) % count + count) % count;
        atEdge = best === first || best === last;
        half *= 2;
      } while (atEdge && half <= 720);
      // If the car still sits on the edge of the widest window, it has
      // genuinely left the track near its hint, so a full scan is safe:
      // the nearest point is then far from every stretch of road.
      if (atEdge) {
        bestD2 = Infinity;
        scan(0, count);
      }
    }
    // Refine against the two segments touching the nearest sample.
    let out = null;
    for (const [a, b] of [[(best - 1 + count) % count, best], [best, (best + 1) % count]]) {
      const ax = xs[a];
      const ay = ys[a];
      const bx = xs[b];
      const by = ys[b];
      const abx = bx - ax;
      const aby = by - ay;
      const len2 = abx * abx + aby * aby;
      let t = len2 > 0 ? ((x - ax) * abx + (y - ay) * aby) / len2 : 0;
      if (t < 0) t = 0;
      if (t > 1) t = 1;
      const cx = ax + abx * t;
      const cy = ay + aby * t;
      const dx = x - cx;
      const dy = y - cy;
      const d2 = dx * dx + dy * dy;
      if (!out || d2 < out.dist2) {
        const sA = arc[a];
        let sB = arc[b];
        if (b === 0) sB = length;
        if (sB < sA) sB += length;
        let s = sA + (sB - sA) * t;
        if (s >= length) s -= length;
        const ta = Math.atan2(aby, abx);
        // Left normal of the direction of travel.
        const nx = -Math.sin(ta);
        const ny = Math.cos(ta);
        out = { s, d: dx * nx + dy * ny, x: cx, y: cy, angle: ta, dist2: d2 };
      }
    }
    return { s: out.s, d: out.d, x: out.x, y: out.y, angle: out.angle };
  }

  // Signed curvature at arc distance d.
  function curvatureAt(d) {
    const w = ((d % length) + length) % length;
    const i = indexNear(w);
    const next = (i + 1) % count;
    const span = (i + 1 < count ? arc[i + 1] : length) - arc[i];
    const f = span > 0 ? (w - arc[i]) / span : 0;
    return curv[i] + (curv[next] - curv[i]) * f;
  }

  // The sharpest bend, by absolute curvature, between two arc
  // distances ahead. Both distances may run past the lap's end.
  function maxCurvature(d0, d1) {
    let worst = 0;
    const i0 = Math.floor(d0 / length * count);
    const i1 = Math.floor(d1 / length * count);
    for (let k = i0; k <= i1; k++) {
      const i = ((k % count) + count) % count;
      const c = Math.abs(curv[i]);
      if (c > worst) worst = c;
    }
    return worst;
  }

  // The sharpest bend a car actually faces on its own line, which sits
  // `line` pixels off the centreline (positive is left of travel). A
  // parallel line through a bend is tighter on the inside of the turn
  // and gentler on the outside: the effective curvature is the
  // centreline's divided by one minus curvature times the offset. The
  // denominator is floored so a line through a turn's centre reads as
  // the tightest bend, never as an impossible one.
  function maxEffectiveCurvature(d0, d1, line) {
    let worst = 0;
    const i0 = Math.floor(d0 / length * count);
    const i1 = Math.floor(d1 / length * count);
    for (let k = i0; k <= i1; k++) {
      const i = ((k % count) + count) % count;
      const c = curv[i];
      if (Math.abs(c) < 0.0001) continue;
      const denom = 1 - c * line;
      const eff = denom < 0.25 ? 1 / 12 : Math.abs(c / denom);
      if (eff > worst) worst = eff;
    }
    return worst;
  }

  // Every k-th sample as plain points, for drawing the road.
  function pathPoints(step) {
    const out = [];
    for (let i = 0; i < count; i += step) out.push({ x: xs[i], y: ys[i] });
    return out;
  }

  return { length, count, pointAt, project, curvatureAt, maxCurvature, maxEffectiveCurvature, pathPoints };
}
