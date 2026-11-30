// Procedural pixel art for every block in CINDERREACH: an 8x4 atlas of 16px tiles painted from the
// seed. Each block has two or three variants of its face so a wall is rock rather than wallpaper,
// and the same atlas supplies the small icons the HUD draws. No image files, no borrowed textures:
// every pixel is painted here from the isle's own palette.
import { createRandom } from './random.js';
import { noise2 } from './noise.js';

const TILE_PX = 16;
const COLS = 8;
const ROWS = 4;

function clamp255(v) {
  return Math.max(0, Math.min(255, Math.round(v)));
}

function mix(a, b, t) {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
}

/** Paint one 16x16 tile at (col, row) through `paint(px, py, rgb, alpha)`. */
function tile(ctx, col, row, paint) {
  const ox = col * TILE_PX;
  const oy = row * TILE_PX;
  const px = (x, y, rgb, alpha = 1) => {
    ctx.fillStyle = `rgba(${clamp255(rgb[0])},${clamp255(rgb[1])},${clamp255(rgb[2])},${alpha})`;
    ctx.fillRect(ox + x, oy + y, 1, 1);
  };
  paint(px);
}

function speckle(px, rng, count, shade, size = 1) {
  for (let i = 0; i < count; i += 1) {
    const x = Math.floor(rng() * (TILE_PX - size));
    const y = Math.floor(rng() * (TILE_PX - size));
    for (let yy = 0; yy < size; yy += 1) for (let xx = 0; xx < size; xx += 1) px(x + xx, y + yy, shade);
  }
}

/** Emberloam's turf: dark loam, glowing lichen. `variant` changes the lichen's mood and density. */
function loamTop(px, rng, variant = 0) {
  const lichen = [0, 1, 2][variant % 3];
  for (let y = 0; y < TILE_PX; y += 1) {
    for (let x = 0; x < TILE_PX; x += 1) {
      const n = noise2(x * 0.55 + variant * 3.1, y * 0.55, 11) + (rng() - 0.5) * 0.22;
      const base = mix([84, 52, 40], [128, 86, 56], n);
      px(x, y, base);
    }
  }
  const flecks = variant === 0 ? 14 : variant === 1 ? 8 : 19;
  const palette = lichen === 0
    ? [[248, 132, 52], [192, 78, 35], [255, 178, 80]]
    : lichen === 1
      ? [[232, 104, 62], [150, 66, 44], [255, 196, 122]]
      : [[255, 164, 64], [214, 92, 40], [255, 226, 150]];
  for (let i = 0; i < flecks; i += 1) {
    const x = Math.floor(rng() * 15);
    const y = Math.floor(rng() * 15);
    px(x, y, palette[0]);
    px(x + 1, y, palette[1]);
    if (rng() < 0.5) px(x, y + 1, palette[2]);
  }
  speckle(px, rng, 18, [58, 35, 30]);
  if (variant === 2) {
    // A pebble field in the middle: the top of an old slope.
    for (let i = 0; i < 5; i += 1) {
      const x = 3 + Math.floor(rng() * 10);
      const y = 3 + Math.floor(rng() * 10);
      px(x, y, [96, 70, 76]);
      px(x + 1, y, [70, 50, 58]);
      px(x, y + 1, [72, 52, 60]);
    }
  }
  // A dark seam along one edge so adjacent tiles read apart.
  for (let i = 0; i < TILE_PX; i += 1) if (rng() < 0.35) px(i, 0, [54, 32, 28]);
}

function loamSide(px, rng) {
  for (let y = 0; y < TILE_PX; y += 1) {
    for (let x = 0; x < TILE_PX; x += 1) {
      const band = Math.sin(y * 0.8 + noise2(x * 0.3, y * 0.4, 7) * 2) * 0.1;
      const base = mix([70, 44, 36], [46, 30, 28], y / TILE_PX);
      px(x, y, mix(base, [98, 64, 48], Math.max(0, band) + (rng() - 0.5) * 0.18));
    }
  }
  // Roots on the upper rim, ember flecks below.
  for (let i = 0; i < 9; i += 1) {
    const x = Math.floor(rng() * 16);
    const y = 2 + Math.floor(rng() * 6);
    px(x, y, [38, 24, 22]);
    px(x, y + 1, [38, 24, 22]);
  }
  speckle(px, rng, 10, [226, 110, 48]);
}

/** Duskslate: layered stone, a seam of ore, and in variant 1 a crack through it. */
function slate(px, rng, variant = 0) {
  for (let y = 0; y < TILE_PX; y += 1) {
    for (let x = 0; x < TILE_PX; x += 1) {
      const n = noise2(x * 0.45 + variant * 1.7, y * 0.45, 23) * 0.5 + rng() * 0.5;
      px(x, y, mix([46, 46, 63], [86, 84, 108], n));
    }
  }
  for (let i = 0; i < 5; i += 1) {
    let x = Math.floor(rng() * 14);
    let y = Math.floor(rng() * 14);
    for (let s = 0; s < 4; s += 1) {
      px(x, y, [30, 29, 43]);
      x += rng() < 0.6 ? 1 : 0;
      y += 1;
    }
  }
  if (variant === 1) {
    let x = 4 + Math.floor(rng() * 5);
    for (let y = 2; y < 14; y += 1) {
      px(x, y, [28, 27, 40]);
      if (rng() < 0.4) x += rng() < 0.5 ? 1 : -1;
    }
    speckle(px, rng, 4, [104, 96, 128]);
  }
  speckle(px, rng, 12, [24, 24, 37]);
}

/** Palewash: pale stone with sediment bands; variant 1 is the banded face of a cliff. */
function chalk(px, rng, variant = 0) {
  for (let y = 0; y < TILE_PX; y += 1) {
    for (let x = 0; x < TILE_PX; x += 1) {
      const n = noise2(x * 0.4 + variant * 2.3, y * 0.7, 41) * 0.4 + rng() * 0.2;
      px(x, y, mix([168, 155, 173], [214, 203, 219], n));
    }
  }
  const step = variant === 0 ? 5 : 3;
  for (let y = 2; y < 16; y += step) {
    for (let x = 0; x < 16; x += 1) if (rng() < 0.55) px(x, y, [148, 134, 158]);
  }
  speckle(px, rng, 2, [235, 229, 240], 2);
  if (variant === 1) speckle(px, rng, 6, [126, 114, 136]);
}

/** Wardstone: a dark kept stone with a gold sigil cut into it; variant 1 carries chevrons. */
function ward(px, rng, variant = 0) {
  for (let y = 0; y < TILE_PX; y += 1) {
    for (let x = 0; x < TILE_PX; x += 1) {
      const n = noise2(x * 0.7 + variant * 4.4, y * 0.7, 61);
      px(x, y, mix([33, 25, 48], [56, 42, 74], n));
    }
  }
  if (variant === 1) {
    for (let i = 0; i < 6; i += 1) {
      px(2 + i, 3 + i, [255, 190, 84]);
      px(13 - i, 3 + i, [255, 190, 84]);
      px(2 + i, 12 - i, [255, 175, 70]);
      px(13 - i, 12 - i, [255, 175, 70]);
    }
    for (let i = 4; i <= 11; i += 1) px(i, 8, [255, 226, 150]);
  } else {
    const ring = [
      [8, 2], [9, 2], [7, 3], [10, 3], [6, 4], [11, 4], [5, 5], [12, 5],
      [4, 6], [13, 6], [4, 7], [13, 7], [4, 8], [13, 8], [4, 9], [13, 9],
      [5, 10], [12, 10], [6, 11], [11, 11], [7, 12], [10, 12], [8, 13], [9, 13],
    ];
    for (const [x, y] of ring) px(x, y, [255, 182, 78]);
    for (let i = 0; i < 4; i += 1) {
      px(8, 6 + i, [255, 226, 146]);
      px(8, 9 - i, [255, 226, 146]);
    }
    px(7, 7, [255, 242, 186]);
    px(8, 7, [255, 242, 186]);
    px(7, 8, [255, 242, 186]);
    px(8, 8, [255, 255, 224]);
  }
  speckle(px, rng, 5, [28, 21, 42]);
}

/**
 * Wraithbane: a colder, harder ward than Wardstone — a black glass face cut with a pale-blue eye
 * sigil, its rim gold. It reads at a glance as the stronger charm against what comes out of the Deep.
 */
function wardbane(px, rng, variant = 0) {
  for (let y = 0; y < TILE_PX; y += 1) {
    for (let x = 0; x < TILE_PX; x += 1) {
      const n = noise2(x * 0.65 + variant * 3.7, y * 0.65, 83);
      px(x, y, mix([18, 26, 36], [38, 58, 74], n));
    }
  }
  // A bright cold eye at the centre of the face, and a gold ring around it.
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      const d = Math.hypot(x - 7.5, y - 7.5);
      if (d > 4.6 && d < 5.8) px(x, y, variant === 1 ? [255, 206, 120] : [255, 184, 84]);
      if (d < 3.6) px(x, y, mix([70, 210, 236], [198, 250, 255], 1 - d / 3.6));
    }
  }
  px(7, 7, [240, 253, 255]);
  px(8, 8, [228, 250, 255]);
  // Two gold chevrons chasing the eye, so the block reads as a ward even at a distance.
  for (let i = 0; i < 4; i += 1) {
    px(2 + i, 3, [255, 214, 130]);
    px(13 - i, 12, [255, 196, 104]);
  }
  speckle(px, rng, 4, [12, 18, 26]);
}

/** Skyquartz: pink crystal shards in dark host rock; the shards grow a little differently. */
function quartz(px, rng, variant = 0) {
  for (let y = 0; y < TILE_PX; y += 1) {
    for (let x = 0; x < TILE_PX; x += 1) {
      px(x, y, mix([30, 21, 46], [54, 34, 72], noise2(x * 0.6 + variant * 5.2, y * 0.6, 71)));
    }
  }
  const sets = variant === 0
    ? [[4, 12, 4, 3], [7, 11, 3, 6], [10, 12, 4, 4], [12, 10, 2, 5], [3, 9, 2, 3], [8, 7, 2, 3]]
    : [[3, 13, 3, 5], [6, 12, 4, 6], [9, 13, 2, 4], [11, 12, 3, 7], [13, 9, 2, 3], [2, 8, 2, 4]];
  for (const [x0, y0, w, h] of sets) {
    for (let i = 0; i < h; i += 1) {
      const width = Math.max(1, w - Math.floor((i / h) * w));
      for (let k = 0; k < width; k += 1) {
        px(x0 + k, y0 - i, mix([255, 70, 160], [255, 194, 232], k / Math.max(1, width - 1)));
      }
    }
    px(x0, y0 - h, [255, 246, 253]);
  }
  speckle(px, rng, 5, [255, 130, 200]);
}

/** Emberglass: one dark pane with a molten seam through it; variant 1 is the cracked pane. */
function emberglass(px, rng, variant = 0) {
  for (let y = 0; y < TILE_PX; y += 1) {
    for (let x = 0; x < TILE_PX; x += 1) {
      const n = noise2(x * 0.5 + variant * 6.1, y * 0.5, 87);
      px(x, y, mix([24, 18, 34], [58, 44, 62], n * 0.7 + 0.12));
    }
  }
  // A molten vein runs diagonally through the pane and pools at its foot.
  let x = variant === 0 ? 2 : 4;
  for (let y = 2; y < 15; y += 1) {
    px(x, y, [255, 128, 44]);
    px(x + 1, y, [255, 196, 96]);
    px(x + 2, y, [146, 54, 26]);
    x += rng() < 0.45 ? 1 : 0;
    if (x > 12) x = 12;
  }
  for (let i = 0; i < 7; i += 1) {
    const gx = 2 + Math.floor(rng() * 12);
    const gy = 2 + Math.floor(rng() * 12);
    px(gx, gy, [255, 210, 130]);
  }
  // Two highlights on the pane so it reads as glass, not stone.
  for (let i = 0; i < 5; i += 1) {
    px(2 + i, 2, [160, 168, 196]);
    px(2, 2 + i, [130, 138, 168]);
  }
  speckle(px, rng, 3, [96, 78, 112]);
}

/** Ashwood: charred bark with pale ash in the grooves; variant 1 is a knotted trunk. */
function ashwoodSide(px, rng, variant = 0) {
  for (let y = 0; y < TILE_PX; y += 1) {
    for (let x = 0; x < TILE_PX; x += 1) {
      const ridge = Math.sin(x * 1.35 + Math.sin(y * 0.3) * 0.8) * 0.5 + 0.5;
      const n = noise2(x * 0.8 + variant * 3.7, y * 0.7, 101);
      px(x, y, mix([30, 24, 26], [78, 62, 56], ridge * 0.7 + n * 0.3));
    }
  }
  for (let i = 0; i < 6; i += 1) {
    const gx = Math.floor(rng() * 15);
    for (let y = 0; y < 16; y += 1) if (rng() < 0.7) px(gx, y, [22, 18, 20]);
  }
  // Ash dust caught in the bark.
  speckle(px, rng, 12, [148, 136, 132]);
  if (variant === 1) {
    for (let yy = 0; yy < 3; yy += 1) {
      for (let xx = 0; xx < 3; xx += 1) px(6 + xx, 7 + yy, [52, 40, 38]);
    }
    px(7, 7, [26, 20, 22]);
    px(8, 8, [120, 96, 84]);
  }
}

function ashwoodTop(px, rng, variant = 0) {
  for (let y = 0; y < TILE_PX; y += 1) {
    for (let x = 0; x < TILE_PX; x += 1) {
      const d = Math.hypot(x - 7.5, y - 7.5);
      const ring = Math.sin(d * 2.4 + variant * 1.7) * 0.5 + 0.5;
      px(x, y, mix([54, 40, 36], [112, 92, 78], ring * 0.55 + noise2(x * 0.6, y * 0.6, 113) * 0.45));
    }
  }
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      if (Math.hypot(x - 7.5, y - 7.5) < 1.8) px(x, y, [30, 22, 22]);
    }
  }
  speckle(px, rng, 8, [150, 134, 124]);
}

/** Cinderstone: basalt with a live crack of fire through it; variant 1 has more of them. */
function cinderstone(px, rng, variant = 0) {
  for (let y = 0; y < TILE_PX; y += 1) {
    for (let x = 0; x < TILE_PX; x += 1) {
      const n = noise2(x * 0.7 + variant * 2.9, y * 0.7, 131) * 0.7 + rng() * 0.3;
      px(x, y, mix([34, 22, 26], [66, 46, 48], n));
    }
  }
  const cracks = variant === 0 ? [[2, 4, 7, 11]] : [[1, 3, 8, 9], [9, 12, 14, 6]];
  for (const [x0, y0, x1, y1] of cracks) {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    let x = x0;
    let y = y0;
    for (let i = 0; i <= steps; i += 1) {
      px(Math.round(x), Math.round(y), [255, 96, 34]);
      px(Math.round(x) + 1, Math.round(y), [168, 52, 20]);
      if (i % 3 === 0) px(Math.round(x), Math.round(y) - 1, [255, 186, 90]);
      x += (x1 - x0) / steps;
      y += (y1 - y0) / steps;
    }
  }
  speckle(px, rng, 14, [22, 14, 18]);
}

/** A crack overlay: black fracture lines on a transparent tile, one per mining stage. */
function cracks(px, rng, stage) {
  const line = (x0, y0, x1, y1) => {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
    for (let i = 0; i <= steps; i += 1) {
      const x = Math.round(x0 + ((x1 - x0) * i) / steps);
      const y = Math.round(y0 + ((y1 - y0) * i) / steps);
      if (x >= 0 && x < TILE_PX && y >= 0 && y < TILE_PX) px(x, y, [12, 8, 14], 0.88);
    }
  };
  // Stage 0 is one split, stage 3 is the block about to give.
  line(8, 1, 7, 6);
  if (stage >= 1) {
    line(7, 6, 10, 10);
    line(10, 10, 9, 15);
    line(3, 5, 7, 7);
  }
  if (stage >= 2) {
    line(7, 6, 3, 9);
    line(3, 9, 4, 14);
    line(10, 10, 14, 9);
    line(12, 3, 10, 8);
  }
  if (stage >= 3) {
    line(1, 12, 5, 11);
    line(9, 1, 12, 3);
    line(11, 13, 14, 15);
    line(4, 2, 6, 4);
    speckle(px, rng, 6, [20, 12, 18], 2);
  }
}

/** The Hearth block: a gold core with a ring of slow fire. */
function hearth(px, rng) {
  for (let y = 0; y < TILE_PX; y += 1) {
    for (let x = 0; x < TILE_PX; x += 1) {
      const d = Math.hypot(x - 7.5, y - 7.5);
      const glow = Math.max(0, 1 - d / 9);
      px(x, y, mix([46, 28, 40], [255, 168, 60], glow * glow));
    }
  }
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      const d = Math.hypot(x - 7.5, y - 7.5);
      if (d > 5.2 && d < 6.6) px(x, y, [255, 214, 124]);
      if (d < 2.2) px(x, y, [255, 246, 204]);
    }
  }
  for (let i = 0; i < 10; i += 1) {
    const a = (i / 10) * Math.PI * 2;
    px(Math.round(7.5 + Math.cos(a) * 4.2), Math.round(7.5 + Math.sin(a) * 4.2), [255, 154, 62]);
  }
  speckle(px, rng, 4, [255, 230, 160]);
}

export function buildAtlas(seed = 7) {
  const canvas = document.createElement('canvas');
  canvas.width = COLS * TILE_PX;
  canvas.height = ROWS * TILE_PX;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const rng = createRandom(seed);

  tile(ctx, 0, 0, (px) => loamTop(px, rng, 0));
  tile(ctx, 1, 0, (px) => loamSide(px, rng));
  tile(ctx, 2, 0, (px) => slate(px, rng, 0));
  tile(ctx, 3, 0, (px) => chalk(px, rng, 0));
  tile(ctx, 4, 0, (px) => ward(px, rng, 0));
  tile(ctx, 5, 0, (px) => quartz(px, rng, 0));
  tile(ctx, 6, 0, (px) => hearth(px, rng));
  // Tile 7 is the shard's own gem: a hot pink core the HUD and the pickups share.
  tile(ctx, 7, 0, (px) => {
    for (let y = 0; y < TILE_PX; y += 1) {
      for (let x = 0; x < TILE_PX; x += 1) {
        const d = Math.hypot(x - 8, y - 8);
        const core = Math.max(0, 1 - d / 7.2);
        px(x, y, mix([92, 16, 58], [255, 110, 190], core * core));
      }
    }
    for (let i = 0; i < 4; i += 1) px(7 + i, 7, [255, 240, 250]);
    for (let i = 1; i < 4; i += 1) px(7, 7 + i, [255, 240, 250]);
  });

  tile(ctx, 0, 1, (px) => loamTop(px, rng, 1));
  tile(ctx, 1, 1, (px) => loamTop(px, rng, 2));
  tile(ctx, 2, 1, (px) => slate(px, rng, 1));
  tile(ctx, 3, 1, (px) => chalk(px, rng, 1));
  tile(ctx, 4, 1, (px) => ward(px, rng, 1));
  tile(ctx, 5, 1, (px) => quartz(px, rng, 1));

  // Row 2: the three deeper blocks the Tide left in the rock.
  tile(ctx, 0, 2, (px) => emberglass(px, rng, 0));
  tile(ctx, 1, 2, (px) => emberglass(px, rng, 1));
  tile(ctx, 2, 2, (px) => ashwoodTop(px, rng, 0));
  tile(ctx, 3, 2, (px) => ashwoodSide(px, rng, 0));
  tile(ctx, 4, 2, (px) => ashwoodTop(px, rng, 1));
  tile(ctx, 5, 2, (px) => ashwoodSide(px, rng, 1));
  tile(ctx, 6, 2, (px) => cinderstone(px, rng, 0));
  tile(ctx, 7, 2, (px) => cinderstone(px, rng, 1));

  // Row 3: the four crack stages drawn over whatever block is being mined, then the Wraithbane ward.
  for (let stage = 0; stage < 4; stage += 1) tile(ctx, stage, 3, (px) => cracks(px, rng, stage));
  tile(ctx, 4, 3, (px) => wardbane(px, rng, 0));
  tile(ctx, 5, 3, (px) => wardbane(px, rng, 1));
  return { canvas, cols: COLS, rows: ROWS, tilePx: TILE_PX };
}

const iconCache = new Map();

/** A crisp enlarged icon of one atlas tile, as a data: URL for the HUD (cached per tile). */
export function tileIcon(atlas, tileIndex, scale = 3) {
  const key = `${tileIndex}:${scale}:${atlas.cols}x${atlas.rows}`;
  const cached = iconCache.get(key);
  if (cached) return cached;
  const { canvas, cols, tilePx } = atlas;
  const col = tileIndex % cols;
  const row = Math.floor(tileIndex / cols);
  const out = document.createElement('canvas');
  out.width = tilePx * scale;
  out.height = tilePx * scale;
  const ctx = out.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(canvas, col * tilePx, row * tilePx, tilePx, tilePx, 0, 0, out.width, out.height);
  const url = out.toDataURL('image/png');
  iconCache.set(key, url);
  return url;
}
