import type { FaceMur, Symbole } from '../model/symbole.ts';
import type { Id, Point, Projet } from '../model/types.ts';
import { projeterSurSegment } from './geometrie.ts';

export interface PoseContreMur {
  /** Position de l'ancre du symbole (mm monde), décalée de l'axe du mur */
  point: Point;
  murId: Id;
  /** Rotation à appliquer pour que la face du symbole soit collée au mur (degrés, entier) */
  rotationDeg: number;
  /** Position le long du mur, de 0 à 1 */
  t: number;
}

/** Angle (degrés) de la direction locale « vers le mur » du symbole, pour chaque face. */
const ANGLE_FACE: Record<FaceMur, number> = { droite: 0, bas: 90, gauche: 180, haut: 270 };

/** Distance entre l'ancre et le bord du dessin, du côté de la face collée au mur. */
function retraitFace(s: Symbole, face: FaceMur): number {
  switch (face) {
    case 'bas':
      return s.tailleMm.h - s.ancre.y;
    case 'haut':
      return s.ancre.y;
    case 'gauche':
      return s.ancre.x;
    case 'droite':
      return s.tailleMm.w - s.ancre.x;
  }
}

/**
 * Pose un symbole CONTRE un mur : du côté où se trouve le curseur, avec sa face collée à la surface
 * du mur (et non sur son axe), orienté en conséquence. Renvoie null si le symbole n'est pas fixé
 * sur un mur (`faceMur` absent) ou si aucun mur n'est assez proche.
 * `rayonMm` se mesure depuis la surface du mur.
 */
export function poserContreMur(
  p: Projet,
  etageId: Id,
  curseur: Point,
  rayonMm: number,
  symbole: Symbole,
): PoseContreMur | null {
  const face = symbole.faceMur;
  if (face === undefined) return null;

  let meilleur: { mur: Projet['murs'][string]; proj: ReturnType<typeof projeterSurSegment>; ecart: number } | null = null;
  for (const mur of Object.values(p.murs)) {
    if (mur.etageId !== etageId) continue;
    const proj = projeterSurSegment(curseur, mur.a, mur.b);
    const ecart = proj.distance - mur.epaisseurMm / 2; // distance à la surface du mur
    if (ecart > rayonMm) continue;
    if (meilleur === null || ecart < meilleur.ecart) meilleur = { mur, proj, ecart };
  }
  if (meilleur === null) return null;

  const { mur, proj } = meilleur;
  const dx = mur.b.x - mur.a.x;
  const dy = mur.b.y - mur.a.y;
  const longueur = Math.hypot(dx, dy);
  if (longueur === 0) return null;
  const ux = dx / longueur;
  const uy = dy / longueur;

  // Côté du curseur : normale (-uy, ux) si le produit vectoriel est positif, sinon l'opposée.
  const produit = dx * (curseur.y - mur.a.y) - dy * (curseur.x - mur.a.x);
  const cote = produit >= 0 ? 1 : -1;
  const sx = -uy * cote;
  const sy = ux * cote;

  const decalage = mur.epaisseurMm / 2 + retraitFace(symbole, face);
  const point = {
    x: Math.round(proj.point.x + sx * decalage),
    y: Math.round(proj.point.y + sy * decalage),
  };
  // La direction « vers le mur » du symbole (angle ANGLE_FACE avant rotation) doit pointer vers -s.
  const versMur = (Math.atan2(-sy, -sx) * 180) / Math.PI;
  const rotationDeg = Math.round((((versMur - ANGLE_FACE[face]) % 360) + 360) % 360) % 360;
  return { point, murId: mur.id, rotationDeg, t: proj.t };
}
