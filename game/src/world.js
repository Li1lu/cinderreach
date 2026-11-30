// The voxel isle and the Cinder Tide. Blocks live in a sparse map packed into one number per cell;
// generation grows a home isle, eight drifting islets and the quartz they hide. The Tide reaches only
// what belongs to the Reachwalker: the home isle's own blocks and every block placed by hand, so the
// far islets stay whole while your rim, your floor and your bridge burn. Wardstone is never eaten.
import {
  AIR, ASHWOOD, BLOCKS, CHALK, CINDERSTONE, DECAY, EMBERGLASS, HEARTH, HOME, LOAM, QUARTZ, SLATE, WARD,
  WRAITHBANE,
} from './config.js';
import { createRandom } from './random.js';
import { fbm2, fbm3 } from './noise.js';

const LIMIT = 96;
const HEIGHT = 80;
const OFFSET = 128;

const pack = (x, y, z) => ((x + OFFSET) << 16) | ((z + OFFSET) << 8) | y;
const unpackX = (key) => (key >> 16) - OFFSET;
const unpackZ = (key) => ((key >> 8) & 255) - OFFSET;
const unpackY = (key) => key & 255;

export function createWorld(seed = 1) {
  const blocks = new Map();
  /** The home isle as generated: the Tide can come for these wherever they stand. */
  const homeKeys = new Set();
  /** The home isle's reachable rim, outside the Hearth's ward: its loss is the isle's integrity. */
  const rimKeys = new Set();
  /** Blocks the player placed: the Tide can eat these wherever they stand, bridges included. */
  const builtKeys = new Set();
  /** Rim cells a Wardstone has shielded from the Tide at least once: the run's "blocks saved". */
  const savedKeys = new Set();
  const state = {
    seed,
    homeTotal: 0,
    integrity: 100,
    /** Points the Deep has clawed off the isle outside the Tide's own bites (Ember Wraith strikes). */
    penalty: 0,
    burned: 0,
    hearth: { x: 0, y: HOME.top + 1, z: 0 },
    shardSpots: [],
    islets: [],
    savedKeys,
    version: 0,
    spawn: { x: 0.5, z: HOME.spawnZ },
  };
  const inside = (x, y, z) => x > -LIMIT && x < LIMIT && z > -LIMIT && z < LIMIT && y > 0 && y < HEIGHT;
  const get = (x, y, z) => (inside(x, y, z) ? blocks.get(pack(x, y, z)) ?? AIR : AIR);
  const isSolid = (x, y, z) => get(x, y, z) !== AIR;
  const set = (x, y, z, id, home = false) => {
    if (!inside(x, y, z)) return;
    const key = pack(x, y, z);
    if (id === AIR) blocks.delete(key);
    else blocks.set(key, id);
    if (home) homeKeys.add(key);
    state.version += 1;
  };

  /** Place a block on the player's account, so the Tide may come for it. */
  function place(x, y, z, id) {
    set(x, y, z, id);
    const key = pack(x, y, z);
    if (id === AIR) builtKeys.delete(key);
    else builtKeys.add(key);
  }

  /** The top solid cell of a column, or -1 for open sky. */
  function topSolid(x, z) {
    for (let y = HEIGHT - 1; y > 0; y -= 1) if (isSolid(x, y, z)) return y;
    return -1;
  }

  /**
   * Grow one island: rolling loam over a palewash band, duskslate beneath, and a torn underside of
   * hanging rock from 3D noise so it reads as a piece pulled out of the ground, not a tidy box.
   */
  function addIsland(cx, cz, topY, radius, home = false) {
    const r = Math.ceil(radius + 2);
    for (let dz = -r; dz <= r; dz += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        const dist = Math.hypot(dx, dz) / radius;
        const edge = 0.88 + (fbm2((cx + dx) * 0.19, (cz + dz) * 0.19, seed + 3) - 0.5) * 0.3;
        if (dist > edge) continue;
        const lift = (fbm2((cx + dx) * 0.23, (cz + dz) * 0.23, seed + 9) - 0.5) * 3.0;
        const top = topY + Math.round(lift + (1 - Math.min(1, dist)) * 1.1);
        const spike = Math.max(0, fbm3((cx + dx) * 0.3, topY * 0.4, (cz + dz) * 0.3, seed + 31) - 0.52);
        const cone = Math.pow(Math.max(0, 1 - dist), 1.25) * 5.0;
        const depth = Math.max(2, Math.round(2 + cone + spike * 13 * (1 - dist * 0.5)));
        for (let d = 0; d < depth; d += 1) {
          const y = top - d;
          let id = d === 0 || d === 1 ? LOAM : d === 2 ? CHALK : SLATE;
          // A seam of Cinderstone glows in the deepest rock, so looking down is worth it.
          if (d >= 3 && fbm3((cx + dx) * 0.42, y * 0.5, (cz + dz) * 0.42, seed + 57) > 0.63) id = CINDERSTONE;
          set(cx + dx, y, cz + dz, id, home);
        }
      }
    }
    return { cx, cz, topY, radius };
  }

  /** The fixed ring of drifting islets; together they hide the ten shards. */
  const ISLETS = [
    { a: 0.22, d: 24, y: 27, r: 4.6, shards: 1 },
    { a: 1.02, d: 29, y: 29, r: 3.8, shards: 1 },
    { a: 1.86, d: 23, y: 24, r: 3.6, shards: 2 },
    { a: 2.66, d: 32, y: 31, r: 4.2, shards: 1 },
    { a: 3.44, d: 26, y: 27, r: 3.5, shards: 1 },
    { a: 4.28, d: 30, y: 23, r: 4.1, shards: 2 },
    { a: 5.08, d: 24, y: 30, r: 3.3, shards: 1 },
    { a: 5.88, d: 34, y: 26, r: 4.4, shards: 1 },
  ];

  /** A quartz crystal on a palewash plinth, so a shard is a landmark and not a pebble in the moss. */
  function addShard(cx, cz) {
    const top = topSolid(cx, cz);
    if (top < 0) return;
    set(cx, top, cz, CHALK);
    set(cx, top + 1, cz, QUARTZ);
    state.shardSpots.push({ x: cx, y: top + 1, z: cz });
  }

  /** Broken wardstone pillars: the isle's old wardens, and a glowing beacon from across the gap. */
  function addWardRuin(cx, cz, top) {
    set(cx - 1, top + 1, cz, WARD);
    set(cx - 1, top + 2, cz, WARD);
    set(cx + 2, top + 1, cz + 1, WARD);
    set(cx + 2, top + 2, cz + 1, WARD);
    set(cx + 2, top + 3, cz + 1, WARD);
  }

  /** Build a fresh isle from the seed: home island, drifting islets, the Hearth and the quartz. */
  function generate() {
    blocks.clear();
    homeKeys.clear();
    rimKeys.clear();
    builtKeys.clear();
    state.shardSpots.length = 0;
    state.islets.length = 0;
    state.penalty = 0;
    state.burned = 0;
    savedKeys.clear();
    state.version += 1;

    addIsland(0, 0, HOME.top, HOME.radius, true);

    for (const isle of ISLETS) {
      const cx = Math.round(Math.cos(isle.a) * isle.d);
      const cz = Math.round(Math.sin(isle.a) * isle.d);
      addIsland(cx, cz, isle.y, isle.r);
      const top = topSolid(cx, cz);
      if (top < 0) continue;
      state.islets.push({ x: cx, z: cz, top, r: isle.r });
      addShard(cx, cz);
      // An Emberglass cluster at the foot of the plinth: glass grown where the Tide passed.
      if (isle.r > 3.6) {
        set(cx - 1, top + 1, cz, EMBERGLASS);
        set(cx - 2, top + 1, cz + 1, EMBERGLASS);
      }
      if (isle.shards > 1) addShard(cx + 1, cz + 1);
      if (isle.r > 3.9) addWardRuin(cx, cz, top);
    }

    // Small unmarked rocks: places to look at, and somewhere to put a foot down mid-gap.
    const rocks = [[-28, 20, 34, 2.4], [31, 33, -20, 2.0], [-12, 36, -31, 1.8], [40, 20, 14, 2.2]];
    for (const [x, z, y, r] of rocks) addIsland(x, z, y, r);

    // Ashwood spires on the home isle: the isle's own dead trees, a hand's reach from spawn.
    const spireRng = createRandom((seed ^ 0x71a5) >>> 0);
    let spires = 0;
    for (let tries = 0; tries < 90 && spires < 6; tries += 1) {
      const a = spireRng() * Math.PI * 2;
      const r = 9.4 + spireRng() * 4.2;
      const x = Math.round(Math.cos(a) * r);
      const z = Math.round(Math.sin(a) * r);
      const top = topSolid(x, z);
      if (top < HOME.top - 2) continue;
      if (isSolid(x, top + 1, z)) continue;
      const height = 3 + Math.floor(spireRng() * 2);
      for (let h = 1; h <= height; h += 1) set(x, top + h, z, ASHWOOD, true);
      if (spireRng() < 0.6) set(x + 1, top + height - 1, z, ASHWOOD, true);
      if (spireRng() < 0.5) set(x, top + height - 1, z + 1, ASHWOOD, true);
      spires += 1;
    }

    // The Hearth: a warded deck and a gold pillar at the heart of the home isle.
    const centerTop = topSolid(0, 0);
    const deckY = centerTop;
    for (let dz = -2; dz <= 2; dz += 1) {
      for (let dx = -2; dx <= 2; dx += 1) {
        if (Math.hypot(dx, dz) > 2.4) continue;
        set(dx, deckY, dz, WARD);
        set(dx, deckY + 1, dz, AIR);
      }
    }
    set(0, deckY + 1, 0, HEARTH);
    set(0, deckY + 2, 0, HEARTH);
    set(0, deckY + 3, 0, HEARTH);
    for (const [dx, dz] of [[-2, -2], [2, -2], [-2, 2], [2, 2]]) {
      set(dx, deckY + 1, dz, WARD);
      set(dx, deckY + 2, dz, WARD);
    }
    state.hearth = { x: 0, y: deckY + 2, z: 0 };
    state.spawn = { x: 0.5, z: HOME.spawnZ };
    // The Hearth's ward keeps a disc of the isle intact; integrity is the rim beyond it, which is
    // exactly the part the Cinder Tide can reach. Wardstone put along that rim is what saves it.
    for (const key of homeKeys) {
      const x = unpackX(key);
      const z = unpackZ(key);
      if (Math.hypot(x - state.hearth.x, z - state.hearth.z) >= DECAY.safeRadius) rimKeys.add(key);
    }
    state.homeTotal = rimKeys.size;
    updateIntegrity();
  }

  /** Recount the isle's rim: integrity is the share of the reachable home rock still standing. */
  function updateIntegrity() {
    if (!state.homeTotal) {
      state.integrity = 100;
      return state.integrity;
    }
    let left = 0;
    for (const key of rimKeys) if (blocks.has(key)) left += 1;
    state.integrity = Math.max(0, Math.round((left / state.homeTotal) * 100) - state.penalty);
    return state.integrity;
  }

  /**
   * Claw a point of integrity off the isle without removing a block: an Ember Wraith's strike when
   * the Reachwalker carries no shard. The penalty is part of the isle's health, so the HUD, the tide
   * line and the collapse check all see it, exactly like rock burned by the Cinder Tide.
   */
  function damage(points = 1) {
    state.penalty += Math.max(0, points);
    updateIntegrity();
    return state.integrity;
  }

  const hasHomeKey = (key) => homeKeys.has(key);
  const hasBuiltKey = (key) => builtKeys.has(key);

  /** Remove a block; true if something was there. Losing home rock shows up in integrity at once. */
  function remove(x, y, z) {
    const key = pack(x, y, z);
    if (!blocks.has(key)) return false;
    blocks.delete(key);
    builtKeys.delete(key);
    state.version += 1;
    if (rimKeys.has(key)) updateIntegrity();
    return true;
  }

  /** Whether a cell touches open air along a side or underneath: a cell the Tide can reach. */
  function exposed(x, y, z) {
    return (
      !isSolid(x + 1, y, z) || !isSolid(x - 1, y, z) ||
      !isSolid(x, y, z + 1) || !isSolid(x, y, z - 1) ||
      !isSolid(x, y - 1, z)
    );
  }

  /**
   * Wardstone shields the six blocks it touches: the Tide will not cross a ward's threshold. A line
   * of it along the rim is what turns "the isle is melting" into "this end holds" — and one block
   * of it placed against a bridge is what keeps that bridge from being eaten underfoot.
   */
  function wardedNeighbour(x, y, z) {
    return (
      get(x + 1, y, z) === WARD || get(x - 1, y, z) === WARD ||
      get(x, y + 1, z) === WARD || get(x, y - 1, z) === WARD ||
      get(x, y, z + 1) === WARD || get(x, y, z - 1) === WARD ||
      get(x + 1, y, z) === WRAITHBANE || get(x - 1, y, z) === WRAITHBANE ||
      get(x, y + 1, z) === WRAITHBANE || get(x, y - 1, z) === WRAITHBANE ||
      get(x, y, z + 1) === WRAITHBANE || get(x, y, z - 1) === WRAITHBANE
    );
  }

  /** Every Wardstone and Wraithbane ward in the world, for the wraiths' repulsion and its aura. */
  function wardCells() {
    const cells = [];
    for (const [key, id] of blocks) {
      if (id !== WARD && id !== WRAITHBANE) continue;
      cells.push({ x: unpackX(key), y: unpackY(key), z: unpackZ(key), id });
    }
    return cells;
  }

  /**
   * Eat the rim: pick up to `count` exposed, burnable cells of the home isle or of what the player
   * built, outside the Hearth's ward, and delete them. Candidates are sampled without replacement so
   * a pulse never bites the same block twice. Returns what burned so the game can throw embers.
   */
  /**
   * A stable 0..1 jitter per cell, so the order candidates are chosen in does not depend on how
   * many times it was asked: asking twice for the same world gives the same answer, which is what
   * lets the telegraph show the very blocks the next bite will take.
   */
  function cellJitter(key) {
    let h = (key ^ (key >>> 13) ^ seed) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
    h = Math.imul(h ^ (h >>> 16), 0x45d9f3b) >>> 0;
    return (h >>> 0) / 4294967296;
  }

  /** Every exposed, burnable rim or built cell, ranked in the order the Tide would eat them. */
  function decayCandidates(count = DECAY.blocks) {
    const home = [];
    const built = [];
    for (const [key, id] of blocks) {
      if (!BLOCKS[id].burnable) continue;
      if (!homeKeys.has(key) && !builtKeys.has(key)) continue;
      const x = unpackX(key);
      const y = unpackY(key);
      const z = unpackZ(key);
      if (y < 4) continue;
      if (Math.hypot(x - state.hearth.x, z - state.hearth.z) < DECAY.safeRadius) continue;
      if (!exposed(x, y, z)) continue;
      if (wardedNeighbour(x, y, z)) {
        savedKeys.add(key);
        continue;
      }
      (homeKeys.has(key) ? home : built).push(key);
    }
    // The isle itself is the main course; player work is a side dish, so a bridge can outlive a while.
    // The home rim is eaten from the outside in, so the burning line closes on the Hearth instead of
    // pocking the isle with holes: the farthest exposed cells go first.
    const rank = new Map();
    for (const key of home) {
      const d = Math.hypot(unpackX(key) - state.hearth.x, unpackZ(key) - state.hearth.z);
      rank.set(key, d + cellJitter(key) * 2.2);
    }
    home.sort((a, b) => rank.get(b) - rank.get(a));
    const ordered = [];
    const fromHome = Math.min(home.length, Math.ceil(count * 0.75));
    ordered.push(...home.slice(0, fromHome));
    const rest = Math.max(0, count - ordered.length);
    if (rest && built.length) {
      built.sort((a, b) => cellJitter(a) - cellJitter(b));
      ordered.push(...built.slice(0, rest));
    }
    if (ordered.length < count) ordered.push(...home.slice(fromHome, fromHome + (count - ordered.length)));
    return ordered.map((key) => {
      const x = unpackX(key);
      const y = unpackY(key);
      const z = unpackZ(key);
      return { x, y, z, id: blocks.get(key), key };
    });
  }

  /**
   * Eat the rim. A planned list from decayCandidates is spent first (the blocks the telegraph
   * pulsed), topped up from the same ranking when the player has changed the rim since.
   */
  function decayPulse(count = DECAY.blocks, planned = null) {
    const picked = [];
    const seen = new Set();
    if (planned) {
      for (const cell of planned) {
        if (picked.length >= count) break;
        const key = pack(cell.x, cell.y, cell.z);
        const id = blocks.get(key);
        if (id === undefined || !BLOCKS[id].burnable) continue;
        picked.push(key);
        seen.add(key);
      }
    }
    if (picked.length < count) {
      for (const cell of decayCandidates(count + seen.size)) {
        if (picked.length >= count) break;
        if (seen.has(cell.key)) continue;
        picked.push(cell.key);
        seen.add(cell.key);
      }
    }

    const removed = [];
    for (const key of picked) {
      const x = unpackX(key);
      const y = unpackY(key);
      const z = unpackZ(key);
      const id = blocks.get(key);
      if (id === undefined) continue;
      blocks.delete(key);
      builtKeys.delete(key);
      removed.push({ x, y, z, id });
    }
    if (removed.length) {
      state.version += 1;
      state.burned += removed.length;
      updateIntegrity();
    }
    return removed;
  }

  /**
   * Walk a ray through the grid in small steps and return the first solid cell and the last empty
   * cell the ray crossed before it, in blocks. Tracking the last empty cell rather than stepping
   * back along the dominant axis is what makes `prev` the face actually hit: a ray falling onto a
   * block can cross the block's top plane before its side plane, and the dominant axis alone would
   * then hand back a cell inside the rock (and every placement there would be refused). `max` is the
   * player's reach, in blocks.
   */
  function raycast(ox, oy, oz, dx, dy, dz, max) {
    const len = Math.hypot(dx, dy, dz) || 1;
    const nx = dx / len;
    const ny = dy / len;
    const nz = dz / len;
    let px = Math.floor(ox);
    let py = Math.floor(oy);
    let pz = Math.floor(oz);
    let prev = { x: px, y: py, z: pz };
    for (let t = 0.05; t <= max; t += 0.04) {
      const x = Math.floor(ox + nx * t);
      const y = Math.floor(oy + ny * t);
      const z = Math.floor(oz + nz * t);
      if (x === px && y === py && z === pz) continue;
      const id = get(x, y, z);
      if (id !== AIR) return { x, y, z, id, prev };
      prev = { x, y, z };
      px = x;
      py = y;
      pz = z;
    }
    return null;
  }

  /** The nearest islet to a point, for the HUD's bearing to the next shard. */
  function nearestIslet(x, z) {
    let best = null;
    let bestDist = Infinity;
    for (const isle of state.islets) {
      const d = Math.hypot(isle.x - x, isle.z - z);
      if (d < bestDist) {
        bestDist = d;
        best = isle;
      }
    }
    return best;
  }

  generate();
  return {
    state,
    blocks,
    generate,
    get,
    set,
    place,
    remove,
    isSolid,
    topSolid,
    exposed,
    wardedNeighbour,
    wardCells,
    damage,
    decayPulse,
    decayCandidates,
    raycast,
    updateIntegrity,
    nearestIslet,
    hasHomeKey,
    hasBuiltKey,
    pack,
  };
}
