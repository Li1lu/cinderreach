// The rules of a run: mine blocks for the bar, place them back, bridge to the islets, carry home the
// Skyquartz and kindle the Hearth before the Cinder Tide eats the isle's rim. Taking a shard makes
// the Tide hotter; when the home isle's integrity runs out it shears away, and falling into the Ember
// Deep ends the run too. Every block of feedback the rest of the game shows is produced here.
import {
  AIR, BLOCKS, COLLAPSE, CYCLE, DANGER, DECAY, HARDNESS, HEARTH, HOME, HOTBAR, PLAYER, QUARTZ,
  RECIPES, SHARD, SHARDS_TOTAL, START_INVENTORY, TIDE, TIDE_BITE_HOLD, TIDE_WARN, TIDE_WARN_SIGHT,
  WARD, WRAITH, WRAITHBANE, WRAITHBANE_COST, favourById,
} from './config.js';
import {
  CAM_FIRST, CAM_FREE, CAM_NAMES, cameraDirection, computeCamera, flyCamera,
} from './camera.js';
import { createPlayer } from './player.js';
import { createRandom } from './random.js';
import { skyState } from './sky.js';
import { createWorld } from './world.js';
import { createWraiths } from './wraiths.js';

export const MODE_TITLE = 'title';
export const MODE_PLAY = 'play';
export const MODE_PAUSED = 'paused';
export const MODE_WON = 'won';
export const MODE_LOST = 'lost';

export function createGame(seed) {
  const world = createWorld(seed);
  const player = createPlayer(world);
  const random = createRandom(seed ^ 0x5eed1234);
  const particles = [];
  const events = [];
  const wraiths = createWraiths();

  const run = {
    mode: MODE_TITLE,
    seed,
    time: 0,
    shards: 0,
    total: SHARDS_TOTAL,
    score: 0,
    mined: 0,
    placed: 0,
    warded: 0,
    slot: 0,
    inventory: { ...START_INVENTORY },
    integrity: 100,
    message: '',
    messageSeq: 0,
    decayIn: DECAY.every,
    decayEvery: DECAY.every,
    decayBlocks: DECAY.blocks,
    /** The Tide's readable intent: RESTING, GATHERING (red blocks pulsing) or BITING. */
    tideState: 'RESTING',
    tideWarn: TIDE_WARN,
    tidePreview: [],
    tideBiteFlash: 0,
    tidePreviewTick: 0,
    /** Run tally for the end card, and the favour picked for this run (next run only). */
    closeCalls: 0,
    blocksSaved: 0,
    favour: null,
    firstDelay: 0,
    kindled: false,
    nearHearth: false,
    canKindle: false,
    endReason: '',
    danger: 0,
    compass: null,
    burned: 0,
    /** The hour: seconds since the run began, and what the sky module makes of it. */
    clock: 0,
    phase: CYCLE.startPhase,
    night: 0,
    daylight: 1,
    sky: null,
    /** The Cinder Tide's visible line: its radius closes in as the isle's integrity falls. */
    tideLine: HOME.radius,
    /** The Ember Forge: open or not, and its 2x2 grid of stacks. */
    crafting: false,
    grid: [null, null, null, null],
    /** 0..1 on the block under the pick, and the cell it belongs to. */
    mineProgress: 0,
    mineKey: null,
    /** Which of the four views is in use (see camera.js). */
    camMode: CAM_FIRST,
    /** The Ember Wraiths: when the next one is due, and the readout the HUD warning shows. */
    wraithNext: WRAITH.firstSpawn + WRAITH.safeAfterStart,
    wraith: { active: 0, state: 'NONE', countdown: 0 },
    wraithStrikes: 0,
    wraithShardsLost: 0,
  };
  let target = null;
  /** A staged camera for the title and screenshot scenes, and the free camera's own pose. */
  let freeCam = null;
  let flyCam = null;
  let emberTimer = 0;
  let runGrade = 'C';
  let warnedRim = false;
  let warnedPickup = false;
  let warnedLow = false;

  function say(text) {
    run.message = text;
    run.messageSeq += 1;
  }

  /** How often the Tide now bites: every shard taken shortens the wait. */
  function tideEvery() {
    return Math.max(DECAY.minEvery, DECAY.every - run.shards * DECAY.everyPerShard);
  }

  /** How many blocks a bite takes: every shard taken widens it a little. */
  function tideBlocks() {
    return Math.round(DECAY.blocks + run.shards / DECAY.blocksPerShard);
  }

  /**
   * The radius of the burning line the Tide has eaten to. The isle's rock only ever loses ground, so
   * this ring walks inward from the rim as integrity falls: the same number the ember wall is drawn at
   * and the HUD's tide line reports.
   */
  function tideRadius() {
    const share = Math.max(0, Math.min(100, world.state.integrity)) / 100;
    return TIDE.innerRadius + (HOME.radius - TIDE.innerRadius) * share;
  }

  /** Where on the tide ring the wall is burning right now, for noise and embers. */
  function onTideRing(angle, y) {
    const r = tideRadius() + 0.4;
    return { x: Math.cos(angle) * r, y, z: Math.sin(angle) * r };
  }

  /** The end-of-run grade: a won isle with time and integrity to spare earns the top marks. */
  function gradeOf() {
    const perf = run.score + run.integrity * 6 + (run.kindled ? 900 : 0) - Math.floor(run.time / 10);
    if (perf >= 6200) return 'S';
    if (perf >= 4600) return 'A';
    if (perf >= 3200) return 'B';
    return 'C';
  }

  function resetRun(favourId = null) {
    world.generate();
    player.spawn(world.state.spawn.x, world.state.spawn.z);
    run.time = 0;
    run.shards = 0;
    run.total = Math.max(1, world.state.shardSpots.length);
    run.score = 0;
    run.mined = 0;
    run.placed = 0;
    run.warded = 0;
    run.slot = 0;
    run.inventory = { ...START_INVENTORY };
    run.integrity = world.state.integrity;
    run.decayEvery = tideEvery();
    run.decayBlocks = tideBlocks();
    run.favour = favourById(favourId);
    run.tideWarn = run.favour?.id === 'sight' ? TIDE_WARN_SIGHT : TIDE_WARN;
    run.firstDelay = run.favour?.id === 'slowburn' ? 10 : 0;
    run.decayIn = run.decayEvery + run.firstDelay;
    run.tideState = 'RESTING';
    run.tidePreview = [];
    run.tideBiteFlash = 0;
    run.tidePreviewTick = 0;
    run.closeCalls = 0;
    run.blocksSaved = 0;
    runGrade = 'C';
    if (run.favour?.id === 'pockets') run.inventory[WARD] += 1;
    run.kindled = false;
    run.nearHearth = false;
    run.canKindle = false;
    run.endReason = '';
    run.danger = 0;
    run.compass = null;
    run.burned = 0;
    run.message = '';
    run.clock = 0;
    run.crafting = false;
    run.grid = [null, null, null, null];
    run.mineProgress = 0;
    run.mineKey = null;
    run.camMode = CAM_FIRST;
    wraiths.reset(run);
    target = null;
    freeCam = null;
    flyCam = null;
    emberTimer = 0;
    run.sky = skyState(run.clock);
    run.phase = run.sky.phase;
    run.night = run.sky.night;
    run.daylight = run.sky.daylight;
    run.tideLine = tideRadius();
    warnedRim = false;
    warnedPickup = false;
    warnedLow = false;
    particles.length = 0;
    run.mode = MODE_PLAY;
  }

  function start(favourId = null) {
    resetRun(favourId);
    say('The rim is burning. Recover the ten Skyquartz.');
    events.push({ type: 'start' });
  }

  /**
   * Read the current warning window without biting: the blocks that would burn pulse red, and the
   * HUD reports RESTING, GATHERING or BITING. Deterministic, so the preview is the real next bite.
   */
  function refreshTide() {
    if (run.mode !== MODE_PLAY) return run.tideState;
    if (run.tideBiteFlash > 0) {
      run.tideState = 'BITING';
      run.tidePreview = [];
      return run.tideState;
    }
    if (run.decayIn <= run.tideWarn) {
      if (run.tideState !== 'GATHERING' || !run.tidePreview.length) {
        run.tideState = 'GATHERING';
        run.tidePreview = world.decayCandidates(run.decayBlocks);
      }
    } else {
      run.tideState = 'RESTING';
      run.tidePreview = [];
    }
    return run.tideState;
  }

  /** Drop a handful of glowing chips, embers or the block's own little floating drops at a cell. */
  function burst(x, y, z, color, count = 8, kind = 'chip') {
    for (let i = 0; i < count; i += 1) {
      if (particles.length > 360) particles.shift();
      const spread = kind === 'ember' ? 1.7 : kind === 'drop' ? 1.1 : 2.6;
      particles.push({
        x: x + 0.25 + random() * 0.5,
        y: y + 0.3 + random() * 0.4,
        z: z + 0.25 + random() * 0.5,
        vx: (random() - 0.5) * spread,
        vy: kind === 'ember' ? 0.6 + random() * 2.2 : kind === 'drop' ? 1.1 + random() * 0.9 : 1.2 + random() * 2.4,
        vz: (random() - 0.5) * spread,
        life: kind === 'ember' ? 0.9 + random() * 1.2 : kind === 'drop' ? 0.85 + random() * 0.5 : 0.45 + random() * 0.6,
        maxLife: kind === 'drop' ? 1.35 : 1.7,
        size: kind === 'ember' ? 9 : kind === 'drop' ? 7 : 5,
        kind,
        color: kind === 'ember' ? [1.0, 0.36 + random() * 0.2, 0.12] : color,
      });
    }
  }

  function updateParticles(dt) {
    for (let i = particles.length - 1; i >= 0; i -= 1) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.vy -= (p.kind === 'ember' ? 0.6 : p.kind === 'drop' ? 2.2 : 13) * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vx *= 0.98;
      p.vz *= 0.98;
    }
  }

  function look(dx, dy) {
    const view = run.camMode === CAM_FREE && flyCam ? flyCam : player.look;
    view.yaw -= dx * 0.0022;
    view.pitch = Math.max(-1.45, Math.min(1.45, view.pitch - dy * 0.0022));
  }

  /** The nearest quartz still on its islet, as a distance and a bearing relative to the view. */
  function findCompass() {
    const eye = getCamera();
    let best = null;
    let bestDist = Infinity;
    for (const spot of world.state.shardSpots) {
      if (world.get(spot.x, spot.y, spot.z) !== QUARTZ) continue;
      const dist = Math.hypot(spot.x + 0.5 - eye.x, spot.z + 0.5 - eye.z);
      if (dist < bestDist) {
        bestDist = dist;
        best = spot;
      }
    }
    if (!best) {
      run.compass = null;
      return;
    }
    const worldAngle = Math.atan2(best.x + 0.5 - eye.x, -(best.z + 0.5 - eye.z));
    let bearing = worldAngle - eye.yaw;
    while (bearing > Math.PI) bearing -= Math.PI * 2;
    while (bearing < -Math.PI) bearing += Math.PI * 2;
    run.compass = { dist: bestDist, bearing, y: best.y };
  }

  function updateAim() {
    // Aim from wherever the camera is, through the crosshair: every perspective mines and places
    // the block the reticle is on, as long as it is within the Reachwalker's reach.
    const cam = getCamera();
    const dir = cameraDirection(cam);
    target = world.raycast(cam.x, cam.y, cam.z, dir.x, dir.y, dir.z, PLAYER.reach);
    const hearth = world.state.hearth;
    const dist = Math.hypot(player.body.x - hearth.x, player.body.y - hearth.y, player.body.z - hearth.z);
    run.nearHearth = dist < 6.5;
    run.canKindle = run.shards >= run.total && run.nearHearth;
    run.radial = { x: player.body.x - hearth.x, z: player.body.z - hearth.z };
    run.integrity = world.state.integrity;
    findCompass();
  }

  /** Break the aimed block, hand over its yield, and throw its little floating drops. */
  function mine() {
    if (!target) return;
    const { x, y, z, id } = target;
    const def = BLOCKS[id];
    if (!def || !def.mineable) {
      if (id === HEARTH) say('The Hearth will not yield. It is waiting for quartz.');
      events.push({ type: 'deny' });
      return;
    }
    if (id === QUARTZ) {
      // A shard is carried, not banked: the Forge is where it becomes progress or defence.
      run.inventory[QUARTZ] = (run.inventory[QUARTZ] ?? 0) + 1;
      run.score += 50;
      burst(x, y, z, [1.0, 0.36, 0.66], 16, 'ember');
      burst(x, y, z, [1.0, 0.5, 0.8], 4, 'drop');
      const carried = run.inventory[QUARTZ];
      say(`Skyquartz carried (${carried}). Open the Ember Forge with C to BANK or FORGE it.`);
      events.push({ type: 'pickup' });
      if (!warnedPickup) {
        warnedPickup = true;
        say('A carried shard is only potential. The Forge decides what it becomes.');
      }
    } else {
      const give = def.yield;
      if (give != null) run.inventory[give] = (run.inventory[give] ?? 0) + 1;
      run.score += 5;
      burst(x, y, z, def.chip ?? [0.5, 0.5, 0.5], 7, 'chip');
      burst(x, y, z, def.chip ?? [0.5, 0.5, 0.5], 3, 'drop');
      events.push({ type: 'mine', block: id });
    }
    world.remove(x, y, z);
    run.mined += 1;
    run.integrity = world.state.integrity;
    run.tideLine = tideRadius();
    target = null;
  }

  function blockOverlapsPlayer(cx, cy, cz) {
    const b = player.body;
    const half = PLAYER.width / 2;
    return (
      cx + 1 > b.x - half && cx < b.x + half &&
      cz + 1 > b.z - half && cz < b.z + half &&
      cy + 1 > b.y && cy < b.y + PLAYER.height
    );
  }

  function place() {
    if (!target) return;
    const cell = target.prev;
    if (!cell) return;
    if (world.get(cell.x, cell.y, cell.z) !== AIR) return;
    if (blockOverlapsPlayer(cell.x, cell.y, cell.z)) return;
    const id = HOTBAR[run.slot];
    if ((run.inventory[id] ?? 0) <= 0) {
      say(`No ${BLOCKS[id].name} left. Mine some, or forge it.`);
      events.push({ type: 'deny' });
      return;
    }
    world.place(cell.x, cell.y, cell.z, id);
    run.inventory[id] -= 1;
    run.placed += 1;
    if (id === WARD) {
      run.warded += 1;
      run.score += 18;
    } else {
      run.score += 10;
    }
    run.blocksSaved = world.state.savedKeys.size;
    burst(cell.x, cell.y, cell.z, BLOCKS[id].chip ?? [0.7, 0.7, 0.7], 5, 'chip');
    events.push({ type: 'place', block: id });
  }

  // --- the Ember Forge: shards are progress or defence --------------------------------------
  /** Bank one carried Skyquartz toward the Hearth; the Tide answers by quickening. */
  function bankShard() {
    if ((run.inventory[QUARTZ] ?? 0) <= 0) {
      say('No Skyquartz carried. Break a crystal on the far islets first.');
      events.push({ type: 'deny' });
      return false;
    }
    run.inventory[QUARTZ] -= 1;
    run.shards += 1;
    run.score += SHARD.bankScore;
    run.decayEvery = tideEvery();
    run.decayBlocks = tideBlocks();
    run.tidePreview = [];
    run.tidePreviewTick = 0;
    say(`Banked ${run.shards} / ${run.total}. The Hearth grows warm; the Tide bites sooner.`);
    events.push({ type: 'bank' });
    if (run.shards >= run.total) say('Every shard is banked. Carry the light to the Hearth and press E.');
    return true;
  }

  /**
   * Forge two carried Skyquartz into one Wraithbane ward: the stronger repulsion, at twice the price
   * of a Wardstone in progress. The trade-off is printed on the Forge card before the player chooses.
   */
  function forgeWraithbane() {
    const carried = run.inventory[QUARTZ] ?? 0;
    if (carried < WRAITHBANE_COST) {
      say(`Wraithbane needs ${WRAITHBANE_COST} carried Skyquartz. Break another crystal first.`);
      events.push({ type: 'deny' });
      return false;
    }
    run.inventory[QUARTZ] -= WRAITHBANE_COST;
    run.inventory[WRAITHBANE] = (run.inventory[WRAITHBANE] ?? 0) + 1;
    run.score += SHARD.wraithbaneScore;
    say('Wraithbane ward forged: repels wraiths 12 m, more than twice a Wardstone. Two shards stay unbanked.');
    events.push({ type: 'forge', block: WRAITHBANE });
    return true;
  }

  /** Forge one carried Skyquartz into Wardstone: safety now, at the cost of progress. */
  function forgeShard() {
    if ((run.inventory[QUARTZ] ?? 0) <= 0) {
      say('No Skyquartz carried. Break a crystal on the far islets first.');
      events.push({ type: 'deny' });
      return false;
    }
    run.inventory[QUARTZ] -= 1;
    run.inventory[WARD] = (run.inventory[WARD] ?? 0) + SHARD.forgeWard;
    run.score += SHARD.forgeScore;
    say(`Skyquartz forged into ${SHARD.forgeWard} Wardstone. The Hearth stays cold for it.`);
    events.push({ type: 'forge', block: WARD });
    return true;
  }

  // --- the Ember Forge grid ----------------------------------------------------------------
  /** Move one block from the bar into the forge grid: the first stack of that kind, else a free cell. */
  function craftAdd(id) {
    if ((run.inventory[id] ?? 0) <= 0) {
      say(`No ${BLOCKS[id].name} to forge with.`);
      events.push({ type: 'deny' });
      return false;
    }
    let cell = run.grid.findIndex((stack) => stack && stack.id === id && stack.count < 64);
    if (cell < 0) cell = run.grid.findIndex((stack) => !stack);
    if (cell < 0) return false;
    if (!run.grid[cell]) run.grid[cell] = { id, count: 0 };
    run.grid[cell].count += 1;
    run.inventory[id] -= 1;
    events.push({ type: 'click' });
    return true;
  }

  /** Take a whole cell back out of the forge and into the bar. */
  function craftRemove(cell) {
    const stack = run.grid[cell];
    if (!stack) return;
    run.inventory[stack.id] = (run.inventory[stack.id] ?? 0) + stack.count;
    run.grid[cell] = null;
    events.push({ type: 'click' });
  }

  /** The recipe the grid currently matches exactly, or null. */
  function craftRecipe() {
    const have = {};
    for (const stack of run.grid) if (stack) have[stack.id] = (have[stack.id] ?? 0) + stack.count;
    const kinds = Object.keys(have);
    return RECIPES.find((recipe) => {
      const want = Object.keys(recipe.inputs);
      if (want.length !== kinds.length) return false;
      return want.every((id) => have[id] === recipe.inputs[id]);
    }) ?? null;
  }

  /** Spend the grid and put the forged block in the bar. */
  function craftMake() {
    const recipe = craftRecipe();
    if (!recipe) {
      say('The forge wants exact stacks: 3 Emberloam + 2 Duskslate, or 1 Skyquartz + 2 Palewash.');
      events.push({ type: 'deny' });
      return false;
    }
    run.grid = [null, null, null, null];
    run.inventory[recipe.out] = (run.inventory[recipe.out] ?? 0) + recipe.count;
    run.score += 40;
    say(`${BLOCKS[recipe.out].name} forged. +${recipe.count} to the bar.`);
    events.push({ type: 'forge', block: recipe.out });
    return true;
  }

  /** Open or close the forge; closing hands every unfinished stack back to the bar. */
  function setCrafting(open) {
    if (open === run.crafting) return;
    run.crafting = open;
    if (!open) {
      for (let i = 0; i < run.grid.length; i += 1) if (run.grid[i]) craftRemove(i);
      run.mineProgress = 0;
      run.mineKey = null;
    }
  }

  /** Stage the forge grid with a recipe's exact stacks (used by the screenshot scenes). */
  function fillForge(recipeIndex = 0) {
    const recipe = RECIPES[recipeIndex];
    run.grid = [null, null, null, null];
    let cell = 0;
    for (const [id, count] of Object.entries(recipe.inputs)) {
      run.grid[cell] = { id: Number(id), count };
      cell += 1;
    }
  }

  function kindle() {
    const hearth = world.state.hearth;
    const dist = Math.hypot(player.body.x - hearth.x, player.body.y - hearth.y, player.body.z - hearth.z);
    if (run.shards < run.total) {
      say(`The Hearth is cold. It needs all ${run.total} Skyquartz.`);
      events.push({ type: 'deny' });
      return;
    }
    if (dist > 6.5) {
      say('The Hearth waits at the isle’s heart.');
      events.push({ type: 'deny' });
      return;
    }
    run.kindled = true;
    run.score += 1000 + Math.max(0, 600 - Math.floor(run.time)) * 2;
    run.blocksSaved = world.state.savedKeys.size;
    run.mode = MODE_WON;
    run.endReason = 'win';
    run.crafting = false;
    runGrade = gradeOf();
    say('The Hearth wakes. The isle holds.');
    events.push({ type: 'win' });
  }

  function fail(reason, text) {
    if (run.mode !== MODE_PLAY) return;
    runGrade = gradeOf();
    run.blocksSaved = world.state.savedKeys.size;
    run.tidePreview = [];
    run.mode = MODE_LOST;
    run.endReason = reason;
    say(text);
    events.push({ type: 'lose', reason });
  }

  function decay(planned = null) {
    const removed = world.decayPulse(run.decayBlocks, planned);
    run.integrity = world.state.integrity;
    run.tideLine = tideRadius();
    run.burned = world.state.burned;
    run.blocksSaved = world.state.savedKeys.size;
    if (run.integrity > COLLAPSE.integrity && run.integrity <= COLLAPSE.integrity + 6) run.closeCalls += 1;
    if (!removed.length) return 0;
    for (const cell of removed) {
      const chip = BLOCKS[cell.id]?.chip ?? [0.6, 0.4, 0.3];
      burst(cell.x, cell.y, cell.z, chip, 3, 'chip');
      burst(cell.x, cell.y, cell.z, [1, 0.4, 0.12], 2, 'ember');
    }
    // The wall spits embers where it just took a bite.
    for (const cell of removed) {
      const angle = Math.atan2(cell.z, cell.x);
      const spot = onTideRing(angle, TIDE.lavaY + 1.5);
      burst(spot.x, spot.y, spot.z, [1, 0.45, 0.14], 2, 'ember');
    }
    events.push({ type: 'decay', count: removed.length });
    if (!warnedRim) {
      warnedRim = true;
      say('The Cinder Tide is eating the rim. Wardstone shields what it touches.');
    }
    return removed.length;
  }

  /** Pin the hour (the screenshot scenes use it to stand under stars or at dusk). */
  function setClock(seconds) {
    run.clock = Math.max(0, seconds);
    run.sky = skyState(run.clock);
    run.phase = run.sky.phase;
    run.night = run.sky.night;
    run.daylight = run.sky.daylight;
    return run.sky;
  }

  /** Read the integrity and raise a warning once as the isle crosses each line. */
  function watchDanger() {
    const level = run.integrity <= DANGER.critical ? 2 : run.integrity <= DANGER.warn ? 1 : 0;
    if (level > run.danger) {
      run.danger = level;
      if (level === 1) {
        say('The isle is failing. Put Wardstone along the rim.');
        events.push({ type: 'danger', level });
      } else {
        say('The heart-rock is giving way. The isle will not last.');
        events.push({ type: 'danger', level });
      }
    } else if (level < run.danger) {
      run.danger = level;
    }
    if (!warnedLow && run.integrity <= COLLAPSE.integrity + 6) {
      warnedLow = true;
      say('One more bite and the Reachwalker falls with the isle.');
    }
  }

  /** Advance the hour and let the Cinder Tide breathe: embers off the ring, and drift at night. */
  function ambience(dt) {
    run.clock += dt;
    run.sky = skyState(run.clock);
    run.phase = run.sky.phase;
    run.night = run.sky.night;
    run.daylight = run.sky.daylight;
    emberTimer -= dt;
    if (emberTimer > 0) return;
    emberTimer = 0.16;
    // A thin curtain of embers rises off the burning line at every hour.
    const angle = random() * Math.PI * 2;
    const spot = onTideRing(angle, TIDE.lavaY + random() * 6);
    burst(spot.x, spot.y, spot.z, [1, 0.42, 0.13], 1, 'ember');
    // After dark, cold embers drift down around the Reachwalker wherever they stand.
    if (run.night > 0.45) {
      const near = 4 + random() * 11;
      const a2 = random() * Math.PI * 2;
      if (particles.length < 340) {
        particles.push({
          x: player.body.x + Math.cos(a2) * near,
          y: player.body.y + 3 + random() * 9,
          z: player.body.z + Math.sin(a2) * near,
          vx: (random() - 0.5) * 0.25,
          vy: -0.5 - random() * 0.7,
          vz: (random() - 0.5) * 0.25,
          life: 2.4 + random() * 2.2,
          maxLife: 4.6,
          size: 6,
          kind: 'ember',
          color: [1.0, 0.34 + random() * 0.2, 0.12],
        });
      }
    }
  }

  /** Keep the hour and the particles moving while the forge is open and the body is still. */
  function idle(dt) {
    if (run.mode !== MODE_PLAY) return;
    ambience(dt);
    updateParticles(dt);
    updateAim();
  }

  /** One step of play; `control` is read from input.js (held keys, edges and mouse). */
  function step(dt, control) {
    if (run.mode !== MODE_PLAY) return;
    if (run.crafting) {
      idle(dt);
      return;
    }
    run.time += dt;
    ambience(dt);
    updateParticles(dt);
    if (run.camMode === CAM_FREE && flyCam) {
      // The body stays where it stands while the free camera flies; the world keeps running.
      flyCamera(flyCam, dt, control);
    } else {
      const moved = player.update(dt, control);
      for (const event of moved) events.push(event);
      if (player.body.y < PLAYER.loseY) {
        fail('fall', 'The Ember Deep takes you.');
        return;
      }
    }

    updateAim();
    // Hold the pick on a block: it cracks in stages, then breaks and throws its drops.
    if (control.mineHeld && target && BLOCKS[target.id]?.mineable) {
      const key = world.pack(target.x, target.y, target.z);
      if (key !== run.mineKey) {
        run.mineKey = key;
        run.mineProgress = 0;
      }
      run.mineProgress += dt / (HARDNESS[target.id] ?? 0.5);
      if (run.mineProgress >= 1) {
        mine();
        run.mineProgress = 0;
        run.mineKey = null;
      }
    } else if (run.mineProgress || run.mineKey != null) {
      run.mineProgress = 0;
      run.mineKey = null;
    }
    if (control.placePressed) place();
    if (control.kindlePressed) kindle();

    run.decayEvery = tideEvery();
    run.decayBlocks = tideBlocks();
    run.tideBiteFlash = Math.max(0, run.tideBiteFlash - dt);
    run.decayIn -= dt;
    if (run.decayIn <= 0) {
      // The planned blocks from the telegraph are the blocks that burn, whenever they still stand.
      run.decayIn += run.decayEvery;
      decay(run.tidePreview.length ? run.tidePreview : null);
      run.tideBiteFlash = TIDE_BITE_HOLD;
      run.tidePreview = [];
      run.tideState = 'BITING';
      watchDanger();
      if (run.integrity <= COLLAPSE.integrity) {
        runGrade = gradeOf();
        fail('collapse', 'The isle shears away beneath you.');
        return;
      }
    } else if (run.tideBiteFlash > 0) {
      run.tideState = 'BITING';
    } else if (run.decayIn <= run.tideWarn) {
      if (run.tideState !== 'GATHERING' || run.tidePreviewTick <= 0) {
        run.tideState = 'GATHERING';
        run.tidePreview = world.decayCandidates(run.decayBlocks);
        run.tidePreviewTick = 0.2;
      } else {
        run.tidePreviewTick -= dt;
      }
    } else {
      run.tideState = 'RESTING';
      run.tidePreview = [];
    }

    // The Deep sends its Wraiths: stalk, rise, strike and retreat, all of it readable on screen.
    wraiths.update(dt, {
      run,
      player,
      world,
      random,
      say,
      event: (entry) => events.push(entry),
      burst,
      onStrike: wraithStrike,
    });
    if (run.integrity <= COLLAPSE.integrity && run.mode === MODE_PLAY) {
      runGrade = gradeOf();
      fail('collapse', 'The isle shears away beneath you.');
      return;
    }
  }

  /**
   * One wraith's strike lands: the body is thrown back, and the Deep takes one carried Skyquartz —
   * or, with none to take, one point of the isle's integrity. It is always survivable, never silent.
   */
  function wraithStrike(wraith) {
    let dx = player.body.x - wraith.x;
    let dz = player.body.z - wraith.z;
    const len = Math.hypot(dx, dz) || 1;
    dx /= len;
    dz /= len;
    player.body.vx += dx * WRAITH.knockback;
    player.body.vz += dz * WRAITH.knockback;
    player.body.vy = Math.max(player.body.vy, WRAITH.knockUp);
    player.body.onGround = false;
    run.wraithStrikes += 1;
    if ((run.inventory[QUARTZ] ?? 0) > 0) {
      run.inventory[QUARTZ] -= 1;
      run.wraithShardsLost += 1;
      say(`The Wraith tears a Skyquartz from your pack (${run.inventory[QUARTZ]} left) and dives.`);
    } else {
      world.damage(1);
      run.integrity = world.state.integrity;
      run.tideLine = tideRadius();
      say('The Wraith claws the isle — integrity −1. A Wardstone would have kept it out.');
    }
    events.push({ type: 'wraithHit' });
  }

  function getCamera() {
    if (freeCam) return freeCam;
    return computeCamera(run.camMode, player, world, flyCam);
  }

  /** Cycle the four perspectives with V; the free camera starts where the current view is. */
  function cycleCamera() {
    const next = (run.camMode + 1) % CAM_NAMES.length;
    setCameraMode(next);
    say(`CAM: ${CAM_NAMES[next]}`);
    return next;
  }

  function setCameraMode(mode) {
    const from = run.camMode;
    if (mode === CAM_FREE && from !== CAM_FREE) {
      const cam = getCamera();
      flyCam = { x: cam.x, y: cam.y, z: cam.z, yaw: cam.yaw, pitch: cam.pitch };
    } else if (mode !== CAM_FREE) {
      flyCam = null;
    }
    run.camMode = mode;
    run.mineProgress = 0;
    run.mineKey = null;
    target = null;
  }

  function drainEvents() {
    if (!events.length) return [];
    return events.splice(0, events.length);
  }

  function setFreeCam(cam) {
    freeCam = cam;
  }

  return {
    world,
    player,
    run,
    particles,
    get target() {
      return target;
    },
    start,
    resetRun,
    step,
    decay,
    look,
    getCamera,
    cycleCamera,
    setCameraMode,
    setFreeCam,
    refreshAim: updateAim,
    drainEvents,
    updateParticles,
    idle,
    burst,
    say,
    tideRadius,
    setClock,
    craftAdd,
    craftRemove,
    craftRecipe,
    craftMake,
    forgeWraithbane,
    wraiths,
    stageWraith: (spec) => wraiths.stage(run, spec),
    setCrafting,
    fillForge,
    refreshTide,
    bankShard,
    forgeShard,
    get grade() {
      return run.mode === MODE_WON ? gradeOf() : runGrade;
    },
  };
}
