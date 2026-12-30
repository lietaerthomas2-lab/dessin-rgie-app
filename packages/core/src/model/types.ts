// Modèle du projet. Toutes les coordonnées sont en millimètres "monde" (pas en pixels).
// Le modèle est la source de vérité : plan de position, unifilaire, terre, élévations
// et dossier PDF ne sont que des VUES de ce modèle.

import type { SymbolePerso } from './symbole.ts';

export type Id = string;

export interface Point {
  x: number;
  y: number;
}

export interface Etage {
  id: Id;
  nom: string;
  /** Hauteur sous plafond (mm), pour les élévations ; 2500 par défaut */
  hauteurPlafondMm?: number;
}

/** Mode de pose d'un passage de câbles. */
export type NaturePasse = 'encastre' | 'saillie' | 'goulotte' | 'tube' | 'chemin';
export const NATURES_PASSE: readonly NaturePasse[] = ['encastre', 'saillie', 'goulotte', 'tube', 'chemin'];

/** Passage de câbles dessiné dans une élévation : polyligne en mm (x depuis le bord gauche du mur, y depuis le sol). */
export interface PasseCable {
  id: Id;
  points: Point[];
  nature: NaturePasse;
  /** Ex. « XVB 3G2,5 » */
  cable?: string;
  circuitId?: Id;
}

/** Vue en élévation : une face d'un mur. `cote` = côté d'où l'on regarde (1 = côté de la normale (-uy, ux) du mur a→b). */
export interface Elevation {
  id: Id;
  etageId: Id;
  murId: Id;
  cote: 1 | -1;
  nom: string;
  /** false = n'apparaît pas dans le dossier PDF (par défaut : oui) */
  dansDossier?: boolean;
  /** Passages de câbles dessinés à la main dans cette vue */
  passes?: PasseCable[];
}

/** Organisation de la palette de symboles choisie par l'utilisateur (propre au projet). */
export interface OrganisationSymboles {
  /** Catégories dans l'ordre voulu (les autres suivent, par ordre alphabétique) */
  ordreCategories?: string[];
  /** Symboles de chaque catégorie dans l'ordre voulu (les autres suivent) */
  ordreSymboles?: Record<string, string[]>;
  /** Catégorie imposée à un symbole, clé = id du symbole */
  categorieDe?: Record<string, string>;
}

/** Pièce type enregistrée dans le projet : murs, portes/fenêtres et symboles, positions relatives au coin haut-gauche des murs. */
export interface ModelePieceSauve {
  cle: string;
  nom: string;
  /** Clé du modèle fourni que celui-ci remplace (permet de rétablir l'original) */
  remplace?: string;
  largeurMm: number;
  profondeurMm: number;
  murs: { a: Point; b: Point; epaisseurMm: number }[];
  /** `mur` = indice dans `murs` */
  ouvertures: (Omit<Ouverture, 'id' | 'etageId' | 'murId'> & { mur: number })[];
  elements: { symboleId: string; position: Point; rotationDeg: number; hauteurCm: number; mur?: number }[];
}

/** Contenu du dossier PDF (tout est inclus par défaut). */
export interface ParametresDossier {
  couverture: boolean;
  unifilaire: boolean;
  plan: boolean;
  elevations: boolean;
  listeCircuits: boolean;
  materiel: boolean;
  /** Tableau des influences externes (installations non domestiques) ; absent des dossiers par défaut */
  influences: boolean;
  /** Schéma de terre (copie simplifiée du plan) */
  terre: boolean;
  /** Annexes (photos et PDF ajoutés par l'utilisateur) à la fin du dossier */
  annexes: boolean;
  /** Texte libre de la page de couverture (ex. « Installation électrique d'une maison unifamiliale ») */
  objet?: string;
}

/** Une page d'annexe : image JPEG/PNG en data URL (les PDF sont convertis en une image par page à l'import). */
export interface PageAnnexe {
  image: string;
  largeur: number;
  hauteur: number;
}

/** Photo ou document ajouté en fin de dossier. */
export interface Annexe {
  id: Id;
  nom: string;
  origine: 'photo' | 'pdf';
  /** true : page entière sans cartouche, dans l'orientation de l'image ; false : image dans le cadre avec cartouche */
  pleinePage?: boolean;
  pages: PageAnnexe[];
}

export interface Mur {
  id: Id;
  etageId: Id;
  a: Point;
  b: Point;
  epaisseurMm: number;
  /** Mur courbe : tous les segments d'un même arc de cercle partagent cet identifiant (sélection groupée) */
  arcId?: Id;
}

export interface Piece {
  id: Id;
  etageId: Id;
  nom: string;
  /** Vrai tant que le nom a été proposé par le programme (faux dès que l'utilisateur le saisit) */
  nomAuto?: boolean;
  /** Point à l'intérieur de la pièce (position de l'étiquette ; sert à retrouver la pièce quand les murs bougent) */
  point?: Point;
  /** Contour de la pièce (axes des murs), mis à jour automatiquement */
  polygone?: Point[];
  /** Position choisie par l'utilisateur pour le nom (absent = au point `point`) */
  etiquette?: Point;
  /** Surface approximative en m² (épaisseur des murs déduite) */
  surfaceM2?: number;
}

/** Un symbole posé sur le plan. La hauteur et le mur de rattachement servent aux élévations. */
export interface Element {
  id: Id;
  etageId: Id;
  symboleId: string;
  position: Point;
  rotationDeg: number;
  murId?: Id;
  hauteurCm: number;
  circuitId?: Id;
  /** Numéro de la ligne du circuit où ce symbole figure sur l'unifilaire (1, 2, 3…). Plusieurs symboles peuvent partager un numéro (interrupteur + lampe). */
  point?: number;
  /** Ajouté depuis l'unifilaire : pas encore posé sur le plan (position provisoire). Disparaît au premier déplacement. */
  aPlacer?: boolean;
  /** Note libre (relevé sur chantier) : « mur en brique, saignée impossible »… */
  note?: string;
}

/** « baie » = ouverture sans menuiserie (passage libre dans le mur) */
export type TypeOuverture = 'porte' | 'fenetre' | 'baie';

/**
 * Porte ou fenêtre percée dans un mur. Position et dimensions en mm ; hauteurs mesurées depuis le sol
 * (elles servent aux vues en élévation).
 */
export interface Ouverture {
  id: Id;
  etageId: Id;
  murId: Id;
  type: TypeOuverture;
  /** Distance du centre de l'ouverture à l'extrémité `a` du mur */
  distanceMm: number;
  largeurMm: number;
  hauteurMm: number;
  /** Hauteur du bas de l'ouverture au-dessus du sol (0 pour une porte) */
  allegeMm: number;
  /** Porte : côté du mur où elle s'ouvre. 1 = côté de la normale (-uy, ux) du mur a→b, -1 = côté opposé. */
  cote: 1 | -1;
  /** Porte : charnière à gauche ou à droite, vue depuis le côté où elle s'ouvre */
  charniere: 'gauche' | 'droite';
}

/**
 * Escalier droit, représenté par un rectangle. À rotation 0, la montée se fait vers le haut de l'écran
 * (axe -y) ; `position` est le centre du rectangle.
 */
export interface Escalier {
  id: Id;
  etageId: Id;
  position: Point;
  rotationDeg: number;
  /** Dimension perpendiculaire au sens de la montée */
  largeurMm: number;
  /** Dimension dans le sens de la montée */
  longueurMm: number;
  nbMarches: number;
  /** « droit » (par défaut) ou « colimacon » : cercle de diamètre `largeurMm` (= `longueurMm`) */
  forme?: 'droit' | 'colimacon';
  /** Colimaçon : sens de montée, 1 = horaire, -1 = anti-horaire (vu du dessus) */
  sens?: 1 | -1;
}

export type CourbeDisjoncteur = 'B' | 'C' | 'D';

/** Disjoncteur : « 2P - C 16A », pouvoir de coupure 4500 A. */
export interface Disjoncteur {
  poles: 1 | 2 | 3 | 4;
  courbe: CourbeDisjoncteur;
  calibreA: number;
  pouvoirCoupureA: number;
  /** Différentiel de tête d'un coffret (et non d'un groupe de circuits du tableau principal) */
  coffretId?: Id;
}

export type TypeDifferentiel = 'AC' | 'A' | 'F' | 'B';

/** Interrupteur différentiel : « Type A - Δ30mA », 2P - 40A. */
export interface Differentiel {
  id: Id;
  type: TypeDifferentiel;
  sensibiliteMa: number;
  calibreA: number;
  poles: 2 | 4;
  pouvoirCoupureA: number;
  /** Différentiel de tête d'un coffret (et non d'un groupe de circuits du tableau principal) */
  coffretId?: Id;
  /**
   * Barre sur laquelle ce différentiel est posé, comme un disjoncteur : l'identifiant d'un autre différentiel (sa barre),
   * ou « principal » (la barre des circuits sans différentiel). Absent : il part de la ligne d'alimentation.
   */
  surBarre?: Id;
}

/** Tableau : chaîne d'arrivée (disjoncteur général, compteur) puis une barre par différentiel, dessinées sous les circuits de l'unifilaire. */
export interface Tableau {
  /** Ex. « TGBT » */
  nom: string;
  disjoncteurGeneral?: Disjoncteur;
  /** Câble avant le compteur, ex. « VOB E ca 2x10 » */
  cableAmont?: string;
  /** Câble après le compteur (après le disjoncteur général), ex. « XVB E ca 4x10 » */
  cableCompteur?: string;
  /** Pose du câble avant compteur (souterrain par défaut) et du câble après compteur (sur une paroi par défaut) */
  poseCableAmont?: PoseCable;
  poseCableCompteur?: PoseCable;
  /** Différentiel général (300 mA), après le câble qui suit le compteur : il alimente la barre du tableau */
  differentielGeneral?: Differentiel;
  differentiels: Differentiel[];
}

// ---- Schéma libre (canevas façon QElectroTech) : on pose des éléments et on les relie par des fils ----

export type TypeNoeud = 'tableau' | 'barre' | 'disjoncteur' | 'differentiel' | 'compteur' | 'symbole';

/**
 * Élément du schéma libre. `position` : coin haut-gauche du cadre (tableau), extrémité gauche (barre),
 * sinon la borne amont de l'élément (milieu de son bord bas) ; il se dessine vers le haut. Unités du canevas (grille de 10).
 * Un disjoncteur pointe vers un circuit, un différentiel vers un différentiel du tableau : leurs données
 * (calibre, courbe, sensibilité…) restent dans le projet, le canevas ne garde que la place et les fils.
 */
export interface NoeudCanevas {
  id: Id;
  type: TypeNoeud;
  position: Point;
  /** Tableau et barre */
  largeur?: number;
  /** Tableau */
  hauteur?: number;
  circuitId?: Id;
  differentielId?: Id;
  /** Symbole de bout de ligne : le symbole du plan (Element) qu'il représente */
  elementId?: Id;
  /** Repère de l'élément dans le tableau, ex. « Q3 », « ID1 » (unique sur le schéma) */
  repere?: string;
  /** Disjoncteur sans circuit (général, protection du compteur…) : ses caractéristiques */
  disjoncteur?: Disjoncteur;
  /** Titre du tableau, texte du compteur */
  texte?: string;
}

/**
 * Borne d'un élément : `amont` (côté arrivée du courant) ou `aval`, ou position 0…1 le long d'une barre.
 * Le schéma se lit de bas en haut, comme l'unifilaire automatique : l'amont est en bas.
 */
export type Borne = 'amont' | 'aval' | number;

export interface BorneRef {
  noeudId: Id;
  borne: Borne;
}

/** Fil entre deux bornes. `cable` : texte affiché sur le fil, ex. « XVB 4x10 ». */
export interface Fil {
  id: Id;
  de: BorneRef;
  vers: BorneRef;
  cable?: string;
}

export interface Canevas {
  noeuds: Record<Id, NoeudCanevas>;
  fils: Record<Id, Fil>;
  /** Absent : ancien fichier (schéma dessiné de haut en bas), converti au chargement */
  sens?: 'montant';
  /** Circuits, symboles et différentiels retirés à la main du schéma : « Disposer automatiquement » ne les redessine pas. */
  masques?: Id[];
}

/** Où passe le câble d'un circuit (symboles de pose du schéma unifilaire). */
export type ModePose = 'paroi' | 'sur-paroi' | 'souterrain' | 'aerien';
export const MODES_POSE: readonly ModePose[] = ['paroi', 'sur-paroi', 'souterrain', 'aerien'];
export interface PoseCable {
  mode: ModePose;
  /** Câble posé dans un conduit */
  conduit?: boolean;
}
/** « Dans une paroi », « Sur une paroi dans un conduit », « Souterrain »… */
export function libellePose(p: PoseCable): string {
  const base = { paroi: 'Dans une paroi', 'sur-paroi': 'Sur une paroi', souterrain: 'Souterrain', aerien: 'Aérien' }[p.mode];
  return p.conduit === true ? `${base} dans un conduit` : base;
}

export interface Circuit {
  id: Id;
  /** Ex. « Prises salon » */
  nom: string;
  /** Vrai : le nom est composé automatiquement (types de symboles + pièce) et suit les changements */
  nomAuto?: boolean;
  /** Lettre du circuit sur les schémas (A, B, C…). Absente : attribuée automatiquement. */
  lettre?: string;
  disjoncteur?: Disjoncteur;
  /** Texte libre de protection, utilisé seulement si `disjoncteur` n'est pas renseigné (anciens fichiers) */
  protection?: string;
  /** Type et section du câble, ex. « VOB E ca 3G2,5 » */
  cable?: string;
  /** Pose réelle du câble ; absent = dans une paroi */
  pose?: PoseCable;
  sectionMm2?: number;
  /** Différentiel qui protège ce circuit (sa barre, sur l'unifilaire). Absent : circuit hors différentiel. */
  differentielId?: Id;
  /** Coffret (sous-tableau) dont ce circuit part. Absent : tableau principal. */
  tableauId?: Id;
}

/**
 * Coffret alimenté par un circuit d'un autre tableau (arborescence TGBT → coffret). Ses propres circuits portent
 * `tableauId`. Il se dessine sur ses propres pages d'unifilaire, une barre unique.
 */
export interface SousTableau {
  id: Id;
  /** Ex. « Coffret cuisine » */
  nom: string;
  /** Circuit qui alimente ce coffret (dans le tableau principal ou dans un autre coffret) */
  circuitAmontId: Id;
  /** Disjoncteur en amont du coffret (avant son différentiel éventuel, qui est dans `Tableau.differentiels` avec `coffretId`) */
  disjoncteurGeneral?: Disjoncteur;
}

/** Extrémité d'une liaison : libre, accrochée à un mur, ou à un point d'accroche de symbole. */
export type Extremite =
  | { type: 'libre'; x: number; y: number }
  | { type: 'mur'; murId: Id; t: number }
  | { type: 'symbole'; elementId: Id; pointId: string };

export type TypeLiaison = 'conducteur_principal' | 'equipotentielle' | 'protection';

/** Conducteur ou liaison du schéma de terre (prise de terre, barrette, équipotentielles). */
export interface Liaison {
  id: Id;
  etageId: Id;
  type: TypeLiaison;
  de: Extremite;
  vers: Extremite;
  /** Points intermédiaires du tracé */
  via: Point[];
  sectionMm2?: number;
  /** Masse reliée (ex. « conduite d'eau ») */
  cible?: string;
}

export interface EcartInfluence {
  /** Code d'influence externe, ex. « AD » */
  code: string;
  valeur: number;
}

/**
 * Une ligne du tableau des influences externes : un local ou une zone, et ce qui y diffère des valeurs
 * « non spécifiques » du bâtiment. Seuls les écarts sont stockés.
 */
export interface Influence {
  id: Id;
  /** Bâtiment (colonne « Bâtiment » du tableau) */
  batiment?: string;
  /** Espace, zone ou local */
  local: string;
  /** Pièce du plan correspondante, si elle existe */
  pieceId?: Id;
  /** Ligne créée automatiquement à partir d'une pièce du plan */
  auto?: boolean;
  ecarts: EcartInfluence[];
  /** Remarque ou justification des écarts */
  explication: string;
}

export type TypeTension = 'mono_230' | 'tri_3x230' | 'tri_3x400_n';

export interface Contact {
  nom: string;
  organisme?: string;
  adresse?: string;
  telephone?: string;
  email?: string;
  /** N° de TVA / d'entreprise */
  tva?: string;
  /** Logo (data URL image), utilisé pour le dessinateur */
  logo?: string;
  /** Scan de la signature (data URL image), utilisé pour le dessinateur */
  signature?: string;
}

export interface InfosProjet {
  titre: string;
  client: Contact;
  dessinateur: Contact;
  controleur: Contact;
  installation: {
    numeroCompteur: string;
    /** Code EAN du point de fourniture (18 chiffres) */
    codeEan?: string;
    amperageA: number;
    tension: TypeTension;
  };
  /** Tableau et chaîne d'arrivée ; absent = valeurs par défaut (« TGBT », sans différentiel) */
  tableau?: Tableau;
  /** Numéro de révision du dossier (affiché « version » dans le cartouche) */
  revision: number;
  /** Date du dossier, AAAA-MM-JJ (début du nom automatique) */
  dateDossier?: string;
  /** true : le titre a été saisi à la main ; sinon il se compose seul (« date client - rue n° ») */
  titreManuel?: boolean;
}

export interface Projet {
  schemaVersion: 1;
  infos: InfosProjet;
  etages: Record<Id, Etage>;
  pieces: Record<Id, Piece>;
  murs: Record<Id, Mur>;
  elements: Record<Id, Element>;
  ouvertures: Record<Id, Ouverture>;
  escaliers: Record<Id, Escalier>;
  circuits: Record<Id, Circuit>;
  liaisons: Record<Id, Liaison>;
  /** Vues en élévation ; absent tant qu'aucune n'est créée */
  elevations?: Record<Id, Elevation>;
  dossier?: Partial<ParametresDossier>;
  /** Ordre et catégories des symboles dans la palette ; absent = ordre d'origine */
  organisationSymboles?: OrganisationSymboles;
  /** Pièces types personnelles du projet */
  modelesPieces?: ModelePieceSauve[];
  /** Annexes du dossier PDF, dans l'ordre */
  annexes?: Annexe[];
  /** Schéma libre ; absent tant qu'on n'a rien posé */
  canevas?: Canevas;
  sousTableaux?: Record<Id, SousTableau>;
  /** Symboles dessinés par l'utilisateur ; clé = id du symbole (préfixe « perso- ») */
  symbolesPerso?: Record<Id, SymbolePerso>;
  /** Lignes du tableau des influences externes, clé = id de la ligne */
  influences: Record<Id, Influence>;
  /** Pièces dont la ligne d'influences a été supprimée à la main : elle n'est pas recréée automatiquement */
  piecesSansInfluence?: Id[];
}

/** Date locale du jour, AAAA-MM-JJ. */
export function dateDuJour(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function creerProjetVide(infos?: Partial<InfosProjet>): Projet {
  return {
    schemaVersion: 1,
    infos: {
      titre: '',
      client: { nom: '' },
      dessinateur: { nom: '' },
      controleur: { nom: '' },
      installation: { numeroCompteur: '', amperageA: 0, tension: 'mono_230' },
      revision: 1,
      dateDossier: dateDuJour(),
      ...infos,
    },
    etages: { rdc: { id: 'rdc', nom: 'Rez-de-chaussée' } },
    pieces: {},
    murs: {},
    elements: {},
    ouvertures: {},
    escaliers: {},
    circuits: {},
    liaisons: {},
    influences: {},
  };
}
