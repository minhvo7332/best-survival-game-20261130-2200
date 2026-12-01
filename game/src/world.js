// Emberkeep — the rules and the state. Pure simulation: no DOM, no
// canvas, no audio in here, so the same file runs headless under Node
// for the logic test and in the browser for the real game.
//
// A world is one plain object. `stepWorld` advances it by dt seconds
// under an abstract input (movement vector, swing, eat, cook, build),
// and records what happened in `world.events` so the renderer and the
// sound layer can react without polling the state.

import { CFG } from './config.js';
import { makeRng, range, int, ringPoint } from './random.js';

const TAU = Math.PI * 2;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

// ---------------------------------------------------------------- creation

// Scatter the clearing: pines, boulders and berry bushes, kept clear of
// the middle where the keeper wakes up.
function scatterNodes(rng) {
  const nodes = [];
  const kinds = [
    ['pine', 26],
    ['boulder', 16],
    ['bush', 18],
  ];
  for (const [kind, count] of kinds) {
    for (let i = 0; i < count; i++) {
      let x = 0;
      let y = 0;
      for (let tries = 0; tries < 12; tries++) {
        x = range(rng, 90, CFG.WORLD_W - 90);
        y = range(rng, 90, CFG.WORLD_H - 90);
        if (dist(x, y, CFG.WORLD_W / 2, CFG.WORLD_H / 2) > 260) break;
      }
      nodes.push({
        kind,
        x,
        y,
        hp: kind === 'pine' ? CFG.PINE_HP : kind === 'boulder' ? CFG.BOULDER_HP : 1,
        maxHp: kind === 'pine' ? CFG.PINE_HP : kind === 'boulder' ? CFG.BOULDER_HP : 1,
        gone: false,
        regrow: 0,
        sway: rng() * TAU,
      });
    }
  }
  return nodes;
}

export function createWorld(seed = 7) {
  const rng = makeRng(seed);
  const cx = CFG.WORLD_W / 2;
  const cy = CFG.WORLD_H / 2;
  return {
    seed,
    rng,
    t: 0,
    day: 1,
    phase: 'day',
    phaseT: 0,
    over: false,
    won: false,
    score: 0,
    kills: 0,
    gathered: 0,
    built: 0,
    events: [],
    floaters: [],
    player: {
      x: cx,
      y: cy,
      hp: CFG.PLAYER_HP,
      hunger: CFG.HUNGER_MAX,
      warmth: CFG.WARMTH_MAX,
      wood: 0,
      stone: 0,
      berries: 0,
      roast: 0,
      face: -Math.PI / 2,
      swingCd: 0,
      swingAnim: 0,
      cookCd: 0,
      hurtT: 0,
      moving: false,
    },
    nodes: scatterNodes(rng),
    structs: [],
    foes: [],
    boss: null,
    // The boss slam telegraph: {x, y, t} while it winds up.
    slam: null,
    slamTimer: 0,
    spawnQueue: [],
    // A screenshot scene may pin the camera here; null means follow player.
    camX: null,
    camY: null,
    shot: null,
    shotGhost: null,
  };
}

// ---------------------------------------------------------------- queries

export function isNight(w) {
  return w.phase === 'night';
}

export function phaseLen(w) {
  return w.phase === 'day' ? CFG.DAY_LEN : CFG.NIGHT_LEN;
}

// Warmth sources: campfires and torches. Returns the nearest one's
// distance, or Infinity when nothing warms this spot.
export function nearestWarmth(w, x, y) {
  let best = Infinity;
  for (const s of w.structs) {
    const def = CFG.BUILD[s.type];
    if (!def.warm) continue;
    const d = dist(x, y, s.x, s.y) - def.warm;
    if (d < best) best = d;
  }
  return best;
}

export function nearFire(w, x, y) {
  return nearestWarmth(w, x, y) <= 0;
}

export function nearCampfire(w, x, y) {
  for (const s of w.structs) {
    if (s.type === 'campfire' && dist(x, y, s.x, s.y) <= CFG.BUILD_RANGE) return s;
  }
  return null;
}

export function canAfford(w, type) {
  const c = CFG.BUILD[type];
  return w.player.wood >= c.wood && w.player.stone >= c.stone;
}

export function buildCostText(type) {
  const c = CFG.BUILD[type];
  const bits = [];
  if (c.wood) bits.push(`${c.wood} wood`);
  if (c.stone) bits.push(`${c.stone} stone`);
  return bits.join(' + ');
}

function addScore(w, n) {
  w.score += n;
}

function floater(w, x, y, text, color) {
  w.floaters.push({ x, y, text, color: color || '#fff', t: 0, life: 1.1 });
}

// ---------------------------------------------------------------- actions

// The axe swing: hits the nearest thing in front of the keeper — a foe
// first, else a node — inside reach and inside the swing arc.
export function swing(w) {
  const p = w.player;
  if (p.swingCd > 0 || w.over) return false;
  p.swingCd = CFG.SWING_CD;
  p.swingAnim = 0.28;
  const fx = Math.cos(p.face);
  const fy = Math.sin(p.face);
  let best = null;
  let bestD = CFG.SWING_RANGE + 30;
  for (const f of w.foes) {
    const d = dist(p.x, p.y, f.x, f.y) - f.r;
    if (d > CFG.SWING_RANGE || d > bestD) continue;
    const dot = ((f.x - p.x) * fx + (f.y - p.y) * fy) / Math.max(1, dist(p.x, p.y, f.x, f.y));
    if (dot < CFG.SWING_ARC) continue;
    best = { kind: 'foe', obj: f, d };
    bestD = d;
  }
  if (!best) {
    for (const n of w.nodes) {
      if (n.gone) continue;
      const d = dist(p.x, p.y, n.x, n.y) - 24;
      if (d > CFG.SWING_RANGE || d > bestD) continue;
      const dot = ((n.x - p.x) * fx + (n.y - p.y) * fy) / Math.max(1, dist(p.x, p.y, n.x, n.y));
      if (dot < CFG.SWING_ARC) continue;
      best = { kind: 'node', obj: n, d };
      bestD = d;
    }
  }
  if (!best) {
    w.events.push('swing');
    return true;
  }
  if (best.kind === 'foe') {
    hurtFoe(w, best.obj, CFG.SWING_DMG, p.x, p.y);
    w.events.push('hit');
  } else {
    chopNode(w, best.obj);
    w.events.push('chop');
  }
  return true;
}

function hurtFoe(w, foe, dmg, fromX, fromY) {
  foe.hp -= dmg;
  floater(w, foe.x, foe.y - foe.r - 8, `-${dmg}`, '#ffd34d');
  // A little knockback away from the blow.
  const d = Math.max(1, dist(fromX, fromY, foe.x, foe.y));
  foe.x += ((foe.x - fromX) / d) * 14;
  foe.y += ((foe.y - fromY) / d) * 14;
  foe.flash = 0.15;
  if (foe.hp <= 0) {
    foe.dead = true;
    w.kills += 1;
    addScore(w, CFG.SCORE_KILL);
    w.events.push('kill');
    if (foe.kind === 'wraith') w.boss = null;
  }
}

function chopNode(w, node) {
  const p = w.player;
  node.hp -= 1;
  if (node.kind === 'pine') {
    p.wood += CFG.PINE_HIT_WOOD;
    w.gathered += CFG.PINE_HIT_WOOD;
    addScore(w, CFG.SCORE_GATHER * CFG.PINE_HIT_WOOD);
    floater(w, node.x, node.y - 40, `+${CFG.PINE_HIT_WOOD} wood`, '#e8b25a');
    if (node.hp <= 0) {
      node.gone = true;
      p.wood += CFG.PINE_FELL_WOOD;
      w.gathered += CFG.PINE_FELL_WOOD;
      addScore(w, CFG.SCORE_GATHER * CFG.PINE_FELL_WOOD);
      floater(w, node.x, node.y - 58, `+${CFG.PINE_FELL_WOOD} wood`, '#e8b25a');
      w.events.push('fell');
    }
  } else if (node.kind === 'boulder') {
    p.stone += CFG.BOULDER_HIT_STONE;
    w.gathered += CFG.BOULDER_HIT_STONE;
    addScore(w, CFG.SCORE_GATHER * CFG.BOULDER_HIT_STONE);
    floater(w, node.x, node.y - 34, `+${CFG.BOULDER_HIT_STONE} stone`, '#b9c4cc');
    if (node.hp <= 0) {
      node.gone = true;
      p.stone += CFG.BOULDER_FELL_STONE;
      w.gathered += CFG.BOULDER_FELL_STONE;
      addScore(w, CFG.SCORE_GATHER * CFG.BOULDER_FELL_STONE);
      floater(w, node.x, node.y - 52, `+${CFG.BOULDER_FELL_STONE} stone`, '#b9c4cc');
      w.events.push('fell');
    }
  } else {
    // Berry bush: one pick, then it regrows.
    p.berries += CFG.BUSH_BERRIES;
    w.gathered += CFG.BUSH_BERRIES;
    addScore(w, CFG.SCORE_GATHER * CFG.BUSH_BERRIES);
    floater(w, node.x, node.y - 30, `+${CFG.BUSH_BERRIES} berries`, '#e86a8a');
    node.gone = true;
    node.regrow = CFG.BUSH_REGROW;
    w.events.push('pickup');
  }
}

export function eatBerry(w) {
  const p = w.player;
  if (w.over || p.berries <= 0 || p.hunger >= CFG.HUNGER_MAX) return false;
  p.berries -= 1;
  p.hunger = Math.min(CFG.HUNGER_MAX, p.hunger + CFG.BERRY_HUNGER);
  floater(w, p.x, p.y - 30, `+${CFG.BERRY_HUNGER} hunger`, '#e86a8a');
  w.events.push('eat');
  return true;
}

export function eatRoast(w) {
  const p = w.player;
  if (w.over || p.roast <= 0 || p.hunger >= CFG.HUNGER_MAX) return false;
  p.roast -= 1;
  p.hunger = Math.min(CFG.HUNGER_MAX, p.hunger + CFG.ROAST_HUNGER);
  floater(w, p.x, p.y - 30, `+${CFG.ROAST_HUNGER} hunger`, '#ffb066');
  w.events.push('eat');
  return true;
}

export function cook(w) {
  const p = w.player;
  if (w.over) return false;
  if (p.cookCd > 0) return false;
  if (!nearCampfire(w, p.x, p.y)) return false;
  if (p.berries < CFG.COOK_BERRIES) return false;
  p.berries -= CFG.COOK_BERRIES;
  p.roast += 1;
  p.cookCd = 0.6;
  floater(w, p.x, p.y - 30, '+1 roast', '#ffb066');
  w.events.push('cook');
  return true;
}

// Pure placement check: would a building of `type` fit at (x, y)?
// No state changes, so the UI ghost and bots can ask freely.
export function canBuildAt(w, type, x, y) {
  const p = w.player;
  if (w.over) return { ok: false, why: 'over' };
  const def = CFG.BUILD[type];
  if (!def) return { ok: false, why: 'unknown' };
  if (x < 50 || y < 50 || x > CFG.WORLD_W - 50 || y > CFG.WORLD_H - 50) {
    return { ok: false, why: 'edge' };
  }
  // Crowded is checked before reach and cost: a spot that is taken is
  // taken from any distance, so a bot (or a ghost) scanning for a free
  // spot never chases an occupied one that merely reads "far".
  for (const s of w.structs) {
    if (dist(x, y, s.x, s.y) < 46) return { ok: false, why: 'crowded' };
  }
  for (const n of w.nodes) {
    if (!n.gone && dist(x, y, n.x, n.y) < 44) return { ok: false, why: 'crowded' };
  }
  if (dist(x, y, p.x, p.y) > CFG.BUILD_RANGE + 60) return { ok: false, why: 'far' };
  if (!canAfford(w, type)) return { ok: false, why: 'poor' };
  return { ok: true };
}

// Place a building at (x, y). Refuses when the keeper cannot pay, when
// the spot is too close to another structure, a node or the world edge.
export function buildAt(w, type, x, y) {
  const p = w.player;
  const check = canBuildAt(w, type, x, y);
  if (!check.ok) return check;
  const def = CFG.BUILD[type];
  p.wood -= def.wood;
  p.stone -= def.stone;
  w.structs.push({ type, x, y, hp: def.hp, maxHp: def.hp, born: w.t, flick: w.rng() * TAU });
  w.built += 1;
  addScore(w, CFG.SCORE_BUILD);
  floater(w, x, y - 30, def.name, '#ffe9a8');
  w.events.push('build');
  return { ok: true };
}

// ---------------------------------------------------------------- nightfall

function spawnFoe(w, kind, x, y) {
  const def = CFG.FOE[kind];
  const foe = {
    kind,
    x,
    y,
    hp: def.hp,
    maxHp: def.hp,
    r: def.r,
    speed: def.speed,
    dmg: def.dmg,
    atkCd: 0,
    atkTimer: 0,
    weave: Math.random() * TAU,
    flash: 0,
    spikeCd: 0,
    dead: false,
    target: null,
  };
  w.foes.push(foe);
  if (kind === 'wraith') w.boss = foe;
  return foe;
}

// Where a night's threats come in: a ring around the keeper, inside the
// clearing.
function spawnPoint(w) {
  const p = w.player;
  for (let i = 0; i < 10; i++) {
    const pt = ringPoint(w.rng, p.x, p.y, CFG.SPAWN_DIST_MIN, CFG.SPAWN_DIST_MAX);
    if (pt.x > 60 && pt.y > 60 && pt.x < CFG.WORLD_W - 60 && pt.y < CFG.WORLD_H - 60) return pt;
  }
  return { x: clamp(p.x + 500, 80, CFG.WORLD_W - 80), y: clamp(p.y, 80, CFG.WORLD_H - 80) };
}

export function spawnNight(w, night) {
  const plan = [];
  const wolves = CFG.WOLF_BASE + night;
  for (let i = 0; i < wolves; i++) plan.push('wolf');
  for (let i = 0; i < Math.max(0, night - 1); i++) plan.push('bat');
  for (let i = 0; i < Math.max(0, night - 3); i++) plan.push('crag');
  if (night >= CFG.NIGHTS) {
    plan.push('wraith');
    for (let i = 0; i < CFG.BOSS_ESCORT_WOLVES; i++) plan.push('wolf');
    for (let i = 0; i < CFG.BOSS_ESCORT_BATS; i++) plan.push('bat');
  }
  // Queue the wave instead of dropping it all at once: the boss leads,
  // the rest arrive shuffled, one every ~1.2 s, so the keeper meets the
  // night in a trickle instead of a 20-strong clump on the doorstep.
  const boss = plan.includes('wraith') ? ['wraith'] : [];
  const rest = plan.filter((k) => k !== 'wraith');
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(w.rng() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  w.spawnQueue = [...boss, ...rest];
  w.spawnT = 0;
  for (let i = 0; i < 2 && w.spawnQueue.length; i++) {
    const pt = spawnPoint(w);
    spawnFoe(w, w.spawnQueue.shift(), pt.x, pt.y);
  }
  w.events.push('night');
}

function hurtPlayer(w, dmg, fromX, fromY) {
  const p = w.player;
  if (w.over) return;
  p.hp -= dmg;
  p.hurtT = 0.35;
  floater(w, p.x, p.y - 34, `-${dmg}`, '#ff6b5e');
  w.events.push('hurt');
  if (p.hp <= 0) {
    p.hp = 0;
    w.over = true;
    w.won = false;
    w.events.push('lose');
  }
}

function damageStruct(w, s, dmg) {
  s.hp -= dmg;
  if (s.hp <= 0) {
    s.dead = true;
    w.events.push('break');
  }
}

// ---------------------------------------------------------------- the step

// One tick. `input` is {mx, my, swing, eat, roast, cook, build, bx, by}:
// movement vector, action flags, and a build request (type + world point).
export function stepWorld(w, dt, input = {}) {
  if (w.over) return;
  dt = Math.min(dt, 0.05);
  const p = w.player;
  w.t += dt;
  w.phaseT += dt;

  // --- clock: day into night, night into dawn (or the win).
  if (w.phase === 'day' && w.phaseT >= CFG.DAY_LEN) {
    w.phase = 'night';
    w.phaseT = 0;
    spawnNight(w, w.day);
  } else if (w.phase === 'night' && w.phaseT >= CFG.NIGHT_LEN) {
    w.phase = 'day';
    w.phaseT = 0;
    w.day += 1;
    addScore(w, CFG.SCORE_DAY);
    if (w.day > CFG.NIGHTS) {
      w.over = true;
      w.won = true;
      w.events.push('win');
      return;
    }
    p.hp = Math.min(CFG.PLAYER_HP_MAX, p.hp + CFG.DAWN_HEAL);
    floater(w, p.x, p.y - 40, `Dawn +${CFG.DAWN_HEAL}`, '#ffe9a8');
    w.events.push('dawn');
  }

  // --- staggered night arrivals: one queued foe every ~1.2 s.
  if (w.phase === 'night' && w.spawnQueue.length) {
    w.spawnT = (w.spawnT || 0) + dt;
    if (w.spawnT >= 1.2) {
      w.spawnT = 0;
      const pt = spawnPoint(w);
      spawnFoe(w, w.spawnQueue.shift(), pt.x, pt.y);
    }
  }

  // --- movement.
  const mx = input.mx || 0;
  const my = input.my || 0;
  const mlen = Math.hypot(mx, my);
  p.moving = mlen > 0.01;
  if (p.moving) {
    const nx = p.x + (mx / mlen) * CFG.PLAYER_SPEED * dt;
    const ny = p.y + (my / mlen) * CFG.PLAYER_SPEED * dt;
    p.x = clamp(nx, 30, CFG.WORLD_W - 30);
    p.y = clamp(ny, 30, CFG.WORLD_H - 30);
    // Aim follows movement unless the caller aims explicitly (the
    // mouse in the real game, a target in a bot): an explicit aim
    // lets the keeper walk one way and swing another.
    if (input.aim === undefined) p.face = Math.atan2(my, mx);
  }
  if (input.aim !== undefined) p.face = input.aim;
  // Palisade walls block threats, not the keeper: the keeper vaults
  // their own walls, so a finished ring never traps them inside.

  // --- actions.
  if (input.swing) swing(w);
  if (input.eat) eatBerry(w);
  if (input.roast) eatRoast(w);
  if (input.cook) cook(w);
  if (input.build) buildAt(w, input.build, input.bx, input.by);

  // --- timers.
  p.swingCd = Math.max(0, p.swingCd - dt);
  p.swingAnim = Math.max(0, p.swingAnim - dt);
  p.cookCd = Math.max(0, p.cookCd - dt);
  p.hurtT = Math.max(0, p.hurtT - dt);

  // --- hunger and cold.
  p.hunger = Math.max(0, p.hunger - CFG.HUNGER_DRAIN * dt);
  const warm = nearFire(w, p.x, p.y);
  if (w.phase === 'night') {
    if (warm) {
      p.warmth = Math.min(CFG.WARMTH_MAX, p.warmth + CFG.WARMTH_RECOVER * dt);
    } else {
      p.warmth = Math.max(0, p.warmth - CFG.WARMTH_DRAIN * dt);
      if (p.warmth <= 0) {
        p.hp -= CFG.COLD_DPS * dt;
        if (p.hp <= 0) {
          p.hp = 0;
          w.over = true;
          w.won = false;
          w.events.push('lose');
          return;
        }
      }
    }
  } else {
    p.warmth = Math.min(CFG.WARMTH_MAX, p.warmth + CFG.WARMTH_RECOVER * dt);
  }
  if (p.hunger <= 0) {
    p.hp -= CFG.STARVE_DPS * dt;
    if (p.hp <= 0) {
      p.hp = 0;
      w.over = true;
      w.won = false;
      w.events.push('lose');
      return;
    }
  }

  // --- berry bushes grow back.
  for (const n of w.nodes) {
    if (n.gone && n.kind === 'bush') {
      n.regrow -= dt;
      if (n.regrow <= 0) {
        n.gone = false;
        n.hp = 1;
        n.regrow = 0;
      }
    }
  }

  // --- threats.
  updateFoes(w, dt);

  // --- spikes wound whatever stands on them.
  for (const s of w.structs) {
    if (s.type !== 'spike' || s.dead) continue;
    for (const f of w.foes) {
      if (f.dead) continue;
      f.spikeCd = Math.max(0, f.spikeCd - dt);
      if (f.spikeCd <= 0 && dist(f.x, f.y, s.x, s.y) < 30) {
        f.spikeCd = CFG.SPIKE_TICK;
        hurtFoe(w, f, CFG.SPIKE_DMG, s.x, s.y);
      }
    }
  }

  // --- sweep the dead.
  w.foes = w.foes.filter((f) => !f.dead);
  w.structs = w.structs.filter((s) => !s.dead);
  for (const f of w.floaters) f.t += dt;
  w.floaters = w.floaters.filter((f) => f.t < f.life);
}

// The boss slam: a telegraph circle, then the hit.
function updateBossSlam(w, dt) {
  const boss = w.boss;
  if (!boss || boss.dead) {
    w.slam = null;
    return;
  }
  w.slamTimer += dt;
  if (w.slam) {
    w.slam.t -= dt;
    if (w.slam.t <= 0) {
      const p = w.player;
      if (dist(p.x, p.y, w.slam.x, w.slam.y) <= CFG.WRAITH_SLAM_R) {
        hurtPlayer(w, CFG.FOE.wraith.dmg, w.slam.x, w.slam.y);
      }
      w.events.push('slam');
      w.slam = null;
      w.slamTimer = 0;
    }
    return;
  }
  if (w.slamTimer >= CFG.WRAITH_SLAM_EVERY) {
    w.slam = { x: w.player.x, y: w.player.y, t: CFG.WRAITH_SLAM_WARN };
  }
}

function updateFoes(w, dt) {
  const p = w.player;
  updateBossSlam(w, dt);
  for (const f of w.foes) {
    if (f.dead) continue;
    f.flash = Math.max(0, (f.flash || 0) - dt);
    f.atkTimer = Math.max(0, f.atkTimer - dt);
    const def = CFG.FOE[f.kind];

    // Cragfiends smash the nearest building in reach instead of the keeper.
    let tx = p.x;
    let ty = p.y;
    let targetStruct = null;
    if (def.smashes) {
      let bd = 130;
      for (const s of w.structs) {
        if (s.dead) continue;
        const d = dist(f.x, f.y, s.x, s.y);
        if (d < bd) {
          bd = d;
          targetStruct = s;
        }
      }
      if (targetStruct) {
        tx = targetStruct.x;
        ty = targetStruct.y;
      }
    }

    const d = dist(f.x, f.y, tx, ty);
    const reach = def.range + (targetStruct ? 22 : p.r || 16);
    if (d > reach) {
      // Chase, bats weaving side to side as they fly.
      let dx = (tx - f.x) / Math.max(1, d);
      let dy = (ty - f.y) / Math.max(1, d);
      if (f.kind === 'bat') {
        f.weave += dt * 3;
        const wob = Math.sin(f.weave) * 0.7;
        const nx = dx;
        dx = dx - dy * wob;
        dy = dy + nx * wob;
        const l = Math.hypot(dx, dy) || 1;
        dx /= l;
        dy /= l;
      }
      f.x += dx * f.speed * dt;
      f.y += dy * f.speed * dt;
      f.x = clamp(f.x, 24, CFG.WORLD_W - 24);
      f.y = clamp(f.y, 24, CFG.WORLD_H - 24);
      // Walls block threats — except bats, which fly over them.
      for (const s of w.structs) {
        if (s.type !== 'wall' || s.dead || f.kind === 'bat') continue;
        const wd = dist(f.x, f.y, s.x, s.y);
        if (wd < 40 + f.r && wd > 0.01) {
          f.x = s.x + ((f.x - s.x) / wd) * (40 + f.r);
          f.y = s.y + ((f.y - s.y) / wd) * (40 + f.r);
        }
      }
    } else if (f.atkTimer <= 0) {
      f.atkTimer = def.atkCd;
      if (targetStruct) damageStruct(w, targetStruct, def.dmg);
      else hurtPlayer(w, def.dmg, f.x, f.y);
    }
  }
}

// How much of the night is left, 0..1, for the HUD clock.
export function phaseFrac(w) {
  return clamp(w.phaseT / phaseLen(w), 0, 1);
}
