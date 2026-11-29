// The four ways to see the isle: the Reachwalker's own eyes, a camera behind their shoulder, a
// camera in front looking back at their face, and a free camera that leaves the body where it
// stands. Only the placement and the heading live here; the rules and the picture stay elsewhere.
import { PLAYER } from './config.js';

export const CAM_FIRST = 0;
export const CAM_BACK = 1;
export const CAM_FRONT = 2;
export const CAM_FREE = 3;

export const CAM_NAMES = ['FIRST-PERSON', 'THIRD-PERSON BACK', 'THIRD-PERSON FRONT', 'FREE CAMERA'];

/** How far each third-person camera sits from the eye, and how high it rides. */
export const CAMERA = { back: 4.2, front: 3.9, lift: 0.55, freeSpeed: 13, freeSprint: 24 };

/** The unit direction a camera is looking. */
export function cameraDirection(cam) {
  const cp = Math.cos(cam.pitch);
  return {
    x: Math.sin(cam.yaw) * cp,
    y: Math.sin(cam.pitch),
    z: -Math.cos(cam.yaw) * cp,
  };
}

/** A camera looking at a world point, from where it stands. */
export function lookAtPoint(cam, x, y, z) {
  const dx = x - cam.x;
  const dy = y - cam.y;
  const dz = z - cam.z;
  cam.yaw = Math.atan2(dx, -dz);
  cam.pitch = Math.max(-1.45, Math.min(1.45, Math.atan2(dy, Math.hypot(dx, dz))));
  return cam;
}

/**
 * Pull a third-person camera in until the stone between the eye and it is behind the lens, so the
 * view never ends up inside the isle when the Reachwalker stands against a wall.
 */
function clearOfStone(world, pivot, cam) {
  const dx = cam.x - pivot.x;
  const dy = cam.y - pivot.y;
  const dz = cam.z - pivot.z;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.001) return cam;
  const steps = Math.ceil(dist / 0.12);
  for (let i = 1; i <= steps; i += 1) {
    const t = (i / steps) * dist;
    const x = pivot.x + (dx / dist) * t;
    const y = pivot.y + (dy / dist) * t;
    const z = pivot.z + (dz / dist) * t;
    if (world.isSolid(Math.floor(x), Math.floor(y), Math.floor(z))) {
      const back = Math.max(0.35, t - 0.35);
      cam.x = pivot.x + (dx / dist) * back;
      cam.y = pivot.y + (dy / dist) * back;
      cam.z = pivot.z + (dz / dist) * back;
      return cam;
    }
  }
  return cam;
}

/**
 * The camera for a perspective. Third-person views orbit with the body's yaw and pitch: the back
 * camera looks along the same heading as the Reachwalker, the front camera sits ahead and turns to
 * face them. The free camera is handed in already placed.
 */
export function computeCamera(mode, player, world, freeCamera) {
  if (mode === CAM_FREE && freeCamera) return freeCamera;
  const eye = player.eye();
  const yaw = player.look.yaw;
  const pitch = player.look.pitch;
  if (mode === CAM_FIRST) return { x: eye.x, y: eye.y, z: eye.z, yaw, pitch };

  const fx = Math.sin(yaw);
  const fz = -Math.cos(yaw);
  if (mode === CAM_BACK) {
    const cam = {
      x: eye.x - fx * CAMERA.back,
      y: eye.y + CAMERA.lift,
      z: eye.z - fz * CAMERA.back,
      yaw,
      pitch: Math.max(-1.45, Math.min(1.45, pitch - 0.06)),
    };
    return clearOfStone(world, { x: eye.x, y: eye.y + CAMERA.lift * 0.5, z: eye.z }, cam);
  }
  const cam = {
    x: eye.x + fx * CAMERA.front,
    y: eye.y + CAMERA.lift,
    z: eye.z + fz * CAMERA.front,
    yaw: yaw + Math.PI,
    pitch: Math.max(-1.45, Math.min(1.45, pitch - 0.12)),
  };
  return clearOfStone(world, { x: eye.x, y: eye.y + CAMERA.lift * 0.5, z: eye.z }, cam);
}

/** One step of free flight: WASD along the view, Space up, C down, Shift faster. */
export function flyCamera(cam, dt, control) {
  const dir = cameraDirection(cam);
  const right = { x: Math.cos(cam.yaw), z: Math.sin(cam.yaw) };
  const forward = control.forward ?? 0;
  const strafe = control.strafe ?? 0;
  let mx = dir.x * forward + right.x * strafe;
  let my = dir.y * forward;
  let mz = dir.z * forward + right.z * strafe;
  my += (control.flyUp ? 1 : 0) - (control.flyDown ? 1 : 0);
  const mag = Math.hypot(mx, my, mz);
  if (mag < 0.0001) return cam;
  const speed = (control.sprint ? CAMERA.freeSprint : CAMERA.freeSpeed) / mag;
  cam.x += mx * speed * dt;
  cam.y += my * speed * dt;
  cam.z += mz * speed * dt;
  cam.y = Math.max(-12, Math.min(120, cam.y));
  return cam;
}

/** The eye height, re-exported so the free camera starts where a body's eyes would be. */
export const EYE_HEIGHT = PLAYER.eye;
