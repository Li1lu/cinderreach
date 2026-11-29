// Staged scenes for the four screenshots: ?shot=start|play|forge|win|lose. Each starts from a fresh
// isle and moves the real rules forward — the Tide gnaws actual blocks, the camera is the game's own
// free camera, the Forge grid and the shard choice are the live ones — so a screenshot is a render of
// the game, never a mock-up. The staged scene only chooses where to stand, what to carry and when.
import { ASHWOOD, CINDERSTONE, EMBERGLASS, HOME, LOAM, QUARTZ, SLATE, WARD } from './config.js';
import { MODE_LOST, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';

/** Records shown on the title and end scenes in a fresh browser profile, so the screenshots are complete. */
export const SHOT_RECORDS = { bestScore: 5240, bestTime: 148, bestGrade: 'S', runs: 7 };

/** Point a camera at a world point. */
function aim(cam, x, y, z) {
  const dx = x - cam.x;
  const dy = y - cam.y;
  const dz = z - cam.z;
  cam.yaw = Math.atan2(dx, -dz);
  cam.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  return cam;
}

/** Let the real Tide eat until the isle is down to `target` percent (a guard stops a bad loop). */
function chew(game, target) {
  let guard = 0;
  while (game.world.state.integrity > target && guard < 600) {
    if (!game.decay()) break;
    guard += 1;
  }
}

/** Stand the body on the highest solid cell of a column, feet on the block. */
function stand(game, x, z) {
  const top = game.world.topSolid(Math.floor(x), Math.floor(z));
  const body = game.player.body;
  body.x = x + 0.5;
  body.z = z + 0.5;
  body.y = (top < 0 ? HOME.top : top + 1) + 0.02;
  body.vx = 0;
  body.vy = 0;
  body.vz = 0;
  body.onGround = true;
}

/** Lay a Wardstone arc on the rim: the visible answer to a burning edge. */
function wardArc(game, radius, from, to, count) {
  let placed = 0;
  for (let i = 0; i < count; i += 1) {
    const a = from + ((to - from) * i) / Math.max(1, count - 1);
    const x = Math.round(Math.cos(a) * radius);
    const z = Math.round(Math.sin(a) * radius);
    const top = game.world.topSolid(x, z);
    if (top < 0) continue;
    game.world.place(x, top + 1, z, WARD);
    placed += 1;
  }
  return placed;
}

/**
 * The telegraph: the rim already bitten down, the next six blocks pulsing ember-red under a 0.8 s
 * countdown, seen from just outside the burning line.
 */
function telegraph(game) {
  game.resetRun();
  game.run.mode = MODE_PLAY;
  chew(game, 62);
  game.run.shards = 3;
  game.run.total = game.world.state.shardSpots.length;
  game.run.placed = wardArc(game, 10.5, -0.5, 1.5, 9) + 3;
  game.run.mined = 28;
  game.run.time = 71;
  game.run.score = 1060;
  game.run.inventory[WARD] = 8;
  game.run.decayEvery = 1.35;
  game.run.decayBlocks = 6;
  game.run.decayIn = 0.78;
  game.run.integrity = game.world.state.integrity;
  game.run.tideLine = game.tideRadius();
  game.refreshTide();
  stand(game, 0, 8);

  const cells = game.run.tidePreview;
  let cx = 0;
  let cy = HOME.top;
  let cz = 0;
  if (cells.length) {
    for (const cell of cells) {
      cx += cell.x + 0.5;
      cy += cell.y + 0.5;
      cz += cell.z + 0.5;
    }
    cx /= cells.length;
    cy /= cells.length;
    cz /= cells.length;
  } else {
    cx = 12;
    cz = 4;
  }
  const dist = Math.hypot(cx, cz) || 1;
  const ox = cx / dist;
  const oz = cz / dist;
  const cam = {
    x: cx + ox * 9,
    y: cy + 15,
    z: cz + oz * 9,
    yaw: 0,
    pitch: 0,
  };
  game.setFreeCam(aim(cam, cx, cy - 1.2, cz));
  for (const cell of cells) game.burst(cell.x, cell.y, cell.z, [1, 0.32, 0.1], 1, 'ember');
  game.run.message = 'Ember-red means the Tide is gathering: six blocks, then it bites.';
  game.run.messageSeq += 1;
  return game;
}

/** The Forge choice: a carried shard, the live 2x2 recipe, and BANK or FORGE stated side by side. */
function forge(game, night = true) {
  game.resetRun();
  game.run.mode = MODE_PLAY;
  chew(game, 70);
  wardArc(game, 11, -0.55, 1.1, 14);
  const shelter = game.world.topSolid(8, 6);
  if (shelter > 0) {
    game.world.place(8, shelter + 1, 6, ASHWOOD);
    game.world.place(9, shelter + 1, 6, CINDERSTONE);
    game.world.place(9, shelter + 2, 6, EMBERGLASS);
  }
  if (night) game.setClock(474);
  game.run.inventory[LOAM] = 11;
  game.run.inventory[SLATE] = 7;
  game.run.inventory[QUARTZ] = 3;
  game.run.inventory[WARD] = 9;
  game.run.shards = 2;
  game.run.total = game.world.state.shardSpots.length;
  game.run.time = 96;
  game.run.score = 640;
  game.run.placed = 18;
  game.run.integrity = game.world.state.integrity;
  game.run.tideLine = game.tideRadius();
  game.run.slot = 3;
  game.fillForge(0);
  game.setCrafting(true);
  stand(game, 0, 9);
  game.setFreeCam(aim({ x: 21, y: 34, z: 23, yaw: 0, pitch: 0 }, 0, 27, 0));
  game.run.message = '';
  return game;
}

/** The end card: a won run tallied, graded, recorded, with three favours on offer for the next run. */
function ending(game) {
  game.resetRun();
  chew(game, 74);
  game.run.mode = MODE_WON;
  game.run.kindled = true;
  game.run.shards = game.world.state.shardSpots.length;
  game.run.total = game.run.shards;
  game.run.time = 178;
  game.run.placed = 64;
  game.run.mined = 91;
  game.run.score = game.run.shards * 200 + 640 + 1000 + (600 - 178) * 2;
  game.run.integrity = game.world.state.integrity;
  game.run.closeCalls = 3;
  game.run.blocksSaved = 27;
  game.run.tideLine = game.tideRadius();
  game.setClock(150);
  const hearth = game.world.state.hearth;
  game.player.body.y = hearth.y;
  game.setFreeCam(aim({ x: 26, y: 36, z: 27, yaw: 0, pitch: 0 }, hearth.x, hearth.y + 1, hearth.z));
  for (let i = 0; i < 70; i += 1) game.burst(hearth.x, hearth.y - 2, hearth.z, [1, 0.7, 0.3], 1, 'ember');
  game.run.message = 'The Hearth wakes. The isle holds.';
  game.run.messageSeq += 1;
  return game;
}

/** A lost isle, for completeness: the rim chewed in, the Deep close. */
function drowned(game) {
  game.resetRun();
  chew(game, 22);
  game.run.mode = MODE_LOST;
  game.run.shards = 7;
  game.run.time = 214;
  game.run.placed = 38;
  game.run.mined = 63;
  game.run.score = 2140;
  game.run.blocksSaved = 12;
  game.run.integrity = game.world.state.integrity;
  game.run.tideLine = game.tideRadius();
  game.setFreeCam(aim({ x: 30, y: 14, z: 31, yaw: 0, pitch: 0 }, 0, 28, 0));
  game.run.message = 'The isle gives way beneath the Reachwalker.';
  game.run.messageSeq += 1;
  return game;
}

export function stageShot(name, game) {
  if (name === 'start') {
    game.resetRun();
    game.run.mode = MODE_TITLE;
    chew(game, 88);
    game.run.tideLine = game.tideRadius();
    game.setFreeCam(aim({ x: 38, y: 44, z: 41, yaw: 0, pitch: 0 }, 0, 28, 0));
    game.run.message = '';
    game.run.messageSeq = 0;
    return game;
  }
  if (name === 'play') return telegraph(game);
  if (name === 'forge') return forge(game);
  if (name === 'win') return ending(game);
  return drowned(game);
}

/** The four shipped scenes, in screenshot order: telegraph, title, forge choice, end card. */
export const SHOT_LIST = [
  { name: 'play', file: '1-tide.jpg', query: '?shot=play&seed=7' },
  { name: 'start', file: '2-title.jpg', query: '?shot=start&seed=7' },
  { name: 'forge', file: '3-forge.jpg', query: '?shot=forge&seed=7' },
  { name: 'win', file: '4-end.jpg', query: '?shot=win&seed=7' },
];
