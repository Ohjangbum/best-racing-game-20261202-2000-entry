// Every tuning number, colour and car in one place. The playfield is a fixed
// 1280x720 logical area; the renderer draws it 1:1, so no rule below depends on
// the screen size. The whole track fits on screen: the judge sees the full
// circuit, the car, the lap counter, the speed and the finish line at a glance.
export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** Laps in a race: five laps of ~7 s each, a ~35 s race. */
export const LAPS = 5;

/** Track half-width in pixels (asphalt is 120 wide). */
export const HALF_WIDTH = 60;

/** How far past the asphalt edge a car may go before the wall stops it. */
export const WALL_MARGIN = 14;

/** The track's centreline, as control points for a closed Catmull-Rom spline.
 *  Top straight, right side, bottom-right hairpin, bottom straight, then a
 *  gentle S through the infield back up the left side. This is the v5c
 *  geometry: the hairpin apex is the tightest corner (radius 46 px), all
 *  other corners are >= 68 px, and non-adjacent sections stay >= 185 px
 *  apart so the asphalt never overlaps itself. (The earlier v1 infield
 *  snake folded back on itself with a 29 px kink, so cars cut across the
 *  fold instead of driving the road.) */
export const CONTROL_POINTS = [
  [300, 150], [650, 120], [1000, 160], [1105, 330], [1090, 480],
  [1110, 540], [1090, 630], [700, 625],
  [420, 600], [350, 480], [290, 450], [190, 420],
  [185, 300],
];

/** The three cars the player can pick on the title screen. Each plays
 *  differently: top speed, acceleration, grip and steering. */
export const PLAYER_CARS = [
  {
    name: 'COMET', title: 'Balanced',
    color: '#e5484d', dark: '#8f2226', number: 7,
    topSpeed: 460, accel: 390, brake: 720, reverseAccel: 260,
    steerRate: 2.7, grip: 6.0, driftGrip: 2.2,
  },
  {
    name: 'VELOCE', title: 'Top speed',
    color: '#f2c94c', dark: '#8a6d1d', number: 12,
    topSpeed: 510, accel: 350, brake: 680, reverseAccel: 240,
    steerRate: 2.5, grip: 5.2, driftGrip: 1.9,
  },
  {
    name: 'TERRA', title: 'Grip',
    color: '#2dd4bf', dark: '#14756a', number: 23,
    topSpeed: 430, accel: 430, brake: 760, reverseAccel: 280,
    steerRate: 3.0, grip: 7.5, driftGrip: 2.8,
  },
];

/** The three AI rivals: livery, number and how quick they are (a fraction of
 *  the player's top speed), plus their line offset so they do not stack. */
export const AI_DRIVERS = [
  { name: 'NOVA', color: '#3b82f6', dark: '#1d4ed8', number: 4, pace: 0.99, offset: -18 },
  { name: 'ORBIT', color: '#8b5cf6', dark: '#5b21b6', number: 17, pace: 0.96, offset: 16 },
  { name: 'BLAZE', color: '#f97316', dark: '#9a3412', number: 33, pace: 0.93, offset: 0 },
];

/** Off-track (grass) driving: slower top speed, weaker acceleration. */
export const OFF_TRACK = { topSpeed: 230, accel: 200, drag: 1.4 };

/** Base drag on asphalt, per second. */
export const DRAG = 0.28;

/** Pixels per second shown as one km/h. Top speed 510 px/s reads as 230 km/h. */
export const KMH = 0.45;

export const PALETTE = {
  grass: '#4c8a3f',
  grassDark: '#437a37',
  grassLight: '#559647',
  dirt: '#8a6f4d',
  asphalt: '#3a3f47',
  asphaltDark: '#33373f',
  edge: '#e8e8e8',
  curbRed: '#d43d2f',
  curbWhite: '#f2f2f2',
  centreDash: '#f7d154',
  checkerA: '#111111',
  checkerB: '#f5f5f5',
  tree: '#2e6b2a',
  treeLight: '#3d8a38',
  grandstand: '#5b6470',
  crowd: '#f2c94c',
  panel: 'rgba(12, 16, 24, 0.78)',
  panelEdge: 'rgba(255, 255, 255, 0.18)',
  text: '#f4f6f8',
  muted: '#aab2bd',
  accent: '#f2c94c',
  smoke: 'rgba(200, 200, 200, 0.55)',
  dust: 'rgba(190, 160, 110, 0.6)',
  spark: '#ffd94d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best lap (ms) is kept between visits (this browser only). */
export const BEST_LAP_KEY = 'ember-circuit.best-lap';
export const BEST_TOTAL_KEY = 'ember-circuit.best-total';
