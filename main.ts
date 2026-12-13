import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const ROOT_DIR = fileURLToPath(new URL('.', import.meta.url));
const OUTPUT_DIR = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const DOSSIER_LIMITS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function stageEntryArtifacts(sourceRoot: string, targetRoot: string): void {
  const gameSrc = join(sourceRoot, 'game');
  const shotsSrc = join(sourceRoot, 'screenshots');
  const gameDst = join(targetRoot, 'game');
  const shotsDst = join(targetRoot, 'screenshots');

  mkdirSync(targetRoot, { recursive: true });

  if (existsSync(gameDst)) rmSync(gameDst, { recursive: true, force: true });
  cpSync(gameSrc, gameDst, { recursive: true });

  if (existsSync(shotsDst)) rmSync(shotsDst, { recursive: true, force: true });
  mkdirSync(shotsDst, { recursive: true });
  if (existsSync(shotsSrc)) {
    cpSync(shotsSrc, shotsDst, { recursive: true });
  }
}

function packageEntry(): void {
  stageEntryArtifacts(ROOT_DIR, OUTPUT_DIR);
  try {
    const dossierBytes = buildDossier(OUTPUT_DIR, DOSSIER_LIMITS);
    writeFileSync(join(OUTPUT_DIR, 'dossier.json'), dossierBytes);
  } catch (error) {
    if (error instanceof DossierError) {
      console.error(`Dossier build rejected [${error.limit ?? 'validation'}]: ${error.message}`);
      process.exitCode = 1;
      return;
    }
    throw error;
  }
}

packageEntry();
