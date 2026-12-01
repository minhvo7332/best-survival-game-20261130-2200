// Emberkeep — a small seeded random generator (mulberry32). The world
// simulation and the screenshot scenes both draw from it, so a given
// seed always grows the same clearing and the same nights.

export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Float in [min, max).
export function range(rng, min, max) {
  return min + rng() * (max - min);
}

// Integer in [min, max] inclusive.
export function int(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

// One element of an array.
export function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

// A point at a random angle and distance from (x, y).
export function ringPoint(rng, x, y, minD, maxD) {
  const a = rng() * Math.PI * 2;
  const d = range(rng, minD, maxD);
  return { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d };
}
