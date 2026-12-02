// Keyboard and mouse: arrows or WASD to drive, Space or Enter to
// confirm, P or Escape to pause, a click to confirm too. Edge presses
// (confirm, pause, turn) are queued once per key press so the game can
// consume them exactly once.

const GAME_KEYS = [
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'Enter', 'KeyP', 'Escape',
];

export function createInput(canvas) {
  const held = new Set();
  let confirmQueued = false;
  let pauseQueued = false;
  let leftQueued = false;
  let rightQueued = false;
  let click = null;

  function onKeyDown(e) {
    if (!GAME_KEYS.includes(e.code)) return;
    e.preventDefault();
    if (e.repeat) return;
    held.add(e.code);
    if (e.code === 'Space' || e.code === 'Enter') confirmQueued = true;
    if (e.code === 'KeyP' || e.code === 'Escape') pauseQueued = true;
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') leftQueued = true;
    if (e.code === 'ArrowRight' || e.code === 'KeyD') rightQueued = true;
  }

  function onKeyUp(e) {
    held.delete(e.code);
  }

  function onMouseDown(e) {
    const rect = canvas.getBoundingClientRect();
    click = { x: e.clientX - rect.left, y: e.clientY - rect.top };
    confirmQueued = true;
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousedown', onMouseDown);

  return {
    // Driving axes from whatever keys are held right now.
    axes() {
      const up = held.has('ArrowUp') || held.has('KeyW');
      const down = held.has('ArrowDown') || held.has('KeyS');
      const left = held.has('ArrowLeft') || held.has('KeyA');
      const right = held.has('ArrowRight') || held.has('KeyD');
      return {
        throttle: up ? 1 : down ? -1 : 0,
        steer: left ? -1 : right ? 1 : 0,
      };
    },
    consumeConfirm() {
      const c = confirmQueued;
      confirmQueued = false;
      return c;
    },
    consumePause() {
      const c = pauseQueued;
      pauseQueued = false;
      return c;
    },
    consumeLeft() {
      const c = leftQueued;
      leftQueued = false;
      return c;
    },
    consumeRight() {
      const c = rightQueued;
      rightQueued = false;
      return c;
    },
    consumeClick() {
      const c = click;
      click = null;
      return c;
    },
  };
}
