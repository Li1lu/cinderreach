// The sky over Cinderreach: one function turns the run's clock into the whole mood of the frame —
// where the sun and moon stand, how many stars show, the three colours of the sky, the global light
// every block is lit by, and the fog the Deep fades into. Nothing here touches the DOM or WebGL; the
// renderer and the HUD both read the same state, so the sky and the world always agree on the hour.
import { CYCLE } from './config.js';

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, v) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix3 = (a, b, t) => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];

// The palette of the isle at noon, at dusk and at midnight.
const DAY = {
  zenith: [0.18, 0.30, 0.52],
  mid: [0.42, 0.52, 0.68],
  horizon: [0.86, 0.66, 0.52],
  fog: [0.52, 0.48, 0.55],
  sun: 1.0,
};
const DUSK = {
  zenith: [0.06, 0.03, 0.13],
  mid: [0.26, 0.10, 0.26],
  horizon: [0.72, 0.28, 0.26],
  fog: [0.20, 0.10, 0.17],
  sun: 0.72,
};
const NIGHT = {
  zenith: [0.012, 0.010, 0.045],
  mid: [0.035, 0.028, 0.095],
  horizon: [0.10, 0.055, 0.14],
  fog: [0.045, 0.032, 0.075],
  sun: 0.34,
};

/**
 * Everything the frame needs about the hour. `phase` runs 0..1 over CYCLE.length seconds:
 * 0.25 sunrise, 0.5 noon, 0.75 sunset, 0.0 midnight.
 */
export function skyState(time, phaseOffset = CYCLE.startPhase) {
  const phase = ((time / CYCLE.length + phaseOffset) % 1 + 1) % 1;
  const angle = (phase - 0.25) * Math.PI * 2;
  const sunY = Math.sin(angle);
  const sunDir = normalize(Math.cos(angle), sunY, 0.32);
  const moonDir = normalize(-sunDir[0], -sunDir[1], 0.42);

  // Daylight is 1 with the sun up, 0 with it down, and the dusk band in between is smooth.
  const daylight = smooth(-0.14, 0.16, sunY);
  const night = 1 - daylight;
  // Stars come out a little after the sun is gone and fade again in the dawn.
  const star = smooth(0.44, 0.95, night);

  const dusk = Math.max(0, 1 - Math.abs(sunY) * 4.2) * (1 - night * 0.55);
  let sky = {
    zenith: mix3(NIGHT.zenith, DAY.zenith, daylight),
    mid: mix3(NIGHT.mid, DAY.mid, daylight),
    horizon: mix3(NIGHT.horizon, DAY.horizon, daylight),
    fog: mix3(NIGHT.fog, DAY.fog, daylight),
    sun: NIGHT.sun + (DAY.sun - NIGHT.sun) * daylight,
  };
  sky = {
    ...sky,
    zenith: mix3(sky.zenith, DUSK.zenith, dusk),
    mid: mix3(sky.mid, DUSK.mid, dusk),
    horizon: mix3(sky.horizon, DUSK.horizon, dusk),
    fog: mix3(sky.fog, DUSK.fog, dusk),
    sun: sky.sun * (1 - dusk * 0.35),
  };

  return {
    phase,
    sunY,
    daylight,
    night,
    star,
    dusk,
    sun: sky.sun,
    sunDir,
    moonDir,
    zenith: sky.zenith,
    mid: sky.mid,
    horizon: sky.horizon,
    fog: sky.fog,
    // Night pulls the fog in a little so the isle feels small under the stars.
    fogNear: 34 - night * 8,
    fogFar: 150 - night * 34,
    label: phase > 0.2 && phase < 0.32 ? 'DAWN'
      : phase >= 0.32 && phase < 0.68 ? 'DAY'
        : phase >= 0.68 && phase < 0.8 ? 'DUSK' : 'NIGHT',
  };
}

function normalize(x, y, z) {
  const len = Math.hypot(x, y, z) || 1;
  return [x / len, y / len, z / len];
}
