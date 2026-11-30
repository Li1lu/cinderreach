// Every tuning number for CINDERREACH in one place: the voxel kinds and their art, the isle's size
// and decay, the player's body, reach and the colour of the Ember Deep.
// Blocks are unit cubes; y points up and the home isle floats around y = 27.

export const AIR = 0;
export const LOAM = 1;
export const SLATE = 2;
export const CHALK = 3;
export const WARD = 4;
export const QUARTZ = 5;
export const HEARTH = 6;
export const EMBERGLASS = 7;
export const ASHWOOD = 8;
export const CINDERSTONE = 9;
export const WRAITHBANE = 10;

/** Atlas tile numbers, drawn by textures.js (8 columns of 16px tiles). */
export const TILE = {
  loamTop: 0,
  loamSide: 1,
  slate: 2,
  chalk: 3,
  ward: 4,
  quartz: 5,
  hearth: 6,
  ember: 7,
  loamTop2: 8,
  loamTop3: 9,
  slate2: 10,
  chalk2: 11,
  ward2: 12,
  quartz2: 13,
  emberglass: 16,
  emberglass2: 17,
  ashTop: 18,
  ashSide: 19,
  ashTop2: 20,
  ashSide2: 21,
  cinder: 22,
  cinder2: 23,
  crack0: 24,
  crack1: 25,
  crack2: 26,
  crack3: 27,
  wardbane: 28,
  wardbane2: 29,
};

/**
 * Each block: its own name, its atlas tiles per face, the variants a face may pick from (so a wall
 * is not one repeated stamp), whether the Cinder Tide can eat it, whether it glows, and what mining
 * it gives back.
 */
export const BLOCKS = [
  { name: 'Air', solid: false, mineable: false, burnable: false, glow: 0, tiles: null, yield: null },
  {
    name: 'Emberloam',
    solid: true,
    mineable: true,
    burnable: true,
    glow: 0.05,
    tiles: { top: TILE.loamTop, side: TILE.loamSide, bottom: TILE.slate },
    variants: { top: [TILE.loamTop, TILE.loamTop2, TILE.loamTop3] },
    yield: LOAM,
    chip: [0.55, 0.33, 0.22],
  },
  {
    name: 'Duskslate',
    solid: true,
    mineable: true,
    burnable: true,
    glow: 0,
    tiles: { top: TILE.slate, side: TILE.slate, bottom: TILE.slate },
    variants: { top: [TILE.slate, TILE.slate2], side: [TILE.slate, TILE.slate2] },
    yield: SLATE,
    chip: [0.29, 0.3, 0.37],
  },
  {
    name: 'Palewash',
    solid: true,
    mineable: true,
    burnable: true,
    glow: 0,
    tiles: { top: TILE.chalk, side: TILE.chalk, bottom: TILE.chalk },
    variants: { top: [TILE.chalk, TILE.chalk2], side: [TILE.chalk, TILE.chalk2] },
    yield: CHALK,
    chip: [0.78, 0.74, 0.8],
  },
  {
    name: 'Wardstone',
    solid: true,
    mineable: true,
    burnable: false,
    glow: 0.9,
    tiles: { top: TILE.ward, side: TILE.ward, bottom: TILE.ward },
    variants: { top: [TILE.ward, TILE.ward2], side: [TILE.ward, TILE.ward2] },
    yield: WARD,
    chip: [1.0, 0.63, 0.22],
  },
  {
    name: 'Skyquartz',
    solid: true,
    mineable: true,
    burnable: false,
    glow: 0.95,
    tiles: { top: TILE.quartz, side: TILE.quartz, bottom: TILE.quartz },
    variants: { top: [TILE.quartz, TILE.quartz2], side: [TILE.quartz, TILE.quartz2] },
    yield: QUARTZ,
    chip: [1.0, 0.35, 0.66],
  },
  {
    name: 'Hearth',
    solid: true,
    mineable: false,
    burnable: false,
    glow: 1,
    tiles: { top: TILE.hearth, side: TILE.hearth, bottom: TILE.hearth },
    yield: null,
    chip: [1.0, 0.82, 0.35],
  },
  {
    name: 'Emberglass',
    solid: true,
    mineable: true,
    burnable: false,
    glow: 0.8,
    tiles: { top: TILE.emberglass, side: TILE.emberglass, bottom: TILE.emberglass },
    variants: { top: [TILE.emberglass, TILE.emberglass2], side: [TILE.emberglass, TILE.emberglass2] },
    yield: EMBERGLASS,
    chip: [1.0, 0.66, 0.3],
  },
  {
    name: 'Ashwood',
    solid: true,
    mineable: true,
    burnable: true,
    glow: 0,
    tiles: { top: TILE.ashTop, side: TILE.ashSide, bottom: TILE.ashTop },
    variants: { top: [TILE.ashTop, TILE.ashTop2], side: [TILE.ashSide, TILE.ashSide2] },
    yield: ASHWOOD,
    chip: [0.42, 0.33, 0.31],
  },
  {
    name: 'Cinderstone',
    solid: true,
    mineable: true,
    burnable: true,
    glow: 0.35,
    tiles: { top: TILE.cinder, side: TILE.cinder, bottom: TILE.cinder },
    variants: { top: [TILE.cinder, TILE.cinder2], side: [TILE.cinder, TILE.cinder2] },
    yield: CINDERSTONE,
    chip: [0.42, 0.2, 0.16],
  },
  {
    name: 'Wraithbane',
    solid: true,
    mineable: true,
    burnable: false,
    glow: 1,
    tiles: { top: TILE.wardbane, side: TILE.wardbane, bottom: TILE.wardbane },
    variants: { top: [TILE.wardbane, TILE.wardbane2], side: [TILE.wardbane, TILE.wardbane2] },
    yield: WRAITHBANE,
    chip: [0.6, 0.95, 1.0],
  },
];

/** The hotbar, in key order 1 to 8 (the last four are mined or forged). */
export const HOTBAR = [LOAM, SLATE, CHALK, WARD, ASHWOOD, CINDERSTONE, EMBERGLASS, WRAITHBANE];

export const WORDS = {
  loam: 'Emberloam',
  slate: 'Duskslate',
  chalk: 'Palewash',
  ward: 'Wardstone',
  quartz: 'Skyquartz',
};

/**
 * The Ember Forge: a 2x2 grid whose cells may hold a stack. Two recipes, each exact: spend the isle's
 * rock for the ward that saves it, or spend a hard-won shard for glass that lights the dark.
 */
export const RECIPES = [
  { out: WARD, count: 1, inputs: { [LOAM]: 3, [SLATE]: 2 }, label: '3 Emberloam + 2 Duskslate' },
  { out: EMBERGLASS, count: 2, inputs: { [QUARTZ]: 1, [CHALK]: 2 }, label: '1 Skyquartz + 2 Palewash' },
];

/** The Wraithbane ward: two carried shards at the Forge buy one stronger ward block. */
export const WRAITHBANE_COST = 2;

/** Seconds for one full day (20 minutes) and how far into it a run starts (late afternoon). */
export const CYCLE = { length: 1200, startPhase: 0.62 };

/** Seconds of holding the pick on a block, per block kind: hard stone takes longer than loam. */
export const HARDNESS = {
  [LOAM]: 0.34,
  [SLATE]: 0.52,
  [CHALK]: 0.46,
  [QUARTZ]: 0.7,
  [WARD]: 0.58,
  [EMBERGLASS]: 0.4,
  [ASHWOOD]: 0.3,
  [CINDERSTONE]: 0.62,
  [WRAITHBANE]: 0.64,
};

export const SHARDS_TOTAL = 10;

/**
 * The Cinder Tide. It starts gentle and turns savage as quartz leaves its islets: every shard taken
 * shortens the interval and widens the bite. It can only reach the home isle and what the player
 * builds, so the far islets stay whole until you carry your bridge out to them.
 */
export const DECAY = {
  every: 1.6,
  blocks: 6,
  safeRadius: 8,
  minEvery: 0.85,
  everyPerShard: 0.06,
  blocksPerShard: 3.2,
};

/**
 * The home isle's rim is what the Tide eats: its blocks are the ones counted in `homeKeys`. When
 * integrity reaches zero the isle shears away and the run ends, whether or not the Reachwalker fell.
 */
export const COLLAPSE = { integrity: 12 };

/** Wardstone deck around the Hearth: the spawn point and the one disc the Tide never touches. */
export const HOME = { radius: 16, top: 27, spawnZ: 7.5 };
export const PLAYER = {
  width: 0.62,
  height: 1.8,
  eye: 1.62,
  walk: 4.9,
  sprint: 7.1,
  jump: 8.7,
  gravity: 26,
  glide: 2.35,
  reach: 6.2,
  loseY: 5.5,
  /** Grace after walking off a ledge, and the early press a jump remembers. */
  coyote: 0.12,
  jumpBuffer: 0.13,
  /** A low lip the body steps over without a jump. */
  stepUp: 1.05,
  /** Metres walked before a footstep is heard. */
  footstep: 2.1,
};
export const START_INVENTORY = {
  [LOAM]: 44, [SLATE]: 26, [CHALK]: 14, [WARD]: 14,
  [ASHWOOD]: 10, [CINDERSTONE]: 8, [EMBERGLASS]: 4, [WRAITHBANE]: 0, [QUARTZ]: 0,
};
export const BEST_KEY = 'cinderreach-best';
export const MUTE_KEY = 'cinderreach-muted';
export const RECORDS_KEY = 'cinderreach-records';

/**
 * The Tide's telegraph: how many seconds before a bite the blocks it will take pulse ember-red.
 * Favour "Ember Sight" widens the window, so the player reads the intent a full second earlier.
 */
export const TIDE_WARN = 0.8;
export const TIDE_WARN_SIGHT = 1.8;
/** How long after a bite the tide reports BITING before it settles back into RESTING. */
export const TIDE_BITE_HOLD = 0.45;

/** A shard is one of two things: progress banked toward the Hearth, or one Wardstone forged. */
export const SHARD = { bankScore: 200, forgeScore: 120, forgeWard: 1, wraithbaneScore: 150 };

/**
 * The Ember Wraiths of the Deep. A wraith stalks under the isle with its ember eyes showing, then a
 * column of rising embers marks exactly where it will surface for `rise` seconds; it lunges slowly
 * and turns slowly, dives after one strike, and never strikes a warded area. Wardstone repels it at
 * `wardRadius`, a forged Wraithbane ward at `wraithbaneRadius`. They start only after `firstSpawn`
 * seconds and grow more frequent as shards are banked and the isle's integrity falls.
 */
export const WRAITH = {
  firstSpawn: 30,
  safeAfterStart: 8,
  stalk: 4.2,
  rise: 2.6,
  lunge: 1.15,
  retreat: 1.35,
  lungeSpeed: 7.4,
  turnRate: 1.9,
  contact: 1.1,
  riseMin: 3.6,
  riseMax: 7.4,
  eyeHeight: 2.0,
  knockback: 8.6,
  knockUp: 4.4,
  wardRadius: 5.5,
  wraithbaneRadius: 12,
  lateShards: 5,
  lateIntegrity: 62,
  spawnEvery: 32,
  spawnEveryLate: 15,
};

/**
 * The three favours offered at the end of a run, good for the next run only. Each bends one rule
 * the player already feels: the telegraph's warning, the first wall they can place, or the clock.
 */
export const FAVOURS = [
  {
    id: 'sight',
    key: '1',
    name: 'Ember Sight',
    blurb: 'The Tide telegraphs 1 s earlier: its red blocks pulse for 1.8 s, not 0.8 s.',
  },
  {
    id: 'pockets',
    key: '2',
    name: 'Stone Pockets',
    blurb: 'Start the next run carrying +1 Wardstone, ready for the rim.',
  },
  {
    id: 'slowburn',
    key: '3',
    name: 'Slow Burn',
    blurb: 'The first Tide bite of the next run is delayed by 10 s.',
  },
];

export function favourById(id) {
  return FAVOURS.find((favour) => favour.id === id) ?? null;
}


export const VIEW = { fov: 70, near: 0.08, far: 340 };
export const FOG = { color: [0.115, 0.062, 0.13], near: 38, far: 150 };
/** Colour of the Ember Deep and of the sky's dusk. */
export const EMBER = [1.0, 0.42, 0.18];
/** The Cinder Tide's ring: the radius at full health is the rim, and it closes in as integrity falls. */
export const TIDE = { innerRadius: 7.2, wallTop: 36, lavaY: 26.5 };
export const PALETTE = {
  ink: '#120a18',
  plum: '#24122e',
  ember: '#ff8a3d',
  gold: '#ffd27a',
  quartz: '#ff5fae',
  chalk: '#efe4ea',
  dusk: '#7b5a93',
};

/** Integrity lines that earn a warning: the isle is failing and the HUD and audio say so. */
export const DANGER = { warn: 55, critical: 28 };
