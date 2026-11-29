// Boot and the one loop: input is read every frame, the world advances in
// fixed 1/60 s steps (several in a slow frame, none in a fast one), the HUD
// in the page is synced, and the renderer paints what is there. The game
// moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the world. ?shot=day|night|build|boss (with &seed=N) stages
// that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot. window.__emberkeep.state() reports a
// summary for playtests.
import { BEST_KEY, BUILDINGS, BUILD_ORDER, DAY_LEN, NIGHT_LEN, NIGHTS_TO_WIN, STEP } from './config.js';
import { createWorld } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const hud = {
  day: document.getElementById('hud-day'),
  clock: document.getElementById('hud-clock'),
  hp: document.getElementById('hud-hp'),
  hpBar: document.getElementById('hud-hp-bar'),
  hunger: document.getElementById('hud-hunger'),
  hungerBar: document.getElementById('hud-hunger-bar'),
  warm: document.getElementById('hud-warm'),
  warmBar: document.getElementById('hud-warm-bar'),
  wood: document.getElementById('inv-wood'),
  stone: document.getElementById('inv-stone'),
  berry: document.getElementById('inv-berry'),
  roast: document.getElementById('inv-roast'),
  score: document.getElementById('hud-score'),
  kills: document.getElementById('hud-kills'),
  toast: document.getElementById('hud-toast'),
  build: document.getElementById('hud-build'),
  overlay: document.getElementById('overlay'),
};
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();
window.__emberkeep = {
  state() {
    const s = world.state;
    return {
      screen: currentScreen,
      day: s.day, phase: s.phase, phaseT: Math.round(s.phaseT),
      hp: Math.round(s.player.hp), hunger: Math.round(s.player.hunger),
      warm: Math.round(s.player.warm * 100),
      inv: { ...s.inv }, enemies: s.enemies.length,
      buildings: s.buildings.length, nodes: s.nodes.filter((n) => n.hp > 0).length,
      kills: s.player.kills, score: s.score, over: s.over, won: s.won,
      x: Math.round(s.player.x), y: Math.round(s.player.y),
    };
  },
};

let currentScreen = SCREEN_TITLE;

function readBest() {
  try { return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0; }
  catch { return 0; }
}
function saveBest(value) {
  try { window.localStorage.setItem(BEST_KEY, String(value)); } catch { /* private window */ }
}

function clockLabel() {
  const s = world.state;
  const total = s.phase === 'day' ? DAY_LEN : NIGHT_LEN;
  const frac = s.phaseT / total;
  const hour = s.phase === 'day' ? 6 + frac * 12 : 18 + frac * 12;
  const h = Math.floor(hour) % 24;
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  const icon = s.phase === 'day' ? (frac > 0.85 ? '🌇' : '☀️') : (frac > 0.85 ? '🌅' : '🌙');
  return `${icon} ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function syncHud() {
  const s = world.state;
  const p = s.player;
  const set = (el, v) => { if (el && el.textContent !== v) el.textContent = v; };
  set(hud.day, s.phase === 'day' ? `Day ${s.day} / ${NIGHTS_TO_WIN} nights` : `Night ${s.day} / ${NIGHTS_TO_WIN}`);
  set(hud.clock, clockLabel());
  set(hud.hp, `${Math.ceil(p.hp)}`);
  set(hud.hunger, `${Math.floor(p.hunger)}`);
  set(hud.warm, `${Math.floor(p.warm * 100)}%`);
  set(hud.score, `Score ${s.score}`);
  set(hud.kills, `${p.kills} felled`);
  set(hud.wood, String(s.inv.wood));
  set(hud.stone, String(s.inv.stone));
  set(hud.berry, String(s.inv.berry));
  set(hud.roast, String(s.inv.roast));
  if (hud.hpBar) hud.hpBar.style.width = `${Math.max(0, p.hp)}%`;
  if (hud.hungerBar) hud.hungerBar.style.width = `${Math.max(0, p.hunger)}%`;
  if (hud.warmBar) hud.warmBar.style.width = `${Math.max(0, p.warm * 100)}%`;
  if (hud.toast) hud.toast.textContent = s.messageT > 0 ? s.message : '';
  if (hud.build) {
    hud.build.innerHTML = BUILD_ORDER.map((kind) => {
      const def = BUILDINGS[kind];
      const cost = Object.entries(def.cost).map(([k, v]) => `${v} ${k}`).join(' + ');
      const afford = Object.entries(def.cost).every(([k, v]) => s.inv[k] >= v);
      const ghost = s.buildGhost && s.buildGhost.kind === kind;
      return `<span class="build-item${afford ? '' : ' poor'}${ghost ? ' active' : ''}"><b>${def.key}</b> ${def.name} <i>${cost}</i></span>`;
    }).join('');
  }
  document.body.classList.toggle('night', s.phase === 'night');
}

function runShot(name) {
  const scene = stageShot(name, world);
  currentScreen = scene.screen;
  hud.overlay.classList.add('hidden'); // shots show gameplay, never the title panel
  let painted = 0;
  function paint() {
    syncHud();
    renderer.draw(world.state, currentScreen, 0, world.darkness());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas, (sx, sy) => renderer.toWorld(sx, sy));
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) { status.textContent = message; }

  function startGame() {
    world.reset();
    accumulator = 0;
    currentScreen = SCREEN_PLAY;
    hud.overlay.classList.add('hidden');
    audio.unlock();
    announce('Playing. Hold the fire through seven nights.');
  }

  function endGame() {
    currentScreen = SCREEN_OVER;
    if (world.state.score > best) { best = world.state.score; saveBest(best); }
    if (world.state.won) audio.win();
    else audio.lose();
    announce(world.state.won ? 'You survived seven nights.' : `You fell on night ${world.state.day}.`);
  }

  function handleEvents(events) {
    // Events are bit flags from world.step; each one gets its sound.
    if (events & 1) audio.chop();
    if (events & 2) audio.pickup();
    if (events & 4) audio.hit();
    if (events & 16) audio.build();
    if (events & 32) audio.cook();
    if (events & 64) audio.night();
    if (events & 128) audio.dawn();
    if (events & 2048) audio.eat();
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (currentScreen === SCREEN_TITLE || currentScreen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && currentScreen === SCREEN_PLAY) {
      currentScreen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && currentScreen === SCREEN_PAUSED) {
      currentScreen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function step() {
    if (currentScreen === SCREEN_TITLE) return;
    const s = world.state;
    const p = s.player;
    window.__emberkeepPlayerX = p.x;
    window.__emberkeepPlayerY = p.y;
    window.__emberkeepGhost = !!s.buildGhost;
    const raw = input.takeStep();
    // Aim the axe at the mouse; movement keys alone face the walk direction.
    const mouse = input.mouse();
    const aim = Math.atan2(mouse.y - p.y, mouse.x - p.x);
    const events = world.step(STEP, { ...raw, aimAngle: raw.swing || raw.place ? aim : raw.aimAngle });
    handleEvents(events);
    if (world.state.over) endGame();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (currentScreen === SCREEN_TITLE || currentScreen === SCREEN_PLAY) {
      while (accumulator >= STEP && (currentScreen === SCREEN_TITLE || currentScreen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    syncHud();
    renderer.draw(world.state, currentScreen, best, world.darkness());
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && currentScreen === SCREEN_PLAY) {
      currentScreen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberkeep. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
