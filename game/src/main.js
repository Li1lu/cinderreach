// Boot and the one loop. The seed builds the isle, the atlas paints it, and the loop turns input into
// rules, rules into sound and HUD, and the whole thing into a frame. Title, play, pause, win and the
// fall into the Ember Deep all meet here.
//
// ?seed=N fixes the isle. ?shot=start|play|forge|win|lose stages a scene and sets window.__shotReady.
import { BEST_KEY, HOTBAR, MUTE_KEY } from './config.js';
import { CAM_FREE } from './camera.js';
import { createAudio } from './audio.js';
import { createGame, MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { SHOT_LIST, stageShot } from './shots.js';
import { buildAtlas } from './textures.js';
import { createUI } from './ui.js';

const params = new URLSearchParams(window.location.search);
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const shot = params.get('shot');

const canvas = document.getElementById('view');
const atlas = buildAtlas(seed);
let renderer;
try {
  renderer = createRenderer(canvas, atlas);
} catch (error) {
  const fatal = document.getElementById('fatal');
  fatal.textContent = `CINDERREACH could not start: ${error.message}`;
  fatal.classList.remove('hidden');
  throw error;
}
const game = createGame(seed);
window.__cinderGame = game;
window.__cinderRenderer = renderer;
const audio = createAudio();

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

let best = readBest();
const ui = createUI({
  atlas,
  onStart: () => startRun(),
  onResume: () => resumeRun(),
  onRestart: () => restartRun(),
  onMute: () => toggleMute(),
  onCraftAdd: (id) => {
    game.craftAdd(id);
    ui.update(game.run);
  },
  onCraftRemove: (cell) => {
    game.craftRemove(cell);
    ui.update(game.run);
  },
  onCraftMake: () => {
    if (game.craftMake()) ui.update(game.run);
    else ui.update(game.run);
  },
});
ui.setSeed(seed);
ui.setBest(best);

function readMuted() {
  try {
    return window.localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

let muted = readMuted();
audio.setMuted(muted);
ui.setMuted(muted);

function toggleMute() {
  muted = !muted;
  audio.setMuted(muted);
  ui.setMuted(muted);
  try {
    window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
  } catch {
    // Storage can be disabled: the choice then lives for this visit only.
  }
  if (!muted) audio.click();
}

const input = createInput(canvas, {
  onLockLost: () => {
    // Opening the forge drops the lock on purpose; that is not a pause.
    if (game.run.crafting) return;
    if (game.run.mode === MODE_PLAY) pauseRun();
  },
  onUnlockedClick: () => {
    if (game.run.crafting) return;
    if (game.run.mode === MODE_TITLE) startRun();
    else if (game.run.mode === MODE_PAUSED) resumeRun();
    else if (game.run.mode === MODE_WON || game.run.mode === MODE_LOST) restartRun();
    else if (game.run.mode === MODE_PLAY) input.lock();
  },
  onWheel: (dir) => {
    if (game.run.mode === MODE_PLAY && !game.run.crafting) {
      game.run.slot = (game.run.slot + dir + HOTBAR.length) % HOTBAR.length;
    }
  },
});

/** Open or close the Ember Forge: the pointer is released so the grid can be clicked. */
function toggleForge() {
  const open = !game.run.crafting;
  game.setCrafting(open);
  ui.setCraftOpen(open);
  ui.update(game.run);
  if (open) {
    input.unlock();
    audio.click();
  } else {
    input.lock();
  }
}

function saveBest() {
  if (game.run.score > best) {
    best = game.run.score;
    try {
      window.localStorage.setItem(BEST_KEY, String(best));
    } catch {
      // Storage can be disabled: the best then lives for this visit only.
    }
    ui.setBest(best);
  }
}

function handleEvents(events) {
  for (const event of events) {
    switch (event.type) {
      case 'jump': audio.jump(); break;
      case 'land': audio.land(event.force); break;
      case 'step': audio.step(event.block); break;
      case 'glide': audio.glide(); break;
      case 'mine': audio.mine(event.block); break;
      case 'place': audio.place(); break;
      case 'pickup': audio.pickup(); break;
      case 'decay': audio.decay(); break;
      case 'danger': audio.danger(event.level); break;
      case 'deny': audio.deny(); break;
      case 'forge': audio.forge?.(); break;
      case 'win': audio.win(); break;
      case 'lose':
        audio.lose();
        ui.flash();
        break;
      default: break;
    }
  }
}

function startRun() {
  audio.unlock();
  audio.start();
  audio.startAmbient();
  game.start();
  ui.showMode(MODE_PLAY);
  ui.update(game.run);
  input.lock();
}

function pauseRun() {
  if (game.run.mode !== MODE_PLAY) return;
  if (game.run.crafting) {
    game.setCrafting(false);
    ui.setCraftOpen(false);
  }
  game.run.mode = MODE_PAUSED;
  audio.stopAmbient();
  ui.showMode(MODE_PAUSED);
  ui.update(game.run);
  input.unlock();
}

function resumeRun() {
  if (game.run.mode !== MODE_PAUSED) return;
  audio.click();
  audio.startAmbient();
  game.run.mode = MODE_PLAY;
  ui.showMode(MODE_PLAY);
  input.lock();
  last = performance.now();
}

function finishRun() {
  input.unlock();
  audio.stopAmbient();
  if (game.run.crafting) {
    game.setCrafting(false);
    ui.setCraftOpen(false);
  }
  saveBest();
  ui.showMode(game.run.mode);
  ui.update(game.run);
  if (game.run.mode === MODE_WON || game.run.mode === MODE_LOST) ui.showEnd(game.run, best);
}

function restartRun() {
  audio.click();
  audio.startAmbient();
  game.start();
  ui.showMode(MODE_PLAY);
  ui.update(game.run);
  input.lock();
  last = performance.now();
}

/** Middle-click copies the aimed block into the hotbar, the way a builder expects. */
function pickBlock() {
  const target = game.target;
  if (!target) return;
  const index = HOTBAR.indexOf(target.id);
  if (index < 0) return;
  game.run.slot = index;
  audio.click();
}

function titleCamera(time) {
  const angle = 0.72 + Math.sin(time * 0.12) * 0.12;
  const cam = { x: Math.cos(angle) * 47, y: 42 + Math.sin(time * 0.2) * 1.2, z: Math.sin(angle) * 47, yaw: 0, pitch: 0 };
  const dx = -9 - cam.x;
  const dy = 28 - cam.y;
  const dz = -7 - cam.z;
  cam.yaw = Math.atan2(dx, -dz);
  cam.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  return cam;
}

let last = performance.now();
let elapsed = 0;

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
  last = now;
  elapsed += dt;
  const intent = input.take();
  const run = game.run;
  if (intent.mutePressed) toggleMute();
  if (intent.cycleCamPressed && run.mode === MODE_PLAY && !run.crafting) {
    game.cycleCamera();
    ui.update(run);
  }
  if (intent.craftPressed && run.mode === MODE_PLAY && run.camMode !== CAM_FREE) toggleForge();
  if (intent.slotPressed >= 0 && run.mode === MODE_PLAY && !run.crafting && intent.slotPressed < HOTBAR.length) {
    run.slot = intent.slotPressed;
  }
  if (intent.pickPressed && run.mode === MODE_PLAY && !run.crafting) pickBlock();

  if (run.mode === MODE_PLAY) {
    if (intent.mouseDX || intent.mouseDY) game.look(intent.mouseDX, intent.mouseDY);
    if (intent.pausePressed) {
      pauseRun();
    } else {
      const control = {
        forward: intent.forward,
        strafe: intent.strafe,
        sprint: intent.sprint,
        jumpPressed: intent.jumpPressed,
        glideHeld: intent.glideHeld,
        mineHeld: intent.mineHeld,
        placePressed: intent.placePressed,
        kindlePressed: intent.kindlePressed,
        flyUp: intent.flyUp,
        flyDown: intent.flyDown,
      };
      game.step(dt, control);
      handleEvents(game.drainEvents());
      ui.update(run);
      if (run.mode !== MODE_PLAY) finishRun();
      if (run.crafting && intent.pausePressed) toggleForge();
    }
  } else if (run.mode === MODE_TITLE) {
    game.setFreeCam(titleCamera(elapsed));
    if (intent.confirmPressed) startRun();
  } else if (run.mode === MODE_PAUSED) {
    if (intent.pausePressed || intent.confirmPressed) resumeRun();
  } else if (intent.confirmPressed) {
    restartRun();
  }

  renderer.draw(game, elapsed, dt);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden && game.run.mode === MODE_PLAY) pauseRun();
});

// --- screenshot staging: draw a deterministic scene and tell the capture tool it is ready --------
if (shot) {
  const known = SHOT_LIST.some((entry) => entry.name === shot);
  stageShot(known ? shot : 'start', game);
  ui.showMode(game.run.mode);
  ui.setCraftOpen(game.run.crafting);
  ui.update(game.run);
  ui.setBest(best);
  if (game.run.mode === MODE_WON || game.run.mode === MODE_LOST) {
    best = Math.max(best, game.run.score);
    ui.setBest(best);
    ui.showEnd(game.run, best);
  }
  renderer.draw(game, 3.1, 0.016);
  requestAnimationFrame(() => {
    renderer.draw(game, 3.1, 0.016);
    window.__shotReady = true;
    document.documentElement.dataset.shotReady = '1';
  });
} else {
  requestAnimationFrame(frame);
}
