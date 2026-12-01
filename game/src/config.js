// Emberkeep — all tuning in one place. Every number the rules need lives
// here so the balance can be read (and argued about) without digging
// through the simulation. Times are seconds, distances pixels, damage
// and health plain points.

export const CFG = {
  // The clearing the game happens in.
  WORLD_W: 2600,
  WORLD_H: 1900,

  // Seven Nights: a 75 s day, a 45 s night, win at the dawn of day 8.
  DAY_LEN: 75,
  NIGHT_LEN: 45,
  NIGHTS: 7,

  // The keeper.
  PLAYER_SPEED: 178,
  PLAYER_R: 16,
  PLAYER_HP: 100,
  PLAYER_HP_MAX: 100,
  HUNGER_MAX: 100,
  // A full belly lasts about five minutes of play.
  HUNGER_DRAIN: 100 / 300,
  STARVE_DPS: 2,
  COLD_DPS: 1.6,
  DAWN_HEAL: 12,
  WARMTH_MAX: 100,
  WARMTH_DRAIN: 26,
  WARMTH_RECOVER: 60,

  // The axe: 40 damage a swing, 1.3 s between swings, 78 px reach.
  SWING_DMG: 40,
  SWING_CD: 1.3,
  SWING_RANGE: 78,
  SWING_ARC: 0.25,

  // Food.
  BERRY_HUNGER: 14,
  ROAST_HUNGER: 42,
  COOK_BERRIES: 3,

  // What a node gives per hit, and what it gives when it falls / is picked.
  PINE_HP: 3,
  PINE_HIT_WOOD: 1,
  PINE_FELL_WOOD: 2,
  BOULDER_HP: 4,
  BOULDER_HIT_STONE: 1,
  BOULDER_FELL_STONE: 2,
  BUSH_BERRIES: 4,
  BUSH_REGROW: 40,

  // Buildings: cost, health, and how far their warmth reaches.
  BUILD: {
    campfire: { wood: 5, stone: 3, hp: 150, warm: 200, light: 260, name: 'Campfire' },
    wall: { wood: 4, stone: 0, hp: 130, warm: 0, light: 0, name: 'Palisade Wall' },
    spike: { wood: 3, stone: 2, hp: 90, warm: 0, light: 0, name: 'Spike Trap' },
    torch: { wood: 2, stone: 1, hp: 60, warm: 115, light: 150, name: 'Torch' },
  },
  BUILD_ORDER: ['campfire', 'wall', 'spike', 'torch'],
  BUILD_RANGE: 150,
  SPIKE_DMG: 25,
  SPIKE_TICK: 0.8,

  // Threats. Wolves from night 1, bats from night 2, cragfiends from 4.
  FOE: {
    wolf: { hp: 60, speed: 96, dmg: 7, range: 30, atkCd: 1.0, r: 15, fromNight: 1 },
    bat: { hp: 40, speed: 122, dmg: 5, range: 26, atkCd: 1.1, r: 12, fromNight: 2 },
    crag: { hp: 170, speed: 44, dmg: 15, range: 34, atkCd: 1.6, r: 22, fromNight: 4, smashes: true },
    wraith: { hp: 320, speed: 62, dmg: 18, range: 44, atkCd: 1.4, r: 30, fromNight: 7, boss: true, smashes: false },
  },
  // Night n spawns 1+n wolves, n-1 bats, n-3 cragfiends; night 7 adds the boss.
  WOLF_BASE: 1,
  BOSS_ESCORT_WOLVES: 3,
  BOSS_ESCORT_BATS: 2,
  SPAWN_DIST_MIN: 480,
  SPAWN_DIST_MAX: 700,
  WRAITH_SLAM_EVERY: 6,
  WRAITH_SLAM_WARN: 1.0,
  WRAITH_SLAM_R: 120,

  // Night light. 1 = full dark; the renderer multiplies by this.
  NIGHT_DARK: 0.82,
  // A faint warm rim on foes standing inside firelight (so night fights read).
  RIM_LIGHT: 0.55,

  // Scoring.
  SCORE_KILL: 10,
  SCORE_DAY: 150,
  SCORE_GATHER: 2,
  SCORE_BUILD: 25,
};

// Keys 1-4 in build-menu order.
export const BUILD_KEYS = ['campfire', 'wall', 'spike', 'torch'];
