// Accrochage magnétique. Priorité : points d'accroche de symboles > extrémités de murs > murs.
// Le rayon est fourni par l'appelant (plus large au doigt qu'au stylet).
import type { Bibliotheque } from '../model/symbole.ts';
import type { Extremite, Id, Point, Projet } from '../model/types.ts';
import { distance, positionPointAccroche, projeterSurSegment } from './geometrie.ts';

export type CibleAccroche =
  | { type: 'symbole'; elementId: Id; pointId: string }
  | { type: 'extremite_mur'; murId: Id; extremite: 'a' | 'b' }
  | { type: 'mur'; murId: Id; t: number };

export interface Accroche {
  point: Point;
  cible: CibleAccroche;
  distance: number;
}

function meilleur(candidats: Accroche[], rayonMm: number): Accroche | null {
  let best: Accroche | null = null;
  for (const c of candidats) {
    if (c.distance <= rayonMm && (best === null || c.distance < best.distance)) best = c;
  }
  return best;
}

export function trouverAccroche(
  p: Projet,
  bib: Bibliotheque,
  etageId: Id,
  position: Point,
  rayonMm: number,
  exclureElements: readonly Id[] = [],
): Accroche | null {
  const symboles: Accroche[] = [];
  for (const el of Object.values(p.elements)) {
    if (el.etageId !== etageId || exclureElements.includes(el.id)) continue;
    const sym = bib.get(el.symboleId);
    if (sym === undefined) continue;
    for (const pa of sym.pointsAccroche) {
      const point = positionPointAccroche(el, sym, pa.id);
      symboles.push({
        point,
        distance: distance(position, point),
        cible: { type: 'symbole', elementId: el.id, pointId: pa.id },
      });
    }
  }
  const trouveSymbole = meilleur(symboles, rayonMm);
  if (trouveSymbole) return trouveSymbole;

  const extremites: Accroche[] = [];
  const surMurs: Accroche[] = [];
  for (const mur of Object.values(p.murs)) {
    if (mur.etageId !== etageId) continue;
    extremites.push(
      {
        point: mur.a,
        distance: distance(position, mur.a),
        cible: { type: 'extremite_mur', murId: mur.id, extremite: 'a' },
      },
      {
        point: mur.b,
        distance: distance(position, mur.b),
        cible: { type: 'extremite_mur', murId: mur.id, extremite: 'b' },
      },
    );
    const proj = projeterSurSegment(position, mur.a, mur.b);
    surMurs.push({
      point: proj.point,
      distance: proj.distance,
      cible: { type: 'mur', murId: mur.id, t: proj.t },
    });
  }
  return meilleur(extremites, rayonMm) ?? meilleur(surMurs, rayonMm);
}

/** Convertit un accrochage en extrémité de liaison durable (qui suivra les déplacements). */
export function extremiteDepuisAccroche(a: Accroche): Extremite {
  switch (a.cible.type) {
    case 'symbole':
      return { type: 'symbole', elementId: a.cible.elementId, pointId: a.cible.pointId };
    case 'extremite_mur':
      return { type: 'mur', murId: a.cible.murId, t: a.cible.extremite === 'a' ? 0 : 1 };
    case 'mur':
      return { type: 'mur', murId: a.cible.murId, t: a.cible.t };
  }
}
