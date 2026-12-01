// Node.js 22.18+ entry point for the make.fun game runner.
// Copies the playable game and its screenshots into the output directory,
// then builds the dossier (source outline + screenshot manifest) with the
// kit's official library. The runner must be deterministic: two runs on the
// same repository must write identical bytes. No network, no dependencies.
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const output = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(output, { recursive: true });
for (const dir of ['game', 'screenshots']) {
  cpSync(join(root, dir), join(output, dir), { recursive: true });
}
const dossier = buildDossier(output, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
});
writeFileSync(join(output, 'dossier.json'), dossier);
