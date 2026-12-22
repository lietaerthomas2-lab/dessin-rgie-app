// Valeurs par défaut des portes, fenêtres et escaliers posés (tailles courantes, modifiables ensuite).
import type { Escalier, Id, Ouverture, Point, PoseOuverture, TypeOuverture } from '@dessin-rgie/core';

export const DEFAUTS_OUVERTURE: Record<TypeOuverture, { largeurMm: number; hauteurMm: number; allegeMm: number }> = {
  porte: { largeurMm: 900, hauteurMm: 2040, allegeMm: 0 },
  fenetre: { largeurMm: 1200, hauteurMm: 1200, allegeMm: 900 },
  baie: { largeurMm: 1000, hauteurMm: 2100, allegeMm: 0 },
};

export const DEFAUTS_ESCALIER = { largeurMm: 900, longueurMm: 3000, nbMarches: 14 };

export function nouvelleOuverture(
  type: TypeOuverture,
  etageId: Id,
  pose: PoseOuverture,
  id: Id,
): Ouverture {
  return {
    id,
    etageId,
    murId: pose.murId,
    type,
    distanceMm: pose.distanceMm,
    cote: pose.cote,
    charniere: 'gauche',
    ...DEFAUTS_OUVERTURE[type],
  };
}

export const DEFAUTS_COLIMACON = { diametreMm: 1600, nbMarches: 12 };

export function nouvelEscalier(etageId: Id, position: Point, id: Id, forme: 'droit' | 'colimacon' = 'droit'): Escalier {
  if (forme === 'colimacon') {
    const d = DEFAUTS_COLIMACON.diametreMm;
    return { id, etageId, position, rotationDeg: 0, largeurMm: d, longueurMm: d, nbMarches: DEFAUTS_COLIMACON.nbMarches, forme: 'colimacon', sens: 1 };
  }
  return { id, etageId, position, rotationDeg: 0, ...DEFAUTS_ESCALIER };
}
