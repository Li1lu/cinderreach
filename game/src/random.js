// Seeded randomness for CINDERREACH: one generator every system draws from, plus the two helpers the
// Cinder Tide and the islet generation need. A seed always rebuilds the same isle, which is also what
// makes the staged screenshot scenes repeatable frame for frame.

/** Mulberry32: a small, fast, seeded generator returning [0, 1). */
export function createRandom(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A whole number in [lo, hi], used for depths and lifts. */
export function randomInt(random, lo, hi) {
  return lo + Math.floor(random() * (hi - lo + 1));
}

/**
 * Pick `count` distinct items from `items` (at most all of them), in a random order, without
 * allocating a shuffled copy: a partial Fisher-Yates over a scratch list. The Tide uses this so a
 * pulse never bites the same block twice and the whole rim burns evenly rather than in clumps.
 */
export function sampleWithoutReplacement(items, count, random) {
  const pool = items.slice();
  const take = Math.min(count, pool.length);
  const out = [];
  for (let i = 0; i < take; i += 1) {
    const j = i + Math.floor(random() * (pool.length - i));
    out.push(pool[j]);
    pool[j] = pool[i];
  }
  return out;
}
