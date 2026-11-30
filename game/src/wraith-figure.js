// The Ember Wraith made visible: a tall, hooded voxel shape of Deep-black cloth with a torn hem, a
// furnace glow in its chest and two ember eyes set deep in its hood. Only geometry lives here — the
// caller draws the triangles with the plain colour shader and adds the eyes' glow itself.

/** Six faces of a box, each with a local normal's shading and four corners in local space. */
const BOX_FACES = [
  { shade: 1.0, corners: [[-1, 1, -1], [1, 1, -1], [1, 1, 1], [-1, 1, 1]] },
  { shade: 0.5, corners: [[-1, -1, 1], [1, -1, 1], [1, -1, -1], [-1, -1, -1]] },
  { shade: 0.82, corners: [[1, -1, 1], [1, -1, -1], [1, 1, -1], [1, 1, 1]] },
  { shade: 0.68, corners: [[-1, -1, -1], [-1, -1, 1], [-1, 1, 1], [-1, 1, -1]] },
  { shade: 0.9, corners: [[-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]] },
  { shade: 0.74, corners: [[1, -1, -1], [-1, -1, -1], [-1, 1, -1], [1, 1, -1]] },
];

const CLOTH = [0.085, 0.07, 0.115];
const CLOTH_LIGHT = [0.14, 0.115, 0.18];
const CLOTH_EDGE = [0.06, 0.05, 0.085];
const VOID = [0.012, 0.008, 0.02];
const EMBER = [1.0, 0.42, 0.11];
const EYE_HOT = [1.0, 0.78, 0.34];

/**
 * The body parts: local x is right, y is up from the hem, z is the way it faces. It floats a little
 * above its anchor, so a wraith over the Deep never looks like it needs the ground to stand on.
 */
const PARTS = [
  // The hood and the dark inside it.
  { color: CLOTH, min: [-0.34, 1.42, -0.3], max: [0.34, 2.12, 0.3] },
  { color: CLOTH_EDGE, min: [-0.38, 1.38, -0.34], max: [0.38, 1.56, 0.34] },
  { color: VOID, min: [-0.22, 1.5, 0.29], max: [0.22, 1.92, 0.31] },
  { color: EYE_HOT, min: [-0.15, 1.68, 0.31], max: [-0.045, 1.78, 0.325] },
  { color: EYE_HOT, min: [0.045, 1.68, 0.31], max: [0.15, 1.78, 0.325] },
  // Shoulders and the long cloak with a furnace seam down its chest.
  { color: CLOTH, min: [-0.3, 0.78, -0.2], max: [0.3, 1.48, 0.2] },
  { color: CLOTH_LIGHT, min: [-0.5, 1.18, -0.19], max: [0.5, 1.46, 0.19] },
  { color: EMBER, min: [-0.055, 0.9, 0.2], max: [0.055, 1.16, 0.213] },
  { color: [0.55, 0.18, 0.06], min: [-0.17, 0.92, 0.19], max: [-0.09, 1.02, 0.2] },
  { color: [0.55, 0.18, 0.06], min: [0.09, 0.92, 0.19], max: [0.17, 1.02, 0.2] },
  // Arms and the claws that take a shard.
  { color: CLOTH, min: [-0.57, 0.5, -0.12], max: [-0.33, 1.28, 0.12] },
  { color: CLOTH, min: [0.33, 0.5, -0.12], max: [0.57, 1.28, 0.12] },
  { color: CLOTH_LIGHT, min: [-0.6, 0.34, -0.1], max: [-0.35, 0.52, 0.1] },
  { color: CLOTH_LIGHT, min: [0.35, 0.34, -0.1], max: [0.6, 0.52, 0.1] },
  { color: EMBER, min: [-0.62, 0.22, -0.03], max: [-0.5, 0.36, 0.03] },
  { color: EMBER, min: [0.5, 0.22, -0.03], max: [0.62, 0.36, 0.03] },
  // Torn hem: ragged strips of the same cloth, each ending on its own ember tip.
  { color: CLOTH_EDGE, min: [-0.28, 0.4, -0.15], max: [-0.14, 0.82, 0.15] },
  { color: CLOTH_EDGE, min: [-0.1, 0.22, -0.14], max: [0.02, 0.86, 0.14] },
  { color: CLOTH_EDGE, min: [0.08, 0.34, -0.15], max: [0.2, 0.9, 0.15] },
  { color: CLOTH_EDGE, min: [0.24, 0.14, -0.12], max: [0.34, 0.8, 0.12] },
  { color: EMBER, min: [-0.27, 0.34, -0.02], max: [-0.16, 0.44, 0.02] },
  { color: EMBER, min: [-0.09, 0.16, -0.02], max: [0.01, 0.28, 0.02] },
  { color: EMBER, min: [0.09, 0.28, -0.02], max: [0.19, 0.38, 0.02] },
  { color: EMBER, min: [0.25, 0.08, -0.02], max: [0.33, 0.18, 0.02] },
];

/** A wraith stands half a head taller than the Reachwalker: a body you read across the isle. */
const SCALE = 1.25;

/** The eyes in local space, for the additive glow the renderer paints over the dark hood. */
const EYES = [
  { x: -0.0975, y: 1.73, z: 0.32 },
  { x: 0.0975, y: 1.73, z: 0.32 },
];

/**
 * Build one wraith at an anchor and yaw. `t` is the wraith's age in seconds, used to sway the hem
 * and shiver the hood so a standing wraith is never a frozen stamp.
 */
export function buildWraithBody(x, y, z, yaw, t = 0) {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const sway = Math.sin(t * 2.1) * 0.05;
  const bob = Math.sin(t * 1.7) * 0.04;
  const positions = [];
  const colors = [];
  const world = (lx, ly, lz) => [
    x + (cos * lx + sin * lz) * SCALE + sway * (2.12 - ly) * 0.28,
    y + ly * SCALE + bob + sway * (2.12 - ly) * 0.12,
    z + (sin * lx - cos * lz) * SCALE,
  ];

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
  const eyes = EYES.map((eye) => {
    const [ex, ey, ez] = world(eye.x, eye.y, eye.z);
    return { x: ex, y: ey, z: ez };
  });
  return {
    positions: new Float32Array(positions),
    colors: new Float32Array(colors),
    count: positions.length / 3,
    eyes,
  };
}
