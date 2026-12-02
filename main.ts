// Verdant Acres hand-in: garden first, dossier second — Executor C's fresh build.
// main.ts copies game/ and screenshots/ from beside this file into the output
// directory and writes /output/dossier.json with buildDossier from the kit's
// vendored library. Node 22+, standard library only, no install, no network.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps the scorer enforces (competition.yaml gate): text shapes the dossier,
// the rest refuse an entry the scorer would refuse.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(name: string): void {
  const from = join(repoRoot, name);
  const to = join(outDir, name);
  if (!existsSync(from)) {
    if (name === 'game') throw new Error(`main.ts: ${name}/ is missing beside main.ts`);
    return; // screenshots/ is optional at copy time; buildDossier will refuse if empty
  }
  mkdirSync(to, { recursive: true });
  cpSync(from, to, { recursive: true });
}

function countEntries(dir: string): number {
  let total = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    total += 1;
    if (entry.isDirectory()) total += countEntries(join(dir, entry.name));
  }
  return total;
}

function quickReport(): string {
  const lines: string[] = [];
  const gameDir = join(outDir, 'game');
  const shotsDir = join(outDir, 'screenshots');
  lines.push(`game/: ${countEntries(gameDir)} entries`);
  if (existsSync(shotsDir)) {
    for (const name of readdirSync(shotsDir).sort()) {
      const bytes = statSync(join(shotsDir, name)).size;
      lines.push(`screenshots/${name}: ${bytes} bytes`);
    }
  }
  return lines.join('\n');
}

mkdirSync(outDir, { recursive: true });
copyTree('game');
copyTree('screenshots');

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`main.ts: no dossier.json written: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}

if (process.exitCode !== 1) {
  const dossierBytes = statSync(join(outDir, 'dossier.json')).size;
  console.log(`main.ts: wrote ${outDir} (dossier.json ${dossierBytes} bytes)\n${quickReport()}`);
}
