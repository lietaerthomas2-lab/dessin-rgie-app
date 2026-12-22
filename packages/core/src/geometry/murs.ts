import type { Commande } from '../commands/commandes.ts';
import type { Id, Point, Projet } from '../model/types.ts';
import { longueurDuMur } from './ouverture.ts';

const meme = (p: Point, q: Point): boolean => Math.abs(p.x - q.x) < 1e-6 && Math.abs(p.y - q.y) < 1e-6;
const rond = (n: number): number => Math.round(n * 10) / 10;

/**
 * Commandes pour déplacer un mur, allonger/raccourcir une extrémité ou le faire pivoter, en emmenant
 * avec lui ses portes/fenêtres/baies et les symboles posés contre lui.
 * - une seule extrémité bouge : le reste garde sa distance à l'extrémité qui ne bouge pas ;
 * - les deux bougent (déplacement du mur) : tout suit.
 * Renvoie [] si rien ne change.
 */
export function commandesDeplacerMur(p: Projet, murId: Id, a: Point, b: Point): Commande[] {
  const mur = p.murs[murId];
  if (mur === undefined) return [];
  const aBouge = !meme(mur.a, a);
  const bBouge = !meme(mur.b, b);
  if (!aBouge && !bBouge) return [];

  const ancienneLongueur = longueurDuMur(mur) || 1;
  const nouveauMur = { ...mur, a, b };
  const nouvelleLongueur = longueurDuMur(nouveauMur) || 1;
  const ux0 = (mur.b.x - mur.a.x) / ancienneLongueur;
  const uy0 = (mur.b.y - mur.a.y) / ancienneLongueur;
  const ux1 = (b.x - a.x) / nouvelleLongueur;
  const uy1 = (b.y - a.y) / nouvelleLongueur;
  const deltaAngle = (Math.atan2(uy1, ux1) - Math.atan2(uy0, ux0)) * (180 / Math.PI);

  /** Nouvelle abscisse d'un point d'abscisse `s` (depuis a) selon l'extrémité qui reste fixe. */
  const nouvelleAbscisse = (s: number): number => {
    if (aBouge && !bBouge) return s + (nouvelleLongueur - ancienneLongueur);
    if (bBouge && !aBouge) return s;
    return Math.abs(nouvelleLongueur - ancienneLongueur) < 1e-6 ? s : (s * nouvelleLongueur) / ancienneLongueur;
  };

  const ouvertures = Object.values(p.ouvertures).filter((o) => o.murId === murId);
  const decalage = nouvelleAbscisse(0);
  const commandesOuvertures: Commande[] = [...ouvertures]
    .sort((x, y) => (decalage > 0 ? y.distanceMm - x.distanceMm : x.distanceMm - y.distanceMm))
    .map((o): Commande => ({ type: 'deplacerOuverture', id: o.id, distanceMm: rond(nouvelleAbscisse(o.distanceMm)) }))
    .filter((c) => c.type === 'deplacerOuverture' && c.distanceMm !== ouvertures.find((o) => o.id === c.id)?.distanceMm);

  const commandesElements: Commande[] = [];
  for (const el of Object.values(p.elements)) {
    if (el.murId !== murId) continue;
    const dx = el.position.x - mur.a.x;
    const dy = el.position.y - mur.a.y;
    const s = dx * ux0 + dy * uy0;
    const d = -dx * uy0 + dy * ux0; // décalage perpendiculaire (normale (-uy, ux))
    const s2 = Math.min(nouvelleLongueur, Math.max(0, nouvelleAbscisse(s)));
    commandesElements.push({
      type: 'deplacerElement',
      id: el.id,
      position: { x: rond(a.x + ux1 * s2 - uy1 * d), y: rond(a.y + uy1 * s2 + ux1 * d) },
      rotationDeg: el.rotationDeg + deltaAngle,
      murId,
    });
  }

  const deplacer: Commande = { type: 'deplacerMur', id: murId, a, b };
  const ordre =
    nouvelleLongueur >= ancienneLongueur
      ? [deplacer, ...commandesOuvertures, ...commandesElements]
      : [...commandesOuvertures, deplacer, ...commandesElements];
  return ordre;
}

/** Nouvelle extrémité `b` pour donner au mur la longueur demandée (a reste en place). */
export function extremiteALongueur(p: Projet, murId: Id, longueurMm: number): Point | null {
  const mur = p.murs[murId];
  if (mur === undefined) return null;
  const l = longueurDuMur(mur);
  if (l === 0 || !(longueurMm > 0)) return null;
  return {
    x: Math.round(mur.a.x + ((mur.b.x - mur.a.x) / l) * longueurMm),
    y: Math.round(mur.a.y + ((mur.b.y - mur.a.y) / l) * longueurMm),
  };
}

/** Un objet du plan désigné pour une action de groupe (déplacer, pivoter, supprimer). */
export interface CleObjet {
  type: 'element' | 'mur' | 'ouverture' | 'escalier';
  id: Id;
}

/** Centre (moyenne des points de référence) d'un groupe d'objets. */
export function centreDuGroupe(p: Projet, cles: CleObjet[]): Point {
  const pts: Point[] = [];
  for (const c of cles) {
    if (c.type === 'mur') {
      const m = p.murs[c.id];
      if (m !== undefined) pts.push(m.a, m.b);
    } else if (c.type === 'element') {
      const e = p.elements[c.id];
      if (e !== undefined) pts.push(e.position);
    } else if (c.type === 'escalier') {
      const e = p.escaliers[c.id];
      if (e !== undefined) pts.push(e.position);
    }
  }
  if (pts.length === 0) return { x: 0, y: 0 };
  const xs = pts.map((q) => q.x);
  const ys = pts.map((q) => q.y);
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
}

/**
 * Commandes qui appliquent une même transformation (translation ou rotation) à un groupe :
 * `f` transforme un point, `deltaDeg` est l'angle ajouté aux objets orientés.
 * Les portes/fenêtres suivent leur mur ; les symboles posés contre un mur sélectionné aussi.
 */
export function commandesTransformerGroupe(
  p: Projet,
  cles: CleObjet[],
  f: (q: Point) => Point,
  deltaDeg: number,
): Commande[] {
  const murs = new Set(cles.filter((c) => c.type === 'mur' && c.id in p.murs).map((c) => c.id));
  const commandes: Commande[] = [];
  for (const id of murs) {
    const m = p.murs[id];
    if (m !== undefined) commandes.push(...commandesDeplacerMur(p, id, f(m.a), f(m.b)));
  }
  for (const c of cles) {
    if (c.type === 'element') {
      const e = p.elements[c.id];
      if (e === undefined || (e.murId !== undefined && murs.has(e.murId))) continue;
      const q = f(e.position);
      commandes.push({
        type: 'deplacerElement',
        id: e.id,
        position: { x: Math.round(q.x), y: Math.round(q.y) },
        rotationDeg: e.rotationDeg + deltaDeg,
        murId: null,
      });
    } else if (c.type === 'escalier') {
      const e = p.escaliers[c.id];
      if (e === undefined) continue;
      const q = f(e.position);
      commandes.push({
        type: 'deplacerEscalier',
        id: e.id,
        position: { x: Math.round(q.x), y: Math.round(q.y) },
        rotationDeg: e.rotationDeg + deltaDeg,
      });
    }
  }
  return commandes;
}

/** Commandes de suppression d'un groupe (les ouvertures d'un mur supprimé partent avec lui). */
export function commandesSupprimerGroupe(p: Projet, cles: CleObjet[]): Commande[] {
  const murs = new Set(cles.filter((c) => c.type === 'mur').map((c) => c.id));
  const commandes: Commande[] = [];
  for (const c of cles) {
    if (c.type === 'ouverture') {
      const o = p.ouvertures[c.id];
      if (o !== undefined && !murs.has(o.murId)) commandes.push({ type: 'supprimerOuverture', id: c.id });
    } else if (c.type === 'element' && c.id in p.elements) commandes.push({ type: 'supprimerElement', id: c.id });
    else if (c.type === 'escalier' && c.id in p.escaliers) commandes.push({ type: 'supprimerEscalier', id: c.id });
  }
  for (const id of murs) if (id in p.murs) commandes.push({ type: 'supprimerMur', id });
  return commandes;
}

/** Rotation de 90° (sens horaire à l'écran si `quart` = 1) autour d'un centre. */
export function rotationQuart(centre: Point, quart: 1 | -1): (q: Point) => Point {
  return (q) => ({
    x: centre.x - quart * (q.y - centre.y),
    y: centre.y + quart * (q.x - centre.x),
  });
}
