// The 3D picture: a hand-written WebGL renderer for the voxel mesh, a dusk sky with stars and a low
// sun, the Ember Deep boiling beneath the isles, the gold outline of the aimed block and drifting
// ember particles. The mesh is rebuilt only when a block changes, and only exposed faces are sent.
import { CAM_FIRST } from './camera.js';
import { AIR, BLOCKS, FOG, HOME, TIDE, TILE, VIEW, WARD, WRAITH, WRAITHBANE } from './config.js';
import { buildFigure } from './figure.js';
import { skyState } from './sky.js';
import { buildWraithBody } from './wraith-figure.js';

const OFFSET = 128;

// --- tiny column-major matrix helpers -------------------------------------------------------
function perspective(out, fovy, aspect, near, far) {
  const f = 1 / Math.tan(fovy / 2);
  out.fill(0);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) / (near - far);
  out[11] = -1;
  out[14] = (2 * far * near) / (near - far);
  return out;
}

function lookAt(out, eye, center, up) {
  let zx = eye[0] - center[0];
  let zy = eye[1] - center[1];
  let zz = eye[2] - center[2];
  let len = Math.hypot(zx, zy, zz) || 1;
  zx /= len; zy /= len; zz /= len;
  let xx = up[1] * zz - up[2] * zy;
  let xy = up[2] * zx - up[0] * zz;
  let xz = up[0] * zy - up[1] * zx;
  len = Math.hypot(xx, xy, xz) || 1;
  xx /= len; xy /= len; xz /= len;
  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;
  out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
  out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
  out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
  out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
  out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
  out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
  out[15] = 1;
  return out;
}

function multiply(out, a, b) {
  for (let c = 0; c < 4; c += 1) {
    for (let r = 0; r < 4; r += 1) {
      out[c * 4 + r] =
        a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

// --- shader sources --------------------------------------------------------------------------
const SKY_VS = `
attribute vec2 aPos;
varying vec2 vUv;
void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const SKY_FS = `
precision highp float;
varying vec2 vUv;
uniform vec3 uFwd;
uniform vec3 uRight;
uniform vec3 uUp;
uniform float uTan;
uniform float uAspect;
uniform float uTime;
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform vec3 uZenith;
uniform vec3 uMid;
uniform vec3 uHorizon;
uniform float uNight;
uniform float uStar;

float hash(vec3 p) {
  return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453);
}

void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec3 dir = normalize(uFwd + uRight * ndc.x * uTan * uAspect + uUp * ndc.y * uTan);
  float h = dir.y;
  vec3 sky = mix(uHorizon, uMid, smoothstep(-0.02, 0.26, h));
  sky = mix(sky, uZenith, smoothstep(0.2, 0.86, h));
  vec3 below = mix(uHorizon * 0.36, uZenith * 0.5, smoothstep(0.0, -0.55, h));
  sky = mix(below, sky, smoothstep(-0.03, 0.015, h));

  // The sun: a hard disc in a warm haze, gone from the sky at night.
  float s = max(dot(dir, uSunDir), 0.0);
  sky += vec3(1.0, 0.42, 0.15) * pow(s, 320.0) * 0.45 * (1.0 - uNight * 0.85);
  sky += vec3(1.0, 0.47, 0.22) * pow(s, 26.0) * 0.10 * (1.0 - uNight);
  sky += vec3(1.0, 0.84, 0.56) * smoothstep(0.99982, 0.99994, s) * 1.5 * (1.0 - uNight * 0.9);

  // The moon rises opposite it: a cold coin and a wide blue halo, only after dark.
  float m = max(dot(dir, uMoonDir), 0.0);
  sky += vec3(0.88, 0.92, 1.0) * smoothstep(0.99955, 0.99986, m) * 1.5 * (0.2 + uStar);
  sky += vec3(0.38, 0.46, 0.78) * pow(m, 260.0) * 0.22 * uStar;

  vec3 cell = floor(dir * 300.0);
  float st = hash(cell);
  float twinkle = 0.55 + 0.45 * sin(uTime * 1.7 + st * 40.0);
  sky += vec3(0.8, 0.79, 1.0) * smoothstep(0.9975, 0.9994, st) * smoothstep(0.015, 0.32, h) * twinkle * uStar * 1.15;
  gl_FragColor = vec4(sky, 1.0);
}`;

const SEA_VS = `
attribute vec3 aPos;
uniform mat4 uViewProj;
varying vec3 vWorld;
void main() {
  vWorld = aPos;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

const SEA_FS = `
precision highp float;
varying vec3 vWorld;
uniform vec3 uCam;
uniform float uTime;
uniform float uNight;
void main() {
  vec2 p = vWorld.xz;
  float w1 = sin(p.x * 0.21 + sin(p.y * 0.07 + uTime * 0.18) * 2.2 + uTime * 0.5);
  float w2 = sin(p.y * 0.16 - uTime * 0.30 + sin(p.x * 0.11) * 1.8);
  float w3 = sin((p.x + p.y) * 0.09 + uTime * 0.12);
  float glow = smoothstep(0.05, 1.0, 0.45 + 0.22 * w1 + 0.22 * w2 + 0.15 * w3);
  vec3 dark = vec3(0.035, 0.012, 0.055);
  vec3 hot = mix(vec3(0.62, 0.11, 0.05), vec3(1.0, 0.52, 0.15), glow);
  vec3 col = mix(dark, hot, glow * glow * 0.95);
  col *= mix(1.0, 0.55, uNight);
  float d = distance(vWorld, uCam);
  col = mix(col, vec3(0.10, 0.05, 0.11) * mix(1.0, 0.5, uNight), smoothstep(55.0, 210.0, d));
  gl_FragColor = vec4(col, 1.0);
}`;

const WORLD_VS = `
attribute vec3 aPos;
attribute vec2 aUv;
attribute float aShade;
attribute float aGlow;
uniform mat4 uViewProj;
varying vec2 vUv;
varying float vShade;
varying float vGlow;
varying vec3 vWorld;
void main() {
  vUv = aUv;
  vShade = aShade;
  vGlow = aGlow;
  vWorld = aPos;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

const WORLD_FS = `
precision highp float;
varying vec2 vUv;
varying float vShade;
varying float vGlow;
varying vec3 vWorld;
uniform sampler2D uTex;
uniform vec3 uCam;
uniform vec3 uFog;
uniform vec3 uHearth;
uniform float uWarm;
uniform float uFogNear;
uniform float uFogFar;
uniform float uNight;
void main() {
  vec4 tex = texture2D(uTex, vUv);
  if (tex.a < 0.35) discard;
  float light = mix(vShade, 1.0, vGlow * 0.65);
  light *= mix(1.0, 0.36, uNight);
  vec3 col = tex.rgb * light;
  // Glowing blocks hold their light after dusk: Wardstone, Skyquartz and the Hearth shine out.
  col += tex.rgb * vGlow * (0.22 + uNight * 1.25);
  // The Hearth throws a warm light across the decks and the rock around it.
  float hearth = 1.0 / (1.0 + 0.018 * dot(vWorld - uHearth, vWorld - uHearth));
  col += tex.rgb * vec3(1.0, 0.58, 0.24) * hearth * uWarm * (0.7 + uNight * 0.8);
  float d = distance(vWorld, uCam);
  col = mix(col, uFog, smoothstep(uFogNear, uFogFar, d));
  gl_FragColor = vec4(col, 1.0);
}`;

// The Cinder Tide's wall: a ring of fire standing at the eaten line, its tongues driven by the clock.
const TIDE_VS = `
attribute vec3 aPos;
uniform mat4 uViewProj;
uniform float uTime;
uniform float uLavaY;
uniform float uTopY;
varying float vA;
varying float vV;
void main() {
  vec3 p = aPos;
  // Height is read from the vertex's own y, angle from where it stands on the ring.
  vV = clamp((p.y - uLavaY) / max(0.001, uTopY - uLavaY), 0.0, 1.0);
  vA = atan(p.z, p.x);
  p.y += (sin(vA * 7.0 + uTime * 1.8) * 0.7 + sin(vA * 17.0 - uTime * 2.6) * 0.35) * vV;
  gl_Position = uViewProj * vec4(p, 1.0);
}`;

const TIDE_FS = `
precision highp float;
varying float vA;
varying float vV;
uniform float uTime;
uniform float uNight;
uniform float uFade;
void main() {
  float f1 = sin(vA * 9.0 + uTime * 1.7) * 0.5 + 0.5;
  float f2 = sin(vA * 23.0 - uTime * 2.9) * 0.5 + 0.5;
  float flame = f1 * 0.6 + f2 * 0.4;
  // The wall is a curtain of fire: white-hot at its foot, cooling to deep ember red at the tips.
  float top = 1.0 - smoothstep(0.62, 1.0, vV);
  float base = 1.0 - smoothstep(0.0, 0.16, vV);
  vec3 col = mix(vec3(1.0, 0.74, 0.3), vec3(0.92, 0.12, 0.02), smoothstep(0.1, 1.0, vV));
  col = mix(col, vec3(1.0, 0.95, 0.72), flame * 0.7 * top);
  float a = (0.5 + 0.5 * flame) * top + base * 0.85;
  a *= (0.8 + 0.2 * sin(uTime * 3.1 + vA * 5.0)) * uFade;
  a *= 0.9 + uNight * 0.45;
  gl_FragColor = vec4(col * a * 1.45, a);
}`;

// The crack overlay drawn on the block under the pick, one tile per stage.
const CRACK_VS = `
attribute vec3 aPos;
attribute vec2 aUv;
uniform mat4 uViewProj;
varying vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

const CRACK_FS = `
precision highp float;
varying vec2 vUv;
uniform sampler2D uTex;
void main() {
  vec4 t = texture2D(uTex, vUv);
  if (t.a < 0.08) discard;
  gl_FragColor = vec4(t.rgb, t.a * 0.92);
}`;

const LINE_VS = `
attribute vec3 aPos;
uniform mat4 uViewProj;
void main() { gl_Position = uViewProj * vec4(aPos, 1.0); }`;

const LINE_FS = `
precision highp float;
uniform vec3 uColor;
void main() { gl_FragColor = vec4(uColor, 1.0); }`;

// The Tide telegraph: the blocks the next bite will take glow ember-red, pulsing before the bite.
const THREAT_VS = `
attribute vec3 aPos;
uniform mat4 uViewProj;
void main() { gl_Position = uViewProj * vec4(aPos, 1.0); }`;

const THREAT_FS = `
precision highp float;
uniform vec4 uColor;
void main() { gl_FragColor = uColor; }`;

const PART_VS = `
attribute vec3 aPos;
attribute vec3 aColor;
attribute float aSize;
uniform mat4 uViewProj;
uniform vec3 uCam;
varying vec3 vColor;
void main() {
  vColor = aColor;
  gl_Position = uViewProj * vec4(aPos, 1.0);
  gl_PointSize = clamp(aSize * (9.0 / max(2.0, distance(aPos, uCam))), 1.0, 9.0);
}`;

const PART_FS = `
precision highp float;
varying vec3 vColor;
void main() {
  vec2 c = gl_PointCoord - 0.5;
  float r = length(c);
  if (r > 0.5) discard;
  gl_FragColor = vec4(vColor, smoothstep(0.5, 0.08, r) * 0.9);
}`;

// The Reachwalker's figure: flat per-vertex colour, dimmed after dark and faded into the same fog.
const FIGURE_VS = `
attribute vec3 aPos;
attribute vec3 aColor;
uniform mat4 uViewProj;
varying vec3 vColor;
varying vec3 vWorld;
void main() {
  vColor = aColor;
  vWorld = aPos;
  gl_Position = uViewProj * vec4(aPos, 1.0);
}`;

const FIGURE_FS = `
precision highp float;
varying vec3 vColor;
varying vec3 vWorld;
uniform vec3 uCam;
uniform vec3 uFog;
uniform float uFogNear;
uniform float uFogFar;
uniform float uNight;
void main() {
  vec3 col = vColor * mix(1.0, 0.55, uNight);
  float d = distance(vWorld, uCam);
  col = mix(col, uFog, smoothstep(uFogNear, uFogFar, d));
  gl_FragColor = vec4(col, 1.0);
}`;

// --- geometry --------------------------------------------------------------------------------
// Each face: its normal, the two tangents used for ambient occlusion, its brightness and four
// corners in counter-clockwise order from outside, each with tangent signs and tile UVs.
const FACES = [
  {
    n: [1, 0, 0], shade: 0.83, u: [0, 0, 1], v: [0, 1, 0],
    verts: [
      { o: [1, 0, 1], su: 1, sv: -1, uv: [0, 0] },
      { o: [1, 0, 0], su: -1, sv: -1, uv: [1, 0] },
      { o: [1, 1, 0], su: -1, sv: 1, uv: [1, 1] },
      { o: [1, 1, 1], su: 1, sv: 1, uv: [0, 1] },
    ],
  },
  {
    n: [-1, 0, 0], shade: 0.72, u: [0, 0, 1], v: [0, 1, 0],
    verts: [
      { o: [0, 0, 0], su: -1, sv: -1, uv: [0, 0] },
      { o: [0, 0, 1], su: 1, sv: -1, uv: [1, 0] },
      { o: [0, 1, 1], su: 1, sv: 1, uv: [1, 1] },
      { o: [0, 1, 0], su: -1, sv: 1, uv: [0, 1] },
    ],
  },
  {
    n: [0, 1, 0], shade: 1.0, u: [1, 0, 0], v: [0, 0, 1],
    verts: [
      { o: [0, 1, 1], su: -1, sv: 1, uv: [0, 0] },
      { o: [1, 1, 1], su: 1, sv: 1, uv: [1, 0] },
      { o: [1, 1, 0], su: 1, sv: -1, uv: [1, 1] },
      { o: [0, 1, 0], su: -1, sv: -1, uv: [0, 1] },
    ],
  },
  {
    n: [0, -1, 0], shade: 0.58, u: [1, 0, 0], v: [0, 0, 1],
    verts: [
      { o: [0, 0, 0], su: -1, sv: -1, uv: [0, 0] },
      { o: [1, 0, 0], su: 1, sv: -1, uv: [1, 0] },
      { o: [1, 0, 1], su: 1, sv: 1, uv: [1, 1] },
      { o: [0, 0, 1], su: -1, sv: 1, uv: [0, 1] },
    ],
  },
  {
    n: [0, 0, 1], shade: 0.9, u: [1, 0, 0], v: [0, 1, 0],
    verts: [
      { o: [0, 0, 1], su: -1, sv: -1, uv: [0, 0] },
      { o: [1, 0, 1], su: 1, sv: -1, uv: [1, 0] },
      { o: [1, 1, 1], su: 1, sv: 1, uv: [1, 1] },
      { o: [0, 1, 1], su: -1, sv: 1, uv: [0, 1] },
    ],
  },
  {
    n: [0, 0, -1], shade: 0.79, u: [1, 0, 0], v: [0, 1, 0],
    verts: [
      { o: [1, 0, 0], su: 1, sv: -1, uv: [0, 0] },
      { o: [0, 0, 0], su: -1, sv: -1, uv: [1, 0] },
      { o: [0, 1, 0], su: -1, sv: 1, uv: [1, 1] },
      { o: [1, 1, 0], su: 1, sv: 1, uv: [0, 1] },
    ],
  },
];

const AO_LEVELS = [0.52, 0.7, 0.86, 1];

/**
 * A stable per-cell number in [0, 1): the same block keeps the same texture variant every frame and
 * on every visit to a seed, which is what makes a wall look weathered rather than noisy.
 */
function cellHash(x, y, z, axis) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2246822519);
  h ^= Math.imul(axis | 0, 3266489917);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Which atlas tile a face uses, honouring the block's variants where it has them. */
function faceTile(def, face, x, y, z) {
  const axis = face.n[1] !== 0 ? (face.n[1] > 0 ? 4 : 5) : face.n[0] !== 0 ? 0 : 2;
  const faceName = face.n[1] === 1 ? 'top' : face.n[1] === -1 ? 'bottom' : 'side';
  const list = def.variants?.[faceName];
  if (!list || list.length === 1) return def.tiles[faceName];
  return list[Math.min(list.length - 1, Math.floor(cellHash(x, y, z, axis) * list.length))];
}

function compile(gl, type, source) {
  const shader = gl.createShader(type);
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) || 'shader failed');
  }
  return shader;
}

function makeProgram(gl, vsSource, fsSource) {
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vsSource));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fsSource));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) || 'program failed');
  }
  return program;
}

export function createRenderer(canvas, atlas) {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!gl) throw new Error('WebGL is not available in this browser.');
  const hasUintIndices = Boolean(gl.getExtension('OES_element_index_uint'));

  const worldProgram = makeProgram(gl, WORLD_VS, WORLD_FS);
  const skyProgram = makeProgram(gl, SKY_VS, SKY_FS);
  const seaProgram = makeProgram(gl, SEA_VS, SEA_FS);
  const lineProgram = makeProgram(gl, LINE_VS, LINE_FS);
  const partProgram = makeProgram(gl, PART_VS, PART_FS);
  const tideProgram = makeProgram(gl, TIDE_VS, TIDE_FS);
  const crackProgram = makeProgram(gl, CRACK_VS, CRACK_FS);
  const figureProgram = makeProgram(gl, FIGURE_VS, FIGURE_FS);
  const threatProgram = makeProgram(gl, THREAT_VS, THREAT_FS);

  const attr = (program, name) => gl.getAttribLocation(program, name);
  const uni = (program, name) => gl.getUniformLocation(program, name);

  const loc = {
    world: {
      pos: attr(worldProgram, 'aPos'), uv: attr(worldProgram, 'aUv'),
      shade: attr(worldProgram, 'aShade'), glow: attr(worldProgram, 'aGlow'),
      viewProj: uni(worldProgram, 'uViewProj'), tex: uni(worldProgram, 'uTex'),
      cam: uni(worldProgram, 'uCam'), fog: uni(worldProgram, 'uFog'),
      hearth: uni(worldProgram, 'uHearth'), warm: uni(worldProgram, 'uWarm'),
      fogNear: uni(worldProgram, 'uFogNear'), fogFar: uni(worldProgram, 'uFogFar'),
      night: uni(worldProgram, 'uNight'),
    },
    sky: {
      pos: attr(skyProgram, 'aPos'), fwd: uni(skyProgram, 'uFwd'), right: uni(skyProgram, 'uRight'),
      up: uni(skyProgram, 'uUp'), tan: uni(skyProgram, 'uTan'), aspect: uni(skyProgram, 'uAspect'),
      time: uni(skyProgram, 'uTime'), sunDir: uni(skyProgram, 'uSunDir'),
      moonDir: uni(skyProgram, 'uMoonDir'), zenith: uni(skyProgram, 'uZenith'),
      mid: uni(skyProgram, 'uMid'), horizon: uni(skyProgram, 'uHorizon'),
      night: uni(skyProgram, 'uNight'), star: uni(skyProgram, 'uStar'),
    },
    sea: {
      pos: attr(seaProgram, 'aPos'), viewProj: uni(seaProgram, 'uViewProj'),
      cam: uni(seaProgram, 'uCam'), time: uni(seaProgram, 'uTime'), night: uni(seaProgram, 'uNight'),
    },
    tide: {
      pos: attr(tideProgram, 'aPos'),
      viewProj: uni(tideProgram, 'uViewProj'), time: uni(tideProgram, 'uTime'),
      night: uni(tideProgram, 'uNight'), fade: uni(tideProgram, 'uFade'),
      lavaY: uni(tideProgram, 'uLavaY'), topY: uni(tideProgram, 'uTopY'),
    },
    crack: {
      pos: attr(crackProgram, 'aPos'), uv: attr(crackProgram, 'aUv'),
      viewProj: uni(crackProgram, 'uViewProj'), tex: uni(crackProgram, 'uTex'),
    },
    line: { pos: attr(lineProgram, 'aPos'), viewProj: uni(lineProgram, 'uViewProj'), color: uni(lineProgram, 'uColor') },
    threat: {
      pos: attr(threatProgram, 'aPos'), viewProj: uni(threatProgram, 'uViewProj'),
      color: uni(threatProgram, 'uColor'),
    },
    part: {
      pos: attr(partProgram, 'aPos'), color: attr(partProgram, 'aColor'),
      size: attr(partProgram, 'aSize'), viewProj: uni(partProgram, 'uViewProj'), cam: uni(partProgram, 'uCam'),
    },
    figure: {
      pos: attr(figureProgram, 'aPos'), color: attr(figureProgram, 'aColor'),
      viewProj: uni(figureProgram, 'uViewProj'), cam: uni(figureProgram, 'uCam'),
      fog: uni(figureProgram, 'uFog'), fogNear: uni(figureProgram, 'uFogNear'),
      fogFar: uni(figureProgram, 'uFogFar'), night: uni(figureProgram, 'uNight'),
    },
  };

  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, atlas.canvas);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  // --- mesh ----------------------------------------------------------------------------------
  const mesh = {
    pos: gl.createBuffer(), uv: gl.createBuffer(), shade: gl.createBuffer(),
    glow: gl.createBuffer(), index: gl.createBuffer(), count: 0, version: -1,
  };

  function tileRect(tile) {
    const cols = atlas.cols;
    const rows = atlas.rows;
    const col = tile % cols;
    const row = Math.floor(tile / cols);
    const e = 0.0015;
    return {
      u0: col / cols + e,
      u1: (col + 1) / cols - e,
      v0: 1 - (row + 1) / rows + e,
      v1: 1 - row / rows - e,
    };
  }

  const tileRects = [];
  for (let i = 0; i < atlas.cols * atlas.rows; i += 1) tileRects.push(tileRect(i));

  function buildMesh(world) {
    const positions = [];
    const uvs = [];
    const shades = [];
    const glows = [];
    const indices = [];
    const isSolid = (x, y, z) => world.isSolid(x, y, z);

    for (const [key, id] of world.blocks) {
      const x = (key >> 16) - OFFSET;
      const z = ((key >> 8) & 255) - OFFSET;
      const y = key & 255;
      const def = BLOCKS[id];
      if (!def || !def.tiles) continue;
      for (const face of FACES) {
        const nx = x + face.n[0];
        const ny = y + face.n[1];
        const nz = z + face.n[2];
        if (world.get(nx, ny, nz) !== AIR) continue;
        const tileIndex = faceTile(def, face, x, y, z);
        const rect = tileRects[tileIndex];
        const base = positions.length / 3;
        for (const corner of face.verts) {
          const cx = x + corner.o[0];
          const cy = y + corner.o[1];
          const cz = z + corner.o[2];
          positions.push(cx, cy, cz);
          uvs.push(rect.u0 + corner.uv[0] * (rect.u1 - rect.u0), rect.v0 + corner.uv[1] * (rect.v1 - rect.v0));

          const ax = nx + face.u[0] * corner.su;
          const ay = ny + face.u[1] * corner.su;
          const az = nz + face.u[2] * corner.su;
          const bx = nx + face.v[0] * corner.sv;
          const by = ny + face.v[1] * corner.sv;
          const bz = nz + face.v[2] * corner.sv;
          const side1 = isSolid(ax, ay, az) ? 1 : 0;
          const side2 = isSolid(bx, by, bz) ? 1 : 0;
          const cornerSolid = isSolid(ax + face.v[0] * corner.sv, ay + face.v[1] * corner.sv, az + face.v[2] * corner.sv) ? 1 : 0;
          const ao = side1 && side2 ? 0 : 3 - (side1 + side2 + cornerSolid);
          shades.push(face.shade * AO_LEVELS[ao]);
          glows.push(def.glow ?? 0);
        }
        indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }

    mesh.count = indices.length;
    mesh.version = world.state.version;
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.pos);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(positions), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.uv);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uvs), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.shade);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(shades), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.glow);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(glows), gl.STATIC_DRAW);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.index);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, hasUintIndices ? new Uint32Array(indices) : new Uint16Array(indices), gl.STATIC_DRAW);
  }

  // Fullscreen triangle and the Ember Deep.
  const skyBuffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

  const seaBuffer = gl.createBuffer();
  const seaSize = 460;
  const seaY = 2.0;
  const seaVerts = new Float32Array([
    -seaSize, seaY, -seaSize, seaSize, seaY, -seaSize, seaSize, seaY, seaSize,
    -seaSize, seaY, -seaSize, seaSize, seaY, seaSize, -seaSize, seaY, seaSize,
  ]);
  gl.bindBuffer(gl.ARRAY_BUFFER, seaBuffer);
  gl.bufferData(gl.ARRAY_BUFFER, seaVerts, gl.STATIC_DRAW);

  const lineBuffer = gl.createBuffer();
  const partPosBuffer = gl.createBuffer();
  const partColorBuffer = gl.createBuffer();
  const partSizeBuffer = gl.createBuffer();
  const tidePosBuffer = gl.createBuffer();
  const crackPosBuffer = gl.createBuffer();
  const crackUvBuffer = gl.createBuffer();
  const threatBuffer = gl.createBuffer();
  const figurePosBuffer = gl.createBuffer();
  const figureColorBuffer = gl.createBuffer();
  const wraithPosBuffer = gl.createBuffer();
  const wraithColorBuffer = gl.createBuffer();
  const auraBuffer = gl.createBuffer();

  // --- the Cinder Tide's ember wall ----------------------------------------------------------
  let tideCurrent = HOME.radius;
  let tideBuilt = -1;

  /** Build the ring of fire at `radius`: a standing wall plus the molten band at its foot. */
  function buildTideRing(radius) {
    const segments = 168;
    const y0 = TIDE.lavaY;
    const y1 = TIDE.wallTop;
    const pos = [];
    const vert = (x, y, z) => pos.push(x, y, z);
    for (let i = 0; i < segments; i += 1) {
      const a0 = (i / segments) * Math.PI * 2;
      const a1 = ((i + 1) / segments) * Math.PI * 2;
      const c0 = Math.cos(a0);
      const s0 = Math.sin(a0);
      const c1 = Math.cos(a1);
      const s1 = Math.sin(a1);
      // The curtain: two triangles from the lava line up to the tongues.
      vert(c0 * radius, y0, s0 * radius);
      vert(c1 * radius, y0, s1 * radius);
      vert(c1 * radius, y1, s1 * radius);
      vert(c0 * radius, y0, s0 * radius);
      vert(c1 * radius, y1, s1 * radius);
      vert(c0 * radius, y1, s0 * radius);
      // The molten band it stands in, wide enough to read from above.
      const inner = radius - 1.9;
      const outer = radius + 0.5;
      const bandY = y0 - 0.5;
      vert(c0 * inner, bandY, s0 * inner);
      vert(c1 * inner, bandY, s1 * inner);
      vert(c1 * outer, bandY, s1 * outer);
      vert(c0 * inner, bandY, s0 * inner);
      vert(c1 * outer, bandY, s1 * outer);
      vert(c0 * outer, bandY, s0 * outer);
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, tidePosBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pos), gl.DYNAMIC_DRAW);
    tideBuilt = radius;
    return segments * 6;
  }

  function drawTide(time, night, dt) {
    if (tideBuilt < 0) tideCurrent = tideRadiusFromTarget;
    tideCurrent += (tideRadiusFromTarget - tideCurrent) * Math.min(1, Math.max(0, dt) * 2.2);
    if (tideBuilt < 0 || Math.abs(tideCurrent - tideBuilt) > 0.05) buildTideRing(tideCurrent);
    const count = tideBuilt < 0 ? 0 : 168 * 12;
    if (!count) return;
    gl.useProgram(tideProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER, tidePosBuffer);
    gl.enableVertexAttribArray(loc.tide.pos);
    gl.vertexAttribPointer(loc.tide.pos, 3, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(loc.tide.viewProj, false, viewProj);
    gl.uniform1f(loc.tide.time, time);
    gl.uniform1f(loc.tide.night, night);
    gl.uniform1f(loc.tide.fade, 1);
    gl.uniform1f(loc.tide.lavaY, TIDE.lavaY);
    gl.uniform1f(loc.tide.topY, TIDE.wallTop);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES, 0, count);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  /** Where the game says the tide line is; the renderer eases its wall toward it. */
  let tideRadiusFromTarget = HOME.radius;
  function setTideTarget(radius) {
    if (Number.isFinite(radius)) tideRadiusFromTarget = radius;
  }

  const proj = new Float32Array(16);
  const view = new Float32Array(16);
  const viewProj = new Float32Array(16);

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    const width = Math.max(1, Math.floor(canvas.clientWidth * dpr));
    const height = Math.max(1, Math.floor(canvas.clientHeight * dpr));
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
  }

  function cameraBasis(cam) {
    const cp = Math.cos(cam.pitch);
    const fwd = [Math.sin(cam.yaw) * cp, Math.sin(cam.pitch), -Math.cos(cam.yaw) * cp];
    const right = [Math.cos(cam.yaw), 0, Math.sin(cam.yaw)];
    const up = [
      right[1] * fwd[2] - right[2] * fwd[1],
      right[2] * fwd[0] - right[0] * fwd[2],
      right[0] * fwd[1] - right[1] * fwd[0],
    ];
    return { fwd, right, up };
  }

  function drawSky(cam, time, sky) {
    const { fwd, right, up } = cameraBasis(cam);
    const tan = Math.tan((VIEW.fov * Math.PI) / 360);
    gl.useProgram(skyProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER, skyBuffer);
    gl.enableVertexAttribArray(loc.sky.pos);
    gl.vertexAttribPointer(loc.sky.pos, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3fv(loc.sky.fwd, fwd);
    gl.uniform3fv(loc.sky.right, right);
    gl.uniform3fv(loc.sky.up, up);
    gl.uniform1f(loc.sky.tan, tan);
    gl.uniform1f(loc.sky.aspect, canvas.width / Math.max(1, canvas.height));
    gl.uniform1f(loc.sky.time, time);
    gl.uniform3fv(loc.sky.sunDir, sky.sunDir);
    gl.uniform3fv(loc.sky.moonDir, sky.moonDir);
    gl.uniform3fv(loc.sky.zenith, sky.zenith);
    gl.uniform3fv(loc.sky.mid, sky.mid);
    gl.uniform3fv(loc.sky.horizon, sky.horizon);
    gl.uniform1f(loc.sky.night, sky.night);
    gl.uniform1f(loc.sky.star, sky.star);
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);
  }

  function drawSea(cam, time, night) {
    gl.useProgram(seaProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER, seaBuffer);
    gl.enableVertexAttribArray(loc.sea.pos);
    gl.vertexAttribPointer(loc.sea.pos, 3, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(loc.sea.viewProj, false, viewProj);
    gl.uniform3fv(loc.sea.cam, [cam.x, cam.y, cam.z]);
    gl.uniform1f(loc.sea.time, time);
    gl.uniform1f(loc.sea.night, night);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  function drawWorld(game, cam, sky) {
    if (mesh.version !== game.world.state.version) buildMesh(game.world);
    if (!mesh.count) return;
    gl.useProgram(worldProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.pos);
    gl.enableVertexAttribArray(loc.world.pos);
    gl.vertexAttribPointer(loc.world.pos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.uv);
    gl.enableVertexAttribArray(loc.world.uv);
    gl.vertexAttribPointer(loc.world.uv, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.shade);
    gl.enableVertexAttribArray(loc.world.shade);
    gl.vertexAttribPointer(loc.world.shade, 1, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.glow);
    gl.enableVertexAttribArray(loc.world.glow);
    gl.vertexAttribPointer(loc.world.glow, 1, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.index);
    gl.uniformMatrix4fv(loc.world.viewProj, false, viewProj);
    gl.uniform3fv(loc.world.cam, [cam.x, cam.y, cam.z]);
    gl.uniform3fv(loc.world.fog, sky.fog);
    const hearth = game.world.state.hearth;
    gl.uniform3fv(loc.world.hearth, [hearth.x + 0.5, hearth.y + 0.5, hearth.z + 0.5]);
    gl.uniform1f(loc.world.warm, 0.5);
    gl.uniform1f(loc.world.fogNear, sky.near ?? FOG.near);
    gl.uniform1f(loc.world.fogFar, sky.far ?? FOG.far);
    gl.uniform1f(loc.world.night, sky.night);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(loc.world.tex, 0);
    gl.enable(gl.CULL_FACE);
    gl.cullFace(gl.BACK);
    gl.drawElements(gl.TRIANGLES, mesh.count, hasUintIndices ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0);
    gl.disable(gl.CULL_FACE);
  }

  function drawOutline(target) {
    if (!target) return;
    const x = target.x;
    const y = target.y;
    const z = target.z;
    const e = 0.006;
    const p = [];
    const xs = [x - e, x + 1 + e];
    const ys = [y - e, y + 1 + e];
    const zs = [z - e, z + 1 + e];
    const edge = (a, b) => p.push(a[0], a[1], a[2], b[0], b[1], b[2]);
    for (const yy of ys) for (const zz of zs) edge([xs[0], yy, zz], [xs[1], yy, zz]);
    for (const xx of xs) for (const zz of zs) edge([xx, ys[0], zz], [xx, ys[1], zz]);
    for (const xx of xs) for (const yy of ys) edge([xx, yy, zs[0]], [xx, yy, zs[1]]);

    gl.useProgram(lineProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(p), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(loc.line.pos);
    gl.vertexAttribPointer(loc.line.pos, 3, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(loc.line.viewProj, false, viewProj);
    const color = target.id === 5 ? [1.0, 0.42, 0.7] : [1.0, 0.86, 0.58];
    gl.uniform3fv(loc.line.color, color);
    gl.lineWidth(2);
    gl.drawArrays(gl.LINES, 0, p.length / 3);
  }

  /** Where a placed block would go: a pale wireframe the size of the block, inset so it reads. */
  function drawGhost(target) {
    if (!target || !target.prev) return;
    const { x, y, z } = target.prev;
    const e = 0.12;
    const p = [];
    const xs = [x + e, x + 1 - e];
    const ys = [y + e, y + 1 - e];
    const zs = [z + e, z + 1 - e];
    const edge = (a, b) => p.push(a[0], a[1], a[2], b[0], b[1], b[2]);
    for (const yy of ys) for (const zz of zs) edge([xs[0], yy, zz], [xs[1], yy, zz]);
    for (const xx of xs) for (const zz of zs) edge([xx, ys[0], zz], [xx, ys[1], zz]);
    for (const xx of xs) for (const yy of ys) edge([xx, yy, zs[0]], [xx, yy, zs[1]]);
    gl.useProgram(lineProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER, lineBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(p), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(loc.line.pos);
    gl.vertexAttribPointer(loc.line.pos, 3, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(loc.line.viewProj, false, viewProj);
    gl.uniform3fv(loc.line.color, [0.62, 0.92, 1.0]);
    gl.drawArrays(gl.LINES, 0, p.length / 3);
  }

  /** Draw the block under the pick with its current crack stage painted over it. */
  function drawCracks(target, progress) {
    if (!target || progress <= 0.02) return;
    const stage = Math.max(0, Math.min(3, Math.floor(progress * 4)));
    const rect = tileRects[TILE.crack0 + stage];
    if (!rect) return;
    const size = 1.006;
    const cx = target.x + 0.5;
    const cy = target.y + 0.5;
    const cz = target.z + 0.5;
    const h = size / 2;
    const pos = [];
    const uv = [];
    const face = (a, b, c, d) => {
      pos.push(...a, ...b, ...c, ...a, ...c, ...d);
      uv.push(rect.u0, rect.v0, rect.u1, rect.v0, rect.u1, rect.v1, rect.u0, rect.v0, rect.u1, rect.v1, rect.u0, rect.v1);
    };
    const xs = [cx - h, cx + h];
    const ys = [cy - h, cy + h];
    const zs = [cz - h, cz + h];
    face([xs[1], ys[0], zs[1]], [xs[1], ys[0], zs[0]], [xs[1], ys[1], zs[0]], [xs[1], ys[1], zs[1]]);
    face([xs[0], ys[0], zs[0]], [xs[0], ys[0], zs[1]], [xs[0], ys[1], zs[1]], [xs[0], ys[1], zs[0]]);
    face([xs[0], ys[1], zs[1]], [xs[1], ys[1], zs[1]], [xs[1], ys[1], zs[0]], [xs[0], ys[1], zs[0]]);
    face([xs[0], ys[0], zs[0]], [xs[1], ys[0], zs[0]], [xs[1], ys[0], zs[1]], [xs[0], ys[0], zs[1]]);
    face([xs[0], ys[0], zs[1]], [xs[1], ys[0], zs[1]], [xs[1], ys[1], zs[1]], [xs[0], ys[1], zs[1]]);
    face([xs[1], ys[0], zs[0]], [xs[0], ys[0], zs[0]], [xs[0], ys[1], zs[0]], [xs[1], ys[1], zs[0]]);

    gl.useProgram(crackProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER, crackPosBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pos), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(loc.crack.pos);
    gl.vertexAttribPointer(loc.crack.pos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, crackUvBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(uv), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(loc.crack.uv);
    gl.vertexAttribPointer(loc.crack.uv, 2, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(loc.crack.viewProj, false, viewProj);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.uniform1i(loc.crack.tex, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES, 0, 36);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  /**
   * Paint the Tide's intent on the blocks it has chosen: a translucent ember shell that swells and
   * brightens as the bite approaches, so each threatened block is readable from across the isle.
   */
  function drawThreats(cells, time) {
    if (!cells || !cells.length) return;
    const pulse = 0.5 + 0.5 * Math.sin(time * 8.5);
    const grow = 0.022 + pulse * 0.028;
    const p = [];
    const beams = [];
    for (const cell of cells) {
      const xs = [cell.x - grow, cell.x + 1 + grow];
      const ys = [cell.y - grow, cell.y + 1 + grow];
      const zs = [cell.z - grow, cell.z + 1 + grow];
      const quad = (a, b, c, d) => p.push(...a, ...b, ...c, ...a, ...c, ...d);
      quad([xs[1], ys[0], zs[1]], [xs[1], ys[0], zs[0]], [xs[1], ys[1], zs[0]], [xs[1], ys[1], zs[1]]);
      quad([xs[0], ys[0], zs[0]], [xs[0], ys[0], zs[1]], [xs[0], ys[1], zs[1]], [xs[0], ys[1], zs[0]]);
      quad([xs[0], ys[1], zs[1]], [xs[1], ys[1], zs[1]], [xs[1], ys[1], zs[0]], [xs[0], ys[1], zs[0]]);
      quad([xs[0], ys[0], zs[0]], [xs[1], ys[0], zs[0]], [xs[1], ys[0], zs[1]], [xs[0], ys[0], zs[1]]);
      quad([xs[0], ys[0], zs[1]], [xs[1], ys[0], zs[1]], [xs[1], ys[1], zs[1]], [xs[0], ys[1], zs[1]]);
      quad([xs[1], ys[0], zs[0]], [xs[0], ys[0], zs[0]], [xs[0], ys[1], zs[0]], [xs[1], ys[1], zs[0]]);
      // A tall crossed ember beam over the target: readable above the rim from any camera.
      const cx = cell.x + 0.5;
      const cz = cell.z + 0.5;
      const top = ys[1] + 4.2 + pulse * 0.9;
      const w = 0.24;
      const beam = (a, b, c, d) => beams.push(...a, ...b, ...c, ...a, ...c, ...d);
      beam([cx - w, ys[1], cz], [cx + w, ys[1], cz], [cx + w, top, cz], [cx - w, top, cz]);
      beam([cx, ys[1], cz - w], [cx, ys[1], cz + w], [cx, top, cz + w], [cx, top, cz - w]);
    }
    gl.useProgram(threatProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER, threatBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(p), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(loc.threat.pos);
    gl.vertexAttribPointer(loc.threat.pos, 3, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(loc.threat.viewProj, false, viewProj);
    // The block itself is tinted red (alpha blend), then its ember beam is added on top.
    gl.uniform4fv(loc.threat.color, [1.0, 0.08, 0.05, 0.5 + pulse * 0.3]);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.drawArrays(gl.TRIANGLES, 0, p.length / 3);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(beams), gl.DYNAMIC_DRAW);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.uniform4fv(loc.threat.color, [1.0, 0.08, 0.2, 0.36 + pulse * 0.4]);
    gl.drawArrays(gl.TRIANGLES, 0, beams.length / 3);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  function drawParticles(particles, cam) {
    if (!particles.length) return;
    const pos = new Float32Array(particles.length * 3);
    const col = new Float32Array(particles.length * 3);
    const size = new Float32Array(particles.length);
    particles.forEach((p, i) => {
      const fade = Math.min(1, p.life * 2.6);
      pos[i * 3] = p.x;
      pos[i * 3 + 1] = p.y;
      pos[i * 3 + 2] = p.z;
      col[i * 3] = p.color[0] * fade;
      col[i * 3 + 1] = p.color[1] * fade;
      col[i * 3 + 2] = p.color[2] * fade;
      size[i] = p.size;
    });
    gl.useProgram(partProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER, partPosBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, pos, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(loc.part.pos);
    gl.vertexAttribPointer(loc.part.pos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, partColorBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, col, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(loc.part.color);
    gl.vertexAttribPointer(loc.part.color, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, partSizeBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, size, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(loc.part.size);
    gl.vertexAttribPointer(loc.part.size, 1, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(loc.part.viewProj, false, viewProj);
    gl.uniform3fv(loc.part.cam, [cam.x, cam.y, cam.z]);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.drawArrays(gl.POINTS, 0, particles.length);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }

  let figureVertices = 0;
  let wraithVertices = 0;

  /** Every Wardstone and Wraithbane ward, cached until the world's blocks change. */
  let wardCache = { version: -1, cells: [] };
  function wardCells(world) {
    if (wardCache.version !== world.state.version) {
      const cells = [];
      for (const [key, id] of world.blocks) {
        if (id !== WARD && id !== WRAITHBANE) continue;
        cells.push({
          x: ((key >> 16) - OFFSET) + 0.5,
          y: (key & 255) + 1.02,
          z: (((key >> 8) & 255) - OFFSET) + 0.5,
          id,
        });
      }
      wardCache = { version: world.state.version, cells };
    }
    return wardCache.cells;
  }

  /**
   * The wraiths themselves: the dark voxel body through the figure shader, then their ember eyes and
   * the rising ember column of a surfacing wraith as additive light, so both read against the dark.
   */
  function drawWraiths(game, cam, sky, time) {
    wraithVertices = 0;
    const list = game.wraiths?.list ?? [];
    if (!list.length) return;
    const { right, up } = cameraBasis(cam);
    // Bodies first, in the same fog and night light as the Reachwalker's figure.
    for (const w of list) {
      if (w.state === 'RETREAT') continue;
      const body = buildWraithBody(w.x, w.y, w.z, w.yaw, w.age + (w.sway ?? 0));
      if (!body.count) continue;
      gl.useProgram(figureProgram);
      gl.bindBuffer(gl.ARRAY_BUFFER, wraithPosBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, body.positions, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(loc.figure.pos);
      gl.vertexAttribPointer(loc.figure.pos, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, wraithColorBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, body.colors, gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(loc.figure.color);
      gl.vertexAttribPointer(loc.figure.color, 3, gl.FLOAT, false, 0, 0);
      gl.uniformMatrix4fv(loc.figure.viewProj, false, viewProj);
      gl.uniform3fv(loc.figure.cam, [cam.x, cam.y, cam.z]);
      gl.uniform3fv(loc.figure.fog, sky.fog);
      gl.uniform1f(loc.figure.fogNear, sky.fogNear ?? FOG.near);
      gl.uniform1f(loc.figure.fogFar, sky.fogFar ?? FOG.far);
      gl.uniform1f(loc.figure.night, sky.night);
      gl.drawArrays(gl.TRIANGLES, 0, body.count);
      wraithVertices += body.count;

      // The eyes are drawn as two small billboards so the glow survives any viewing angle.
      const quad = (p, cx, cy, cz, size) => {
        const rx = right[0] * size;
        const ry = right[1] * size;
        const rz = right[2] * size;
        const ux = up[0] * size;
        const uy = up[1] * size;
        const uz = up[2] * size;
        p.push(
          cx - rx - ux, cy - ry - uy, cz - rz - uz,
          cx + rx - ux, cy + ry - uy, cz + rz - uz,
          cx + rx + ux, cy + ry + uy, cz + rz + uz,
          cx - rx - ux, cy - ry - uy, cz - rz - uz,
          cx + rx + ux, cy + ry + uy, cz + rz + uz,
          cx - rx + ux, cy - ry + uy, cz - rz + uz,
        );
      };
      const eyes = [];
      for (const eye of body.eyes) quad(eyes, eye.x, eye.y, eye.z, w.state === 'STRIKE' ? 0.11 : 0.085);
      gl.useProgram(threatProgram);
      gl.bindBuffer(gl.ARRAY_BUFFER, threatBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(eyes), gl.DYNAMIC_DRAW);
      gl.enableVertexAttribArray(loc.threat.pos);
      gl.vertexAttribPointer(loc.threat.pos, 3, gl.FLOAT, false, 0, 0);
      gl.uniformMatrix4fv(loc.threat.viewProj, false, viewProj);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.depthMask(false);
      const flicker = 0.75 + 0.25 * Math.sin(time * 9 + (w.sway ?? 0));
      gl.uniform4fv(loc.threat.color, [1.0, 0.55 + flicker * 0.15, 0.16, 0.92]);
      gl.drawArrays(gl.TRIANGLES, 0, eyes.length / 3);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }

    // The telegraph: a column of embers standing at the exact block where a wraith will surface.
    const rising = list.find((w) => w.state === 'RISE');
    if (rising) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 7.5);
      const outer = [];
      const inner = [];
      const cx = rising.rise.x;
      const cz = rising.rise.z;
      const y0 = rising.rise.y + 0.2;
      const top = y0 + 9.5 + pulse * 1.2;
      const column = (p, half) => {
        p.push(
          cx - half, y0, cz, cx + half, y0, cz, cx + half, top, cz,
          cx - half, y0, cz, cx + half, top, cz, cx - half, top, cz,
          cx, y0, cz - half, cx, y0, cz + half, cx, top, cz + half,
          cx, y0, cz - half, cx, top, cz + half, cx, top, cz - half,
        );
      };
      column(outer, 0.42 + pulse * 0.1);
      column(inner, 0.16 + pulse * 0.05);
      const band = [];
      const ring = (p, r, w) => {
        for (let i = 0; i < 12; i += 1) {
          const a0 = (i / 12) * Math.PI * 2;
          const a1 = ((i + 1) / 12) * Math.PI * 2;
          p.push(
            cx + Math.cos(a0) * (r - w), rising.rise.y + 0.06, cz + Math.sin(a0) * (r - w),
            cx + Math.cos(a0) * (r + w), rising.rise.y + 0.06, cz + Math.sin(a0) * (r + w),
            cx + Math.cos(a1) * (r + w), rising.rise.y + 0.06, cz + Math.sin(a1) * (r + w),
            cx + Math.cos(a0) * (r - w), rising.rise.y + 0.06, cz + Math.sin(a0) * (r - w),
            cx + Math.cos(a1) * (r + w), rising.rise.y + 0.06, cz + Math.sin(a1) * (r + w),
            cx + Math.cos(a1) * (r - w), rising.rise.y + 0.06, cz + Math.sin(a1) * (r - w),
          );
        }
      };
      ring(band, 1.5, 0.22 + pulse * 0.08);
      gl.useProgram(threatProgram);
      gl.bindBuffer(gl.ARRAY_BUFFER, threatBuffer);
      gl.enableVertexAttribArray(loc.threat.pos);
      gl.vertexAttribPointer(loc.threat.pos, 3, gl.FLOAT, false, 0, 0);
      gl.uniformMatrix4fv(loc.threat.viewProj, false, viewProj);
      gl.enable(gl.BLEND);
      gl.depthMask(false);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(outer), gl.DYNAMIC_DRAW);
      gl.uniform4fv(loc.threat.color, [1.0, 0.3, 0.07, 0.34 + pulse * 0.18]);
      gl.drawArrays(gl.TRIANGLES, 0, outer.length / 3);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(inner), gl.DYNAMIC_DRAW);
      gl.uniform4fv(loc.threat.color, [1.0, 0.72, 0.3, 0.4 + pulse * 0.2]);
      gl.drawArrays(gl.TRIANGLES, 0, inner.length / 3);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(band), gl.DYNAMIC_DRAW);
      gl.uniform4fv(loc.threat.color, [1.0, 0.34, 0.08, 0.36 + pulse * 0.2]);
      gl.drawArrays(gl.TRIANGLES, 0, band.length / 3);
      gl.depthMask(true);
      gl.disable(gl.BLEND);
    }
  }

  /**
   * When a wraith is abroad, draw the reach of the nearest wards as thin circles: the defence is not
   * decoration, and its edge is visible on the ground the wraith will not cross.
   */
  function drawWardAuras(game, cam) {
    if (!(game.run.wraith?.active > 0)) return;
    const body = game.player.body;
    const near = wardCells(game.world)
      .filter((cell) => Math.hypot(cell.x - body.x, cell.z - body.z) < 20)
      .sort((a, b) => Math.hypot(a.x - body.x, a.z - body.z) - Math.hypot(b.x - body.x, b.z - body.z))
      .slice(0, 5);
    if (!near.length) return;
    const points = [];
    for (const cell of near) {
      const radius = cell.id === WRAITHBANE ? WRAITH.wraithbaneRadius : WRAITH.wardRadius;
      const segs = 40;
      for (let i = 0; i < segs; i += 1) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        points.push(
          cell.x + Math.cos(a0) * radius, cell.y, cell.z + Math.sin(a0) * radius,
          cell.x + Math.cos(a1) * radius, cell.y, cell.z + Math.sin(a1) * radius,
        );
      }
    }
    gl.useProgram(lineProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER, auraBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(loc.line.pos);
    gl.vertexAttribPointer(loc.line.pos, 3, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(loc.line.viewProj, false, viewProj);
    gl.uniform3fv(loc.line.color, [0.5, 0.88, 1.0]);
    gl.drawArrays(gl.LINES, 0, points.length / 3);
  }

  /** The blocky Reachwalker, drawn whenever the camera is not standing in their eyes. */
  function drawFigure(game, cam, sky) {
    figureVertices = 0;
    if ((game.run.camMode ?? CAM_FIRST) === CAM_FIRST) return;
    const body = game.player.body;
    const figure = buildFigure(body.x, body.y, body.z, game.player.look.yaw);
    if (!figure.count) return;
    gl.useProgram(figureProgram);
    gl.bindBuffer(gl.ARRAY_BUFFER, figurePosBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, figure.positions, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(loc.figure.pos);
    gl.vertexAttribPointer(loc.figure.pos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, figureColorBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, figure.colors, gl.DYNAMIC_DRAW);
    gl.enableVertexAttribArray(loc.figure.color);
    gl.vertexAttribPointer(loc.figure.color, 3, gl.FLOAT, false, 0, 0);
    gl.uniformMatrix4fv(loc.figure.viewProj, false, viewProj);
    gl.uniform3fv(loc.figure.cam, [cam.x, cam.y, cam.z]);
    gl.uniform3fv(loc.figure.fog, sky.fog);
    gl.uniform1f(loc.figure.fogNear, sky.fogNear ?? FOG.near);
    gl.uniform1f(loc.figure.fogFar, sky.fogFar ?? FOG.far);
    gl.uniform1f(loc.figure.night, sky.night);
    gl.drawArrays(gl.TRIANGLES, 0, figure.count);
    figureVertices = figure.count;
  }

  /** Paint one frame of the game: the hour sets the sky, the light and the fog, then the isle. */
  function draw(game, time = 0, dt = 1 / 60) {
    resize();
    const w = canvas.width;
    const h = canvas.height;
    const sky = game.run.sky ?? skyState(time);
    gl.viewport(0, 0, w, h);
    gl.clearColor(sky.fog[0], sky.fog[1], sky.fog[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);

    const cam = game.getCamera();
    const eye = [cam.x, cam.y, cam.z];
    const { fwd, up } = cameraBasis(cam);
    const center = [cam.x + fwd[0], cam.y + fwd[1], cam.z + fwd[2]];
    perspective(proj, (VIEW.fov * Math.PI) / 180, w / Math.max(1, h), VIEW.near, VIEW.far);
    lookAt(view, eye, center, up);
    multiply(viewProj, proj, view);

    drawSky(cam, time, sky);
    drawSea(cam, time, sky.night);
    drawWorld(game, cam, { ...sky, near: sky.fogNear, far: sky.fogFar });
    drawFigure(game, cam, sky);
    // The Tide's wall is the twist made visible: it stands where the rim used to be.
    setTideTarget(game.run.tideLine ?? HOME.radius);
    drawTide(time, sky.night, dt);
    drawWraiths(game, cam, sky, time);
    drawWardAuras(game, cam);
    if (game.run.mode === 'play' && !game.run.crafting) {
      drawThreats(game.run.tidePreview, time);
      drawOutline(game.target);
      drawGhost(game.target);
      drawCracks(game.target, game.run.mineProgress);
    }
    drawParticles(game.particles, cam);
    gl.bindTexture(gl.TEXTURE_2D, null);
    window.__cinderGl = gl.getError();
  }

  return {
    draw,
    buildMesh,
    canvas,
    gl,
    debug: () => ({
      tideCurrent, tideBuilt, target: tideRadiusFromTarget, error: gl.getError(),
      figureVertices, wraithVertices,
    }),
  };
}
