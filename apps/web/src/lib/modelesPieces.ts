// Modèles de pièces : un rectangle de murs, une porte et les symboles usuels, insérés d'un coup.
import { appliquer, poserContreMur, poserOuverture } from '@dessin-rgie/core';
import type { Bibliotheque, Commande, Element as ElementPlan, Id, Point, Projet } from '@dessin-rgie/core';
import { genererId } from '@dessin-rgie/core';
import { nouvelleOuverture } from './defauts.ts';

type Mur4 = 'haut' | 'bas' | 'gauche' | 'droite';

/** Symbole posé contre un mur (pos = fraction le long du mur) ou librement (fx, fy = fractions de la pièce). */
export interface SymboleModele {
  id: string;
  mur?: Mur4;
  pos?: number;
  fx?: number;
  fy?: number;
  rotationDeg?: number;
}

export interface ModelePiece {
  cle: string;
  nom: string;
  largeurMm: number;
  profondeurMm: number;
  /** Porte : mur et fraction le long du mur */
  porte: { mur: Mur4; pos: number };
  symboles: SymboleModele[];
}

export const MODELES_PIECES: ModelePiece[] = [
  {
    cle: 'chambre', nom: 'Chambre', largeurMm: 3500, profondeurMm: 3500, porte: { mur: 'bas', pos: 0.15 },
    symboles: [
      { id: 'point-lumineux-plafond', fx: 0.5, fy: 0.5 },
      { id: 'interrupteur-simple', mur: 'bas', pos: 0.35 },
      { id: 'prise-double-2p-t', mur: 'gauche', pos: 0.3 },
      { id: 'prise-double-2p-t', mur: 'droite', pos: 0.3 },
      { id: 'prise-simple-2p-t', mur: 'haut', pos: 0.25 },
      { id: 'prise-simple-2p-t', mur: 'haut', pos: 0.75 },
      { id: 'prise-data', mur: 'gauche', pos: 0.7 },
    ],
  },
  {
    cle: 'salon', nom: 'Salon / séjour', largeurMm: 5000, profondeurMm: 4000, porte: { mur: 'bas', pos: 0.1 },
    symboles: [
      { id: 'point-lumineux-plafond', fx: 0.3, fy: 0.5 },
      { id: 'point-lumineux-plafond', fx: 0.7, fy: 0.5 },
      { id: 'interrupteur-va-et-vient', mur: 'bas', pos: 0.22 },
      { id: 'prise-double-2p-t', mur: 'gauche', pos: 0.3 },
      { id: 'prise-double-2p-t', mur: 'haut', pos: 0.3 },
      { id: 'prise-double-2p-t', mur: 'haut', pos: 0.7 },
      { id: 'prise-double-2p-t', mur: 'droite', pos: 0.5 },
      { id: 'prise-data', mur: 'haut', pos: 0.5 },
      { id: 'chauffage', fx: 0.5, fy: 0.9 },
    ],
  },
  {
    cle: 'cuisine', nom: 'Cuisine', largeurMm: 3500, profondeurMm: 3000, porte: { mur: 'bas', pos: 0.12 },
    symboles: [
      { id: 'point-lumineux-plafond', fx: 0.5, fy: 0.5 },
      { id: 'interrupteur-simple', mur: 'bas', pos: 0.3 },
      { id: 'prise-double-2p-t', mur: 'haut', pos: 0.25 },
      { id: 'prise-double-2p-t', mur: 'haut', pos: 0.5 },
      { id: 'prise-double-2p-t', mur: 'haut', pos: 0.75 },
      { id: 'four-electrique', fx: 0.8, fy: 0.15 },
      { id: 'lave-vaisselle', fx: 0.2, fy: 0.15 },
      { id: 'frigo', fx: 0.92, fy: 0.55 },
      { id: 'extracteur-air', fx: 0.8, fy: 0.05 },
    ],
  },
  {
    cle: 'sdb', nom: 'Salle de bain', largeurMm: 2500, profondeurMm: 2500, porte: { mur: 'bas', pos: 0.2 },
    symboles: [
      { id: 'point-lumineux-plafond', fx: 0.5, fy: 0.5 },
      { id: 'interrupteur-simple', mur: 'bas', pos: 0.55 },
      { id: 'prise-etanche', mur: 'gauche', pos: 0.3 },
      { id: 'lave-linge', fx: 0.85, fy: 0.2 },
      { id: 'extracteur-air', fx: 0.5, fy: 0.1 },
      { id: 'chauffage', fx: 0.15, fy: 0.85 },
    ],
  },
  {
    cle: 'wc', nom: 'WC', largeurMm: 1000, profondeurMm: 1500, porte: { mur: 'bas', pos: 0.5 },
    symboles: [
      { id: 'point-lumineux-plafond', fx: 0.5, fy: 0.5 },
      { id: 'interrupteur-simple', mur: 'gauche', pos: 0.85 },
      { id: 'extracteur-air', fx: 0.5, fy: 0.15 },
    ],
  },
  {
    cle: 'hall', nom: 'Hall / couloir', largeurMm: 1200, profondeurMm: 4000, porte: { mur: 'bas', pos: 0.5 },
    symboles: [
      { id: 'point-lumineux-plafond', fx: 0.5, fy: 0.25 },
      { id: 'point-lumineux-plafond', fx: 0.5, fy: 0.75 },
      { id: 'interrupteur-va-et-vient', mur: 'gauche', pos: 0.92 },
      { id: 'interrupteur-va-et-vient', mur: 'gauche', pos: 0.08 },
      { id: 'prise-simple-2p-t', mur: 'droite', pos: 0.5 },
    ],
  },
];

const DECALAGE_MM = 300;

/**
 * Commandes qui insèrent le modèle avec son coin haut-gauche en `origine` (à la grille près) :
 * 4 murs, une porte et les symboles. `ids` donne les identifiants créés (pour les sélectionner ensuite).
 */
export function commandesModelePiece(
  projet: Projet,
  bibliotheque: Bibliotheque,
  etageId: Id,
  modele: ModelePiece,
  origine: Point,
  largeurMm: number,
  profondeurMm: number,
  epaisseurMm: number,
): { commandes: Commande[]; murs: Id[]; ouvertures: Id[]; elements: Id[] } {
  const x0 = Math.round(origine.x);
  const y0 = Math.round(origine.y);
  const x1 = x0 + Math.round(largeurMm);
  const y1 = y0 + Math.round(profondeurMm);
  const coins: Record<Mur4, [Point, Point]> = {
    haut: [{ x: x0, y: y0 }, { x: x1, y: y0 }],
    droite: [{ x: x1, y: y0 }, { x: x1, y: y1 }],
    bas: [{ x: x1, y: y1 }, { x: x0, y: y1 }],
    gauche: [{ x: x0, y: y1 }, { x: x0, y: y0 }],
  };
  const commandes: Commande[] = [];
  const murs: Id[] = [];
  let p = projet;
  const jouer = (c: Commande) => {
    p = appliquer(p, c);
    commandes.push(c);
  };
  for (const cote of ['haut', 'droite', 'bas', 'gauche'] as Mur4[]) {
    const [a, b] = coins[cote];
    const id = genererId('mur');
    murs.push(id);
    jouer({ type: 'ajouterMur', mur: { id, etageId, a, b, epaisseurMm } });
  }
  /** Point à l'intérieur de la pièce, tout près du mur voulu, à la fraction `pos` de sa longueur. */
  const pres = (mur: Mur4, pos: number): Point => {
    const t = Math.min(0.95, Math.max(0.05, pos));
    if (mur === 'haut') return { x: x0 + t * (x1 - x0), y: y0 + DECALAGE_MM };
    if (mur === 'bas') return { x: x0 + t * (x1 - x0), y: y1 - DECALAGE_MM };
    if (mur === 'gauche') return { x: x0 + DECALAGE_MM, y: y0 + t * (y1 - y0) };
    return { x: x1 - DECALAGE_MM, y: y0 + t * (y1 - y0) };
  };

  const ouvertures: Id[] = [];
  const posePorte = poserOuverture(p, etageId, pres(modele.porte.mur, modele.porte.pos), 600, 900);
  if (posePorte !== null) {
    const o = nouvelleOuverture('porte', etageId, posePorte, genererId('ouv'));
    ouvertures.push(o.id);
    jouer({ type: 'ajouterOuverture', ouverture: o });
  }

  const elements: Id[] = [];
  for (const s of modele.symboles) {
    const sym = bibliotheque.get(s.id);
    if (sym === undefined) continue;
    let position: Point | null = null;
    let rotationDeg = s.rotationDeg ?? 0;
    let murId: Id | undefined;
    if (s.mur !== undefined && sym.faceMur !== undefined) {
      const pose = poserContreMur(p, etageId, pres(s.mur, s.pos ?? 0.5), 600, sym);
      if (pose !== null) {
        position = pose.point;
        rotationDeg = pose.rotationDeg;
        murId = pose.murId;
      }
    } else if (s.fx !== undefined && s.fy !== undefined) {
      position = { x: Math.round(x0 + s.fx * (x1 - x0)), y: Math.round(y0 + s.fy * (y1 - y0)) };
    }
    if (position === null) continue;
    const element: ElementPlan = {
      id: genererId('el'),
      etageId,
      symboleId: s.id,
      position,
      rotationDeg,
      hauteurCm: sym.hauteurDefautCm,
      ...(murId !== undefined && { murId }),
    };
    elements.push(element.id);
    jouer({ type: 'ajouterElement', element });
  }
  return { commandes, murs, ouvertures, elements };
}
