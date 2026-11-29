// Keyboard and pointer input for Emberkeep. Held keys move; one-shot presses
// (swing, eat, cook, build, pause) are queued as flags and taken once by the
// loop, so a press between two frames is never lost and never counted twice.
// The mouse position is kept in world coordinates (the renderer converts it).
export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;

const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);

export function createInput(canvas, toWorld) {
  const held = { up: false, down: false, left: false, right: false };
  let swing = false;
  let aimAngle = -Math.PI / 2;
  let eatBerry = false;
  let eatRoast = false;
  let cook = false;
  let buildKind = null;
  let place = false;
  let cancel = false;
  let actions = 0;
  let mouseX = 0;
  let mouseY = 0;

  function updateMouse(event) {
    const rect = canvas.getBoundingClientRect();
    const w = toWorld(event.clientX - rect.left, event.clientY - rect.top);
    mouseX = w.x;
    mouseY = w.y;
    aimAngle = Math.atan2(mouseY - (window.__emberkeepPlayerY ?? mouseY), mouseX - (window.__emberkeepPlayerX ?? mouseX));
  }

  window.addEventListener('keydown', (event) => {
    if (UP.has(event.code)) held.up = true;
    else if (DOWN.has(event.code)) held.down = true;
    else if (LEFT.has(event.code)) held.left = true;
    else if (RIGHT.has(event.code)) held.right = true;
    else if (event.code === 'Space') {
      // Space both starts the game (title / game-over) and swings the axe
      // (in play, where ACTION_CONFIRM has no effect).
      if (!event.repeat) { swing = true; actions |= ACTION_CONFIRM; }
    }
    else if (event.code === 'KeyQ') { if (!event.repeat) eatBerry = true; }
    else if (event.code === 'KeyF') { if (!event.repeat) eatRoast = true; }
    else if (event.code === 'KeyC') { if (!event.repeat) cook = true; }
    else if (event.code === 'Digit1') { if (!event.repeat) buildKind = 'campfire'; }
    else if (event.code === 'Digit2') { if (!event.repeat) buildKind = 'wall'; }
    else if (event.code === 'Digit3') { if (!event.repeat) buildKind = 'spikes'; }
    else if (event.code === 'Digit4') { if (!event.repeat) buildKind = 'torch'; }
    else if (event.code === 'Enter') { if (!event.repeat) actions |= ACTION_CONFIRM; }
    else if (event.code === 'KeyP' || event.code === 'Escape') {
      if (!event.repeat) {
        if (event.code === 'Escape') cancel = true;
        actions |= ACTION_PAUSE;
      }
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (UP.has(event.code)) held.up = false;
    else if (DOWN.has(event.code)) held.down = false;
    else if (LEFT.has(event.code)) held.left = false;
    else if (RIGHT.has(event.code)) held.right = false;
  });
  window.addEventListener('blur', () => {
    held.up = held.down = held.left = held.right = false;
  });
  canvas.addEventListener('pointermove', updateMouse);
  canvas.addEventListener('pointerdown', (event) => {
    updateMouse(event);
    if (event.button === 0) {
      // A click swings the axe, or places the ghost building when one is out.
      if (window.__emberkeepGhost) place = true;
      else swing = true;
    } else if (event.button === 2) cancel = true;
    event.preventDefault();
  });
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    held,
    takeStep() {
      const taken = {
        up: held.up, down: held.down, left: held.left, right: held.right,
        swing, aimAngle, eatBerry, eatRoast, cook, buildKind, place, cancel,
        mouseX, mouseY,
      };
      swing = false; eatBerry = false; eatRoast = false; cook = false;
      buildKind = null; place = false; cancel = false;
      return taken;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    mouse() { return { x: mouseX, y: mouseY }; },
  };
}
