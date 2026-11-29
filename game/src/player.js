// The Reachwalker: a box body walking the voxel isle, stopped by solid cells on each axis. Space
// jumps; held while falling it slows the drop to a drift, so a missed bridge is a mistake with a
// moment to fix rather than the end. Jumps are forgiving on both sides — a step off a ledge still
// counts for a moment, and a press made just before landing is remembered. Eye height and facing
// live here too, and the footsteps the body takes are reported for the audio to play.
import { PLAYER } from './config.js';

const EPS = 0.001;

export function createPlayer(world) {
  const body = {
    x: 0.5,
    y: 40,
    z: 12.5,
    vx: 0,
    vy: 0,
    vz: 0,
    onGround: false,
    gliding: false,
  };
  const look = { yaw: 0, pitch: -0.06 };
  /** Seconds since the last solid ground; the jump's coyote window is measured against it. */
  let sinceGround = 0;
  /** Seconds a jump press stays remembered while the body is still falling. */
  let jumpBuffer = 0;
  /** Horizontal distance walked since the last footstep. */
  let stride = 0;
  /** Whether the body was already drifting last step, so the glide sound is heard once per fall. */
  let wasGliding = false;

  /** Stand on top of the highest solid block at a column. */
  function spawn(x = 0.5, z = 12.5) {
    const top = world.topSolid(Math.floor(x), Math.floor(z));
    body.x = x;
    body.z = z;
    body.y = (top < 0 ? 30 : top + 1) + 0.01;
    body.vx = 0;
    body.vy = 0;
    body.onGround = true;
    sinceGround = 0;
    jumpBuffer = 0;
    stride = 0;
    look.yaw = 0;
    look.pitch = -0.08;
  }

  function overlapsSolid(x, y, z) {
    const half = PLAYER.width / 2;
    const x0 = Math.floor(x - half + EPS);
    const x1 = Math.floor(x + half - EPS);
    const z0 = Math.floor(z - half + EPS);
    const z1 = Math.floor(z + half - EPS);
    const y0 = Math.floor(y + EPS);
    const y1 = Math.floor(y + PLAYER.height - EPS);
    for (let cy = y0; cy <= y1; cy += 1) {
      for (let cz = z0; cz <= z1; cz += 1) {
        for (let cx = x0; cx <= x1; cx += 1) if (world.isSolid(cx, cy, cz)) return true;
      }
    }
    return false;
  }

  /** The highest block top under the body's footprint, or -Infinity over open sky. */
  function groundHeight(x, y, z) {
    const half = PLAYER.width / 2;
    let top = -Infinity;
    const x0 = Math.floor(x - half + EPS);
    const x1 = Math.floor(x + half - EPS);
    const z0 = Math.floor(z - half + EPS);
    const z1 = Math.floor(z + half - EPS);
    for (let cz = z0; cz <= z1; cz += 1) {
      for (let cx = x0; cx <= x1; cx += 1) {
        for (let cy = Math.floor(y + PLAYER.height); cy >= Math.floor(y) - 2; cy -= 1) {
          if (world.isSolid(cx, cy, cz)) {
            top = Math.max(top, cy + 1);
            break;
          }
        }
      }
    }
    return top;
  }

  /** The block the boots are on, for the sound of the step. */
  function surfaceUnderfoot() {
    const half = PLAYER.width / 2;
    const id = world.get(Math.floor(body.x + half * 0.3), Math.floor(body.y - 0.12), Math.floor(body.z + half * 0.3));
    return id || world.get(Math.floor(body.x), Math.floor(body.y - 0.12), Math.floor(body.z));
  }

  /**
   * One step of the body. `control` carries -1..1 forward and strafe, and the held/pressed flags.
   * Returns a small list of things that happened (jump, landing, glide, footstep) for sound.
   */
  function update(dt, control) {
    const events = [];
    const fwd = control.forward ?? 0;
    const strafe = control.strafe ?? 0;
    const speed = control.sprint ? PLAYER.sprint : PLAYER.walk;
    const sin = Math.sin(look.yaw);
    const cos = Math.cos(look.yaw);
    // yaw 0 looks down -z; forward is (sin, -cos), right is (cos, sin)
    let wx = fwd * sin + strafe * cos;
    let wz = -fwd * cos + strafe * sin;
    const mag = Math.hypot(wx, wz);
    if (mag > 1) {
      wx /= mag;
      wz /= mag;
    }
    const accel = body.onGround ? 15 : 5;
    body.vx += (wx * speed - body.vx) * Math.min(1, accel * dt);
    body.vz += (wz * speed - body.vz) * Math.min(1, accel * dt);
    if (mag < 0.01 && body.onGround) {
      body.vx *= Math.max(0, 1 - 18 * dt);
      body.vz *= Math.max(0, 1 - 18 * dt);
    }

    // A press is remembered briefly, and the ground is remembered briefly after a ledge.
    if (control.jumpPressed) jumpBuffer = PLAYER.jumpBuffer;
    else jumpBuffer = Math.max(0, jumpBuffer - dt);
    sinceGround = body.onGround ? 0 : sinceGround + dt;
    if (jumpBuffer > 0 && sinceGround <= PLAYER.coyote) {
      body.vy = PLAYER.jump;
      body.onGround = false;
      sinceGround = PLAYER.coyote + 1;
      jumpBuffer = 0;
      events.push({ type: 'jump' });
    }

    body.vy -= PLAYER.gravity * dt;
    body.gliding = false;
    if (!body.onGround && control.glideHeld && body.vy < 0 && body.vy < -PLAYER.glide) {
      body.vy = -PLAYER.glide;
      body.gliding = true;
      if (!wasGliding) events.push({ type: 'glide' });
    }
    wasGliding = body.gliding;
    body.vy = Math.max(body.vy, -34);

    // Horizontal movement, one axis at a time, with a step-up over low lips.
    const startX = body.x;
    const startZ = body.z;
    const tryX = body.x + body.vx * dt;
    if (!overlapsSolid(tryX, body.y, body.z)) body.x = tryX;
    else if (body.onGround && !overlapsSolid(tryX, body.y + PLAYER.stepUp, body.z)) {
      body.y += PLAYER.stepUp;
      body.x = tryX;
    } else body.vx = 0;

    const tryZ = body.z + body.vz * dt;
    if (!overlapsSolid(body.x, body.y, tryZ)) body.z = tryZ;
    else if (body.onGround && !overlapsSolid(body.x, body.y + PLAYER.stepUp, tryZ)) {
      body.y += PLAYER.stepUp;
      body.z = tryZ;
    } else body.vz = 0;

    // Vertical movement, snapped to the block face that stopped it.
    const tryY = body.y + body.vy * dt;
    if (!overlapsSolid(body.x, tryY, body.z)) {
      body.y = tryY;
      if (body.onGround) body.onGround = false;
    } else if (body.vy <= 0) {
      const ground = groundHeight(body.x, tryY, body.z);
      body.y = (Number.isFinite(ground) ? ground : body.y) + EPS;
      body.onGround = true;
      if (body.vy < -8) events.push({ type: 'land', force: -body.vy });
      body.vy = 0;
      sinceGround = 0;
    } else {
      // Head bump: settle just beneath the lowest solid cell above.
      const head = Math.floor(tryY + PLAYER.height);
      body.y = head - PLAYER.height - EPS;
      body.vy = 0;
    }

    // Footsteps, measured in ground covered rather than in frames.
    if (body.onGround) {
      stride += Math.hypot(body.x - startX, body.z - startZ);
      if (stride >= PLAYER.footstep) {
        stride = 0;
        events.push({ type: 'step', block: surfaceUnderfoot() });
      }
    } else {
      stride = PLAYER.footstep * 0.6;
    }

    if (body.y < -20) body.y = -20;
    return events;
  }

  /** The eye point the camera and mining ray start from. */
  function eye() {
    return { x: body.x, y: body.y + PLAYER.eye, z: body.z };
  }

  /** The unit direction the Reachwalker is looking. */
  function direction() {
    const cp = Math.cos(look.pitch);
    return {
      x: Math.sin(look.yaw) * cp,
      y: Math.sin(look.pitch),
      z: -Math.cos(look.yaw) * cp,
    };
  }

  /** Whether the body is moving fast enough for the HUD to show a stride. */
  function speed() {
    return Math.hypot(body.vx, body.vz);
  }

  return { body, look, spawn, update, eye, direction, overlapsSolid, speed };
}
