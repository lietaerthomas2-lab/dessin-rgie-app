// Lit packages/symbols (JSON + SVG) et écrit src/generated/symboles.ts.
// Les SVG sont insérés tels quels dans la page : on refuse tout ce qui pourrait exécuter du code.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ici = dirname(fileURLToPath(import.meta.url));
const dossier = join(ici, '../../../packages/symbols');
const sortie = join(ici, '../src/generated/symboles.ts');

const INTERDIT = [/<script/i, /\son[a-z]+\s*=/i, /javascript:/i, /<foreignObject/i, /<iframe/i, /<use[^>]+href=["'](?!#)/i];

export function genererSymboles() {
  const fichiers = readdirSync(join(dossier, 'data')).filter((f) => f.endsWith('.json')).sort();
  const symboles = fichiers.map((f) => {
    const donnees = JSON.parse(readFileSync(join(dossier, 'data', f), 'utf8'));
    const svg = readFileSync(join(dossier, 'svg', donnees.svg), 'utf8');
    for (const motif of INTERDIT) {
      if (motif.test(svg)) throw new Error(`SVG refusé (${donnees.svg}) : contenu non autorisé ${motif}`);
    }
    let svgUni = null;
    if (donnees.unifilaire) {
      svgUni = readFileSync(join(dossier, 'svg-uni', donnees.unifilaire.svg), 'utf8');
      for (const motif of INTERDIT) {
        if (motif.test(svgUni)) throw new Error(`SVG refusé (${donnees.unifilaire.svg}) : contenu non autorisé ${motif}`);
      }
    }
    return { donnees, svg, svgUni };
  });
  mkdirSync(dirname(sortie), { recursive: true });
  writeFileSync(
    sortie,
    `// FICHIER GÉNÉRÉ par scripts/generer-symboles.mjs — ne pas modifier à la main.\n` +
      `export const SYMBOLES_BRUTS: { donnees: unknown; svg: string; svgUni: string | null }[] = ${JSON.stringify(symboles, null, 2)};\n`,
  );
  return symboles.length;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  console.log(`${genererSymboles()} symboles générés`);
}
