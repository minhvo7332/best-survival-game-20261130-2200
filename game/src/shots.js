// Emberkeep — deterministic screenshot scenes. Each scene is a real
// world built from the same rules (createWorld + the same structures,
// foes and tuning), staged at a chosen moment, then frozen: the
// screenshot script renders it with ?shot=<name>&seed=<n> and the
// frame is pure gameplay, no title overlay.

import { CFG } from './config.js';
import { createWorld } from './world.js';

function placeStruct(w, type, x, y) {
  const def = CFG.BUILD[type];
  w.structs.push({ type, x, y, hp: def.hp, maxHp: def.hp, born: 0, flick: (x * 0.37 + y * 0.11) % 6 });
}

function placeFoe(w, kind, x, y, hp) {
  const def = CFG.FOE[kind];
  const foe = {
    kind,
    x,
    y,
    hp: hp === undefined ? def.hp : hp,
    maxHp: def.hp,
    r: def.r,
    speed: def.speed,
    dmg: def.dmg,
    atkCd: 0,
    atkTimer: 0,
    weave: (x * 0.13) % 6,
    flash: 0,
    spikeCd: 0,
    dead: false,
    target: null,
  };
  w.foes.push(foe);
  if (kind === 'wraith') w.boss = foe;
  return foe;
}

function setPlayer(w, x, y, inv) {
  const p = w.player;
  p.x = x;
  p.y = y;
  p.face = -Math.PI / 2;
  if (inv) {
    p.wood = inv.wood || 0;
    p.stone = inv.stone || 0;
    p.berries = inv.berries || 0;
    p.roast = inv.roast || 0;
  }
  w.camX = x;
  w.camY = y;
}

// A pine the keeper is mid-chop on: low health, right in front.
function choppingPine(w, x, y) {
  const node = w.nodes.find((n) => n.kind === 'pine' && !n.gone);
  if (!node) return;
  node.x = x;
  node.y = y;
  node.hp = 1;
}

function secondPine(w, x, y) {
  const node = w.nodes.find((n) => n.kind === 'pine' && !n.gone && n.hp === CFG.PINE_HP);
  if (!node) return;
  node.x = x;
  node.y = y;
}

export const SHOT_NAMES = ['day', 'night', 'build', 'boss'];

// Returns { world, selected, ghost } for the shot. `selected` is the
// build-menu choice to show, `ghost` the wall ghost's world point.
export function stageScene(name, seed = 7) {
  const w = createWorld(seed);
  w.shot = name;
  const cx = CFG.WORLD_W / 2;
  const cy = CFG.WORLD_H / 2;

  if (name === 'day') {
    // Midday, chopping by the campfire: the cover shot.
    w.day = 1;
    w.phase = 'day';
    w.phaseT = 37;
    setPlayer(w, cx, cy + 60, { wood: 6, stone: 4, berries: 5, roast: 0 });
    w.player.face = Math.PI / 4;
    w.player.swingAnim = 0.2;
    placeStruct(w, 'campfire', cx - 90, cy - 30);
    choppingPine(w, cx + 80, cy + 10);
    secondPine(w, cx + 150, cy - 60);
    // A lone wolf silhouette watching from the treeline: top-center of
    // the frame, clear of the HUD panels at the corners.
    placeFoe(w, 'wolf', cx + 200, cy - 250, CFG.FOE.wolf.hp);
    w.camX = cx + 40;
    w.camY = cy + 10;
    return { world: w, selected: null, ghost: null };
  }

  if (name === 'night') {
    // Night 4: wolves and bats closing in through the firelight.
    w.day = 4;
    w.phase = 'night';
    w.phaseT = 20;
    setPlayer(w, cx, cy + 60, { wood: 11, stone: 8, berries: 9, roast: 1 });
    w.player.face = -Math.PI / 2;
    placeStruct(w, 'campfire', cx - 90, cy - 30);
    placeStruct(w, 'torch', cx + 110, cy + 90);
    placeStruct(w, 'wall', cx - 200, cy + 40);
    placeFoe(w, 'wolf', cx - 260, cy - 120, 42);
    placeFoe(w, 'wolf', cx + 220, cy - 90, 60);
    placeFoe(w, 'wolf', cx + 40, cy + 260, 30);
    placeFoe(w, 'bat', cx - 160, cy - 200, 40);
    placeFoe(w, 'bat', cx + 280, cy + 40, 22);
    w.camX = cx;
    w.camY = cy + 20;
    return { world: w, selected: null, ghost: null };
  }

  if (name === 'build') {
    // Day 2: a rich inventory and a wall ghost waiting to be placed.
    w.day = 2;
    w.phase = 'day';
    w.phaseT = 22;
    setPlayer(w, cx, cy + 60, { wood: 42, stone: 30, berries: 18, roast: 3 });
    placeStruct(w, 'campfire', cx - 90, cy - 30);
    placeStruct(w, 'wall', cx - 200, cy + 40);
    placeStruct(w, 'torch', cx + 110, cy + 90);
    placeStruct(w, 'spike', cx - 40, cy + 160);
    choppingPine(w, cx + 200, cy - 40);
    w.camX = cx + 30;
    w.camY = cy + 20;
    const ghost = { x: cx + 170, y: cy + 110 };
    w.shotGhost = ghost;
    return { world: w, selected: 'wall', ghost };
  }

  // Boss: night 7, the Ember Wraith with its bar and slam telegraph.
  w.day = 7;
  w.phase = 'night';
  w.phaseT = 12;
  setPlayer(w, cx, cy + 110, { wood: 9, stone: 6, berries: 4, roast: 2 });
  w.player.hp = 78;
  w.player.face = -Math.PI / 2;
  placeStruct(w, 'campfire', cx - 120, cy + 40);
  placeStruct(w, 'torch', cx + 140, cy + 130);
  placeStruct(w, 'wall', cx - 260, cy + 120);
  const boss = placeFoe(w, 'wraith', cx + 60, cy - 90, CFG.FOE.wraith.hp);
  boss.flash = 0;
  w.slam = { x: w.player.x, y: w.player.y, t: 0.8 };
  w.slamTimer = CFG.WRAITH_SLAM_EVERY;
  placeFoe(w, 'wolf', cx - 300, cy - 60, 60);
  placeFoe(w, 'wolf', cx + 320, cy - 140, 48);
  placeFoe(w, 'bat', cx + 220, cy - 220, 40);
  w.camX = cx + 20;
  w.camY = cy + 10;
  return { world: w, selected: null, ghost: null };
}
