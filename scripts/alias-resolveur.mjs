import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve as chemin } from 'node:path';

const racine = fileURLToPath(new URL('..', import.meta.url));
const cible = pathToFileURL(chemin(racine, 'packages/core/src/index.ts')).href;

export async function resolve(specifier, contexte, suivant) {
  if (specifier === '@dessin-rgie/core') return { url: cible, shortCircuit: true };
  return suivant(specifier, contexte);
}
