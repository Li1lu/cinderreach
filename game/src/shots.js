// Staged scenes for the screenshots: ?shot=start|play|forge|win|lose. Each starts from a fresh isle
// and plays the real rules forward — the Tide gnaws actual blocks, the bridge is laid with the same
// place() the player uses, the forge grid is the real one — so a screenshot shows the game itself.
import { CAM_BACK } from './camera.js';
import { ASHWOOD, CINDERSTONE, EMBERGLASS, HOME, LOAM, QUARTZ, SLATE, WARD } from './config.js';
import { MODE_LOST, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';

/** Point a camera at a world position. */
function aimAt(cam, x, y, z) {
  const dx = x - cam.x;
  const dy = y - cam.y;
  const dz = z - cam.z;
  const flat = Math.hypot(dx, dz);
  cam.yaw = Math.atan2(dx, -dz);
  cam.pitch = Math.atan2(dy, flat);
  return cam;
}

/** Point the Reachwalker's look at a world position. */
function lookAt(player, x, y, z) {
  const eye = player.eye();
  const dx = x - eye.x;
  const dy = y - eye.y;
  const dz = z - eye.z;
  player.look.yaw = Math.atan2(dx, -dz);
  player.look.pitch = Math.max(-1.4, Math.min(1.4, Math.atan2(dy, Math.hypot(dx, dz))));
}

/** Let the real Tide eat real blocks until the isle is down to `target` percent. */
function gnawTo(game, target) {
  let guard = 0;
  while (game.world.state.integrity > target && guard < 800) {
    if (!game.decay()) break;
    guard += 1;
  }
}

/** Stand the body on the highest solid cell of a column. */
function standAt(game, x, z) {
  const top = game.world.topSolid(Math.floor(x), Math.floor(z));
  const body = game.player.body;
  body.x = x + 0.5;
  body.z = z + 0.5;
  body.y = (top < 0 ? HOME.top : top + 1) + 0.01;
  body.vx = 0;
  body.vy = 0;
  body.vz = 0;
  body.onGround = true;
}

/**
 * Build the scored scene: eat the rim down to `opts.integrity`, lay a real bridge of placed blocks
 * toward a quartz islet, and stand the Reachwalker on it.
 */
function buildReach(game, isletIndex, shards, message, opts = {}) {
  game.resetRun();
  game.run.mode = MODE_PLAY;
  const world = game.world;
  const islet = world.state.islets[isletIndex] ?? world.state.islets[0];
  const hearth = world.state.hearth;
  const surface = hearth.y - 1;

  gnawTo(game, opts.integrity ?? 58);

  const dx = islet.x;
  const dz = islet.z;
  const dist = Math.hypot(dx, dz);
  const ux = dx / dist;
  const uz = dz / dist;
  let start = 10;
  for (let t = 8; t < dist - 2; t += 1) {
    const top = world.topSolid(Math.round(ux * t), Math.round(uz * t));
    if (top < surface - 3) {
      start = t;
      break;
    }
  }
  const isletTop = world.topSolid(islet.x, islet.z);
  const bridgeY = Math.max(surface - 1, isletTop);
  const end = Math.max(start + 5, Math.floor(dist - islet.r + 1));
  let placed = 0;
  for (let t = start; t <= end; t += 1) {
    const x = Math.round(ux * t);
    const z = Math.round(uz * t);
    if (world.get(x, bridgeY, z) !== 0) continue;
    const id = (t - start) % 3 === 0 || t === end ? WARD : LOAM;
    world.place(x, bridgeY, z, id);
    placed += 1;
  }
  const standT = opts.atEnd ? Math.max(start + 1, end - 4) : start + (opts.advance ?? 1);
  standAt(game, Math.round(ux * standT), Math.round(uz * standT));
  game.player.body.y = bridgeY + 1.01;
  lookAt(game.player, islet.x, isletTop + 1.5, islet.z);
  game.player.look.pitch += opts.pitch ?? 0;
  game.refreshAim();

  // A warded cairn at the far end: the answer to a burning rim, visible from the near side.
  if (opts.cairn !== false) {
    world.place(Math.round(ux * end), bridgeY + 1, Math.round(uz * end), WARD);
    world.place(Math.round(ux * end), bridgeY + 2, Math.round(uz * end), WARD);
    placed += 2;
  }

  game.run.shards = shards;
  game.run.placed = placed;
  game.run.mined = 26 + shards * 4;
  game.run.time = 54 + shards * 17;
  game.run.score = shards * 200 + placed * 10;
  game.run.integrity = world.state.integrity;
  game.run.tideLine = game.tideRadius();
  game.run.slot = 3;
  game.run.inventory[WARD] = Math.max(3, game.run.inventory[WARD] - 2);
  game.run.decayIn = Math.max(0.35, game.run.decayEvery * (opts.tide ?? 0.45));
  game.run.message = message;
  if (message) game.run.messageSeq += 1;
  game.setFreeCam(null);

  world.state.shardSpots.slice(0, 5).forEach((spot) => {
    game.burst(spot.x, spot.y, spot.z, [1, 0.4, 0.7], 3, 'ember');
  });
  return { islet, start, end, bridgeY, placed };
}

export function stageShot(name, game) {
  if (name === 'start') {
    game.resetRun();
    game.run.mode = MODE_TITLE;
    // The title looks over a rim already glowing: the threat is in the backdrop, not a caption.
    gnawTo(game, 88);
    game.run.tideLine = game.tideRadius();
    game.setFreeCam(aimAt({ x: 38, y: 44, z: 41, yaw: 0, pitch: 0 }, 0, 28, 0));
    game.run.message = '';
    return game;
  }

  if (name === 'play') {
    // The cover: the Reachwalker seen from behind, the warded span leaving the isle, the Tide's
    // ember wall eating the rim and a shard islet beyond it. The wall is drawn at the exact radius
    // the HUD reports, so the picture and the tide line are the same fact.
    const staged = buildReach(game, 7, 5, 'Five shards home. The Cinder Tide is at the rim.', {
      integrity: 57, tide: 0.55, cairn: true,
    });
    const islet = staged.islet;
    const dist = Math.hypot(islet.x, islet.z) || 1;
    const ux = islet.x / dist;
    const uz = islet.z / dist;
    // Stand out on the span, past the burning line, looking home: the Reachwalker in the near
    // ground and the Tide's full curtain standing between them and the Hearth.
    const standT = Math.min(staged.end - 2, staged.start + 6);
    standAt(game, Math.round(ux * standT), Math.round(uz * standT));
    game.player.body.y = staged.bridgeY + 1.01;
    const hearth = game.world.state.hearth;
    lookAt(game.player, hearth.x, hearth.y + 1.2, hearth.z);
    game.player.look.pitch = 0.02;
    game.setFreeCam(null);
    game.setCameraMode(CAM_BACK);
    game.refreshAim();
    return game;
  }

  if (name === 'forge') {
    game.resetRun();
    game.run.mode = MODE_PLAY;
    const world = game.world;
    gnawTo(game, 70);
    // A wardstone arc and a little ashwood shelter: the build the forge is for.
    const r = 11;
    for (let i = 0; i < 14; i += 1) {
      const a = -0.5 + (i / 13) * 1.6;
      const x = Math.round(Math.cos(a) * r);
      const z = Math.round(Math.sin(a) * r + 2);
      const top = world.topSolid(x, z);
      if (top < 0) continue;
      world.place(x, top + 1, z, WARD);
      if (i === 6) {
        world.place(x, top + 2, z, WARD);
        world.place(x + 1, top + 2, z, ASHWOOD);
        world.place(x - 1, top + 2, z, CINDERSTONE);
        world.place(x, top + 3, z, EMBERGLASS);
      }
    }
    // Night, so the ward sigils and the quartz glow out and the stars are up.
    game.setClock(474);
    game.run.inventory[LOAM] = 11;
    game.run.inventory[SLATE] = 7;
    game.run.inventory[QUARTZ] = 1;
    game.run.shards = 2;
    game.run.total = world.state.shardSpots.length;
    game.run.time = 96;
    game.run.score = 420;
    game.run.placed = 17;
    game.run.integrity = world.state.integrity;
    game.run.tideLine = game.tideRadius();
    game.run.slot = 3;
    game.fillForge(0);
    game.setCrafting(true);
    standAt(game, 0, 9);
    game.setFreeCam(aimAt({ x: 21, y: 34, z: 23, yaw: 0, pitch: 0 }, 0, 28, 0));
    game.run.message = 'The Ember Forge: 3 Emberloam + 2 Duskslate makes Wardstone.';
    game.run.messageSeq += 1;
    game.run.decayIn = 0.6;
    return game;
  }

  if (name === 'win') {
    game.resetRun();
    game.run.mode = MODE_WON;
    game.run.kindled = true;
    game.run.shards = game.run.total;
    game.run.time = 178;
    game.run.placed = 64;
    game.run.mined = 91;
    game.run.score = game.run.total * 200 + 64 * 10 + 1000 + (600 - 178) * 2;
    game.run.integrity = 74;
    // Golden hour: the awakened Hearth and the warded isle read around the card.
    game.setClock(150);
    gnawTo(game, 74);
    game.run.tideLine = game.tideRadius();
    game.run.canKindle = false;
    const hearth = game.world.state.hearth;
    game.setFreeCam(aimAt({ x: 26, y: 36, z: 27, yaw: 0, pitch: 0 }, hearth.x, hearth.y + 1, hearth.z));
    game.player.body.y = hearth.y;
    for (let i = 0; i < 60; i += 1) game.burst(hearth.x, hearth.y - 2, hearth.z, [1, 0.7, 0.3], 1, 'ember');
    game.run.message = 'The Hearth wakes. The isle holds.';
    game.run.messageSeq += 1;
    return game;
  }

  // Lose: the isle chewed down to a third, the view from under the rim, the Deep close and patient.
  game.resetRun();
  gnawTo(game, 22);
  game.run.mode = MODE_LOST;
  game.run.shards = 7;
  game.run.time = 214;
  game.run.placed = 38;
  game.run.mined = 63;
  game.run.score = 7 * 200 + 38 * 10;
  game.run.integrity = game.world.state.integrity;
  game.run.tideLine = game.tideRadius();
  game.run.burned = game.world.state.burned;
  game.run.decayIn = 0.4;
  game.setFreeCam(aimAt({ x: 30, y: 14, z: 31, yaw: 0, pitch: 0 }, 0, 28, 0));
  game.run.message = 'The Ember Deep takes you.';
  game.run.messageSeq += 1;
  return game;
}

/** The four shipped scenes: play at the burning rim, the title, the forge at night, the win. */
export const SHOT_LIST = [
  { name: 'play', file: '1-tide.jpg', query: '?shot=play&seed=7' },
  { name: 'start', file: '2-title.jpg', query: '?shot=start&seed=7' },
  { name: 'forge', file: '3-forge.jpg', query: '?shot=forge&seed=7' },
  { name: 'win', file: '4-hearth.jpg', query: '?shot=win&seed=7' },
];
