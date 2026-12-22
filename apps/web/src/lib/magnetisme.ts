import { distance } from '@dessin-rgie/core';
import type { Accroche, Point } from '@dessin-rgie/core';

export interface OptionsMagnetisme {
  /** Pas de la grille en mm, ou null pour la désactiver */
  grilleMm: number | null;
  orthoActif: boolean;
  /** Écart d'angle toléré autour de l'horizontale/verticale */
  orthoToleranceDeg: number;
}

export interface PointMagnetique {
  point: Point;
  accroche: Accroche | null;
  /** true si le tracé a été verrouillé à l'horizontale ou à la verticale */
  ortho: boolean;
}

/**
 * Ordre de priorité : accrochage (symbole, extrémité ou mur) > orthogonal > grille.
 * `depart` est le premier point du mur en cours (null si on n'en trace pas).
 */
export function pointMagnetique(
  p: Point,
  depart: Point | null,
  accroche: Accroche | null,
  opts: OptionsMagnetisme,
): PointMagnetique {
  if (accroche !== null) return { point: accroche.point, accroche, ortho: false };

  let { x, y } = p;
  let verrouX = false;
  let verrouY = false;
  if (depart !== null && opts.orthoActif) {
    const dx = x - depart.x;
    const dy = y - depart.y;
    if (Math.hypot(dx, dy) > 1e-6) {
      const angle = (Math.abs((Math.atan2(dy, dx) * 180) / Math.PI) % 90) || 0;
      const ecart = Math.min(angle, 90 - angle);
      if (ecart <= opts.orthoToleranceDeg) {
        if (Math.abs(dy) < Math.abs(dx)) {
          y = depart.y;
          verrouY = true;
        } else {
          x = depart.x;
          verrouX = true;
        }
      }
    }
  }
  if (opts.grilleMm !== null) {
    const g = opts.grilleMm;
    if (!verrouX) x = Math.round(x / g) * g;
    if (!verrouY) y = Math.round(y / g) * g;
  }
  return { point: { x, y }, accroche: null, ortho: verrouX || verrouY };
}

export function longueurMur(a: Point, b: Point): number {
  return distance(a, b);
}

/** « 3,45 m » */
export function formaterLongueur(mm: number): string {
  return `${(mm / 1000).toLocaleString('fr-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} m`;
}
