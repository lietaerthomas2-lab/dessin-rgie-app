import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import {
  appliquer,
  construireBibliotheque,
  creerProjetVide,
  validerSymbole,
} from '../src/index.ts';
import type { Bibliotheque, Commande, Element, Mur, Projet, Symbole } from '../src/index.ts';

const DOSSIER_SYMBOLES = join(fileURLToPath(new URL('.', import.meta.url)), '../../symbols/data');

/** Charge la vraie bibliothèque de symboles du dépôt. */
export function chargerBibliothequeDuDepot(): Bibliotheque {
  const symboles: Symbole[] = [];
  for (const f of readdirSync(DOSSIER_SYMBOLES).filter((n) => n.endsWith('.json'))) {
    const r = validerSymbole(JSON.parse(readFileSync(join(DOSSIER_SYMBOLES, f), 'utf8')));
    if (!r.ok) throw new Error(`${f} : ${r.erreurs.join(', ')}`);
    symboles.push(r.symbole);
  }
  return construireBibliotheque(symboles);
}

export const bib = chargerBibliothequeDuDepot();

export function appliquerTout(p: Projet, commandes: Commande[]): Projet {
  return commandes.reduce(appliquer, p);
}

export const mur = (id: string, ax: number, ay: number, bx: number, by: number): Mur => ({
  id,
  etageId: 'rdc',
  a: { x: ax, y: ay },
  b: { x: bx, y: by },
  epaisseurMm: 200,
});

export const element = (
  id: string,
  symboleId: string,
  x: number,
  y: number,
  extra: Partial<Element> = {},
): Element => ({
  id,
  etageId: 'rdc',
  symboleId,
  position: { x, y },
  rotationDeg: 0,
  hauteurCm: 30,
  ...extra,
});

export const projetVide = (): Projet => creerProjetVide({ titre: 'Test' });

export function proche(a: number, b: number, tolerance = 1e-6): boolean {
  return Math.abs(a - b) <= tolerance;
}
