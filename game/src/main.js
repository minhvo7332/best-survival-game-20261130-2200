// Emberkeep — the main loop. Owns the screen state machine (title,
// play, pause, game over, victory), turns device input into the
// world's abstract input, drains world events into sound, and exposes
// a small hook (window.__ember) so automated playtests can inspect
// the live game.

import { CFG, BUILD_KEYS } from './config.js';
import { createWorld, stepWorld, buildAt, canAfford } from './world.js';
import { createRenderer } from './render.js';
import { createInput, moveVector } from './input.js';
import { ensureAudio, playSfx } from './audio.js';
import { stageScene, SHOT_NAMES } from './shots.js';

const BEST_KEY = 'emberkeep-best-score';

function loadBest() {
  try {
    return Number(window.localStorage.getItem(BEST_KEY) || 0) || 0;
  } catch {
    return 0;
  }
}

function saveBest(n) {
  try {
    window.localStorage.setItem(BEST_KEY, String(n));
  } catch {
    // Private mode or no storage: the best score just does not persist.
  }
}

function boot() {
  const canvas = document.getElementById('game');
  const params = new URLSearchParams(window.location.search);
  const shotName = params.get('shot');
  const shotMode = shotName && SHOT_NAMES.includes(shotName);

  const renderer = createRenderer(canvas);
  const input = createInput(canvas);

  let staged = null;
  let world;
  let screen = 'title';
  if (shotMode) {
    staged = stageScene(shotName, Number(params.get('seed') || 7));
    world = staged.world;
    screen = 'play';
  } else {
    world = createWorld(7);
  }

  let best = loadBest();
  let selected = null;
  let last = performance.now();

  function fitCanvas() {
    const w = Math.min(window.innerWidth, 1600);
    const h = Math.min(window.innerHeight, 1000);
    canvas.width = w;
    canvas.height = h;
  }
  fitCanvas();
  window.addEventListener('resize', fitCanvas);

  function startGame() {
    ensureAudio();
    world = createWorld((Math.random() * 1e9) | 0);
    screen = 'play';
    selected = null;
  }

  function restart() {
    startGame();
  }

  function mouseWorld() {
    const vw = canvas.width;
    const vh = canvas.height;
    return renderer.screenToWorld(world, vw, vh, input.mouseX, input.mouseY);
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
    last = now;

    if (!shotMode) {
      // --- global keys.
      if (input.wasPressed('KeyP') && (screen === 'play' || screen === 'paused')) {
        screen = screen === 'play' ? 'paused' : 'play';
      }
      if (screen === 'title' && (input.wasPressed('Space') || input.clicked)) {
        startGame();
      } else if ((screen === 'over' || screen === 'win') && (input.wasPressed('Space') || input.clicked)) {
        restart();
      }

      if (screen === 'play') {
        // Build selection: 1-4, Esc / right-click cancels.
        BUILD_KEYS.forEach((type, i) => {
          if (input.wasPressed(`Digit${i + 1}`)) selected = selected === type ? null : type;
        });
        if (input.wasPressed('Escape') || input.rightClicked) selected = null;

        const mv = moveVector(input);
        const mw = mouseWorld();
        const winput = { mx: mv.mx, my: mv.my };
        // Aim the keeper at the mouse when it has moved away from them.
        if (Math.hypot(mw.x - world.player.x, mw.y - world.player.y) > 60) {
          winput.aim = Math.atan2(mw.y - world.player.y, mw.x - world.player.x);
        }
        if (input.clicked) {
          if (selected) {
            const res = buildAt(world, selected, mw.x, mw.y);
            if (res.ok) selected = null;
          } else {
            winput.swing = true;
          }
        } else if (input.wasPressed('Space') || input.mouseDown) {
          winput.swing = true;
        }
        if (input.wasPressed('KeyQ')) winput.eat = true;
        if (input.wasPressed('KeyF')) winput.roast = true;
        if (input.wasPressed('KeyC')) winput.cook = true;

        stepWorld(world, dt, winput);

        // World events become sounds.
        for (const ev of world.events) playSfx(ev);
        world.events.length = 0;

        if (world.over) {
          screen = world.won ? 'win' : 'over';
          if (world.score > best) {
            best = world.score;
            saveBest(best);
          }
        }
      }
    }

    const view = {
      screen,
      selected: shotMode ? staged.selected : selected,
      mouseWorld: shotMode ? staged.ghost : mouseWorld(),
      best,
    };
    // In shot mode the world is frozen; the renderer still animates
    // flames and embers from its own clock.
    renderer.render(world, view, shotMode ? dt : screen === 'play' ? dt : dt);
    input.endFrame();

    // Test hook: the live world, screen and selection, read-only use.
    window.__ember = { world, screen, selected, best };
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
