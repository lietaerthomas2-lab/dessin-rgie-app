// Lance les scénarios l'un après l'autre. Nécessite `npm run build` (fait par `npm run e2e`).
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = dirname(fileURLToPath(import.meta.url));
let echecs = 0;
for (const f of ['souris.mjs', 'ouvrages.mjs', 'circuits.mjs', 'unifilaire.mjs', 'edition.mjs', 'tableau.mjs', 'canevas.mjs', 'symboles.mjs', 'elevations.mjs', 'dossier.mjs', 'coffrets.mjs', 'schema-unique.mjs', 'guide.mjs', 'studio-outils.mjs', 'coffret-manuel.mjs', 'tactile.mjs', 'hors-ligne.mjs']) {
  console.log(`\n== ${f}`);
  const r = spawnSync(process.execPath, [join(ici, f)], { stdio: 'inherit', timeout: 120000 });
  if (r.status !== 0) echecs++;
}
console.log(echecs === 0 ? '\nTous les scénarios passent.' : `\n${echecs} scénario(s) en échec.`);
process.exit(echecs === 0 ? 0 : 1);
