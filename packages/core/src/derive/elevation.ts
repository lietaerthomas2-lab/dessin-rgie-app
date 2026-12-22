// Élévations : vue d'une face de mur, calculée depuis le plan.
// Le plan reste la source de vérité : déplacer un symbole dans l'élévation déplace l'élément du plan.
import { poserContreMur } from '../geometry/pose.ts';
import type { Bibliotheque } from '../model/symbole.ts';
import type { Elevation, Etage, Id, Mur, PasseCable, Point, Projet, TypeOuverture } from '../model/types.ts';
import { etiquettesElements, lettresCircuits } from './unifilaire.ts';

export const HAUTEUR_PLAFOND_DEFAUT_MM = 2500;

export const hauteurPlafondMm = (e: Etage | undefined): number => e?.hauteurPlafondMm ?? HAUTEUR_PLAFOND_DEFAUT_MM;

export interface ElementVu {
  elementId: Id;
  symboleId: string;
  /** Position horizontale de l'axe du symbole, mm depuis le bord gauche de la vue */
  x: number;
  /** Hauteur de pose, mm depuis le sol */
  y: number;
  etiquette?: string;
}

export interface OuvertureVue {
  id: Id;
  type: TypeOuverture;
  /** Bord gauche, mm depuis le bord gauche de la vue */
  x: number;
  largeurMm: number;
  hauteurMm: number;
  allegeMm: number;
}

/** Cote horizontale : segment entre deux repères de la vue. */
export interface CoteVue {
  x0: number;
  x1: number;
  mm: number;
}

/** Passage de câbles tel que dessiné dans la vue, avec la lettre de son circuit. */
export interface PasseVue extends PasseCable {
  lettre?: string;
}

export interface VueElevation {
  elevation: Elevation;
  mur: Mur;
  longueurMm: number;
  hauteurMm: number;
  elements: ElementVu[];
  ouvertures: OuvertureVue[];
  cotes: CoteVue[];
  passes: PasseVue[];
}

interface Repere {
  u: Point;
  n: Point;
  longueur: number;
}

function repere(m: Mur): Repere | null {
  const dx = m.b.x - m.a.x;
  const dy = m.b.y - m.a.y;
  const longueur = Math.hypot(dx, dy);
  if (longueur === 0) return null;
  const u = { x: dx / longueur, y: dy / longueur };
  return { u, n: { x: -u.y, y: u.x }, longueur };
}

/** Abscisse d'un point du mur (mm depuis `a`) → abscisse dans la vue (vu depuis `cote`, de gauche à droite). */
export const xDepuisAbscisse = (t: number, longueur: number, cote: 1 | -1): number => (cote === 1 ? t : longueur - t);
/** Inverse : abscisse dans la vue → abscisse le long du mur. */
export const abscisseDepuisX = xDepuisAbscisse;

/** Côté (1 ou -1) d'un point par rapport au mur. */
export function coteDuPoint(m: Mur, pt: Point): 1 | -1 {
  const r = repere(m);
  if (r === null) return 1;
  return (pt.x - m.a.x) * r.n.x + (pt.y - m.a.y) * r.n.y >= 0 ? 1 : -1;
}

/** Calcule la vue ; null si le mur n'existe plus. */
export function calculerElevation(p: Projet, e: Elevation): VueElevation | null {
  const mur = p.murs[e.murId];
  if (mur === undefined) return null;
  const r = repere(mur);
  if (r === null) return null;
  const etiquettes = etiquettesElements(p);
  const elements: ElementVu[] = [];
  for (const el of Object.values(p.elements)) {
    if (el.murId !== mur.id) continue;
    if (coteDuPoint(mur, el.position) !== e.cote) continue;
    const t = (el.position.x - mur.a.x) * r.u.x + (el.position.y - mur.a.y) * r.u.y;
    const x = xDepuisAbscisse(Math.min(Math.max(t, 0), r.longueur), r.longueur, e.cote);
    const etiquette = etiquettes.get(el.id);
    elements.push({ elementId: el.id, symboleId: el.symboleId, x, y: el.hauteurCm * 10, ...(etiquette !== undefined && { etiquette }) });
  }
  elements.sort((a, b) => a.x - b.x);
  const ouvertures: OuvertureVue[] = [];
  for (const o of Object.values(p.ouvertures)) {
    if (o.murId !== mur.id) continue;
    const centre = xDepuisAbscisse(o.distanceMm, r.longueur, e.cote);
    ouvertures.push({ id: o.id, type: o.type, x: centre - o.largeurMm / 2, largeurMm: o.largeurMm, hauteurMm: o.hauteurMm, allegeMm: o.allegeMm });
  }
  ouvertures.sort((a, b) => a.x - b.x);
  // cotes : chaîne de distances entre les repères (angles du mur, bords des ouvertures, axes des symboles)
  const reperes = new Set<number>([0, Math.round(r.longueur)]);
  for (const o of ouvertures) {
    reperes.add(Math.round(o.x));
    reperes.add(Math.round(o.x + o.largeurMm));
  }
  for (const el of elements) reperes.add(Math.round(el.x));
  const xs = [...reperes].filter((x) => x >= 0 && x <= Math.round(r.longueur)).sort((a, b) => a - b);
  const cotes: CoteVue[] = [];
  for (let i = 0; i + 1 < xs.length; i += 1) {
    const mm = (xs[i + 1] as number) - (xs[i] as number);
    if (mm >= 50) cotes.push({ x0: xs[i] as number, x1: xs[i + 1] as number, mm });
  }
  return {
    elevation: e,
    mur,
    longueurMm: r.longueur,
    hauteurMm: hauteurPlafondMm(p.etages[e.etageId]),
    elements,
    ouvertures,
    cotes,
    passes: (e.passes ?? []).map((ps) => {
      const lettre = ps.circuitId === undefined ? undefined : lettresCircuits(p).get(ps.circuitId);
      return { ...ps, ...(lettre !== undefined && { lettre }) };
    }),
  };
}

/** Une élévation pour chaque face de mur qui porte au moins un symbole et qui n'a pas encore de vue. */
export function elevationsAGenerer(p: Projet): Elevation[] {
  const existantes = new Set(Object.values(p.elevations ?? {}).map((e) => `${e.murId}:${e.cote}`));
  const trouvees = new Map<string, Elevation>();
  for (const el of Object.values(p.elements)) {
    const mur = el.murId !== undefined ? p.murs[el.murId] : undefined;
    if (mur === undefined) continue;
    const cote = coteDuPoint(mur, el.position);
    const cle = `${mur.id}:${cote}`;
    if (existantes.has(cle) || trouvees.has(cle)) continue;
    trouvees.set(cle, { id: `ev-${mur.id}-${cote === 1 ? 'p' : 'm'}`, etageId: mur.etageId, murId: mur.id, cote, nom: '' });
  }
  // noms numérotés par étage, dans l'ordre des murs
  const ordreMurs = Object.keys(p.murs);
  const liste = [...trouvees.values()].sort((a, b) => ordreMurs.indexOf(a.murId) - ordreMurs.indexOf(b.murId) || b.cote - a.cote);
  const compte = Object.keys(p.elevations ?? {}).length;
  return liste.map((e, i) => ({ ...e, nom: `Élévation ${compte + i + 1}` }));
}

export interface PoseElevation {
  position: Point;
  rotationDeg: number;
  murId: Id;
}

/**
 * Position sur le plan pour un symbole placé dans la vue à l'abscisse `x` (mm).
 * Le symbole se colle contre le mur, du bon côté, comme à la pose sur le plan.
 */
export function poseDepuisElevation(p: Projet, e: Elevation, bib: Bibliotheque, symboleId: string, x: number): PoseElevation | null {
  const mur = p.murs[e.murId];
  const symbole = bib.get(symboleId);
  if (mur === undefined || symbole === undefined) return null;
  const r = repere(mur);
  if (r === null) return null;
  const t = Math.min(Math.max(abscisseDepuisX(x, r.longueur, e.cote), 0), r.longueur);
  const surface = mur.epaisseurMm / 2 + 1;
  const curseur = { x: mur.a.x + r.u.x * t + r.n.x * e.cote * surface, y: mur.a.y + r.u.y * t + r.n.y * e.cote * surface };
  const pose = poserContreMur(p, e.etageId, curseur, 50, symbole);
  if (pose !== null && pose.murId === mur.id) return { position: pose.point, rotationDeg: pose.rotationDeg, murId: mur.id };
  // symbole sans face de pose : posé à la verticale du curseur, sans rotation
  return { position: { x: Math.round(curseur.x), y: Math.round(curseur.y) }, rotationDeg: 0, murId: mur.id };
}

/** Nouvelle position de l'élément déplacé le long du mur : on garde sa distance à l'axe du mur. */
export function deplacerLeLongDuMur(p: Projet, e: Elevation, elementId: Id, x: number): Point | null {
  const mur = p.murs[e.murId];
  const el = p.elements[elementId];
  if (mur === undefined || el === undefined) return null;
  const r = repere(mur);
  if (r === null) return null;
  const perp = (el.position.x - mur.a.x) * r.n.x + (el.position.y - mur.a.y) * r.n.y;
  const t = Math.min(Math.max(abscisseDepuisX(x, r.longueur, e.cote), 0), r.longueur);
  return { x: Math.round(mur.a.x + r.u.x * t + r.n.x * perp), y: Math.round(mur.a.y + r.u.y * t + r.n.y * perp) };
}

/** Distance (mm) du centre d'une ouverture à l'extrémité `a` du mur, pour un centre placé à l'abscisse `xCentre` de la vue. */
export function distanceOuvertureDepuisX(p: Projet, e: Elevation, xCentre: number): number | null {
  const mur = p.murs[e.murId];
  const r = mur !== undefined ? repere(mur) : null;
  if (r === null) return null;
  return Math.round(abscisseDepuisX(xCentre, r.longueur, e.cote));
}

/** Échelles normalisées (1:N), de la plus grande à la plus petite. */
export const ECHELLES = [5, 10, 20, 25, 50, 75, 100, 125, 150, 200, 250, 300, 400, 500] as const;

/** Plus grande échelle normalisée (plus petit N) pour laquelle `largeurMm × hauteurMm` tient dans `dispoMm`. */
export function echelleQuiTient(largeurMm: number, hauteurMm: number, dispoLargeurMm: number, dispoHauteurMm: number): number {
  for (const n of ECHELLES) if (largeurMm / n <= dispoLargeurMm && hauteurMm / n <= dispoHauteurMm) return n;
  return ECHELLES[ECHELLES.length - 1] as number;
}
