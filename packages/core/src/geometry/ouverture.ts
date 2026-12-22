import type { Id, Mur, Ouverture, Point, Projet } from '../model/types.ts';
import { projeterSurSegment } from './geometrie.ts';

const TOLERANCE_MM = 0.5;

export function longueurDuMur(m: Mur): number {
  return Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y);
}

/** L'ouverture (centre + largeur) tient-elle entièrement sur le mur ? */
export function ouvertureTient(mur: Mur, distanceMm: number, largeurMm: number): boolean {
  return (
    distanceMm - largeurMm / 2 >= -TOLERANCE_MM &&
    distanceMm + largeurMm / 2 <= longueurDuMur(mur) + TOLERANCE_MM
  );
}

/** Deux ouvertures d'un même mur se chevauchent-elles ? (se toucher est permis) */
export function ouverturesSeChevauchent(
  a: Pick<Ouverture, 'distanceMm' | 'largeurMm'>,
  b: Pick<Ouverture, 'distanceMm' | 'largeurMm'>,
): boolean {
  return Math.abs(a.distanceMm - b.distanceMm) < (a.largeurMm + b.largeurMm) / 2 - TOLERANCE_MM;
}

export interface GeometrieOuverture {
  debut: Point;
  fin: Point;
  centre: Point;
  /** Direction du mur (a → b), unitaire */
  u: Point;
  /** Normale unitaire du côté où s'ouvre la porte (dépend de `cote`) */
  normale: Point;
  epaisseurMm: number;
}

/** Position réelle de l'ouverture sur le plan (pour le dessin, les élévations, les calculs). */
export function geometrieOuverture(mur: Mur, o: Ouverture): GeometrieOuverture {
  const longueur = longueurDuMur(mur) || 1;
  const ux = (mur.b.x - mur.a.x) / longueur;
  const uy = (mur.b.y - mur.a.y) / longueur;
  const en = (d: number): Point => ({ x: mur.a.x + ux * d, y: mur.a.y + uy * d });
  return {
    debut: en(o.distanceMm - o.largeurMm / 2),
    fin: en(o.distanceMm + o.largeurMm / 2),
    centre: en(o.distanceMm),
    u: { x: ux, y: uy },
    normale: { x: -uy * o.cote, y: ux * o.cote },
    epaisseurMm: mur.epaisseurMm,
  };
}

export interface PoseOuverture {
  murId: Id;
  distanceMm: number;
  cote: 1 | -1;
}

/**
 * Où poser une ouverture de cette largeur si l'utilisateur pointe `curseur` ? Mur le plus proche
 * (distance mesurée depuis sa surface), position ramenée pour que l'ouverture tienne sur le mur,
 * côté d'ouverture = côté du curseur. Null si aucun mur proche ou mur trop court.
 */
export function poserOuverture(
  p: Projet,
  etageId: Id,
  curseur: Point,
  rayonMm: number,
  largeurMm: number,
): PoseOuverture | null {
  let meilleur: { mur: Mur; distanceMm: number; ecart: number } | null = null;
  for (const mur of Object.values(p.murs)) {
    if (mur.etageId !== etageId) continue;
    const longueur = longueurDuMur(mur);
    if (longueur < largeurMm) continue;
    const proj = projeterSurSegment(curseur, mur.a, mur.b);
    const ecart = proj.distance - mur.epaisseurMm / 2;
    if (ecart > rayonMm) continue;
    if (meilleur === null || ecart < meilleur.ecart) {
      const centre = Math.min(Math.max(proj.t * longueur, largeurMm / 2), longueur - largeurMm / 2);
      meilleur = { mur, distanceMm: Math.round(centre), ecart };
    }
  }
  if (meilleur === null) return null;
  const { mur, distanceMm } = meilleur;
  const produit =
    (mur.b.x - mur.a.x) * (curseur.y - mur.a.y) - (mur.b.y - mur.a.y) * (curseur.x - mur.a.x);
  return { murId: mur.id, distanceMm, cote: produit >= 0 ? 1 : -1 };
}
