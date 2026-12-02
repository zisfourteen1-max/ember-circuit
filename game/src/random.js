// Seeded random numbers (mulberry32) so screenshot modes and decoration
// placement are deterministic from a single seed.

export function makeRng(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickFrom(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

// A small deterministic 2D value-noise field used for sand shading.
export function makeNoise(seed) {
  const rng = makeRng(seed);
  const grid = new Float32Array(64 * 64);
  for (let i = 0; i < grid.length; i++) grid[i] = rng();
  return function noiseAt(x, y) {
    const gx = Math.floor(x / 90);
    const gy = Math.floor(y / 90);
    const fx = x / 90 - gx;
    const fy = y / 90 - gy;
    const s = (a, b) => grid[((b % 64 + 64) % 64) * 64 + ((a % 64 + 64) % 64)];
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const top = s(gx, gy) + (s(gx + 1, gy) - s(gx, gy)) * sx;
    const bot = s(gx, gy + 1) + (s(gx + 1, gy + 1) - s(gx, gy + 1)) * sx;
    return top + (bot - top) * sy;
  };
}
