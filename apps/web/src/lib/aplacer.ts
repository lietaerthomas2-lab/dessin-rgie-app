// Symboles ajoutés depuis l'unifilaire : ils existent dans le projet mais n'ont pas encore de place sur le plan.
import type { Element, Id, Point, Projet } from '@dessin-rgie/core';

export function elementsAPlacer(p: Projet, etageId?: Id): Element[] {
  return Object.values(p.elements).filter((e) => e.aPlacer === true && (etageId === undefined || e.etageId === etageId));
}

/**
 * Position provisoire d'un symbole à placer : au centre du dessin de l'étage, les suivants décalés pour
 * qu'ils ne se superposent pas.
 */
export function positionParDefaut(p: Projet, etageId: Id): Point {
  const pts: Point[] = [];
  for (const m of Object.values(p.murs)) if (m.etageId === etageId) pts.push(m.a, m.b);
  for (const e of Object.values(p.elements)) if (e.etageId === etageId && e.aPlacer !== true) pts.push(e.position);
  const centre =
    pts.length === 0
      ? { x: 2000, y: 2000 }
      : {
          x: (Math.min(...pts.map((q) => q.x)) + Math.max(...pts.map((q) => q.x))) / 2,
          y: (Math.min(...pts.map((q) => q.y)) + Math.max(...pts.map((q) => q.y))) / 2,
        };
  const n = elementsAPlacer(p, etageId).length;
  return { x: Math.round(centre.x + (n % 8) * 350), y: Math.round(centre.y + Math.floor(n / 8) * 350) };
}
