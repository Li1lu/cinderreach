// The Reachwalker made visible: a small blocky body of cloak, boots and skin, turned to the body's
// yaw. It is only drawn when the camera leaves the eyes, so the first-person view stays clean.

/** Six faces of a box, each with a local normal's shading and four corners in local space. */
const BOX_FACES = [
  { shade: 1.0, corners: [[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]] },
  { shade: 0.58, corners: [[-1, -1, 1], [1, -1, 1], [1, -1, -1], [-1, -1, -1]] },
  { shade: 0.86, corners: [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]] },
  { shade: 0.76, corners: [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]] },
  { shade: 0.95, corners: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]] },
  { shade: 0.8, corners: [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]] },
];

const CLOTH = [0.72, 0.24, 0.16];
const CLOTH_DARK = [0.48, 0.15, 0.11];
const PANTS = [0.34, 0.29, 0.42];
const BOOT = [0.22, 0.17, 0.26];
const SKIN = [0.93, 0.76, 0.62];
const HAIR = [0.16, 0.11, 0.18];
const EYE = [0.07, 0.05, 0.09];
const GOLD = [1.0, 0.78, 0.36];

/** The body parts: local x is right, y is up from the feet, z is the way the body faces. */
const PARTS = [
  { color: BOOT, min: [-0.17, 0, -0.15], max: [-0.02, 0.16, 0.14] },
  { color: BOOT, min: [0.02, 0, -0.15], max: [0.17, 0.16, 0.14] },
  { color: PANTS, min: [-0.15, 0.16, -0.11], max: [-0.02, 0.72, 0.11] },
  { color: PANTS, min: [0.02, 0.16, -0.11], max: [0.15, 0.72, 0.11] },
  { color: CLOTH, min: [-0.27, 0.7, -0.16], max: [0.27, 1.34, 0.16] },
  { color: CLOTH_DARK, min: [-0.28, 0.68, -0.17], max: [0.28, 0.78, 0.17] },
  { color: GOLD, min: [-0.06, 0.98, 0.16], max: [0.06, 1.16, 0.17] },
  { color: CLOTH, min: [-0.4, 0.8, -0.09], max: [-0.27, 1.28, 0.09] },
  { color: CLOTH, min: [0.27, 0.8, -0.09], max: [0.4, 1.28, 0.09] },
  { color: SKIN, min: [-0.4, 0.7, -0.08], max: [-0.27, 0.82, 0.08] },
  { color: SKIN, min: [0.27, 0.7, -0.08], max: [0.4, 0.82, 0.08] },
  { color: SKIN, min: [-0.2, 1.34, -0.19], max: [0.2, 1.78, 0.19] },
  { color: HAIR, min: [-0.205, 1.7, -0.195], max: [0.205, 1.8, 0.195] },
  { color: HAIR, min: [-0.205, 1.46, -0.21], max: [0.205, 1.8, -0.13] },
  { color: EYE, min: [-0.13, 1.53, 0.19], max: [-0.06, 1.59, 0.2] },
  { color: EYE, min: [0.06, 1.53, 0.19], max: [0.13, 1.59, 0.2] },
];

/**
 * Build the figure at a body position and yaw: a flat list of world-space triangles with one colour
 * per vertex. The caller draws it with the plain colour shader; nothing here touches WebGL.
 */
export function buildFigure(x, y, z, yaw) {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const positions = [];
  const colors = [];
  const world = (lx, ly, lz) => [x + cos * lx + sin * lz, y + ly, z + sin * lx - cos * lz];

  for (const part of PARTS) {
    for (const face of BOX_FACES) {
      const [ax, ay, az] = part.min;
      const [bx, by, bz] = part.max;
      const corners = face.corners.map(([sx, sy, sz]) =>
        world(sx < 0 ? ax : bx, sy < 0 ? ay : by, sz < 0 ? az : bz));
      const tri = [0, 1, 2, 0, 2, 3];
      for (const i of tri) {
        positions.push(...corners[i]);
        colors.push(part.color[0] * face.shade, part.color[1] * face.shade, part.color[2] * face.shade);
      }
    }
  }
  return { positions: new Float32Array(positions), colors: new Float32Array(colors), count: positions.length / 3 };
}
