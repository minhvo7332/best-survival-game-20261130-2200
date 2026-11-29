// Emberkeep — the game's rules and state, with no drawing and no browser in
// it: the player, gatherable nodes, buildable structures, night threats, the
// day/night clock, hunger and cold, cooking, win and loss. step() advances one
// fixed step and returns event flags, so the caller can react (sound, HUD)
// without the world knowing about screens. Nothing here allocates per frame
// except short-lived particles and floaters, which are pooled by capping.
import {
  BUILDINGS, DAY_LEN, ENEMIES, EAT_BERRY, EAT_ROAST, COOK_COST,
  NIGHTS_TO_WIN, NIGHT_LEN, NODES, PLAYER, WORLD, nightSpawn,
} from './config.js';
import { mulberry32 } from './random.js';

export const EVENT_CHOP = 1;
export const EVENT_PICKUP = 2;
export const EVENT_HIT = 4;
export const EVENT_HURT = 8;
export const EVENT_BUILD = 16;
export const EVENT_COOK = 32;
export const EVENT_NIGHT = 64;
export const EVENT_DAWN = 128;
export const EVENT_KILL = 256;
export const EVENT_WIN = 512;
export const EVENT_OVER = 1024;
export const EVENT_EAT = 2048;

const TAU = Math.PI * 2;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Circle vs axis-aligned rect push-out; returns true when it pushed.
function pushCircleRect(c, r, rect) {
  const cx = clamp(c.x, rect.x, rect.x + rect.w);
  const cy = clamp(c.y, rect.y, rect.y + rect.h);
  const dx = c.x - cx;
  const dy = c.y - cy;
  const d2 = dx * dx + dy * dy;
  if (d2 >= r * r) return false;
  if (d2 > 0.0001) {
    const d = Math.sqrt(d2);
    c.x = cx + (dx / d) * r;
    c.y = cy + (dy / d) * r;
  } else {
    c.y = rect.y - r; // centred inside: shove out the top
  }
  return true;
}

function buildingRect(b) {
  if (b.kind === 'wall') return { x: b.x - 26, y: b.y - 10, w: 52, h: 20 };
  if (b.kind === 'spikes') return { x: b.x - 24, y: b.y - 24, w: 48, h: 48 };
  if (b.kind === 'campfire') return { x: b.x - 18, y: b.y - 14, w: 36, h: 28 };
  return { x: b.x - 8, y: b.y - 8, w: 16, h: 16 }; // torch
}

export function createWorld(seed) {
  let random = mulberry32(seed);
  const state = {
    player: {
      x: WORLD.w / 2, y: WORLD.h / 2, hp: PLAYER.hp, hunger: PLAYER.hunger,
      face: -Math.PI / 2, swing: 0, swingCd: 0, invuln: 0, warm: 1,
      kills: 0, gathered: 0, built: 0,
    },
    inv: { wood: 0, stone: 0, berry: 2, roast: 0 },
    nodes: [],
    buildings: [],
    enemies: [],
    particles: [],
    floaters: [],
    decor: [],
    pond: { x: 0, y: 0, rx: 0, ry: 0 },
    day: 1,
    phase: 'day',
    phaseT: 0,
    spawnQueue: [],
    spawnTimer: 0,
    score: 0,
    over: false,
    won: false,
    message: '',
    messageT: 0,
    buildGhost: null, // { kind, x, y, valid }
    fireT: 0, // campfire flicker clock
    elapsed: 0,
  };

  function say(text) {
    state.message = text;
    state.messageT = 4;
  }

  function addParticles(x, y, color, n, speed) {
    for (let i = 0; i < n; i++) {
      if (state.particles.length > 240) return;
      const a = random() * TAU;
      const s = speed * (0.4 + random() * 0.8);
      state.particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        life: 0.5 + random() * 0.5, maxLife: 1, color, size: 2 + random() * 3,
      });
    }
  }

  function addFloater(x, y, text, color) {
    if (state.floaters.length > 24) state.floaters.shift();
    state.floaters.push({ x, y, text, color, life: 1.1, maxLife: 1.1 });
  }

  function scatterNodes() {
    state.nodes = [];
    const kinds = ['pine', 'pine', 'pine', 'boulder', 'boulder', 'bush', 'bush'];
    for (let i = 0; i < 46; i++) {
      const kind = kinds[i % kinds.length];
      const def = NODES[kind];
      let x = 0;
      let y = 0;
      for (let tries = 0; tries < 12; tries++) {
        x = 80 + random() * (WORLD.w - 160);
        y = 80 + random() * (WORLD.h - 160);
        if (dist(x, y, WORLD.w / 2, WORLD.h / 2) > 160) break;
      }
      state.nodes.push({ kind, x, y, hp: def.hp, maxHp: def.hp, regrow: 0 });
    }
    // Decor: grass tufts, flowers, pebbles — painted, never collided with.
    state.decor = [];
    for (let i = 0; i < 420; i++) {
      state.decor.push({
        x: random() * WORLD.w, y: random() * WORLD.h,
        kind: random() < 0.7 ? 'tuft' : random() < 0.5 ? 'flower' : 'pebble',
        s: 0.7 + random() * 0.8, hue: random(),
      });
    }
    state.pond = {
      x: WORLD.w * (0.16 + random() * 0.1), y: WORLD.h * (0.62 + random() * 0.15),
      rx: 150 + random() * 60, ry: 90 + random() * 40,
    };
  }

  function reset() {
    random = mulberry32(seed);
    const p = state.player;
    p.x = WORLD.w / 2; p.y = WORLD.h / 2;
    p.hp = PLAYER.hp; p.hunger = PLAYER.hunger;
    p.face = -Math.PI / 2; p.swing = 0; p.swingCd = 0; p.invuln = 0; p.warm = 1;
    p.kills = 0; p.gathered = 0; p.built = 0;
    state.inv = { wood: 0, stone: 0, berry: 2, roast: 0 };
    state.buildings = [];
    state.enemies = [];
    state.particles = [];
    state.floaters = [];
    state.day = 1;
    state.phase = 'day';
    state.phaseT = 0;
    state.spawnQueue = [];
    state.spawnTimer = 0;
    state.score = 0;
    state.over = false;
    state.won = false;
    state.message = '';
    state.messageT = 0;
    state.buildGhost = null;
    state.fireT = 0;
    state.elapsed = 0;
    scatterNodes();
    // A starter campfire so night one is survivable from the first minute.
    placeBuilding('campfire', WORLD.w / 2 + 90, WORLD.h / 2 + 40, true);
  }

  function nearestNode(x, y, range) {
    let best = null;
    let bestD = range;
    for (const n of state.nodes) {
      if (n.hp <= 0) continue;
      const d = dist(x, y, n.x, n.y) - NODES[n.kind].radius;
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }

  function nearestEnemy(x, y, range) {
    let best = null;
    let bestD = range;
    for (const e of state.enemies) {
      const d = dist(x, y, e.x, e.y) - ENEMIES[e.kind].radius;
      if (d < bestD) { bestD = d; best = e; }
    }
    return best;
  }

  function canAfford(cost) {
    for (const key of Object.keys(cost)) {
      if ((state.inv[key] || 0) < cost[key]) return false;
    }
    return true;
  }

  function placeBuilding(kind, x, y, free) {
    const def = BUILDINGS[kind];
    if (!free) {
      if (!canAfford(def.cost)) return false;
      for (const key of Object.keys(def.cost)) state.inv[key] -= def.cost[key];
    }
    state.buildings.push({ kind, x, y, hp: def.hp, maxHp: def.hp, flicker: random() * TAU });
    state.player.built += 1;
    return true;
  }

  function tryBuild(kind, x, y) {
    const def = BUILDINGS[kind];
    if (!def) return 0;
    if (!canAfford(def.cost)) {
      say(`Need ${Object.entries(def.cost).map(([k, v]) => `${v} ${k}`).join(' + ')} for a ${def.name}`);
      return 0;
    }
    // Keep clear of the pond, nodes and other buildings.
    if (Math.abs(x - state.pond.x) < state.pond.rx + 30 && Math.abs(y - state.pond.y) < state.pond.ry + 30) {
      say('Too wet to build here');
      return 0;
    }
    for (const b of state.buildings) {
      if (dist(x, y, b.x, b.y) < 52) { say('Too close to another building'); return 0; }
    }
    for (const n of state.nodes) {
      if (n.hp > 0 && dist(x, y, n.x, n.y) < NODES[n.kind].radius + 30) { say('Clear the ground first'); return 0; }
    }
    if (placeBuilding(kind, x, y, false)) {
      addParticles(x, y, '#d8b25c', 14, 90);
      say(`${def.name} built — ${def.blurb}`);
      return EVENT_BUILD;
    }
    return 0;
  }

  function swingAt(angle) {
    const p = state.player;
    p.face = angle;
    p.swing = 0.22;
    p.swingCd = PLAYER.swingCooldown;
    const px = p.x + Math.cos(angle) * 40;
    const py = p.y + Math.sin(angle) * 40;
    // Enemies first: the axe answers danger before chores.
    const enemy = nearestEnemy(px, py, PLAYER.swingRange);
    if (enemy) {
      enemy.hp -= PLAYER.swingDamage;
      addParticles(enemy.x, enemy.y, '#ffcf5c', 10, 120);
      addFloater(enemy.x, enemy.y - 24, `-${PLAYER.swingDamage}`, '#ffd76a');
      if (enemy.hp <= 0) {
        state.enemies.splice(state.enemies.indexOf(enemy), 1);
        p.kills += 1;
        state.score += ENEMIES[enemy.kind].score;
        addParticles(enemy.x, enemy.y, ENEMIES[enemy.kind].color, 18, 150);
        addFloater(enemy.x, enemy.y, `${ENEMIES[enemy.kind].name} down! +${ENEMIES[enemy.kind].score}`, '#ffe9a8');
        return EVENT_HIT | EVENT_KILL;
      }
      return EVENT_HIT;
    }
    const node = nearestNode(px, py, PLAYER.swingRange);
    if (node) {
      node.hp -= 1;
      const def = NODES[node.kind];
      addParticles(node.x, node.y, def.resource === 'wood' ? '#8a5a2b' : def.resource === 'stone' ? '#aab3bd' : '#d65c7a', 8, 90);
      if (node.hp <= 0) {
        const got = def.yield;
        state.inv[def.resource] = Math.min(PLAYER.carryMax, state.inv[def.resource] + got);
        p.gathered += got;
        addFloater(node.x, node.y - 26, `+${got} ${def.resource}`, '#ffe9a8');
        if (node.kind === 'bush') node.regrow = def.regrow;
        return EVENT_CHOP | EVENT_PICKUP;
      }
      return EVENT_CHOP;
    }
    return EVENT_CHOP; // a whiff still swings, so the axe always answers
  }

  function eat(kind) {
    const p = state.player;
    if (kind === 'berry') {
      if (state.inv.berry <= 0) { say('No berries — gather from bushes'); return 0; }
      if (p.hunger >= 100) { say('Already full'); return 0; }
      state.inv.berry -= 1;
      p.hunger = Math.min(100, p.hunger + EAT_BERRY);
      addFloater(p.x, p.y - 30, `+${EAT_BERRY} food`, '#8fd98a');
      return EVENT_EAT;
    }
    if (state.inv.roast <= 0) { say('No roast — cook berries at a campfire (C)'); return 0; }
    if (p.hunger >= 100) { say('Already full'); return 0; }
    state.inv.roast -= 1;
    p.hunger = Math.min(100, p.hunger + EAT_ROAST);
    addFloater(p.x, p.y - 30, `+${EAT_ROAST} food`, '#8fd98a');
    return EVENT_EAT;
  }

  function cook() {
    const p = state.player;
    let near = false;
    for (const b of state.buildings) {
      if (b.kind === 'campfire' && dist(p.x, p.y, b.x, b.y) < 130) { near = true; break; }
    }
    if (!near) { say('Cook at a campfire — stand close and press C'); return 0; }
    if (state.inv.berry < COOK_COST) { say(`Cooking needs ${COOK_COST} berries`); return 0; }
    state.inv.berry -= COOK_COST;
    state.inv.roast = Math.min(PLAYER.carryMax, state.inv.roast + 1);
    addParticles(p.x, p.y - 10, '#ff9a3c', 12, 70);
    say('Roast cooked — restores much more hunger than raw berries');
    return EVENT_COOK;
  }

  function spawnEnemy(kind) {
    const def = ENEMIES[kind];
    // Spawn at a world edge, away from the player so the threat arrives.
    const side = Math.floor(random() * 4);
    let x = 0;
    let y = 0;
    if (side === 0) { x = 60 + random() * (WORLD.w - 120); y = 60; }
    else if (side === 1) { x = 60 + random() * (WORLD.w - 120); y = WORLD.h - 60; }
    else if (side === 2) { x = 60; y = 60 + random() * (WORLD.h - 120); }
    else { x = WORLD.w - 60; y = 60 + random() * (WORLD.h - 120); }
    if (dist(x, y, state.player.x, state.player.y) < 420) {
      x = WORLD.w - x; y = WORLD.h - y; // flip to the far side
    }
    state.enemies.push({
      kind, x, y, hp: def.hp, maxHp: def.hp, attackCd: 0,
      wobble: random() * TAU, slamT: 0, slamX: 0, slamY: 0,
    });
  }

  function startNight() {
    state.phase = 'night';
    state.phaseT = 0;
    state.spawnQueue = nightSpawn(state.day);
    state.spawnTimer = 0.5;
    say(`Night ${state.day} — ${state.spawnQueue.length} threats coming. Hold the fire!`);
    return EVENT_NIGHT;
  }

  function startDay() {
    state.day += 1;
    state.phase = 'day';
    state.phaseT = 0;
    state.player.hp = Math.min(PLAYER.hp, state.player.hp + 12);
    state.player.warm = 1;
    if (state.day > NIGHTS_TO_WIN) {
      state.won = true;
      state.over = true;
      state.score += 500;
      return EVENT_WIN | EVENT_DAWN;
    }
    say(`Dawn of day ${state.day} — the fire held. Gather and rebuild.`);
    return EVENT_DAWN;
  }

  function enemyStep(e, dt) {
    const def = ENEMIES[e.kind];
    const p = state.player;
    // The wraith telegraphs a slam, then deals area damage.
    if (e.kind === 'wraith' && e.slamT > 0) {
      e.slamT -= dt;
      if (e.slamT <= 0) {
        if (dist(p.x, p.y, e.slamX, e.slamY) < 110) hurtPlayer(20, 'The wraith\'s slam');
        addParticles(e.slamX, e.slamY, '#ff5a2a', 26, 220);
      }
      return;
    }
    if (e.kind === 'wraith' && e.attackCd <= 0 && dist(e.x, e.y, p.x, p.y) < 260 && random() < dt * 0.5) {
      e.slamT = 0.9;
      e.slamX = p.x;
      e.slamY = p.y;
      e.attackCd = 4;
      return;
    }
    // Target: the player, unless a cragfiend is nearer a building it can smash.
    let tx = p.x;
    let ty = p.y;
    let targetBuilding = null;
    if (e.kind === 'crag') {
      for (const b of state.buildings) {
        if (dist(e.x, e.y, b.x, b.y) < dist(e.x, e.y, tx, ty)) {
          tx = b.x; ty = b.y; targetBuilding = b;
        }
      }
    }
    const d = dist(e.x, e.y, tx, ty);
    const reach = (targetBuilding ? 30 : PLAYER.radius) + def.radius;
    if (d <= reach + 2) {
      if (e.attackCd <= 0) {
        e.attackCd = 1.3;
        if (targetBuilding) {
          targetBuilding.hp -= def.damage;
          addParticles(targetBuilding.x, targetBuilding.y, '#c9a35c', 8, 100);
          if (targetBuilding.hp <= 0) {
            state.buildings.splice(state.buildings.indexOf(targetBuilding), 1);
            addParticles(targetBuilding.x, targetBuilding.y, '#8a5a2b', 20, 140);
            say(`A ${def.name} smashed your ${BUILDINGS[targetBuilding.kind].name}!`);
          }
        } else {
          hurtPlayer(def.damage, def.name);
        }
      }
      return;
    }
    // Chase, with bats weaving and wraiths drifting straight.
    let angle = Math.atan2(ty - e.y, tx - e.x);
    if (e.kind === 'bat') angle += Math.sin(state.elapsed * 3 + e.wobble) * 0.6;
    const sp = def.speed * (state.phase === 'night' ? 1 : 0.8);
    e.x += Math.cos(angle) * sp * dt;
    e.y += Math.sin(angle) * sp * dt;
    e.x = clamp(e.x, 30, WORLD.w - 30);
    e.y = clamp(e.y, 30, WORLD.h - 30);
    // Walls block; spikes wound.
    for (const b of state.buildings) {
      if (b.kind === 'wall') {
        const rect = buildingRect(b);
        const c = { x: e.x, y: e.y };
        pushCircleRect(c, def.radius, rect);
        e.x = c.x; e.y = c.y;
      } else if (b.kind === 'spikes') {
        if (dist(e.x, e.y, b.x, b.y) < 30) {
          e.hp -= 14 * dt;
          if (random() < dt * 6) addParticles(e.x, e.y, '#ff5a5a', 2, 60);
          if (e.hp <= 0) {
            state.enemies.splice(state.enemies.indexOf(e), 1);
            state.player.kills += 1;
            state.score += def.score;
            addFloater(e.x, e.y, `${def.name} fell on the spikes!`, '#ffe9a8');
          }
        }
      }
    }
    if (e.attackCd > 0) e.attackCd -= dt;
  }

  function hurtPlayer(damage, source) {
    const p = state.player;
    if (p.invuln > 0 || state.over) return;
    p.hp -= damage;
    p.invuln = 0.6;
    addParticles(p.x, p.y, '#ff5a5a', 12, 130);
    addFloater(p.x, p.y - 28, `-${damage} ${source}`, '#ff8a7a');
    if (p.hp <= 0) {
      p.hp = 0;
      state.over = true;
    }
  }

  function step(dt, input) {
    if (state.over) return 0;
    let events = 0;
    state.elapsed += dt;
    state.fireT += dt;
    const p = state.player;

    // --- clock: day into night into dawn, seven nights to win ---
    state.phaseT += dt;
    if (state.phase === 'day' && state.phaseT >= DAY_LEN) events |= startNight();
    else if (state.phase === 'night' && state.phaseT >= NIGHT_LEN) events |= startDay();
    if (state.over) return events | (state.won ? EVENT_WIN : EVENT_OVER);

    // Night spawns arrive in a trickle, not all at once.
    if (state.spawnQueue.length > 0) {
      state.spawnTimer -= dt;
      if (state.spawnTimer <= 0) {
        spawnEnemy(state.spawnQueue.shift());
        state.spawnTimer = 1.6;
      }
    }

    // --- movement ---
    const mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const my = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    if (mx !== 0 || my !== 0) {
      const len = Math.hypot(mx, my);
      p.x += (mx / len) * PLAYER.speed * dt;
      p.y += (my / len) * PLAYER.speed * dt;
      p.face = Math.atan2(my, mx);
    }
    p.x = clamp(p.x, 24, WORLD.w - 24);
    p.y = clamp(p.y, 24, WORLD.h - 24);
    // Walls and campfires are solid for the player; spikes and torches are not.
    for (const b of state.buildings) {
      if (b.kind === 'wall' || b.kind === 'campfire') {
        const c = { x: p.x, y: p.y };
        pushCircleRect(c, PLAYER.radius, buildingRect(b));
        p.x = c.x; p.y = c.y;
      }
    }
    // Nodes are soft: the player slides around them.
    for (const n of state.nodes) {
      if (n.hp <= 0) continue;
      const d = dist(p.x, p.y, n.x, n.y);
      const min = PLAYER.radius + NODES[n.kind].radius - 6;
      if (d < min && d > 0.01) {
        p.x = n.x + ((p.x - n.x) / d) * min;
        p.y = n.y + ((p.y - n.y) / d) * min;
      }
    }

    // --- one-shot actions ---
    if (input.swing && p.swingCd <= 0) events |= swingAt(input.aimAngle);
    if (input.eatBerry) events |= eat('berry');
    if (input.eatRoast) events |= eat('roast');
    if (input.cook) events |= cook();
    if (input.buildKind) {
      state.buildGhost = state.buildGhost && state.buildGhost.kind === input.buildKind
        ? null : { kind: input.buildKind, x: input.mouseX, y: input.mouseY, valid: true };
    }
    if (input.place && state.buildGhost) {
      events |= tryBuild(state.buildGhost.kind, input.mouseX, input.mouseY);
      state.buildGhost = null;
    }
    if (input.cancel) state.buildGhost = null;
    if (state.buildGhost) {
      state.buildGhost.x = input.mouseX;
      state.buildGhost.y = input.mouseY;
      state.buildGhost.valid = dist(input.mouseX, input.mouseY, p.x, p.y) < 260;
    }
    if (p.swing > 0) p.swing -= dt;
    if (p.swingCd > 0) p.swingCd -= dt;
    if (p.invuln > 0) p.invuln -= dt;

    // --- hunger, cold, warmth ---
    p.hunger = Math.max(0, p.hunger - PLAYER.hungerDrain * dt);
    if (p.hunger <= 0) {
      p.hp -= PLAYER.starveDps * dt;
      if (random() < dt * 0.5) addFloater(p.x, p.y - 28, 'Starving!', '#ff8a7a');
      if (p.hp <= 0) { p.hp = 0; state.over = true; return events | EVENT_OVER; }
    }
    let nearFire = false;
    for (const b of state.buildings) {
      const def = BUILDINGS[b.kind];
      if (def.warmth > 0 && dist(p.x, p.y, b.x, b.y) < def.warmth) { nearFire = true; break; }
    }
    if (state.phase === 'night' && !nearFire) {
      p.warm = Math.max(0, p.warm - dt / 25);
      if (p.warm <= 0) {
        p.hp -= PLAYER.coldDps * dt;
        if (random() < dt * 0.5) addFloater(p.x, p.y - 28, 'Freezing!', '#9ecfff');
        if (p.hp <= 0) { p.hp = 0; state.over = true; return events | EVENT_OVER; }
      }
    } else {
      p.warm = Math.min(1, p.warm + dt / 8);
    }

    // --- enemies ---
    for (let i = state.enemies.length - 1; i >= 0; i--) {
      enemyStep(state.enemies[i], dt);
      if (state.over) return events | EVENT_OVER;
    }

    // --- regrowing bushes, fire embers, particles, floaters ---
    for (const n of state.nodes) {
      if (n.kind === 'bush' && n.hp <= 0) {
        n.regrow -= dt;
        if (n.regrow <= 0) { n.hp = NODES.bush.hp; n.maxHp = NODES.bush.hp; }
      }
    }
    for (const b of state.buildings) {
      if (b.kind === 'campfire' || b.kind === 'torch') {
        if (random() < dt * 14) {
          state.particles.push({
            x: b.x + (random() - 0.5) * 14, y: b.y - 6,
            vx: (random() - 0.5) * 12, vy: -28 - random() * 30,
            life: 0.6 + random() * 0.5, maxLife: 1.1,
            color: random() < 0.5 ? '#ffb347' : '#ff7a2a', size: 2 + random() * 2.5,
          });
        }
      }
    }
    for (let i = state.particles.length - 1; i >= 0; i--) {
      const pt = state.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) { state.particles.splice(i, 1); continue; }
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy -= 12 * dt;
    }
    for (let i = state.floaters.length - 1; i >= 0; i--) {
      const f = state.floaters[i];
      f.life -= dt;
      f.y -= 26 * dt;
      if (f.life <= 0) state.floaters.splice(i, 1);
    }
    if (state.messageT > 0) state.messageT -= dt;

    if (events & EVENT_HURT) { /* hurtPlayer reports through hp; kept for symmetry */ }
    return events;
  }

  // How dark the world is: 0 at noon, 1 at midnight. Day fades out, night in.
  function darkness() {
    const cycle = DAY_LEN + NIGHT_LEN;
    const t = state.phase === 'day' ? state.phaseT : DAY_LEN + state.phaseT;
    const f = t / cycle;
    if (f < 0.55) return 0;
    if (f < 0.68) return (f - 0.55) / 0.13 * 0.85; // dusk
    if (f < 0.9) return 0.85;
    return 0.85 * (1 - (f - 0.9) / 0.1); // dawn lightening
  }

  function phaseProgress() {
    return state.phase === 'day' ? state.phaseT / DAY_LEN : state.phaseT / NIGHT_LEN;
  }

  reset();
  return {
    state, reset, step, darkness, phaseProgress,
    placeBuilding, tryBuild, swingAt, eat, cook, canAfford, buildingRect,
  };
}
