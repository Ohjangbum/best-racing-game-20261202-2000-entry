# Ember Circuit — Sunset Grand Prix

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Ohjangbum/best-racing-game-20261202-2000-entry/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Ohjangbum/best-racing-game-20261202-2000-entry/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

A complete original top-down 2D racing game that runs offline in a desktop
browser, built for make.fun's
[best-racing-game-20261202-2000](https://make.fun/bounty/best-racing-game-20261202-2000)
bounty ($100, top 50 share the prize).

## How it plays

Pick one of three cars and race 5 laps around Ember Circuit against three
AI rivals, from last on the grid.

- **COMET #7** (red) — balanced. **VELOCE #12** (yellow) — highest top
  speed. **TERRA #23** (teal) — best grip through the corners.
- Brake early for the hairpin: the AI reads the corner ahead and slows to
  what the bend allows. Run wide and the grass slows you down; touch the
  wall and you scrape along it at a cost, never a stop.
- Drift through the sweeper with the tail out — skid marks and smoke show
  it. Checkpoint gates at every quarter-lap mean there is no shortcut: a
  lap only counts after all four gates in order.
- **Win** by finishing 5 laps first. The results screen shows your place,
  total time, best lap and the full standings.

Controls: **↑ / W** accelerate, **↓ / S** brake / reverse, **← → / A D**
steer, **← →** choose a car on the title screen, **Space / Enter** start,
**P / Esc** pause, click = start / confirm.

## Play it

Serve `game/` with any static server (for example `node serve.ts`, then open
http://localhost:8080) and play in desktop Chrome. No network requests, no
build step, no libraries — plain HTML, CSS and JavaScript on canvas.

## Screenshots

- `screenshots/1-start.jpg` — the grid at the checkered finish line, countdown lights on
- `screenshots/2-play.jpg` — lap 2 at speed, mid-corner with the field close
- `screenshots/3-end.jpg` — results: place, total time, best lap, standings

The screenshots are real renders of the game's own code, staged deterministically
(`?shot=start|play|end&seed=1`, see `game/src/shots.js`).
