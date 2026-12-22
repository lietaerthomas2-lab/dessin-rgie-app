// Définition d'un symbole de la bibliothèque (fichier JSON + SVG dans packages/symbols).
// Les dimensions et points d'accroche sont en mm "monde" : le symbole est affiché à cette
// taille quelle que soit l'échelle du plan (un facteur d'affichage global pourra s'y appliquer).

export interface PointAccroche {
  id: string;
  /** Décalage par rapport à la position de l'élément, avant rotation */
  x: number;
  y: number;
}

export interface Article {
  /** Référence commerciale (peut être vide) */
  ref: string;
  designation: string;
}

/** Côté du dessin (avant rotation) qui se colle au mur. */
export type FaceMur = 'haut' | 'bas' | 'gauche' | 'droite';

export const FACES_MUR: readonly FaceMur[] = ['haut', 'bas', 'gauche', 'droite'];

/**
 * Dessin du symbole sur le schéma unifilaire : un petit SVG dont la ligne de raccordement passe par y = 0,
 * entrée à gauche (x = 0). « commande » (interrupteur…) laisse passer la ligne vers le symbole suivant de la
 * même ligne ; « charge » (prise, lampe…) termine la ligne.
 */
export interface DessinUnifilaire {
  /** Nom du fichier SVG dans packages/symbols/svg-uni */
  svg: string;
  role: 'commande' | 'charge';
  /** Nœuds de connexion posés dans l'éditeur (repère du dessin unifilaire). Absent = entrée à gauche (x = 0), sortie à droite pour une « commande ». */
  noeuds?: NoeudUni[];
}

/** Point de raccordement d'un symbole sur le schéma unifilaire : l'entrée reçoit le courant, la sortie le renvoie. */
export interface NoeudUni {
  id: string;
  x: number;
  y: number;
  genre: 'entree' | 'sortie';
}

export interface Symbole {
  id: string;
  nom: string;
  categorie: string;
  /** Nom du fichier SVG dans packages/symbols/svg */
  svg: string;
  tailleMm: { w: number; h: number };
  ancre: { x: number; y: number };
  hauteurDefautCm: number;
  pointsAccroche: PointAccroche[];
  /**
   * Symbole fixé sur un mur : ce côté du dessin est posé contre le mur, côté pièce.
   * Absent = pose libre (plafonnier, piquet de terre…), jamais aimanté aux murs.
   */
  faceMur?: FaceMur;
  unifilaire?: DessinUnifilaire;
  /** Forme reprise d'un document de référence mais nom / usage non confirmé : à faire valider */
  aValider?: boolean;
  /** Symbole dessiné par l'utilisateur (stocké dans le projet) */
  perso?: boolean;
  /** Phrase d'aide affichée dans la galerie */
  description?: string;
  article?: Article;
  versionRgie?: string;
}

export type Bibliotheque = ReadonlyMap<string, Symbole>;

// ---- Symboles personnalisés (éditeur de symboles) ----

/** Forme dessinée dans l'éditeur. Coordonnées dans le repère du dessin (plan : mm ; unifilaire : unités du schéma). */
export type Forme =
  | { t: 'ligne'; x1: number; y1: number; x2: number; y2: number }
  | { t: 'rect'; x: number; y: number; w: number; h: number; plein?: boolean }
  | { t: 'cercle'; cx: number; cy: number; r: number; plein?: boolean }
  /** Arc : courbe de Bézier quadratique du point 1 au point 2, tirée vers (cx, cy) */
  | { t: 'arc'; x1: number; y1: number; x2: number; y2: number; cx: number; cy: number }
  /** Demi-cercle de centre (cx, cy) ; `sens` = côté vers lequel il bombe ; `ouvert` = sans le trait droit */
  | { t: 'demi'; cx: number; cy: number; r: number; sens: 'haut' | 'bas' | 'gauche' | 'droite'; ouvert?: boolean; plein?: boolean }
  | { t: 'texte'; x: number; y: number; texte: string; taille: number }
  /** Tracé repris d'un SVG importé (non modifiable point par point) */
  | { t: 'chemin'; d: string; plein?: boolean };

export interface DessinPerso {
  /** SVG nettoyé (voir nettoyerSvg) : <svg xmlns viewBox="…">…</svg> */
  svg: string;
  /** Formes d'origine, pour pouvoir le modifier ; absent pour un SVG importé trop complexe */
  formes?: Forme[];
}

export interface SymbolePerso {
  symbole: Symbole;
  plan: DessinPerso;
  /** Dessin sur le schéma unifilaire (absent = le symbole n'y figure pas) */
  uni?: DessinPerso;
}
