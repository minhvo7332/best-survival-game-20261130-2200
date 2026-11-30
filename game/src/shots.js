// The screenshot scenes behind ?shot=day|night|build|boss. Each one stages a
// real game state — a fresh world, a chosen day and time, buildings and
// threats placed where a player would have them — then plays the real rules
// forward for a fixed number of steps, so the frame is what the game really
// looks like and the same seed always gives the same frame.
// v2: the day (cover) shot is denser up top — a second pine beside the one
// being chopped, and a wolf silhouette at the treeline watching the clearing.
import { BUILDINGS, STEP } from './config.js';
import { SCREEN_PLAY } from './render.js';

function centre(world) {
  return { x: world.state.player.x, y: world.state.player.y };
}

// A small homestead around the player: campfire, a wall run, spikes, torch.
function homestead(world, cx, cy) {
  const w = world;
  w.placeBuilding('campfire', cx + 110, cy + 60, true);
  w.placeBuilding('wall', cx - 90, cy + 90, true);
  w.placeBuilding('wall', cx - 30, cy + 95, true);
  w.placeBuilding('spikes', cx + 40, cy + 130, true);
  w.placeBuilding('torch', cx - 120, cy - 60, true);
  w.placeBuilding('torch', cx + 160, cy - 40, true);
}

function runSteps(world, seconds) {
  const idle = { up: false, down: false, left: false, right: false, swing: false, aimAngle: 0, eatBerry: false, eatRoast: false, cook: false, buildKind: null, place: false, cancel: false, mouseX: 0, mouseY: 0 };
  const n = Math.round(seconds / STEP);
  for (let i = 0; i < n; i++) world.step(STEP, idle);
}

function setClock(world, day, phase, phaseT) {
  world.state.day = day;
  world.state.phase = phase;
  world.state.phaseT = phaseT;
  world.state.spawnQueue = [];
}

function spawnAt(world, kind, x, y) {
  world.state.enemies.push({
    kind, x, y, hp: { wolf: 55, bat: 30, crag: 130, wraith: 320 }[kind],
    maxHp: { wolf: 55, bat: 30, crag: 130, wraith: 320 }[kind],
    attackCd: 0, wobble: 1.3, slamT: 0, slamX: 0, slamY: 0,
  });
}

/**
 * Set `world` to the named scene and return the screen to draw over it.
 * Day: midday on day 3, chopping a pine by the campfire. Night: night 4,
 * wolves and bats closing on the firelight. Build: day 2, a wall ghost out
 * with a rich inventory. Boss: night 7, the Ember Wraith with its bar.
 */
export function stageShot(name, world) {
  world.reset();
  const { x: cx, y: cy } = centre(world);
  const p = world.state.player;
  if (name === 'night') {
    setClock(world, 4, 'night', 20);
    homestead(world, cx, cy);
    p.hp = 78; p.hunger = 64; p.kills = 8;
    world.state.score = 120;
    world.state.inv = { wood: 14, stone: 9, berry: 6, roast: 1 };
    spawnAt(world, 'wolf', cx - 260, cy - 120);
    spawnAt(world, 'wolf', cx + 280, cy + 60);
    spawnAt(world, 'wolf', cx + 180, cy - 240);
    spawnAt(world, 'bat', cx - 180, cy - 260);
    spawnAt(world, 'bat', cx + 240, cy + 200);
    runSteps(world, 1.2);
    return { screen: SCREEN_PLAY };
  }
  if (name === 'build') {
    setClock(world, 2, 'day', 34);
    homestead(world, cx, cy);
    world.state.inv = { wood: 26, stone: 18, berry: 12, roast: 2 };
    p.x = cx - 40; p.y = cy + 40;
    p.kills = 3;
    world.state.score = 60;
    world.state.buildGhost = { kind: 'wall', x: cx - 160, y: cy + 140, valid: true };
    runSteps(world, 1.0);
    world.state.buildGhost = { kind: 'wall', x: cx - 160, y: cy + 140, valid: true };
    return { screen: SCREEN_PLAY };
  }
  if (name === 'boss') {
    setClock(world, 7, 'night', 16);
    homestead(world, cx, cy);
    p.hp = 64; p.hunger = 52; p.kills = 21;
    world.state.score = 320;
    world.state.inv = { wood: 9, stone: 6, berry: 4, roast: 2 };
    spawnAt(world, 'wraith', cx + 230, cy - 130);
    spawnAt(world, 'wolf', cx - 240, cy + 140);
    spawnAt(world, 'wolf', cx + 260, cy + 180);
    spawnAt(world, 'bat', cx - 200, cy - 220);
    spawnAt(world, 'bat', cx + 120, cy + 260);
    runSteps(world, 1.2);
    return { screen: SCREEN_PLAY };
  }
  // Default: day — midday on day 3, the player mid-swing at a pine.
  setClock(world, 3, 'day', 38);
  homestead(world, cx, cy);
  world.state.inv = { wood: 12, stone: 8, berry: 6, roast: 0 };
  p.kills = 2;
  world.state.score = 40;
  const pine = world.state.nodes.find((n) => n.kind === 'pine' && n.x > cx && n.y < cy);
  if (pine) {
    pine.x = cx + 150;
    pine.y = cy - 110;
    p.x = cx + 70;
    p.y = cy - 90;
    p.face = Math.atan2(pine.y - p.y, pine.x - p.x);
    p.swing = 0.18;
  }
  // v2: a second pine beside the first fills the top of the frame, and a
  // lone wolf at the treeline (far enough to stay out of the fight) hints
  // at what the nights bring.
  const pine2 = world.state.nodes.find((n) => n.kind === 'pine' && n !== pine && n.x > cx);
  if (pine2) { pine2.x = cx + 250; pine2.y = cy - 170; }
  spawnAt(world, 'wolf', cx - 320, cy - 300);
  runSteps(world, 1.0);
  if (pine) { p.swing = 0.18; p.face = Math.atan2(pine.y - p.y, pine.x - p.x); }
  return { screen: SCREEN_PLAY };
}
