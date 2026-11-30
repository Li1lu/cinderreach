// Boot and the one loop. The seed builds the isle, the atlas paints it, and the loop turns input into
// rules, rules into sound and HUD, and the whole thing into a frame. Title, play, pause, win and the
// fall into the Ember Deep all meet here.
//
// ?seed=N fixes the isle. ?shot=start|play|forge|win|lose stages a scene and sets window.__shotReady.
import { BEST_KEY, FAVOURS, HOTBAR, MUTE_KEY, RECORDS_KEY } from './config.js';
import { CAM_FREE } from './camera.js';
import { createAudio } from './audio.js';
import { createGame, MODE_LOST, MODE_PAUSED, MODE_PLAY, MODE_TITLE, MODE_WON } from './game.js';
import { createInput } from './input.js';
import { createRenderer } from './render.js';
import { SHOT_LIST, SHOT_RECORDS, stageShot } from './shots.js';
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

function readRecords() {
  const empty = { bestScore: 0, bestTime: 0, bestGrade: '', runs: 0 };
  try {
    const raw = window.localStorage.getItem(RECORDS_KEY);
    if (raw) return { ...empty, ...JSON.parse(raw) };
    const legacy = Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
    return { ...empty, bestScore: legacy };
  } catch {
    return empty;
  }
}

const GRADE_RANK = { C: 1, B: 2, A: 3, S: 4 };
let records = readRecords();
let nextFavour = null;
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
    game.craftMake();
    ui.update(game.run);
  },
  onBankShard: () => bankShard(),
  onForgeShard: () => forgeShard(),
  onForgeWraithbane: () => forgeWraithbane(),
  onFavour: (id) => chooseFavour(id),
});
ui.setSeed(seed);
ui.setRecords(records);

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

function gradeRank(grade) {
  return GRADE_RANK[grade] ?? 1;
}

/** Fold this run into the persistent records: score, a winning time, grade and run count. */
function commitRecords() {
  const run = game.run;
  records.runs += 1;
  if (run.score > records.bestScore) records.bestScore = run.score;
  if (run.mode === MODE_WON && (records.bestTime <= 0 || run.time < records.bestTime)) {
    records.bestTime = Math.round(run.time * 10) / 10;
  }
  const grade = game.grade;
  if (gradeRank(grade) > gradeRank(records.bestGrade)) records.bestGrade = grade;
  try {
    window.localStorage.setItem(RECORDS_KEY, JSON.stringify(records));
    window.localStorage.setItem(BEST_KEY, String(records.bestScore));
  } catch {
    // Storage can be disabled: the records then live for this visit only.
  }
  ui.setRecords(records);
}

/** Bank or forge the carried shard from the open Ember Forge. */
function bankShard() {
  game.bankShard();
  ui.update(game.run);
}

function forgeShard() {
  game.forgeShard();
  ui.update(game.run);
}

/** Spend two carried shards on the stronger ward: the Wraithbane choice on the Forge card. */
function forgeWraithbane() {
  game.forgeWraithbane();
  ui.update(game.run);
}

/** Queue a favour for the next run only; it is spent when that run starts. */
function chooseFavour(id) {
  nextFavour = id;
  ui.setFavour(id);
  audio.click();
}

function consumeFavour() {
  const favour = nextFavour;
  nextFavour = null;
  ui.setFavour(null);
  return favour;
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
      case 'wraithStalk': audio.wraithStalk(); break;
      case 'wraithRise': audio.wraithRise(); break;
      case 'wraithStrikeStart': audio.wraithStrike(); break;
      case 'wraithHit': audio.wraithHit(); break;
      case 'wraithRepelled': audio.wraithRepelled(); break;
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
  game.start(consumeFavour());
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
  commitRecords();
  ui.showMode(game.run.mode);
  ui.update(game.run);
  if (game.run.mode === MODE_WON || game.run.mode === MODE_LOST) ui.showEnd(game.run, records, game.grade);
}

function restartRun() {
  audio.click();
  audio.startAmbient();
  game.start(consumeFavour());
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
  if (intent.slotPressed >= 0 && run.mode === MODE_PLAY) {
    if (run.crafting) {
      // In the Forge, the digit keys answer the shard's choice: 1 banks it, 2 forges it.
      if (intent.slotPressed === 0) bankShard();
      if (intent.slotPressed === 1) forgeShard();
      if (intent.slotPressed === 2) forgeWraithbane();
    } else if (intent.slotPressed < HOTBAR.length) {
      run.slot = intent.slotPressed;
    }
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
  } else if (run.mode === MODE_WON || run.mode === MODE_LOST) {
    if (intent.slotPressed >= 0 && intent.slotPressed < FAVOURS.length) chooseFavour(FAVOURS[intent.slotPressed].id);
    if (intent.confirmPressed) restartRun();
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
  // A staged screenshot always shows its records, even in a fresh browser profile.
  const shotRecords = records.runs > 0 ? records : { ...SHOT_RECORDS };
  ui.setRecords(shotRecords);
  if (game.run.mode === MODE_WON || game.run.mode === MODE_LOST) {
    ui.showEnd(game.run, shotRecords, game.grade);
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
