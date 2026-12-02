// Everything the player sees: the whole circuit from above, the cars, the
// skid marks and particles, and a HUD that stays off the road — lap counter,
// speed, time, position and best lap, all big enough to read when the
// screenshot is shrunk to a contact sheet.
import { FIELD, FONT, HALF_WIDTH, KMH, LAPS, PALETTE, PLAYER_CARS } from './config.js';
import { CAR_LENGTH, CAR_WIDTH } from './car.js';
import { START_DIST, TRACK_LENGTH, curvatureAt, pointAt, project, samples } from './track.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_RESULTS = 'results';

/** Decorations, placed once with a fixed seed so every run looks the same. */
function buildDecorations() {
  let seed = 20261203;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) | 0;
    return ((seed >>> 0) / 4294967296);
  };
  const trees = [];
  for (let i = 0; i < 90; i += 1) {
    const x = 40 + rand() * (FIELD.width - 80);
    const y = 40 + rand() * (FIELD.height - 80);
    if (Math.abs(project(x, y).lateral) < HALF_WIDTH + 46) continue;
    trees.push({ x, y, r: 9 + rand() * 9 });
  }
  return { trees };
}

const DECOR = buildDecorations();

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function formatTime(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '--:--.-';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${String(m).padStart(2, '0')}:${s.toFixed(1).padStart(4, '0')}`;
}

function drawTrack(ctx) {
  const t = samples();
  // Grass with mow stripes.
  ctx.fillStyle = PALETTE.grass;
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.fillStyle = PALETTE.grassDark;
  for (let y = 0; y < FIELD.height; y += 96) ctx.fillRect(0, y, FIELD.width, 48);
  ctx.fillStyle = PALETTE.grassLight;
  for (let x = 0; x < FIELD.width; x += 128) ctx.fillRect(x, 0, 64, FIELD.height);

  // Asphalt ribbon: draw the centreline as a thick line, twice (dark base,
  // then the road), so the edges stay smooth around the corners.
  const trace = (width, style) => {
    ctx.strokeStyle = style;
    ctx.lineWidth = width;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(t.xs[0], t.ys[0]);
    for (let i = 1; i < t.count; i += 1) ctx.lineTo(t.xs[i], t.ys[i]);
    ctx.closePath();
    ctx.stroke();
  };
  trace(HALF_WIDTH * 2 + 10, PALETTE.asphaltDark);
  trace(HALF_WIDTH * 2, PALETTE.asphalt);

  // White edge lines.
  for (const side of [-1, 1]) {
    ctx.strokeStyle = PALETTE.edge;
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < t.count; i += 1) {
      const x = t.xs[i] + -t.ty[i] * side * (HALF_WIDTH - 5);
      const y = t.ys[i] + t.tx[i] * side * (HALF_WIDTH - 5);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.stroke();
  }

  // Red/white curbs where the track bends hard.
  for (let i = 0; i < t.count; i += 6) {
    const d = t.cum[i];
    if (Math.abs(curvatureAt(d)) < 0.0045) continue;
    const turn = curvatureAt(d) > 0 ? 1 : -1;
    const x = t.xs[i] + -t.ty[i] * turn * (HALF_WIDTH + 2);
    const y = t.ys[i] + t.tx[i] * turn * (HALF_WIDTH + 2);
    ctx.fillStyle = Math.floor(i / 6) % 2 === 0 ? PALETTE.curbRed : PALETTE.curbWhite;
    ctx.beginPath();
    ctx.arc(x, y, 6, 0, Math.PI * 2);
    ctx.fill();
  }

  // Dashed centre line.
  ctx.strokeStyle = PALETTE.centreDash;
  ctx.lineWidth = 3;
  ctx.setLineDash([18, 22]);
  ctx.beginPath();
  ctx.moveTo(t.xs[0], t.ys[0]);
  for (let i = 1; i < t.count; i += 1) ctx.lineTo(t.xs[i], t.ys[i]);
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);

  // Start/finish: a checkered band across the road, with FINISH painted on.
  const s = pointAt(START_DIST);
  ctx.save();
  ctx.translate(s.x, s.y);
  ctx.rotate(Math.atan2(s.ty, s.tx));
  const cell = 15;
  for (let row = 0; row < 2; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      ctx.fillStyle = (row + col) % 2 === 0 ? PALETTE.checkerA : PALETTE.checkerB;
      ctx.fillRect(-cell + row * cell, -HALF_WIDTH + col * cell, cell, cell);
    }
  }
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 22px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FINISH', 56, 0);
  ctx.restore();
}

function drawDecorations(ctx) {
  // Trees outside the track.
  for (const tree of DECOR.trees) {
    ctx.fillStyle = PALETTE.tree;
    ctx.beginPath();
    ctx.arc(tree.x, tree.y, tree.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.treeLight;
    ctx.beginPath();
    ctx.arc(tree.x - 3, tree.y - 3, tree.r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  // Grandstand beside the top straight, with a crowd of dots. It sits above
  // the track, clear of the HUD panels (lap left, position centre).
  ctx.fillStyle = PALETTE.grandstand;
  roundRect(ctx, 250, 48, 220, 34, 6);
  ctx.fill();
  for (let i = 0; i < 26; i += 1) {
    ctx.fillStyle = ['#f2c94c', '#e5484d', '#3b82f6', '#f5f5f5'][i % 4];
    ctx.fillRect(258 + (i % 13) * 16, 56 + Math.floor(i / 13) * 14, 8, 8);
  }
}

function drawSkids(ctx, skids) {
  ctx.fillStyle = 'rgba(20, 20, 24, 0.35)';
  for (const s of skids) {
    ctx.globalAlpha = Math.min(0.5, (s.life / 22) * 0.5);
    ctx.beginPath();
    ctx.arc(s.x, s.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawParticles(ctx, particles) {
  for (const p of particles) {
    const a = Math.max(0, p.life / p.maxLife);
    if (p.kind === 'spark') {
      ctx.fillStyle = PALETTE.spark;
      ctx.globalAlpha = a;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    } else {
      ctx.fillStyle = p.kind === 'smoke' ? PALETTE.smoke : PALETTE.dust;
      ctx.globalAlpha = a * 0.7;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawCar(ctx, car, isPlayer) {
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.rotate(car.angle);
  if (isPlayer) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Body.
  ctx.fillStyle = car.dark;
  roundRect(ctx, -CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 - 1, CAR_LENGTH + 4, CAR_WIDTH + 2, 7);
  ctx.fill();
  ctx.fillStyle = car.color;
  roundRect(ctx, -CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 6);
  ctx.fill();
  // Nose stripe and windshield.
  ctx.fillStyle = 'rgba(255, 255, 255, 0.75)';
  ctx.fillRect(2, -3, CAR_LENGTH / 2 - 2, 6);
  ctx.fillStyle = '#1b2430';
  roundRect(ctx, -4, -CAR_WIDTH / 2 + 3, 12, CAR_WIDTH - 6, 3);
  ctx.fill();
  // Rear wing.
  ctx.fillStyle = car.dark;
  ctx.fillRect(-CAR_LENGTH / 2 - 1, -CAR_WIDTH / 2 - 3, 5, CAR_WIDTH + 6);
  // Number on the roof.
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-2, 0, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#111111';
  ctx.font = `bold 9px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(car.number), -2, 0.5);
  // Headlights.
  ctx.fillStyle = '#fff8c9';
  ctx.fillRect(CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 + 2, 3, 4);
  ctx.fillRect(CAR_LENGTH / 2 - 2, CAR_WIDTH / 2 - 6, 3, 4);
  ctx.restore();
}

function panel(ctx, x, y, w, h) {
  ctx.fillStyle = PALETTE.panel;
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1;
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  ctx.stroke();
}

function drawHUD(ctx, world, bestLap) {
  const { player, time } = world.state;
  const lap = Math.min(player.lap, LAPS);
  const kmh = Math.max(0, Math.round(Math.abs(player.speed) * KMH));
  const order = world.positions();
  const place = order.indexOf(player) + 1;

  // Top-left: lap and race time.
  panel(ctx, 16, 14, 210, 74);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 30px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(`LAP ${lap}/${LAPS}`, 32, 48);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `17px ${FONT}`;
  ctx.fillText(`TIME ${formatTime(time)}`, 32, 74);

  // Top-centre: position badge.
  panel(ctx, FIELD.width / 2 - 62, 14, 124, 74);
  ctx.fillStyle = PALETTE.accent;
  ctx.font = `bold 34px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText(`P${place}`, FIELD.width / 2, 52);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `15px ${FONT}`;
  ctx.fillText(`of ${world.state.cars.length}`, FIELD.width / 2, 74);

  // Top-right: speed and best lap.
  panel(ctx, FIELD.width - 226, 14, 210, 74);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 34px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.fillText(`${kmh}`, FIELD.width - 76, 52);
  ctx.font = `17px ${FONT}`;
  ctx.fillText('km/h', FIELD.width - 32, 52);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `15px ${FONT}`;
  ctx.fillText(`BEST ${formatTime(bestLap || world.state.bestLap)}`, FIELD.width - 32, 74);

  // Bottom-centre: lap progress strip, one dot per car.
  const barX = FIELD.width / 2 - 170;
  const barY = FIELD.height - 30;
  panel(ctx, barX, barY - 8, 340, 26);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `12px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText('LAP', barX + 10, barY + 9);
  const trackX = barX + 44;
  const trackW = 340 - 54;
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(trackX, barY + 5);
  ctx.lineTo(trackX + trackW, barY + 5);
  ctx.stroke();
  for (const car of world.state.cars) {
    const f = ((car.progress % TRACK_LENGTH) + TRACK_LENGTH) % TRACK_LENGTH / TRACK_LENGTH;
    ctx.fillStyle = car.color;
    ctx.beginPath();
    ctx.arc(trackX + f * trackW, barY + 5, car === player ? 6 : 4.5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawCountdown(ctx, countdown) {
  const lights = countdown > 2.2 ? 0 : countdown > 1.2 ? 1 : countdown > 0.2 ? 2 : 3;
  // The lights sit in the open infield below the top straight, clear of the
  // finish line and the HUD.
  const cx = FIELD.width / 2;
  const cy = 260;
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, cx - 110, cy - 34, 220, 68, 12);
  ctx.fill();
  for (let i = 0; i < 3; i += 1) {
    ctx.fillStyle = i < lights ? '#e5484d' : '#3a3f47';
    ctx.beginPath();
    ctx.arc(cx - 56 + i * 56, cy, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.25)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  if (lights === 3) {
    ctx.fillStyle = '#58d68d';
    ctx.font = `bold 44px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('GO!', cx, cy + 92);
  }
}

function drawTitle(ctx, carIndex) {
  ctx.fillStyle = 'rgba(10, 14, 20, 0.55)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.fillStyle = PALETTE.accent;
  ctx.font = `bold 64px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('EMBER CIRCUIT', FIELD.width / 2, 150);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `24px ${FONT}`;
  ctx.fillText('Sunset Grand Prix  •  5 laps  •  4 cars', FIELD.width / 2, 190);
  // Car select: three cards, the chosen one lifted.
  const cardW = 220;
  const cardH = 150;
  const gap = 26;
  const totalW = cardW * 3 + gap * 2;
  const startX = (FIELD.width - totalW) / 2;
  const y = 250;
  for (let i = 0; i < PLAYER_CARS.length; i += 1) {
    const car = PLAYER_CARS[i];
    const x = startX + i * (cardW + gap);
    const chosen = i === carIndex;
    ctx.fillStyle = chosen ? 'rgba(242, 201, 76, 0.22)' : PALETTE.panel;
    ctx.strokeStyle = chosen ? PALETTE.accent : PALETTE.panelEdge;
    ctx.lineWidth = chosen ? 3 : 1;
    roundRect(ctx, x, y, cardW, cardH, 12);
    ctx.fill();
    ctx.stroke();
    // Car silhouette on the card.
    ctx.save();
    ctx.translate(x + cardW / 2, y + 62);
    ctx.fillStyle = car.dark;
    roundRect(ctx, -52, -14, 104, 28, 8);
    ctx.fill();
    ctx.fillStyle = car.color;
    roundRect(ctx, -48, -11, 96, 22, 7);
    ctx.fill();
    ctx.fillStyle = '#1b2430';
    roundRect(ctx, -12, -8, 24, 16, 3);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-4, 0, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#111111';
    ctx.font = 'bold 10px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(car.number), -4, 1);
    ctx.restore();
    ctx.fillStyle = PALETTE.text;
    ctx.font = `bold 22px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText(car.name, x + cardW / 2, y + 112);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `15px ${FONT}`;
    ctx.fillText(car.title, x + cardW / 2, y + 134);
  }
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 22px ${FONT}`;
  ctx.fillText('← → choose car    •    ENTER / CLICK to start', FIELD.width / 2, 470);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `17px ${FONT}`;
  ctx.fillText('↑ accelerate    ↓ brake / reverse    ← → steer    •    P pause', FIELD.width / 2, 502);
  ctx.fillText('Brake early for the hairpin. Grass is slow. Beat the field.', FIELD.width / 2, 530);
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(10, 14, 20, 0.6)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 48px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('PAUSED', FIELD.width / 2, FIELD.height / 2 - 8);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `20px ${FONT}`;
  ctx.fillText('P / ESC to resume', FIELD.width / 2, FIELD.height / 2 + 30);
}

function ordinal(n) {
  if (n === 1) return '1st';
  if (n === 2) return '2nd';
  if (n === 3) return '3rd';
  return `${n}th`;
}

function drawResults(ctx, world) {
  const r = world.state.results;
  // Guard: drawResults is only called once results exist, but a staged
  // shot or a future caller must never crash on a missing results object.
  if (!r || !Array.isArray(r.order)) return;
  ctx.fillStyle = 'rgba(10, 14, 20, 0.62)';
  ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  const w = 460;
  const h = 330;
  const x = (FIELD.width - w) / 2;
  const y = (FIELD.height - h) / 2;
  panel(ctx, x, y, w, h);
  ctx.fillStyle = PALETTE.accent;
  ctx.font = `bold 30px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('🏁  RACE COMPLETE', FIELD.width / 2, y + 48);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 40px ${FONT}`;
  ctx.fillText(`${ordinal(r.playerPlace)} place`, FIELD.width / 2, y + 100);
  ctx.font = `20px ${FONT}`;
  ctx.fillStyle = PALETTE.muted;
  ctx.fillText(`Total time  ${formatTime(r.totalTime)}`, FIELD.width / 2, y + 136);
  ctx.fillText(`Best lap  ${formatTime(r.bestLap)}`, FIELD.width / 2, y + 164);
  // Standings.
  ctx.textAlign = 'left';
  ctx.font = `18px ${FONT}`;
  for (let i = 0; i < r.order.length; i += 1) {
    const row = r.order[i];
    const rowY = y + 196 + i * 26;
    ctx.fillStyle = row.color;
    ctx.beginPath();
    ctx.arc(x + 56, rowY - 6, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.fillText(`${i + 1}.  ${row.name}  #${row.number}`, x + 76, rowY);
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.muted;
    ctx.fillText(row.finished ? formatTime(row.time) : 'racing', x + w - 40, rowY);
    ctx.textAlign = 'left';
  }
  ctx.fillStyle = PALETTE.text;
  ctx.font = `bold 18px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('ENTER / CLICK — race again', FIELD.width / 2, y + h - 18);
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const scale = canvas.width / FIELD.width;

  function draw(world, screen, carIndex, bestLap) {
    ctx.save();
    ctx.scale(scale, scale);
    drawTrack(ctx);
    drawDecorations(ctx);
    drawSkids(ctx, world.state.skids);
    drawParticles(ctx, world.state.particles);
    for (const car of world.state.cars) drawCar(ctx, car, car === world.state.player);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
      drawHUD(ctx, world, bestLap);
      if (world.state.phase === 'countdown') drawCountdown(ctx, world.state.countdown);
    }
    if (screen === SCREEN_TITLE) drawTitle(ctx, carIndex);
    else if (screen === SCREEN_PAUSED) drawPaused(ctx);
    else if (screen === SCREEN_RESULTS) drawResults(ctx, world);
    ctx.restore();
  }

  return { draw };
}
