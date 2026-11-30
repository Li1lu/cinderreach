// The Ember Wraiths of the Deep: the enemy that hunts the Reachwalker. A wraith stalks under and
// around the isle with its ember eyes showing, then a column of rising embers marks exactly where it
// will surface while the HUD counts down; it lunges slowly and turns slowly, dives back after one
// strike, and refuses to strike a warded area. This module owns their clock, state machine and
// escalation; the game owns what a strike costs, and the renderer owns how they look.
import { WRAITH, WRAITHBANE } from './config.js';

const TAU = Math.PI * 2;

/** Wrap an angle into -pi..pi. */
function wrapAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

export function createWraiths() {
  const list = [];
  let nextId = 0;
  /** A cached snapshot of every ward, refreshed a few times a second. */
  let wards = [];
  let wardClock = 0;

  function reset(run) {
    list.length = 0;
    wards = [];
    wardClock = 0;
    run.wraithNext = WRAITH.firstSpawn + WRAITH.safeAfterStart;
    run.wraith = { active: 0, state: 'NONE', countdown: 0 };
    run.wraithStrikes = 0;
    run.wraithShardsLost = 0;
  }

  const radiusOf = (cell) => (cell.id === WRAITHBANE ? WRAITH.wraithbaneRadius : WRAITH.wardRadius);

  /** The ward whose radius covers a ground point, or null. Wards only reach a little vertically. */
  function wardAt(x, z, y) {
    for (const cell of wards) {
      if (y != null && Math.abs(y - (cell.y + 0.5)) > 8) continue;
      const reach = radiusOf(cell);
      if (Math.hypot(x - (cell.x + 0.5), z - (cell.z + 0.5)) < reach) return cell;
    }
    return null;
  }

  function refreshWards(world, dt) {
    wardClock -= dt;
    if (wardClock > 0) return;
    wards = world.wardCells();
    wardClock = 0.2;
  }

  /** How hot the hunt is: banked shards and a failing isle both bring more wraiths, sooner. */
  function hunt(run) {
    const total = Math.max(1, run.total);
    const heat = Math.min(1, (run.shards / total) * 0.7 + ((100 - run.integrity) / 100) * 0.9);
    const late = run.shards >= WRAITH.lateShards || run.integrity <= WRAITH.lateIntegrity;
    return { heat, maxActive: late ? 2 : 1 };
  }

  /** Pick a solid, unwarded spot near the player where the wraith can break the surface. */
  function pickRise(world, player, random) {
    for (let tries = 0; tries < 30; tries += 1) {
      const angle = random() * TAU;
      const dist = WRAITH.riseMin + random() * (WRAITH.riseMax - WRAITH.riseMin);
      const x = Math.round(player.body.x + Math.cos(angle) * dist);
      const z = Math.round(player.body.z + Math.sin(angle) * dist);
      const top = world.topSolid(x, z);
      if (top < 0) continue;
      const ground = top + 1;
      if (Math.abs(ground - player.body.y) > 4.2) continue;
      const wx = x + 0.5;
      const wz = z + 0.5;
      if (Math.hypot(wx - player.body.x, wz - player.body.z) < 2.9) continue;
      if (wardAt(wx, wz, ground)) continue;
      return { x: wx, y: ground, z: wz };
    }
    return null;
  }

  /** Pick a dark point just off the isle's rim, so the stalking eyes read against the Deep. */
  function pickStalk(world, player, rise, random) {
    for (let tries = 0; tries < 24; tries += 1) {
      const angle = random() * TAU;
      const dist = 5 + random() * 5;
      const x = Math.round(player.body.x + Math.cos(angle) * dist);
      const z = Math.round(player.body.z + Math.sin(angle) * dist);
      if (world.topSolid(x, z) >= 0) continue;
      return { x: x + 0.5, y: player.body.y - 1.7, z: z + 0.5 };
    }
    return { x: rise.x, y: rise.y - 2.6, z: rise.z };
  }

  function spawn(run, ctx) {
    if (run.time < WRAITH.firstSpawn) return false;
    if (list.length >= hunt(run).maxActive) return false;
    const rise = pickRise(ctx.world, ctx.player, ctx.random);
    if (!rise) return false;
    const stalk = pickStalk(ctx.world, ctx.player, rise, ctx.random);
    list.push({
      id: ++nextId,
      state: 'STALK',
      x: stalk.x,
      y: stalk.y,
      z: stalk.z,
      yaw: 0,
      age: 0,
      timer: WRAITH.stalk * (0.85 + ctx.random() * 0.3),
      emberClock: 0,
      hit: false,
      rise,
      stalk,
      sway: ctx.random() * TAU,
    });
    ctx.event({ type: 'wraithStalk' });
    return true;
  }

  function toRetreat(wraith, repelled) {
    wraith.state = 'RETREAT';
    wraith.timer = WRAITH.retreat;
    wraith.repelled = Boolean(repelled);
  }

  function hud(run) {
    const shown = list.find((w) => w.state === 'RISE') ?? list.find((w) => w.state === 'STRIKE') ??
      list.find((w) => w.state === 'RETREAT') ?? list[0];
    if (!shown) return { active: 0, state: 'NONE', countdown: 0 };
    return { active: list.length, state: shown.state, countdown: Math.max(0, shown.timer) };
  }

  /**
   * Advance every wraith one step. The context carries the run, the player, the world, the seeded
   * random, and the game's callbacks for a message, an audio event, a particle burst and a strike.
   */
  function update(dt, ctx) {
    const { run, player, world } = ctx;
    refreshWards(world, dt);
    if (run.mode !== 'play') {
      run.wraith = hud(run);
      return list;
    }
    const { maxActive } = hunt(run);
    run.wraithNext -= dt;
    if (run.wraithNext <= 0) {
      const spawned = list.length < maxActive && spawn(run, ctx);
      const every = WRAITH.spawnEvery -
        hunt(run).heat * (WRAITH.spawnEvery - WRAITH.spawnEveryLate);
      run.wraithNext = spawned
        ? Math.max(6, every * (0.85 + ctx.random() * 0.3))
        : 1.6;
    }

    for (let i = list.length - 1; i >= 0; i -= 1) {
      const w = list[i];
      w.age += dt;
      const playerWarded = wardAt(player.body.x, player.body.z, player.body.y + 1);
      const playerDist = Math.hypot(player.body.x - w.x, player.body.z - w.z);

      if (w.state === 'STALK') {
        w.timer -= dt;
        w.y += Math.sin(w.age * 1.9 + w.sway) * 0.12 * dt;
        w.emberClock -= dt;
        if (w.emberClock <= 0) {
          w.emberClock = 0.22;
          ctx.burst(w.x, w.y + WRAITH.eyeHeight, w.z, [1, 0.4, 0.13], 1, 'ember');
        }
        // The eyes turn to follow the Reachwalker while it stalks.
        const desired = Math.atan2(player.body.x - w.x, -(player.body.z - w.z));
        w.yaw += wrapAngle(desired - w.yaw) * Math.min(1, dt * 0.8);
        if (w.timer <= 0) {
          if (playerWarded) {
            toRetreat(w, true);
            ctx.say('Wardstone repels the Wraith. It will not strike warded ground.');
            ctx.event({ type: 'wraithRepelled' });
          } else {
            w.state = 'RISE';
            w.timer = WRAITH.rise;
            w.emberClock = 0;
            ctx.event({ type: 'wraithRise' });
          }
        }
      } else if (w.state === 'RISE') {
        w.timer -= dt;
        const t = Math.max(0, Math.min(1, 1 - w.timer / WRAITH.rise));
        const ease = t * t * (3 - 2 * t);
        w.x = w.stalk.x + (w.rise.x - w.stalk.x) * Math.min(1, ease * 1.35);
        w.z = w.stalk.z + (w.rise.z - w.stalk.z) * Math.min(1, ease * 1.35);
        w.y = w.rise.y - 5.2 * (1 - ease);
        w.yaw += wrapAngle(Math.atan2(player.body.x - w.x, -(player.body.z - w.z)) - w.yaw) * Math.min(1, dt * 2.2);
        w.emberClock -= dt;
        if (w.emberClock <= 0) {
          w.emberClock = 0.07;
          ctx.burst(w.rise.x, w.rise.y + 0.4 + ctx.random() * 3.4, w.rise.z, [1, 0.36, 0.1], 1, 'ember');
        }
        // A ward placed during the telegraph is a real answer: the rise is abandoned.
        if (playerWarded || wardAt(w.rise.x, w.rise.z, w.rise.y)) {
          toRetreat(w, true);
          ctx.say('The ward holds. The Wraith sinks away without striking.');
          ctx.event({ type: 'wraithRepelled' });
        } else if (w.timer <= 0) {
          w.state = 'STRIKE';
          w.timer = WRAITH.lunge;
          w.y = w.rise.y + 0.3;
          w.yaw = Math.atan2(player.body.x - w.x, -(player.body.z - w.z));
          w.hit = false;
          ctx.event({ type: 'wraithStrikeStart' });
        }
      } else if (w.state === 'STRIKE') {
        w.timer -= dt;
        const desired = Math.atan2(player.body.x - w.x, -(player.body.z - w.z));
        // Slow to turn: a sidestep during the lunge takes the Reachwalker out of its path.
        const turn = Math.max(-WRAITH.turnRate * dt, Math.min(WRAITH.turnRate * dt, wrapAngle(desired - w.yaw)));
        w.yaw += turn;
        w.x += Math.sin(w.yaw) * WRAITH.lungeSpeed * dt;
        w.z += -Math.cos(w.yaw) * WRAITH.lungeSpeed * dt;
        w.y = w.rise.y + 0.3 + Math.sin(w.age * 6) * 0.08;
        w.emberClock -= dt;
        if (w.emberClock <= 0) {
          w.emberClock = 0.05;
          ctx.burst(w.x, w.y + 1.1, w.z, [1, 0.3, 0.08], 1, 'ember');
        }
        if (playerWarded || wardAt(w.x, w.z, w.y)) {
          toRetreat(w, true);
          ctx.say('The wardstone burns it back. The Wraith dives for the Deep.');
          ctx.event({ type: 'wraithRepelled' });
        } else if (!w.hit && playerDist < WRAITH.contact && Math.abs(player.body.y + 0.9 - (w.y + 1)) < 2.6) {
          w.hit = true;
          ctx.onStrike(w);
          toRetreat(w, false);
        } else if (w.timer <= 0) {
          toRetreat(w, false);
        }
      } else if (w.state === 'RETREAT') {
        w.timer -= dt;
        w.y -= 3.6 * dt;
        w.emberClock -= dt;
        if (w.emberClock <= 0) {
          w.emberClock = 0.09;
          ctx.burst(w.x, w.y + 1.2, w.z, [1, 0.32, 0.09], 1, 'ember');
        }
        if (w.timer <= 0) list.splice(i, 1);
      }
    }

    run.wraith = hud(run);
    return list;
  }

  /**
   * Freeze one wraith in a chosen state for a screenshot: the real renderer and the real HUD draw it,
   * only the clock is held. Used by shots.js; never by play.
   */
  function stage(run, spec) {
    list.length = 0;
    const rise = { x: spec.riseX, y: spec.riseY, z: spec.riseZ };
    const stalk = { x: spec.stalkX ?? rise.x, y: spec.stalkY ?? rise.y - 2.6, z: spec.stalkZ ?? rise.z };
    const state = spec.state ?? 'RISE';
    list.push({
      id: ++nextId,
      state,
      x: spec.x ?? rise.x,
      y: spec.y ?? rise.y,
      z: spec.z ?? rise.z,
      yaw: spec.yaw ?? 0,
      age: spec.age ?? 3.2,
      timer: spec.timer ?? (state === 'RISE' ? WRAITH.rise : 1),
      emberClock: 0,
      hit: false,
      rise,
      stalk,
      sway: 0.7,
    });
    run.wraith = {
      active: 1,
      state,
      countdown: spec.timer ?? (state === 'RISE' ? WRAITH.rise : 1),
    };
    return list[0];
  }

  return {
    list,
    reset,
    update,
    stage,
    spawn,
    wardAt,
    hunt,
    radiusOf,
  };
}
