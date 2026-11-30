// Emberkeep v2 — every number the game balances on, in one place.
// Resources, recipes, enemies, the day/night clock, the win condition.
// v2 keeps v1's tuning exactly (the bot that won all seven nights was
// balanced against these numbers); it only adds the rim-light tuning for
// enemy visibility inside firelight (see RIM_LIGHT below).
export const WORLD = { w: 2400, h: 1600 };
export const VIEW = { w: 1280, h: 720 };

export const STEP = 1 / 60;

export const DAY_LEN = 75; // seconds of daylight per day
export const NIGHT_LEN = 45; // seconds of night per night
export const NIGHTS_TO_WIN = 7;

export const PLAYER = {
  radius: 16,
  speed: 215, // px per second
  hp: 100,
  hunger: 100,
  hungerDrain: 100 / 300, // a full belly lasts ~5 minutes
  starveDps: 2.5,
  coldDps: 3,
  swingRange: 100,
  swingArc: 1.9, // radians around the aim
  swingDamage: 40,
  swingCooldown: 0.38,
  carryMax: 99,
};

export const RESOURCES = {
  wood: { name: 'Wood', color: '#b07a3f' },
  stone: { name: 'Stone', color: '#9aa3ad' },
  berry: { name: 'Berries', color: '#c94f6d' },
  roast: { name: 'Roast', color: '#e08a3c' },
};

// Buildables: key, name, cost, hp, what it does. All four are placeable.
export const BUILDINGS = {
  campfire: {
    key: '1', name: 'Campfire', cost: { wood: 5, stone: 3 }, hp: 120,
    warmth: 230, light: 260, blurb: 'Warmth, light, cooks berries (C)',
  },
  wall: {
    key: '2', name: 'Palisade Wall', cost: { wood: 4 }, hp: 160,
    warmth: 0, light: 0, blurb: 'Blocks wolves and wraiths',
  },
  spikes: {
    key: '3', name: 'Spike Trap', cost: { wood: 3, stone: 2 }, hp: 80,
    warmth: 0, light: 0, blurb: 'Wounds anything that steps on it',
  },
  torch: {
    key: '4', name: 'Torch', cost: { wood: 2, stone: 1 }, hp: 60,
    warmth: 110, light: 170, blurb: 'A small circle of warmth and light',
  },
};

export const BUILD_ORDER = ['campfire', 'wall', 'spikes', 'torch'];

// Threats: three kinds plus the night-7 boss. Distinct speed / hp / damage.
export const ENEMIES = {
  wolf: { name: 'Grey Wolf', hp: 55, speed: 132, damage: 7, radius: 15, color: '#6b7280', score: 10 },
  bat: { name: 'Dusk Bat', hp: 30, speed: 170, damage: 5, radius: 12, color: '#7c5cd6', score: 15 },
  crag: { name: 'Cragfiend', hp: 130, speed: 62, damage: 15, radius: 24, color: '#8a6d4b', score: 25 },
  wraith: { name: 'Ember Wraith', hp: 320, speed: 88, damage: 18, radius: 34, color: '#e2583e', score: 100 },
};

// How many of each threat a night sends. Night 7 adds the boss.
export function nightSpawn(night) {
  const list = [];
  const wolves = 1 + night;
  for (let i = 0; i < wolves; i++) list.push('wolf');
  if (night >= 2) for (let i = 0; i < night - 1; i++) list.push('bat');
  if (night >= 4) for (let i = 0; i < night - 3; i++) list.push('crag');
  if (night >= NIGHTS_TO_WIN) list.push('wraith');
  return list;
}

export const NODES = {
  pine: { resource: 'wood', yield: 2, hp: 3, radius: 22 },
  boulder: { resource: 'stone', yield: 2, hp: 3, radius: 24 },
  bush: { resource: 'berry', yield: 3, hp: 2, radius: 18, regrow: 40 },
};

export const EAT_BERRY = 14; // hunger restored by one berry
export const COOK_COST = 3; // berries per roast
export const EAT_ROAST = 42; // hunger restored by one roast

// v2: how strongly an enemy standing inside a fire's light gets a warm rim
// (alpha at the fire's centre, fading to nothing at the light's edge).
export const RIM_LIGHT = { alpha: 0.55, color: [255, 170, 60] };

export const PALETTE = {
  grassDay: '#5d8a48',
  grassNight: '#1d2f22',
  dirt: '#7a5c38',
  water: '#3f7fa8',
  panel: '#241a12',
  text: '#f3e9d2',
  muted: '#c9b48a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const BEST_KEY = 'emberkeep.best';
