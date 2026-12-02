// Everything the player sees, drawn on one canvas: grass and trees,
// the grandstand, the road with its start line, cars, smoke and sparks,
// the HUD, the countdown lights, and the title, pause and results
// screens. No images and no fonts are loaded: every shape is drawn.

import { CANVAS_W, CANVAS_H, LAPS, PLAYER_CARS, PALETTE } from './config.js';
import { forwardSpeed } from './car.js';

const TAU = Math.PI * 2;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function formatTime(t) {
  if (t === null || t === undefined || !Number.isFinite(t)) return '--:--.-';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return String(m).padStart(2, '0') + ':' + s.toFixed(1).padStart(4, '0');
}

function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return n + 'th';
}

// Title-screen car cards, so main.js can tell which card a click hit.
export const CARD_W = 240;
export const CARD_H = 180;
export const CARD_Y = 250;

export function titleCardAt(x, y) {
  if (y < CARD_Y || y > CARD_Y + CARD_H) return -1;
  const total = 3 * CARD_W + 2 * 30;
  const startX = (CANVAS_W - total) / 2;
  for (let i = 0; i < 3; i++) {
    const cx = startX + i * (CARD_W + 30);
    if (x >= cx && x <= cx + CARD_W) return i;
  }
  return -1;
}

// One car, drawn from above, nose pointing right, at any scale.
function drawCarShape(ctx, x, y, angle, spec, scale, isPlayer) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  if (isPlayer) {
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, TAU);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }
  // Soft shadow under the car.
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
  roundRect(ctx, -15, -6, 34, 20, 6);
  ctx.fill();
  // Rear wing, body, nose.
  ctx.fillStyle = spec.dark;
  roundRect(ctx, -18, -10, 6, 20, 2);
  ctx.fill();
  ctx.fillStyle = spec.color;
  roundRect(ctx, -16, -9, 32, 18, 7);
  ctx.fill();
  ctx.fillStyle = spec.dark;
  roundRect(ctx, 12, -8, 5, 16, 2);
  ctx.fill();
  // Cockpit and the number plate.
  ctx.fillStyle = '#20242c';
  roundRect(ctx, -4, -6, 11, 12, 4);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 0, 8.5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = '#1c1e24';
  ctx.font = 'bold 11px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(spec.number), 0, 0.5);
  ctx.restore();
}

function drawTrack(ctx, world) {
  const pts = world.track.pathPoints(2);
  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
  ctx.closePath();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  // Shoulder, then white edge lines, then asphalt, then the centre dashes.
  ctx.lineWidth = 128;
  ctx.strokeStyle = PALETTE.shoulder;
  ctx.stroke();
  ctx.lineWidth = 120;
  ctx.strokeStyle = PALETTE.edgeLine;
  ctx.stroke();
  ctx.lineWidth = 112;
  ctx.strokeStyle = PALETTE.asphalt;
  ctx.stroke();
  ctx.setLineDash([20, 26]);
  ctx.lineWidth = 3;
  ctx.strokeStyle = PALETTE.centreLine;
  ctx.stroke();
  ctx.setLineDash([]);

  // The start line: a checkered band across the road at s = 0, with
  // FINISH painted on the asphalt just past it.
  const start = world.track.pointAt(0);
  const tx = Math.cos(start.angle);
  const ty = Math.sin(start.angle);
  const nx = -ty;
  const ny = tx;
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 8; c++) {
      const cx = start.x + tx * (r - 0.5) * 15 + nx * (c - 3.5) * 15;
      const cy = start.y + ty * (r - 0.5) * 15 + ny * (c - 3.5) * 15;
      ctx.fillStyle = (r + c) % 2 === 0 ? '#ffffff' : '#141414';
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(start.angle);
      ctx.fillRect(-7.5, -7.5, 15, 15);
      ctx.restore();
    }
  }
  const word = world.track.pointAt(58);
  ctx.save();
  ctx.translate(word.x, word.y);
  ctx.rotate(word.angle);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 21px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FINISH', 0, 0);
  ctx.restore();
}

function drawDecor(ctx, world) {
  const { trees, grandstand } = world.decor;
  for (const t of trees) {
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    ctx.beginPath();
    ctx.arc(t.x + 3, t.y + 4, t.r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = t.shade > 0.5 ? '#2f7a2e' : '#3a8a34';
    ctx.beginPath();
    ctx.arc(t.x, t.y, t.r, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.10)';
    ctx.beginPath();
    ctx.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.45, 0, TAU);
    ctx.fill();
  }
  // The grandstand: a roof with a checkered trim and rows of seats.
  const g = grandstand;
  ctx.fillStyle = '#5a4632';
  ctx.fillRect(g.x, g.y + g.h - 6, g.w, 6);
  ctx.fillStyle = '#7a5c3e';
  ctx.fillRect(g.x, g.y + 12, g.w, g.h - 18);
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 22; c++) {
      const cols = ['#e23b3b', '#f2c200', '#2f6df6', '#e8e8e8'];
      ctx.fillStyle = cols[(r * 22 + c) % 4];
      ctx.fillRect(g.x + 6 + c * 9.5, g.y + 16 + r * 11, 6, 7);
    }
  }
  ctx.fillStyle = '#3a2f24';
  ctx.fillRect(g.x - 4, g.y, g.w + 8, 12);
  for (let c = 0; c < 14; c++) {
    ctx.fillStyle = c % 2 === 0 ? '#ffffff' : '#141414';
    ctx.fillRect(g.x - 4 + c * ((g.w + 8) / 14), g.y, (g.w + 8) / 14, 12);
  }
}

function drawCars(ctx, world) {
  for (const car of world.cars) {
    if (!car.isPlayer) drawCarShape(ctx, car.x, car.y, car.angle, car.spec, 1, false);
  }
  drawCarShape(ctx, world.player.x, world.player.y, world.player.angle, world.player.spec, 1, true);
}

function drawParticles(ctx, world) {
  for (const p of world.particles) {
    const f = p.life / p.maxLife;
    if (p.kind === 'smoke') {
      ctx.fillStyle = 'rgba(207, 207, 207,' + (0.55 * f).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1 + (1 - f) * 0.9), 0, TAU);
      ctx.fill();
    } else {
      ctx.fillStyle = PALETTE.spark;
      ctx.globalAlpha = f;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      ctx.globalAlpha = 1;
    }
  }
}

function drawSkids(ctx, world) {
  if (world.skids.length === 0) return;
  ctx.strokeStyle = 'rgba(18, 18, 18, 0.35)';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  for (const s of world.skids) {
    ctx.moveTo(s.x1, s.y1);
    ctx.lineTo(s.x2, s.y2);
  }
  ctx.stroke();
}

function drawCountdownLights(ctx, world) {
  const state = world.countdownState();
  if (state === 'off') return;
  const cx = CANVAS_W / 2;
  const cy = 260;
  ctx.fillStyle = 'rgba(10, 14, 18, 0.82)';
  roundRect(ctx, cx - 105, cy - 33, 210, 66, 12);
  ctx.fill();
  for (let i = 0; i < 3; i++) {
    const lx = cx - 60 + i * 60;
    let fill = '#3a3f46';
    if (state === 'go') fill = '#34c759';
    else if (typeof state === 'number' && i < state) fill = '#ff3b30';
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(lx, cy, 21, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.hudBg;
  roundRect(ctx, x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function drawHUD(ctx, world) {
  const p = world.player;
  const speedKmh = Math.round(forwardSpeed(p) * 0.45);

  // Top left: lap and race time.
  panel(ctx, 16, 14, 216, 66);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 30px Arial, sans-serif';
  ctx.fillText('LAP ' + Math.min(p.lap, LAPS) + '/' + LAPS, 30, 44);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '16px Arial, sans-serif';
  ctx.fillText('TIME ' + formatTime(world.phase === 'racing' || world.phase === 'done' ? world.raceTime : 0), 30, 66);

  // Top centre: position badge.
  panel(ctx, CANVAS_W / 2 - 70, 14, 140, 66);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudAccent;
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.fillText('P' + world.playerPlace(), CANVAS_W / 2, 48);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '14px Arial, sans-serif';
  ctx.fillText('of 4', CANVAS_W / 2, 68);

  // Top right: speed and best lap.
  panel(ctx, CANVAS_W - 232, 14, 216, 66);
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.hudText;
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.fillText(String(speedKmh), CANVAS_W - 82, 48);
  ctx.font = '16px Arial, sans-serif';
  ctx.fillStyle = PALETTE.hudDim;
  ctx.fillText('km/h', CANVAS_W - 30, 46);
  ctx.textAlign = 'left';
  ctx.font = '14px Arial, sans-serif';
  ctx.fillText('BEST ' + formatTime(p.bestLap), CANVAS_W - 218, 68);

  // Bottom centre: lap-progress strip, one dot per car.
  const stripW = 440;
  const stripX = (CANVAS_W - stripW) / 2;
  const stripY = CANVAS_H - 46;
  panel(ctx, stripX, stripY, stripW, 30);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('LAP', stripX + 12, stripY + 20);
  const barX = stripX + 56;
  const barW = stripW - 70;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(barX, stripY + 15);
  ctx.lineTo(barX + barW, stripY + 15);
  ctx.stroke();
  for (const car of world.cars) {
    const lapFrac = (((car.s % world.track.length) + world.track.length) % world.track.length) / world.track.length;
    const frac = car.finished ? 1 : (Math.min(car.lap, LAPS) - 1 + lapFrac) / LAPS;
    const dx = barX + Math.max(0, Math.min(1, frac)) * barW;
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(dx, stripY + 15, 6, 0, TAU);
    ctx.fill();
    if (car.isPlayer) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
  }
}

function drawTitle(ctx, world) {
  ctx.fillStyle = 'rgba(8, 10, 14, 0.55)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudAccent;
  ctx.font = 'bold 64px Arial, sans-serif';
  ctx.fillText('EMBER CIRCUIT', CANVAS_W / 2, 150);
  ctx.fillStyle = '#ffffff';
  ctx.font = '20px Arial, sans-serif';
  ctx.fillText('S U N S E T   G R A N D   P R I X', CANVAS_W / 2, 190);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '16px Arial, sans-serif';
  ctx.fillText('5 laps · 4 cars · pick your machine', CANVAS_W / 2, 222);

  const total = 3 * CARD_W + 2 * 30;
  const startX = (CANVAS_W - total) / 2;
  PLAYER_CARS.forEach((spec, i) => {
    const cx = startX + i * (CARD_W + 30);
    const selected = i === world.selectedCar;
    ctx.fillStyle = 'rgba(14, 18, 24, 0.88)';
    roundRect(ctx, cx, CARD_Y, CARD_W, CARD_H, 14);
    ctx.fill();
    ctx.strokeStyle = selected ? PALETTE.hudAccent : 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = selected ? 3 : 2;
    ctx.stroke();
    drawCarShape(ctx, cx + CARD_W / 2, CARD_Y + 56, 0, spec, 1.35, false);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px Arial, sans-serif';
    ctx.fillText(spec.name, cx + CARD_W / 2, CARD_Y + 108);
    ctx.fillStyle = PALETTE.hudDim;
    ctx.font = '15px Arial, sans-serif';
    ctx.fillText('No. ' + spec.number + ' · ' + spec.blurb, cx + CARD_W / 2, CARD_Y + 134);
    ctx.fillText('Top speed ' + Math.round(spec.topSpeed * 0.45) + ' km/h', cx + CARD_W / 2, CARD_Y + 158);
    if (selected) {
      ctx.fillStyle = PALETTE.hudAccent;
      ctx.font = 'bold 14px Arial, sans-serif';
      ctx.fillText('▼ SELECTED', cx + CARD_W / 2, CARD_Y - 12);
    }
  });

  ctx.fillStyle = '#ffffff';
  ctx.font = '17px Arial, sans-serif';
  ctx.fillText('← → pick a car · ENTER or CLICK a card to race', CANVAS_W / 2, 480);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '15px Arial, sans-serif';
  ctx.fillText('Arrows / WASD to drive · P to pause · first to the line after 5 laps wins', CANVAS_W / 2, 508);
  if (world.bestStored && world.bestStored.lap) {
    ctx.fillStyle = PALETTE.hudAccent;
    ctx.font = 'bold 16px Arial, sans-serif';
    ctx.fillText('BEST LAP ' + formatTime(world.bestStored.lap) + '   ·   BEST TOTAL ' + formatTime(world.bestStored.total), CANVAS_W / 2, 544);
  }
}

function drawPause(ctx) {
  ctx.fillStyle = 'rgba(8, 10, 14, 0.55)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 52px Arial, sans-serif';
  ctx.fillText('PAUSED', CANVAS_W / 2, CANVAS_H / 2 - 10);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '18px Arial, sans-serif';
  ctx.fillText('P / ESC — resume', CANVAS_W / 2, CANVAS_H / 2 + 30);
}

function drawResults(ctx, world) {
  ctx.fillStyle = 'rgba(8, 10, 14, 0.6)';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  const r = world.result;
  const pw = 560;
  const ph = 430;
  const px = (CANVAS_W - pw) / 2;
  const py = 150;
  ctx.fillStyle = PALETTE.panelBg;
  roundRect(ctx, px, py, pw, ph, 16);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
  // A small checkered flag beside the heading.
  const fx = px + 92;
  const fy = py + 34;
  for (let rr = 0; rr < 3; rr++) {
    for (let cc = 0; cc < 4; cc++) {
      ctx.fillStyle = (rr + cc) % 2 === 0 ? '#ffffff' : '#141414';
      ctx.fillRect(fx + cc * 11, fy + rr * 11, 11, 11);
    }
  }
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.hudAccent;
  ctx.font = 'bold 38px Arial, sans-serif';
  ctx.fillText('RACE COMPLETE', CANVAS_W / 2 + 22, py + 62);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 46px Arial, sans-serif';
  ctx.fillText(ordinal(r.place) + ' place', CANVAS_W / 2, py + 128);
  ctx.fillStyle = PALETTE.hudDim;
  ctx.font = '20px Arial, sans-serif';
  ctx.fillText('Total time  ' + formatTime(r.totalTime), CANVAS_W / 2, py + 168);
  ctx.fillText('Best lap  ' + formatTime(r.bestLap), CANVAS_W / 2, py + 198);
  ctx.textAlign = 'left';
  ctx.font = '19px Arial, sans-serif';
  r.rows.forEach((row, i) => {
    const ry = py + 238 + i * 32;
    ctx.fillStyle = row.color;
    ctx.beginPath();
    ctx.arc(px + 76, ry - 6, 7, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(row.place + '.  ' + row.name + '  #' + row.number, px + 96, ry);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.hudDim;
    ctx.fillText(row.time === null ? 'racing' : formatTime(row.time), px + pw - 76, ry);
    ctx.textAlign = 'left';
  });
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 17px Arial, sans-serif';
  ctx.fillText('ENTER / CLICK — race again', CANVAS_W / 2, py + ph - 22);
}

export function drawWorld(ctx, world) {
  // Nothing to draw until the world has a player on the track.
  if (!world || !world.player || !world.track) return;
  // Grass with mown stripes.
  ctx.fillStyle = PALETTE.grassA;
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = PALETTE.grassB;
  for (let x = 0; x < CANVAS_W; x += 160) {
    ctx.fillRect(x, 0, 80, CANVAS_H);
  }
  drawDecor(ctx, world);
  drawTrack(ctx, world);
  drawSkids(ctx, world);
  drawCars(ctx, world);
  drawParticles(ctx, world);
  drawCountdownLights(ctx, world);
  if (world.screen !== 'title') drawHUD(ctx, world);
  if (world.screen === 'title') drawTitle(ctx, world);
  if (world.paused && world.screen === 'race') drawPause(ctx);
  if (world.screen === 'results' && world.result) drawResults(ctx, world);
}
