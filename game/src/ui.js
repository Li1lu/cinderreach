// The screen furniture: the title, the HUD (quartz, score, isle integrity, clock, hotbar), the toasts
// that explain the Tide, the pause card and the two endings. The 3D world is painted by render.js
// behind all of it; nothing here reads game state it was not handed.
import { CAM_NAMES } from './camera.js';
import {
  BLOCKS, CINDERSTONE, EMBERGLASS, FAVOURS, HOME, HOTBAR, LOAM, QUARTZ, RECIPES, SLATE, WARD,
  WRAITHBANE, WRAITHBANE_COST, favourById,
} from './config.js';
import { tileIcon } from './textures.js';

/** Everything the forge palette offers, in a fixed order (the bar plus the shard). */
const FORGE_KINDS = [LOAM, SLATE, WARD, QUARTZ, CINDERSTONE, EMBERGLASS];

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

export function createUI(options) {
  const $ = (id) => document.getElementById(id);
  const els = {
    title: $('title'),
    hud: $('hud'),
    pause: $('pause'),
    end: $('end'),
    shards: $('shard-count'),
    score: $('score'),
    objective: $('objective'),
    integrity: $('integrity'),
    integrityBar: $('integrity-bar'),
    clock: $('clock'),
    camMode: $('cam-mode'),
    prompt: $('prompt'),
    toast: $('toast'),
    hotbar: $('hotbar'),
    pips: $('shard-pips'),
    carried: $('carried'),
    favourLine: $('favour-line'),
    tideState: $('tide-state'),
    tideCountdown: $('tide-countdown'),
    compassRow: $('compass-row'),
    compassNeedle: $('compass-needle'),
    compassDist: $('compass-dist'),
    tideBar: $('tide-bar'),
    tideTime: $('tide-time'),
    phase: $('phase'),
    tideRing: $('tide-ring'),
    tideLine: $('tide-line'),
    tidePlayer: $('tide-player'),
    craft: $('craft'),
    craftGrid: $('craft-grid'),
    craftOut: $('craft-out'),
    craftPalette: $('craft-palette'),
    craftNote: $('craft-note'),
    craftMake: $('craft-make'),
    forgeBank: $('forge-bank'),
    forgeForge: $('forge-forge'),
    forgeBankGoal: $('forge-bank-goal'),
    forgeForgeGain: $('forge-forge-gain'),
    forgeBane: $('forge-bane'),
    forgeBaneCost: $('forge-bane-cost'),
    forgeChoiceFoot: $('forge-choice-foot'),
    wraithWarn: $('wraith-warn'),
    wraithTitle: document.querySelector('#wraith-warn b'),
    wraithCount: $('wraith-count'),
    wraithNote: document.querySelector('#wraith-warn em'),
    rightPanel: document.querySelector('.panel.right'),
    mute: $('mute'),
    seed: $('seed-label'),
    endKicker: $('end-kicker'),
    endTitle: $('end-title'),
    endSub: $('end-sub'),
    endStats: $('end-stats'),
    endBest: $('end-best'),
    endGrade: $('end-grade-letter'),
    favourList: $('favour-list'),
    restart: $('restart'),
    bestTitle: $('best-title'),
    titleRecords: $('title-records'),
    titleFavour: $('title-favour'),
    flash: $('flash'),
    fatal: $('fatal'),
    start: $('start'),
    resume: $('resume'),
  };

  const slotEls = [];
  for (const id of HOTBAR) {
    const slot = document.createElement('div');
    slot.className = 'slot';
    const img = document.createElement('img');
    img.src = tileIcon(options.atlas, BLOCKS[id].tiles.top, 3);
    img.alt = BLOCKS[id].name;
    const key = document.createElement('span');
    key.className = 'key';
    key.textContent = String(slotEls.length + 1);
    const count = document.createElement('span');
    count.className = 'count';
    count.textContent = '0';
    const name = document.createElement('span');
    name.className = 'name';
    name.textContent = BLOCKS[id].name;
    slot.append(key, img, count, name);
    els.hotbar.append(slot);
    slotEls.push({ root: slot, count, name });
  }

  // The forge: four cells, a result slot, and a palette of every block that can go in.
  const cellEls = [];
  for (let i = 0; i < 4; i += 1) {
    const cell = document.createElement('div');
    cell.className = 'craft-cell';
    cell.addEventListener('click', () => options.onCraftRemove?.(i));
    els.craftGrid.append(cell);
    cellEls.push(cell);
  }
  const palEls = [];
  for (const id of FORGE_KINDS) {
    const button = document.createElement('button');
    button.className = 'craft-pal';
    button.type = 'button';
    button.title = `Add ${BLOCKS[id].name}`;
    const img = document.createElement('img');
    img.src = tileIcon(options.atlas, BLOCKS[id].tiles.top, 3);
    img.alt = BLOCKS[id].name;
    const count = document.createElement('b');
    count.textContent = '0';
    button.append(img, count);
    button.addEventListener('click', () => options.onCraftAdd?.(id));
    els.craftPalette.append(button);
    palEls.push({ button, count, id, src: img.src });
  }
  els.craftMake.addEventListener('click', () => options.onCraftMake?.());
  els.forgeBank.addEventListener('click', () => options.onBankShard?.());
  els.forgeForge.addEventListener('click', () => options.onForgeShard?.());
  els.forgeBane.addEventListener('click', () => options.onForgeWraithbane?.());

  // Three favours for the next run only: pick one, then restart.
  const favourEls = [];
  for (const favour of FAVOURS) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'favour';
    const title = document.createElement('b');
    title.textContent = `${favour.key} · ${favour.name.toUpperCase()}`;
    const blurb = document.createElement('span');
    blurb.textContent = favour.blurb;
    button.append(title, blurb);
    button.addEventListener('click', () => options.onFavour?.(favour.id));
    els.favourList.append(button);
    favourEls.push({ id: favour.id, button });
  }

  let chosenFavour = null;
  let bestRecords = { bestScore: 0, bestTime: 0, bestGrade: '', runs: 0 };

  let toastTimer = 0;
  let lastMessageSeq = -1;
  let pipsBuilt = 0;
  const pipEls = [];
  const cache = {
    shards: '', score: '', integrity: '', clock: '', objective: '', selected: -1, counts: '',
    total: -1, full: -1, compass: -1, compassDist: -1, tide: '', urgent: null, muted: null,
    phase: '', tideLine: -1, ring: -1, player: '', grid: '', pal: '', out: '', canForge: null,
    cam: '', carried: '', tideState: '', countdown: '', favour: null, favourPicked: '',
    wraith: '', wraithState: '', bane: '', baneGain: '',
  };

  /** One small diamond per shard still out there: the goal as a picture, not just a number. */
  function buildPips(total) {
    if (pipsBuilt === total) return;
    pipsBuilt = total;
    els.pips.textContent = '';
    pipEls.length = 0;
    for (let i = 0; i < total; i += 1) {
      const pip = document.createElement('span');
      pip.className = 'pip';
      els.pips.append(pip);
      pipEls.push(pip);
    }
    cache.full = -1;
  }

  function showToast(text) {
    if (!text) return;
    els.toast.textContent = text;
    els.toast.classList.remove('hidden');
    els.toast.classList.add('in');
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      els.toast.classList.remove('in');
      window.setTimeout(() => els.toast.classList.add('hidden'), 450);
    }, 4200);
  }

  function setSeed(seed) {
    els.seed.textContent = String(seed);
  }

  /** The title's records strip: best score, best winning time, best grade and the run count. */
  function setRecords(records) {
    bestRecords = { ...bestRecords, ...(records ?? {}) };
    els.bestTitle.textContent = '';
    const parts = [];
    if (bestRecords.bestScore > 0) parts.push(`BEST REACH <b>${bestRecords.bestScore.toLocaleString('en-US')}</b>`);
    if (bestRecords.bestTime > 0) parts.push(`BEST TIME <b>${formatTime(bestRecords.bestTime)}</b>`);
    if (bestRecords.bestGrade) parts.push(`<span class="grade">BEST GRADE ${bestRecords.bestGrade}</span>`);
    if (bestRecords.runs > 0) parts.push(`RUNS ${bestRecords.runs}`);
    els.titleRecords.innerHTML = parts.map((part) => `<span>${part}</span>`).join('');
  }

  function setBest(best) {
    setRecords({ bestScore: best });
  }

  /** Highlight the favour queued for the next run, on the end card and on the title. */
  function setFavour(id) {
    chosenFavour = id;
    const favour = favourById(id);
    favourEls.forEach((entry) => entry.button.classList.toggle('chosen', entry.id === id));
    els.titleFavour.classList.toggle('hidden', !favour);
    els.titleFavour.innerHTML = favour ? `NEXT FAVOUR · <b>${favour.name.toUpperCase()}</b> — ${favour.blurb}` : '';
  }

  function showMode(mode) {
    const playing = mode !== 'title';
    els.title.classList.toggle('hidden', mode !== 'title');
    els.hud.classList.toggle('hidden', !playing);
    els.pause.classList.toggle('hidden', mode !== 'paused');
    els.end.classList.toggle('hidden', mode !== 'won' && mode !== 'lost');
    document.body.classList.toggle('playing', mode === 'play');
  }

  function update(run) {
    const shards = `${run.shards} / ${run.total}`;
    if (cache.shards !== shards) {
      els.shards.textContent = shards;
      cache.shards = shards;
    }
    if (cache.total !== run.total) {
      buildPips(run.total);
      cache.total = run.total;
    }
    if (cache.full !== run.shards) {
      pipEls.forEach((pip, i) => pip.classList.toggle('full', i < run.shards));
      cache.full = run.shards;
    }
    const score = String(run.score);
    if (cache.score !== score) {
      els.score.textContent = score;
      cache.score = score;
    }
    const integrity = `${run.integrity}%`;
    if (cache.integrity !== integrity) {
      els.integrity.textContent = integrity;
      els.integrityBar.style.width = `${run.integrity}%`;
      cache.integrity = integrity;
    }
    const clock = formatTime(run.time);
    if (cache.clock !== clock) {
      els.clock.textContent = clock;
      cache.clock = clock;
    }
    const carried = run.inventory[QUARTZ] ?? 0;
    const carriedKey = String(carried);
    if (cache.carried !== carriedKey) {
      cache.carried = carriedKey;
      els.carried.classList.toggle('ready', carried > 0);
      els.carried.innerHTML = carried > 0
        ? `CARRIED <b>${carried}</b> — OPEN THE FORGE (C) TO BANK OR FORGE`
        : 'CARRIED <b>0</b> — BREAK A CRYSTAL ON THE FAR ISLETS';
    }
    const favour = run.favour;
    if (cache.favour !== (favour?.id ?? null)) {
      cache.favour = favour?.id ?? null;
      els.favourLine.classList.toggle('hidden', !favour);
      els.favourLine.textContent = favour ? `FAVOUR · ${favour.name.toUpperCase()}` : '';
    }
    const cam = CAM_NAMES[run.camMode ?? 0] ?? CAM_NAMES[0];
    if (cache.cam !== cam) {
      els.camMode.textContent = `CAM: ${cam}`;
      cache.cam = cam;
    }
    const sky = run.sky;
    if (sky && cache.phase !== sky.label) {
      els.phase.textContent = sky.label;
      cache.phase = sky.label;
    }
    // The tide line: its distance from the Hearth, drawn as a ring closing on the little isle map.
    const tideLine = Math.round((run.tideLine ?? HOME.radius) * 10) / 10;
    if (cache.tideLine !== tideLine) {
      cache.tideLine = tideLine;
      els.tideLine.textContent = `${tideLine.toFixed(0)} m`;
    }
    const ring = Math.round(Math.max(0.18, (run.tideLine ?? HOME.radius) / HOME.radius) * 40);
    if (cache.ring !== ring) {
      cache.ring = ring;
      els.tideRing.style.width = `${ring}px`;
      els.tideRing.style.height = `${ring}px`;
    }
    const radial = run.radial ?? { x: 0, z: 0 };
    const playerKey = `${Math.round(radial.x)},${Math.round(radial.z)}`;
    if (cache.player !== playerKey) {
      cache.player = playerKey;
      const px = 21 + Math.max(-20, Math.min(20, (radial.x / HOME.radius) * 18));
      const py = 21 + Math.max(-20, Math.min(20, (radial.z / HOME.radius) * 18));
      els.tidePlayer.style.left = `${px}px`;
      els.tidePlayer.style.top = `${py}px`;
    }
    if (run.crafting) updateForge(run);
    let objective;
    if (run.kindled) objective = 'The Hearth is awake. The isle holds.';
    else if (run.shards >= run.total) objective = 'Every shard is banked. Return to the Hearth and press E.';
    else if (carried > 0) objective = `${run.total - run.shards} more to bank — ${carried} carried to the Ember Forge (C).`;
    else if (run.shards > 0) objective = `${run.total - run.shards} Skyquartz still burn on the far islets.`;
    else objective = 'Bridge the dark and break the glowing Skyquartz.';
    if (cache.objective !== objective) {
      els.objective.textContent = objective;
      cache.objective = objective;
    }
    const selected = run.slot;
    if (cache.selected !== selected) {
      slotEls.forEach((slot, i) => slot.root.classList.toggle('selected', i === selected));
      cache.selected = selected;
    }
    const counts = HOTBAR.map((id) => run.inventory[id] ?? 0).join(',');
    if (cache.counts !== counts) {
      HOTBAR.forEach((id, i) => {
        slotEls[i].count.textContent = String(run.inventory[id] ?? 0);
      });
      cache.counts = counts;
    }
    const compass = run.compass;
    if (compass) {
      const bearing = Math.round(compass.bearing * 100) / 100;
      if (cache.compass !== bearing) {
        els.compassNeedle.style.transform = `rotate(${bearing}rad)`;
        cache.compass = bearing;
      }
      const dist = Math.max(0, Math.round(compass.dist));
      if (cache.compassDist !== dist) {
        els.compassDist.textContent = String(dist);
        cache.compassDist = dist;
      }
      els.compassRow.classList.remove('hidden');
    } else {
      els.compassRow.classList.add('hidden');
      cache.compass = -1;
      cache.compassDist = -1;
    }
    const tide = run.decayEvery > 0 ? Math.max(0, Math.min(1, run.decayIn / run.decayEvery)) : 0;
    const tideText = `${Math.max(0, run.decayIn).toFixed(1)}s`;
    if (cache.tide !== tideText) {
      els.tideBar.style.width = `${Math.round(tide * 100)}%`;
      els.tideTime.textContent = tideText;
      cache.tide = tideText;
    }
    const tideState = run.tideState ?? 'RESTING';
    const stateKey = tideState.toLowerCase();
    if (cache.tideState !== stateKey) {
      cache.tideState = stateKey;
      els.tideState.className = `tide-state ${stateKey}`;
      els.tideState.textContent = `TIDE · ${stateKey.toUpperCase()}`;
      els.tideCountdown.className = `tide-countdown ${stateKey}`;
    }
    const countdown = tideState === 'BITING'
      ? `THE TIDE IS BITING — ${run.decayBlocks} BLOCKS`
      : `TIDE BITES IN ${Math.max(0, run.decayIn).toFixed(1)}s — ${run.decayBlocks} BLOCKS`;
    if (cache.countdown !== countdown) {
      cache.countdown = countdown;
      els.tideCountdown.textContent = countdown;
    }
    const urgent = run.decayIn < 0.7 || run.integrity <= 28;
    if (cache.urgent !== urgent) {
      els.rightPanel.classList.toggle('urgent', urgent);
      cache.urgent = urgent;
    }
    // The wraith warning: the telegraph names what is coming and counts the seconds to move.
    const wraith = run.wraith ?? { active: 0, state: 'NONE', countdown: 0 };
    const warnShown = wraith.state === 'RISE' || wraith.state === 'STRIKE';
    const wraithState = warnShown ? wraith.state : 'NONE';
    if (cache.wraithState !== wraithState) {
      cache.wraithState = wraithState;
      els.wraithWarn.classList.toggle('hidden', !warnShown);
      els.wraithWarn.classList.toggle('strike', wraith.state === 'STRIKE');
      els.wraithTitle.textContent = wraith.state === 'STRIKE' ? 'THE WRAITH STRIKES' : 'A WRAITH RISES';
      els.wraithNote.textContent = wraith.state === 'STRIKE'
        ? 'IT TURNS SLOWLY — STEP ASIDE'
        : 'MOVE — WARDSTONE REPELS IT';
    }
    if (warnShown) {
      const count = wraith.state === 'STRIKE' ? 'DODGE' : `${Math.max(0, wraith.countdown).toFixed(1)}s`;
      if (cache.wraith !== count) {
        cache.wraith = count;
        els.wraithCount.textContent = count;
      }
    }
    els.prompt.classList.toggle('hidden', !run.canKindle);
    if (run.message && run.messageSeq !== lastMessageSeq) {
      lastMessageSeq = run.messageSeq;
      showToast(run.message);
    }
  }

  /** Repaint the forge grid and palette from the run's state. */
  function updateForge(run) {
    const gridKey = run.grid.map((s) => (s ? `${s.id}x${s.count}` : '-')).join('|');
    if (cache.grid !== gridKey) {
      cache.grid = gridKey;
      cellEls.forEach((cell, i) => {
        const stack = run.grid[i];
        cell.textContent = '';
        if (!stack) return;
        const img = document.createElement('img');
        img.src = tileIcon(options.atlas, BLOCKS[stack.id].tiles.top, 3);
        img.alt = BLOCKS[stack.id].name;
        const count = document.createElement('b');
        count.textContent = String(stack.count);
        cell.append(img, count);
      });
    }
    const palKey = FORGE_KINDS.map((id) => run.inventory[id] ?? 0).join(',');
    if (cache.pal !== palKey) {
      cache.pal = palKey;
      palEls.forEach((pal) => {
        const have = run.inventory[pal.id] ?? 0;
        pal.count.textContent = String(have);
        pal.button.classList.toggle('empty', have <= 0);
      });
    }
    const recipe = RECIPES.find((entry) => {
      const have = {};
      for (const stack of run.grid) if (stack) have[stack.id] = (have[stack.id] ?? 0) + stack.count;
      const want = Object.keys(entry.inputs);
      if (want.length !== Object.keys(have).length) return false;
      return want.every((id) => have[id] === entry.inputs[id]);
    });
    const outKey = recipe ? `${recipe.out}x${recipe.count}` : 'none';
    if (cache.out !== outKey) {
      cache.out = outKey;
      els.craftOut.textContent = '';
      if (recipe) {
        const img = document.createElement('img');
        img.src = tileIcon(options.atlas, BLOCKS[recipe.out].tiles.top, 3);
        img.alt = BLOCKS[recipe.out].name;
        els.craftOut.append(img);
      } else {
        const note = document.createElement('span');
        note.textContent = 'NO MATCH';
        els.craftOut.append(note);
      }
    }
    const canForge = Boolean(recipe);
    if (cache.canForge !== canForge) {
      cache.canForge = canForge;
      els.craftMake.disabled = !canForge;
    }
    const advice = recipe
      ? `${recipe.label} → ${recipe.count} ${BLOCKS[recipe.out].name}`
      : RECIPES.map((entry) => `<b>${entry.label}</b> → ${BLOCKS[entry.out].name}`).join('<br>');
    if (els.craftNote.dataset.advice !== advice) {
      els.craftNote.dataset.advice = advice;
      els.craftNote.innerHTML = advice;
    }
    const carried = run.inventory[QUARTZ] ?? 0;
    const goal = `+1 toward the Hearth (${run.shards} / ${run.total})`;
    const gain = `+1 Wardstone (have ${run.inventory[WARD] ?? 0})`;
    if (els.forgeBankGoal.textContent !== goal) els.forgeBankGoal.textContent = goal;
    if (els.forgeForgeGain.textContent !== gain) els.forgeForgeGain.textContent = gain;
    const baneCost = `${WRAITHBANE_COST} shards → 1 Wraithbane (have ${run.inventory[WRAITHBANE] ?? 0})`;
    if (cache.bane !== baneCost) {
      cache.bane = baneCost;
      els.forgeBaneCost.textContent = baneCost;
    }
    const baneReady = carried >= WRAITHBANE_COST;
    if (cache.baneGain !== baneReady) {
      cache.baneGain = baneReady;
      els.forgeBane.disabled = !baneReady;
    }
    const pick = carried <= 0 ? '0' : String(carried);
    if (cache.favourPicked !== pick) {
      cache.favourPicked = pick;
      els.forgeBank.disabled = carried <= 0;
      els.forgeForge.disabled = carried <= 0;
      els.forgeChoiceFoot.textContent = carried > 0
        ? `${carried} CARRIED — PRESS 1, 2 OR 3 · EACH CHOICE SPENDS SHARDS`
        : 'CARRY A SKYQUARTZ HERE TO CHOOSE';
    }
  }

  /** Show or hide the forge card; the world keeps drawing behind it. */
  function setCraftOpen(open) {
    els.craft.classList.toggle('hidden', !open);
    if (open) cache.grid = '';
  }

  function showEnd(run, records = bestRecords, grade = 'C') {
    const won = run.mode === 'won';
    els.endKicker.textContent = won ? 'THE ISLE HOLDS' : 'THE DEEP CLAIMS YOU';
    els.endTitle.textContent = won ? 'HEARTH AWAKENED' : 'EMBER DEEP';
    els.endSub.textContent = won
      ? 'Ten shards banked, one warm heart. The Cinder Tide breaks on your wardstone.'
      : 'The isle gave way between the burning edges. The Deep is patient, and it is deep.';
    const rows = [
      ['SCORE', run.score.toLocaleString('en-US')],
      ['SHARDS BANKED', `${run.shards} / ${run.total}`],
      ['CLOSE CALLS', String(run.closeCalls ?? 0)],
      ['BLOCKS SAVED', String(run.blocksSaved ?? 0)],
      ['REACH TIME', formatTime(run.time)],
      ['ISLE LEFT', `${run.integrity}%`],
      ['WRAITH STRIKES', String(run.wraithStrikes ?? 0)],
      ['SHARDS TAKEN', String(run.wraithShardsLost ?? 0)],
    ];
    els.endStats.innerHTML = rows
      .map(([label, value]) => `<div class="stat"><span>${label}</span><b>${value}</b></div>`)
      .join('');
    els.endGrade.textContent = grade;
    const best = records?.bestScore ?? 0;
    const newBest = run.score > 0 && run.score >= best;
    const bestLine = [];
    if (best > 0) bestLine.push(`BEST REACH ${best.toLocaleString('en-US')}${newBest ? ' · NEW BEST' : ''}`);
    if (records?.bestTime > 0) bestLine.push(`BEST TIME ${formatTime(records.bestTime)}`);
    els.endBest.textContent = bestLine.join('  ·  ');
    els.restart.textContent = won ? 'RAISE ANOTHER ISLE' : 'RISE AGAIN';
    els.restart.focus({ preventScroll: true });
  }

  function setMuted(muted) {
    els.mute.textContent = muted ? 'SOUND OFF' : 'SOUND ON';
    els.mute.classList.toggle('on', !muted);
    els.mute.classList.toggle('off', muted);
    els.mute.setAttribute('aria-pressed', muted ? 'true' : 'false');
    cache.muted = muted;
  }

  function flash() {
    els.flash.classList.remove('on');
    void els.flash.offsetWidth;
    els.flash.classList.add('on');
  }

  function fatal(message) {
    els.fatal.textContent = message;
    els.fatal.classList.remove('hidden');
    els.title.classList.add('hidden');
  }

  els.start.addEventListener('click', options.onStart);
  els.resume.addEventListener('click', options.onResume);
  els.restart.addEventListener('click', options.onRestart);
  els.mute.addEventListener('click', () => options.onMute?.());

  return {
    els, update, showMode, showEnd, showToast, setSeed, setBest, setRecords, setFavour, setMuted,
    flash, fatal, setCraftOpen, slotEls,
  };
}
