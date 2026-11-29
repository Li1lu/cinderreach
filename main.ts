// Cinderreach — hand-in for make.fun's Make Minecraft (with a twist!) bounty.
//
// The entry is a single static site: game/index.html plus the ES modules beside it under game/src/,
// loaded offline in a desktop browser with no library and no network request. Cinderreach is a small
// floating voxel isle over the Deep, and its twist is the Cinder Tide: the burning rim creeps inward
// and eats any exposed edge that is not Wardstone, so every block placed is a wager. Mine Emberloam,
// Duskslate and Skyquartz, work the Ember Forge, wake the Hearth: ten Skyquartz home with the isle still
// holding. This script is only the hand-in, not the game: it copies a completion's game/ and
// screenshots/ from this directory to the output directory and writes dossier.json there — the summary
// of the game's files, sources and rendered screenshots that the judge reads.
//
// Run it from the repository root:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// MAKEFUN_OUTPUT_DIR stands in for the grader's /output when run outside its container. To play the
// game locally instead, serve game/ with `node serve.ts` and open http://localhost:8080.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

/** The repository this script sits in, whose game/ and screenshots/ are the entry. */
const REPO_ROOT = dirname(fileURLToPath(import.meta.url));

/** Where the grader expects the handed-in tree; a local run points it at ./out instead. */
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/**
 * The scorer's limits for this bounty, passed through unchanged so a dossier that this script writes
 * is one the scorer will accept: the dossier text is capped at 160 KiB, it carries at most 4 renders of
 * at most 256 KiB each, and game/ may span at most 993 entries (files and directories, counted as the
 * platform counts them), 48 MiB in all, with no path under game/ over 1000 UTF-8 bytes.
 */
const SCORER_CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/**
 * Put the game and its screenshots where the judge looks: beside dossier.json in the output directory.
 * Screenshots are optional at this step (buildDossier refuses a missing screenshots/ on its own with a
 * clearer message), so an entry without them still gets a useful error instead of a copy crash.
 */
function stageEntry(): void {
  mkdirSync(OUTPUT_DIR, { recursive: true });

  cpSync(join(REPO_ROOT, 'game'), join(OUTPUT_DIR, 'game'), { recursive: true });

  const shots = join(REPO_ROOT, 'screenshots');
  mkdirSync(join(OUTPUT_DIR, 'screenshots'), { recursive: true });
  if (existsSync(shots)) cpSync(shots, join(OUTPUT_DIR, 'screenshots'), { recursive: true });
}

/** Stage the tree and write dossier.json from the staged copy, so the dossier describes what was handed in. */
function main(): void {
  stageEntry();

  const dossier = buildDossier(OUTPUT_DIR, SCORER_CAPS);
  writeFileSync(join(OUTPUT_DIR, 'dossier.json'), dossier);

  console.log(`Cinderreach handed in: ${join(OUTPUT_DIR, 'dossier.json')} (${dossier.length} bytes)`);
}

main();
