// Assemble le dossier « portable/ » : application construite + lanceur Windows sans installation.
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const racine = join(dirname(fileURLToPath(import.meta.url)), '..');
execFileSync(process.execPath, [join(racine, 'apps/web/scripts/build.mjs')], { stdio: 'inherit', cwd: racine });
const sortie = join(racine, 'portable');
rmSync(sortie, { recursive: true, force: true });
mkdirSync(sortie, { recursive: true });
cpSync(join(racine, 'apps/web/dist'), join(sortie, 'application'), { recursive: true });
cpSync(join(racine, 'lancer'), sortie, { recursive: true });
console.log('Dossier prêt :', sortie, '(zippez-le et donnez-le tel quel)');
