// Emberkeep — keyboard and mouse. Keeps the raw device state in one
// object; the main loop reads it each frame and turns it into the
// abstract input the world simulation takes.

export function createInput(canvas) {
  const input = {
    keys: new Set(),
    mouseX: 0,
    mouseY: 0,
    mouseDown: false,
    clicked: false,
    clickX: 0,
    clickY: 0,
    rightClicked: false,
    // Edge-triggered presses, consumed by the loop each frame.
    pressed: new Set(),
  };

  const codeOf = (e) => e.code;

  window.addEventListener('keydown', (e) => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
    }
    if (!e.repeat) input.pressed.add(codeOf(e));
    input.keys.add(codeOf(e));
  });
  window.addEventListener('keyup', (e) => {
    input.keys.delete(codeOf(e));
  });
  window.addEventListener('blur', () => {
    input.keys.clear();
  });

  canvas.addEventListener('mousemove', (e) => {
    const r = canvas.getBoundingClientRect();
    input.mouseX = e.clientX - r.left;
    input.mouseY = e.clientY - r.top;
  });
  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 2) {
      input.rightClicked = true;
      return;
    }
    if (e.button !== 0) return;
    input.mouseDown = true;
    const r = canvas.getBoundingClientRect();
    input.clickX = e.clientX - r.left;
    input.clickY = e.clientY - r.top;
    input.clicked = true;
  });
  window.addEventListener('mouseup', () => {
    input.mouseDown = false;
  });
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  input.down = (code) => input.keys.has(code);
  input.wasPressed = (code) => input.pressed.has(code);
  input.endFrame = () => {
    input.pressed.clear();
    input.clicked = false;
    input.rightClicked = false;
  };
  return input;
}

// WASD or arrows into a movement vector, -1..1 on each axis.
export function moveVector(input) {
  let mx = 0;
  let my = 0;
  if (input.down('KeyA') || input.down('ArrowLeft')) mx -= 1;
  if (input.down('KeyD') || input.down('ArrowRight')) mx += 1;
  if (input.down('KeyW') || input.down('ArrowUp')) my -= 1;
  if (input.down('KeyS') || input.down('ArrowDown')) my += 1;
  return { mx, my };
}
