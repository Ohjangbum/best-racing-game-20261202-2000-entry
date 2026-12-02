// Ember Circuit — every number a designer would tweak, in one place.
// The rest of the game reads its tuning, palette, car roster and track
// shape from here instead of hiding magic numbers inside the logic.

export const CANVAS_W = 1280;
export const CANVAS_H = 720;

export const LAPS = 5;
export const ROAD_HALF = 60; // asphalt half-width, in pixels
export const OFFTRACK_D = 60; // past the asphalt edge the car is on grass
export const WALL_D = 68; // centreline distance where the wall bites
export const STEP_DT = 1 / 120; // fixed physics step

// The circuit: 13 control points, in driving order, for a closed
// Catmull-Rom loop. A top straight, a right side, a tight bottom-right
// hairpin, a bottom straight, then a gentle S-shaped sweeper back up
// the left side to the start line.
export const CONTROL_POINTS = [
  [300, 150], [650, 120], [1000, 160], [1105, 330], [1090, 480],
  [1110, 540], [1090, 630], [700, 625], [420, 600], [350, 480],
  [290, 450], [190, 420], [185, 300],
];

export const PHYSICS = {
  engineAccel: 780, // px/s^2 at full throttle
  brakeAccel: 980, // px/s^2 when the brakes are on
  reverseAccel: 520, // px/s^2 backing up
  reverseMax: 170, // fastest reverse speed, px/s
  drag: 0.35, // linear drag on the road, per second
  offTrackDrag: 4.1, // extra drag on grass, per second
  offTrackCap: 230, // fastest the car may go on grass, px/s
  steerAuthoritySpeed: 130, // px/s at which steering reaches full bite
};

// The three cars the player can pick on the title screen.
export const PLAYER_CARS = [
  { key: 'comet', name: 'COMET', number: 7, color: '#e23b3b', dark: '#8f1d1d', topSpeed: 460, steerRate: 4.6, grip: 7.0, blurb: 'Balanced' },
  { key: 'veloce', name: 'VELOCE', number: 12, color: '#f2c200', dark: '#9a7d00', topSpeed: 510, steerRate: 4.2, grip: 5.5, blurb: 'Fastest' },
  { key: 'terra', name: 'TERRA', number: 23, color: '#1fb6a6', dark: '#0e6e64', topSpeed: 430, steerRate: 5.0, grip: 9.5, blurb: 'Best grip' },
];

// The three AI rivals. Pace scales their top speed; line is how far off
// the centreline each one prefers to run, so the field spreads out.
export const AI_CARS = [
  { name: 'NOVA', number: 4, color: '#2f6df6', dark: '#1a3f9e', topSpeed: 470, steerRate: 4.5, grip: 7.0, pace: 0.99, line: -16 },
  { name: 'ORBIT', number: 17, color: '#8b46e8', dark: '#542a96', topSpeed: 460, steerRate: 4.5, grip: 7.0, pace: 0.96, line: 18 },
  { name: 'BLAZE', number: 33, color: '#f07d1a', dark: '#9a4d08', topSpeed: 450, steerRate: 4.5, grip: 7.0, pace: 0.93, line: -6 },
];

export const COUNTDOWN = {
  lightTime: 0.7, // seconds each starting light stays on
  goTime: 0.3, // seconds the green lights hold before the race starts
};

export const PALETTE = {
  grassA: '#57a047',
  grassB: '#4c9440',
  asphalt: '#3d4149',
  shoulder: '#26292f',
  edgeLine: '#e8e8e8',
  centreLine: '#f5c542',
  hudBg: 'rgba(12, 16, 20, 0.72)',
  hudText: '#ffffff',
  hudDim: '#c8ccd2',
  hudAccent: '#ffc93c',
  panelBg: 'rgba(14, 18, 24, 0.88)',
  smoke: '#cfcfcf',
  spark: '#ffb347',
};
