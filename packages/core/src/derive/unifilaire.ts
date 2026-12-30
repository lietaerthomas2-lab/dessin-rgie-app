import type { Bibliotheque } from '../model/symbole.ts';
import { chaineTete, differentielsDeTete } from './canevas.ts';
import type { ItemChaine } from './canevas.ts';
import { listeTableaux, tableauDuCircuit, coffretAlimente } from './coffrets.ts';
import type { Circuit, Differentiel, Disjoncteur, Id, PoseCable, Projet, Tableau } from '../model/types.ts';

// ---------------------------------------------------------------------------
// Lettres des circuits, numéros de points, étiquettes (« J8 »)
// ---------------------------------------------------------------------------

/** 0 → A, 25 → Z, 26 → AA… */
export function lettreDepuisIndex(i: number): string {
  let n = i;
  let s = '';
  do {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return s;
}

/**
 * Circuits dans l'ordre où ils sont dessinés : différentiel par différentiel (dans l'ordre du tableau),
 * puis ceux qui n'ont pas de différentiel ; dans chaque groupe, ordre de création.
 */
export function ordreCircuits(p: Projet): Circuit[] {
  const diffs = (p.infos.tableau ?? TABLEAU_PAR_DEFAUT).differentiels.filter((d) => d.coffretId === undefined);
  const tous = Object.values(p.circuits);
  const groupe = (c: Circuit): number => {
    const i = diffs.findIndex((d) => d.id === c.differentielId);
    return i >= 0 ? i : diffs.length;
  };
  return tous.map((c, ordre) => ({ c, ordre })).sort((a, b) => groupe(a.c) - groupe(b.c) || a.ordre - b.ordre).map((x) => x.c);
}

/**
 * Lettre de chaque circuit : celle qui est enregistrée, sinon la première lettre libre dans l'ordre
 * de création. Ne dépend que du modèle, donc identique sur le plan, l'unifilaire et la liste.
 */
export function lettresCircuits(p: Projet): Map<Id, string> {
  const res = new Map<Id, string>();
  const prises = new Set<string>();
  for (const c of Object.values(p.circuits)) {
    if (c.lettre !== undefined && c.lettre.trim() !== '' && !prises.has(c.lettre.trim())) {
      res.set(c.id, c.lettre.trim());
      prises.add(c.lettre.trim());
    }
  }
  let i = 0;
  for (const c of ordreCircuits(p)) {
    if (res.has(c.id)) continue;
    while (prises.has(lettreDepuisIndex(i))) i += 1;
    res.set(c.id, lettreDepuisIndex(i));
    prises.add(lettreDepuisIndex(i));
  }
  return res;
}

/** Câble et pose proposés à la création d'un circuit (modifiables ensuite) : VOB Eca, 3 conducteurs dont la terre, dans une paroi, dans un conduit. */
export const CABLE_PAR_DEFAUT = 'VOB Eca 3G2,5';
export const POSE_PAR_DEFAUT: PoseCable = { mode: 'paroi', conduit: true };

/** Première lettre de circuit libre (A, B, C…) : sert à nommer un nouveau circuit « Circuit A ». */
export function prochaineLettreCircuit(p: Projet): string {
  const prises = new Set(lettresCircuits(p).values());
  let i = 0;
  while (prises.has(lettreDepuisIndex(i))) i += 1;
  return lettreDepuisIndex(i);
}

/** Numéro de ligne de chaque élément rattaché à un circuit : celui qui est enregistré, sinon le suivant libre. */
export function numerosPoints(p: Projet): Map<Id, number> {
  const res = new Map<Id, number>();
  const max = new Map<Id, number>();
  for (const el of Object.values(p.elements)) {
    if (el.circuitId === undefined || !(el.circuitId in p.circuits)) continue;
    if (el.point !== undefined) {
      res.set(el.id, el.point);
      max.set(el.circuitId, Math.max(max.get(el.circuitId) ?? 0, el.point));
    }
  }
  for (const el of Object.values(p.elements)) {
    if (el.circuitId === undefined || !(el.circuitId in p.circuits) || res.has(el.id)) continue;
    const n = (max.get(el.circuitId) ?? 0) + 1;
    res.set(el.id, n);
    max.set(el.circuitId, n);
  }
  // Numéros compacts : les lignes d'un circuit sont toujours 1, 2, 3… sans trou, dans l'ordre
  const parCircuit = new Map<Id, Set<number>>();
  for (const [id, n] of res) {
    const c = p.elements[id]?.circuitId;
    if (c === undefined) continue;
    parCircuit.set(c, (parCircuit.get(c) ?? new Set<number>()).add(n));
  }
  const rangs = new Map<Id, Map<number, number>>();
  for (const [c, nums] of parCircuit) rangs.set(c, new Map([...nums].sort((a, b) => a - b).map((n, i) => [n, i + 1] as const)));
  for (const [id, n] of res) {
    const c = p.elements[id]?.circuitId;
    const r = c === undefined ? undefined : rangs.get(c)?.get(n);
    if (r !== undefined) res.set(id, r);
  }
  return res;
}

/** Numéro de ligne à donner au prochain symbole ajouté à un circuit. */
export function prochainPoint(p: Projet, circuitId: Id): number {
  let max = 0;
  for (const n of [...numerosPoints(p)].filter(([id]) => p.elements[id]?.circuitId === circuitId).map(([, n]) => n)) {
    max = Math.max(max, n);
  }
  return max + 1;
}

/** « J8 » : lettre du circuit + numéro de ligne ; null si le symbole n'est sur aucun circuit. */
export function etiquettesElements(p: Projet): Map<Id, string> {
  const lettres = lettresCircuits(p);
  const points = numerosPoints(p);
  const res = new Map<Id, string>();
  for (const el of Object.values(p.elements)) {
    const l = el.circuitId !== undefined ? lettres.get(el.circuitId) : undefined;
    const n = points.get(el.id);
    if (l !== undefined && n !== undefined) res.set(el.id, `${l}${n}`);
  }
  return res;
}

// ---------------------------------------------------------------------------
// Textes
// ---------------------------------------------------------------------------

export const texteDisjoncteur = (d: Disjoncteur): string => `${d.poles}P - ${d.courbe} ${d.calibreA}A`;

export function texteDifferentiel(d: Differentiel): { type: string; coupure: string; calibre: string } {
  return {
    type: `Type ${d.type} - Δ${d.sensibiliteMa}mA`,
    coupure: String(d.pouvoirCoupureA),
    calibre: `${d.poles}P - ${d.calibreA}A`,
  };
}

/** Différentiel général posé par défaut juste après le compteur */
export const DIFFERENTIEL_GENERAL_PAR_DEFAUT: Differentiel = { id: 'diff-general', type: 'A', sensibiliteMa: 300, calibreA: 40, poles: 2, pouvoirCoupureA: 3000 };

/** Arrivée préremplie : câble enterré avant le compteur, disjoncteur général, câble sur une paroi, différentiel général 300 mA. */
export const TABLEAU_PAR_DEFAUT: Tableau = {
  nom: 'TGBT',
  disjoncteurGeneral: { poles: 2, courbe: 'C', calibreA: 40, pouvoirCoupureA: 10000 },
  cableAmont: 'EXVB 4X16',
  poseCableAmont: { mode: 'souterrain' },
  cableCompteur: 'XVB 4X10',
  poseCableCompteur: { mode: 'sur-paroi' },
  differentielGeneral: DIFFERENTIEL_GENERAL_PAR_DEFAUT,
  differentiels: [],
};

/** Tous les différentiels du tableau, le général compris (celui-ci n'est pas une barre de circuits) */
export function differentielsAvecGeneral(t: Tableau): Differentiel[] {
  return t.differentielGeneral === undefined ? t.differentiels : [t.differentielGeneral, ...t.differentiels];
}

// ---------------------------------------------------------------------------
// Données du schéma
// ---------------------------------------------------------------------------

export interface SymboleLigne {
  symboleId: string;
  nom: string;
  quantite: number;
  role: 'commande' | 'charge';
  /** true si le symbole n'a pas de dessin d'unifilaire */
  sansDessin: boolean;
  /** Les éléments du plan que ce symbole représente (quantite = elementIds.length) */
  elementIds: Id[];
}

/** Une ligne numérotée d'un circuit : un point d'utilisation (prise, ou interrupteur + lampe…). */
export interface LigneUni {
  numero: number;
  symboles: SymboleLigne[];
}

export interface BrancheUnifilaire {
  circuitId: Id;
  lettre: string;
  nom: string;
  /** « 2P - C 16A », ou texte libre d'un ancien fichier ; absent = à préciser */
  protection?: string;
  pouvoirCoupureA?: number;
  cable?: string;
  /** Pose du câble (symboles à gauche du câble) */
  pose: PoseCable;
  lignes: LigneUni[];
  /** Coffret alimenté par ce circuit : l'unifilaire de ce coffret est sur ses propres pages */
  coffret?: { id: Id; nom: string };
}

export interface ChargeUnifilaire {
  symboleId: string;
  nom: string;
  quantite: number;
  elementIds: Id[];
}

/** Les circuits protégés par un même différentiel (ou par aucun) : une barre sur l'unifilaire. */
export interface GroupeUnifilaire {
  differentielId?: Id;
  differentiel?: Differentiel;
  branches: BrancheUnifilaire[];
  /** Différentiels posés sur la barre de ce groupe, comme des disjoncteurs (chacun avec sa propre barre, au-dessus) */
  enfants: GroupeUnifilaire[];
}

/** Barre des circuits sans différentiel, dans `Differentiel.surBarre` */
export const BARRE_PRINCIPALE = 'principal';

export interface Unifilaire {
  tableau: Tableau;
  /** Coffret dessiné (absent : tableau principal) */
  tableauId?: Id;
  /** Coffret : le circuit qui l'alimente et le tableau dont il part */
  alimentation?: { circuitId: Id; lettre: string; tableauNom: string };
  /** Arrivée lue dans le schéma libre (ordre câblé par l'utilisateur) ; absente : arrivée par défaut du tableau */
  chaine?: ItemChaine[];
  /** Tous les circuits, groupe après groupe */
  branches: BrancheUnifilaire[];
  /** Un groupe par différentiel du tableau (même vide), puis les circuits sans différentiel s'il y en a */
  groupes: GroupeUnifilaire[];
  /** Symboles sur aucun circuit (hors catégorie « terre », traitée par le schéma de terre) */
  sansCircuit: ChargeUnifilaire[];
}

function tri(a: string, b: string): number {
  return a.length - b.length || a.localeCompare(b, 'fr');
}

/** Unifilaire du tableau principal (`tableauId` absent) ou d'un coffret. */
export function genererUnifilaire(p: Projet, bib: Bibliotheque, tableauId?: Id): Unifilaire {
  const lettres = lettresCircuits(p);
  const points = numerosPoints(p);
  const parCircuit = new Map<Id, Map<number, Map<string, Id[]>>>();
  const orphelins = new Map<string, Id[]>();

  for (const el of Object.values(p.elements)) {
    if (bib.get(el.symboleId)?.categorie === 'terre') continue;
    if (el.circuitId === undefined || !(el.circuitId in p.circuits)) {
      if (tableauId !== undefined) continue;
      orphelins.set(el.symboleId, [...(orphelins.get(el.symboleId) ?? []), el.id]);
      continue;
    }
    const n = points.get(el.id) ?? 1;
    const lignes = parCircuit.get(el.circuitId) ?? new Map<number, Map<string, Id[]>>();
    const ligne = lignes.get(n) ?? new Map<string, Id[]>();
    ligne.set(el.symboleId, [...(ligne.get(el.symboleId) ?? []), el.id]);
    lignes.set(n, ligne);
    parCircuit.set(el.circuitId, lignes);
  }

  const toutes: (BrancheUnifilaire & { differentielId: Id | undefined })[] = ordreCircuits(p)
    .filter((c) => tableauDuCircuit(p, c) === tableauId)
    .map((c) => {
      const lignes: LigneUni[] = [...(parCircuit.get(c.id) ?? new Map<number, Map<string, Id[]>>())]
        .sort((a, b) => a[0] - b[0])
        .map(([numero, symboles]) => ({
          numero,
          symboles: [...symboles]
            .map(([symboleId, elementIds]) => {
              const s = bib.get(symboleId);
              return {
                symboleId,
                nom: s?.nom ?? symboleId,
                quantite: elementIds.length,
                elementIds,
                role: s?.unifilaire?.role ?? 'charge',
                sansDessin: s?.unifilaire === undefined,
              } satisfies SymboleLigne;
            })
            // les commandes d'abord (près du jeu de barres), puis les charges
            .sort((a, b) => (a.role === b.role ? a.nom.localeCompare(b.nom, 'fr') : a.role === 'commande' ? -1 : 1)),
        }));
      const protection = c.disjoncteur !== undefined ? texteDisjoncteur(c.disjoncteur) : c.protection !== undefined && c.protection !== '' ? c.protection : undefined;
      return {
        circuitId: c.id,
        lettre: lettres.get(c.id) ?? '?',
        nom: c.nom,
        ...(protection !== undefined && { protection }),
        ...(c.disjoncteur !== undefined && { pouvoirCoupureA: c.disjoncteur.pouvoirCoupureA }),
        ...(c.cable !== undefined && c.cable !== '' && { cable: c.cable }),
        pose: c.pose ?? { mode: 'paroi' },
        lignes,
        ...(coffretAlimente(p, c.id) !== undefined && { coffret: { id: (coffretAlimente(p, c.id) as { id: Id }).id, nom: (coffretAlimente(p, c.id) as { nom: string }).nom } }),
        differentielId: tableauId === undefined ? c.differentielId : undefined,
      };
    });
  const principal = p.infos.tableau ?? TABLEAU_PAR_DEFAUT;
  const coffret = tableauId !== undefined ? p.sousTableaux?.[tableauId] : undefined;
  const tableau: Tableau = coffret !== undefined ? { nom: coffret.nom, differentiels: [] } : principal;
  const amont = coffret !== undefined ? p.circuits[coffret.circuitAmontId] : undefined;
  const parentNom = amont === undefined ? principal.nom : (p.sousTableaux?.[amont.tableauId ?? ''] ?? { nom: principal.nom }).nom;
  const alimentation = coffret !== undefined && amont !== undefined ? { circuitId: amont.id, lettre: lettres.get(amont.id) ?? '?', tableauNom: parentNom } : undefined;
  const dans = (id: Id | undefined) =>
    toutes
      .filter((b) => b.differentielId === id)
      .sort((a, b) => tri(a.lettre, b.lettre))
      .map(({ differentielId: _d, ...b }) => b);
  const teteCoffret = coffret !== undefined ? principal.differentiels.find((d) => d.coffretId === coffret.id) : undefined;
  const chaine =
    alimentation !== undefined
      ? ([
          { kind: 'cable', texte: `Circuit ${alimentation.lettre} — ${alimentation.tableauNom}` },
          ...(coffret?.disjoncteurGeneral !== undefined ? [{ kind: 'disjoncteur', disjoncteur: coffret.disjoncteurGeneral }] : []),
          ...(teteCoffret !== undefined ? [{ kind: 'differentiel', differentiel: teteCoffret }] : []),
        ] as ItemChaine[])
      : avecDifferentielGeneral(chaineTete(p), principal);
  const tete = alimentation !== undefined ? new Set<Id>() : differentielsDeTete(p);
  const utiles = tableau.differentiels.filter((d) => !tete.has(d.id) && d.coffretId === undefined);
  const connus = new Set(utiles.map((d) => d.id));
  // un différentiel posé sur une barre qui n'existe plus repart de la ligne d'alimentation
  const parent = (d: Differentiel): Id | undefined => (d.surBarre === BARRE_PRINCIPALE || (d.surBarre !== undefined && connus.has(d.surBarre) && d.surBarre !== d.id) ? d.surBarre : undefined);
  const enfantsDe = (id: Id, vus: Set<Id>): GroupeUnifilaire[] =>
    utiles
      .filter((d) => parent(d) === id && !vus.has(d.id))
      .map((d) => ({ differentielId: d.id, differentiel: d, branches: dans(d.id), enfants: enfantsDe(d.id, new Set([...vus, d.id])) }));
  const groupes: GroupeUnifilaire[] = utiles
    .filter((d) => parent(d) === undefined)
    .map((d) => ({ differentielId: d.id, differentiel: d, branches: dans(d.id), enfants: enfantsDe(d.id, new Set([d.id])) }));
  const libres = toutes.filter((b) => b.differentielId === undefined || !connus.has(b.differentielId));
  const surPrincipale = enfantsDe(BARRE_PRINCIPALE, new Set());
  if (libres.length > 0 || surPrincipale.length > 0) {
    groupes.push({ branches: libres.sort((a, b) => tri(a.lettre, b.lettre)).map(({ differentielId: _d, ...b }) => b), enfants: surPrincipale });
  }
  const aplatir = (g: GroupeUnifilaire): BrancheUnifilaire[] => [...g.branches, ...g.enfants.flatMap(aplatir)];
  const branches = groupes.flatMap(aplatir);

  const sansCircuit = [...orphelins]
    .map(([symboleId, elementIds]) => ({ symboleId, nom: bib.get(symboleId)?.nom ?? symboleId, quantite: elementIds.length, elementIds }))
    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));

  return { tableau, ...(tableauId !== undefined && { tableauId }), ...(alimentation !== undefined && { alimentation }), ...(chaine !== undefined && { chaine }), branches, groupes, sansCircuit };
}

/** Liste des circuits (page « Liste des circuits ») : lettre, désignation, protection, câble. */
export interface LigneListeCircuit {
  circuitId: Id;
  lettre: string;
  nom: string;
  protection?: string;
  cable?: string;
  nbPoints: number;
  /** Nom du coffret, pour un circuit qui ne part pas du tableau principal */
  coffret?: string;
}

/** Tous les circuits : ceux du tableau principal, puis ceux de chaque coffret. */
export function listeCircuitsDetaillee(p: Projet, bib: Bibliotheque): LigneListeCircuit[] {
  const nomPrincipal = (p.infos.tableau ?? TABLEAU_PAR_DEFAUT).nom;
  return listeTableaux(p, nomPrincipal).flatMap((t) =>
    genererUnifilaire(p, bib, t.id).branches.map((b) => ({
      circuitId: b.circuitId,
      lettre: b.lettre,
      nom: b.nom,
      ...(b.protection !== undefined && { protection: b.protection }),
      ...(b.cable !== undefined && { cable: b.cable }),
      nbPoints: b.lignes.length,
      ...(t.id !== undefined && { coffret: t.nom }),
    })),
  );
}

// ---------------------------------------------------------------------------
// Mise en page : pages A4 paysage, jeu de barres en bas, circuits vers le haut
// ---------------------------------------------------------------------------

export const PAGE_A4 = {
  largeur: 1169,
  hauteur: 827,
  /** Marge du cadre */
  cadre: 10,
  /** Ordonnée des jeux de barres (un par différentiel) */
  yBarre: 570,
  /** Ligne d'alimentation sous les barres : elle rejoint chaque différentiel */
  yAlim: 618,
  /** Ligne de la chaîne d'arrivée (disjoncteur général, compteur…) */
  yChaine: 645,
  /** Début des circuits (à droite du symbole de terre) sur la première page, et sur les suivantes */
  xDebutPremiere: 90,
  xDebut: 40,
  xFin: 1118,
  /** Haut du cartouche */
  yCartouche: 688,
  /** Distance entre le jeu de barres et la première ligne d'un circuit */
  hautSocle: 150,
  pasLigneMax: 34,
  margeHaut: 45,
} as const;

export interface ParametresMiseEnPage {
  /** Largeur d'un symbole sur l'unifilaire, en unités de page */
  largeurSymbole: (symboleId: string) => number;
}

export interface BrancheDisposee extends BrancheUnifilaire {
  /** Abscisse de l'axe vertical de la branche */
  x: number;
  /** Bande horizontale occupée par la branche (zone de dépôt d'un symbole glissé) */
  xMin: number;
  xMax: number;
  /** Ordonnées de chaque ligne (même ordre que `lignes`) */
  yLignes: number[];
  /** Abscisse de départ de chaque symbole (par ligne, dans l'ordre des symboles) */
  xSymboles: number[][];
  /** Ordonnée de la barre sur laquelle part la branche */
  base: number;
}

export interface ElementArrivee {
  kind: 'disjoncteur' | 'differentiel' | 'cable' | 'compteur';
  x: number;
  largeur: number;
  textes: string[];
  /** Pouvoir de coupure, encadré sous le disjoncteur / différentiel */
  coupure?: string;
  /** Pose d'un câble (symbole sur le trait) */
  pose?: PoseCable;
}

/** Un différentiel (ou « pas de différentiel ») et sa barre, sur une page. */
export interface GroupeDispose {
  differentielId?: Id;
  differentiel?: Differentiel;
  /** true : le groupe a commencé sur une page précédente */
  suite: boolean;
  circuitIds: Id[];
  /** Bande occupée par le groupe */
  xMin: number;
  xMax: number;
  /** Barre sur laquelle partent les circuits */
  xBarre0: number;
  xBarre1: number;
  /** Tige qui relie la barre à la ligne d'alimentation (le différentiel est dessiné dessus) */
  xDiff: number;
  /** Bouton « + » d'ajout d'un disjoncteur ou d'un différentiel */
  xPlus: number;
  /** Ordonnée de la barre */
  y: number;
  /** D'où part la tige du différentiel : la ligne d'alimentation, ou la barre qui porte ce différentiel */
  ySource: number;
  /** Différentiel posé sur une barre (comme un disjoncteur), au-dessus d'elle */
  enfant: boolean;
  /** Textes du différentiel */
  textes?: { type: string; calibre: string; coupure: string };
}

export interface PageUnifilaire {
  numero: number;
  nomTableau: string;
  avecArrivee: boolean;
  branches: BrancheDisposee[];
  groupes: GroupeDispose[];
  arrivee: ElementArrivee[];
  /** Abscisse où la chaîne d'arrivée remonte vers la ligne d'alimentation (page 1) */
  xJonction: number;
  /** Ordonnée de la ligne de la chaîne d'arrivée */
  yArrivee: number;
  /** Ligne d'alimentation qui dessert les différentiels de la page */
  alim: { x0: number; x1: number; y: number };
  /** Bouton « + » d'ajout d'un différentiel : dernière page seulement */
  xPlusDifferentiel?: number;
}

export interface UnifilaireDispose {
  pages: PageUnifilaire[];
  pasLigne: number;
  tableau: Tableau;
  sansCircuit: ChargeUnifilaire[];
}

/** Largeur réservée à un symbole qui n'a pas de dessin d'unifilaire (affiché comme une case « ? ») */
export const LARGEUR_SANS_DESSIN = 22;
const LARGEUR_CARACTERE = 5.4;
const LARGEUR_MIN_BRANCHE = 76;
const LARGEUR_MIN_GROUPE = 110;
/** Hauteur entre une barre et la barre d'un différentiel posé dessus */
export const DEC_ENFANT = 100;
const ESPACE_GROUPES = 36;
const ESPACE_GAUCHE = 30;
const ESPACE_DROITE = 22;

/** Une arrivée dessinée dans le schéma libre sans différentiel reçoit le différentiel général, juste après le compteur. */
function avecDifferentielGeneral(chaine: ItemChaine[] | undefined, t: Tableau): ItemChaine[] | undefined {
  if (chaine === undefined || t.differentielGeneral === undefined || chaine.some((i) => i.kind === 'differentiel')) return chaine;
  if (!chaine.some((x) => x.kind === 'compteur')) return chaine;
  // le différentiel général vient en dernier, après le câble qui suit le compteur
  return [...chaine, { kind: 'differentiel', differentiel: t.differentielGeneral }];
}

export function disposerArrivee(t: Tableau, xDepart: number, chaine?: ItemChaine[]): { elements: ElementArrivee[]; xFin: number } {
  const els: ElementArrivee[] = [];
  let x = xDepart;
  const ajouter = (e: Omit<ElementArrivee, 'x'>) => {
    els.push({ ...e, x });
    x += e.largeur;
  };
  const largeurTexte = (s: string) => s.length * LARGEUR_CARACTERE + 14;
  if (chaine !== undefined) {
    for (const it of chaine) {
      if (it.kind === 'disjoncteur') {
        const txt = texteDisjoncteur(it.disjoncteur);
        ajouter({ kind: 'disjoncteur', largeur: Math.max(60, largeurTexte(txt)), textes: [txt], coupure: String(it.disjoncteur.pouvoirCoupureA) });
      } else if (it.kind === 'differentiel') {
        const td = texteDifferentiel(it.differentiel);
        ajouter({ kind: 'differentiel', largeur: Math.max(60, largeurTexte(td.type), largeurTexte(td.calibre)), textes: [td.type, td.calibre], coupure: td.coupure });
      } else if (it.kind === 'compteur') ajouter({ kind: 'compteur', largeur: 72, textes: [it.texte] });
      else ajouter({ kind: 'cable', largeur: Math.max(60, largeurTexte(it.texte)), textes: [it.texte], ...(it.pose !== undefined && { pose: it.pose }) });
    }
    return { elements: els, xFin: x };
  }
  // Ordre de l'arrivée : câble avant compteur, disjoncteur général, compteur, câble après compteur, différentiel général (300 mA)
  if (t.cableAmont !== undefined && t.cableAmont !== '') ajouter({ kind: 'cable', largeur: Math.max(60, largeurTexte(t.cableAmont)), textes: [t.cableAmont], ...(t.poseCableAmont !== undefined && { pose: t.poseCableAmont }) });
  if (t.disjoncteurGeneral !== undefined) {
    const txt = texteDisjoncteur(t.disjoncteurGeneral);
    ajouter({ kind: 'disjoncteur', largeur: Math.max(60, largeurTexte(txt)), textes: [txt], coupure: String(t.disjoncteurGeneral.pouvoirCoupureA) });
  }
  ajouter({ kind: 'compteur', largeur: 72, textes: ['kWh'] });
  if (t.cableCompteur !== undefined && t.cableCompteur !== '') ajouter({ kind: 'cable', largeur: Math.max(60, largeurTexte(t.cableCompteur)), textes: [t.cableCompteur], ...(t.poseCableCompteur !== undefined && { pose: t.poseCableCompteur }) });
  if (t.differentielGeneral !== undefined) {
    const td = texteDifferentiel(t.differentielGeneral);
    ajouter({ kind: 'differentiel', largeur: Math.max(60, largeurTexte(td.type), largeurTexte(td.calibre)), textes: [td.type, td.calibre], coupure: td.coupure });
  }
  return { elements: els, xFin: x };
}

/** Symbole dont la commande bifurque vers plusieurs charges (double allumage). */
export const SYMBOLE_FOURCHE = 'commutateur-double-allumage';
/** Espace réservé à la barre verticale de la fourche */
export const LARGEUR_FOURCHE = 20;

/**
 * Une ligne « à fourche » : un double allumage suivi d'au moins deux lampes. Le schéma montre alors la commande,
 * puis une barre verticale d'où partent les lampes, l'une au-dessus de l'autre. Renvoie l'indice de la première
 * charge (les charges sont empilées dans une même colonne), ou -1 si la ligne n'a pas de fourche.
 */
export function indexFourche(l: LigneUni): number {
  if (!l.symboles.some((s) => s.symboleId === SYMBOLE_FOURCHE)) return -1;
  const charges = l.symboles.filter((s) => s.role === 'charge' && !s.sansDessin);
  if (charges.reduce((n, s) => n + s.quantite, 0) < 2) return -1;
  return l.symboles.findIndex((s) => s.role === 'charge' && !s.sansDessin);
}

/** Positions x des symboles d'une ligne ; une fourche empile ses charges dans une seule colonne. */
export function positionsLigne(l: LigneUni, x0: number, largeurSymbole: (id: string) => number): { xs: number[]; fin: number } {
  const f = indexFourche(l);
  const largeur = (s: SymboleLigne) => (s.sansDessin ? LARGEUR_SANS_DESSIN : largeurSymbole(s.symboleId));
  let cx = x0;
  const xs: number[] = [];
  let xColonne = 0;
  let largeurColonne = 0;
  l.symboles.forEach((s, j) => {
    if (f >= 0 && s.role === 'charge' && !s.sansDessin) {
      if (j === f) {
        cx += LARGEUR_FOURCHE;
        xColonne = cx;
      }
      xs.push(xColonne);
      largeurColonne = Math.max(largeurColonne, largeur(s));
      return;
    }
    xs.push(cx);
    cx += largeur(s);
  });
  return { xs, fin: Math.max(cx, f >= 0 ? xColonne + largeurColonne : cx) };
}

/** Nombre de branches (lampes) d'une ligne à fourche ; 0 sans fourche. */
export function nbBranchesFourche(l: LigneUni): number {
  return indexFourche(l) < 0 ? 0 : l.symboles.filter((s) => s.role === 'charge' && !s.sansDessin).reduce((n, s) => n + s.quantite, 0);
}

/** Demi-écart entre l'axe d'une ligne à fourche et sa lampe la plus proche (la fourche s'ouvre d'autant). */
export function ecartFourche(pas: number): number {
  return Math.max(9, Math.min(14, pas * 0.4));
}

/** Demi-hauteur occupée par une ligne autour de son axe. */
function demiHauteurLigne(l: LigneUni, pas: number): number {
  const k = nbBranchesFourche(l);
  return k >= 2 ? ecartFourche(pas) * (k - 1) + 10 : Math.min(15, pas / 2);
}

/**
 * Hauteurs des lignes d'un circuit, comptées depuis la première (0, puis valeurs croissantes) : l'écart normal est `pas`,
 * élargi autour d'une fourche (double allumage) pour que ses lampes ne chevauchent pas celles de la ligne voisine.
 */
export function decalagesLignes(lignes: readonly LigneUni[], pas: number): number[] {
  const res: number[] = [];
  let y = 0;
  lignes.forEach((l, k) => {
    if (k > 0) {
      const prec = lignes[k - 1] as LigneUni;
      const fourche = nbBranchesFourche(l) >= 2 || nbBranchesFourche(prec) >= 2;
      y += fourche ? Math.max(pas, demiHauteurLigne(prec, pas) + demiHauteurLigne(l, pas) + 8) : pas;
    }
    res.push(y);
  });
  return res;
}

function largeurBranche(b: BrancheUnifilaire, largeurSymbole: (id: string) => number): number {
  let maxContenu = 0;
  for (const l of b.lignes) {
    const w = positionsLigne(l, 0, largeurSymbole).fin;
    maxContenu = Math.max(maxContenu, w);
  }
  return Math.max(LARGEUR_MIN_BRANCHE, ESPACE_GAUCHE + maxContenu + ESPACE_DROITE);
}

/** Largeur minimale d'un groupe : de quoi écrire les textes du différentiel et poser le bouton « + ». */
function largeurMiniGroupe(d: Differentiel | undefined): number {
  if (d === undefined) return LARGEUR_MIN_GROUPE;
  const t = texteDifferentiel(d);
  return Math.max(LARGEUR_MIN_GROUPE, 38 + Math.max(t.type.length, t.calibre.length) * 4.9);
}

/** Répartit les groupes (différentiels) et leurs circuits en pages A4 et calcule toutes les positions. */
export function disposerUnifilaire(u: Unifilaire, params: ParametresMiseEnPage): UnifilaireDispose {
  const maxLignes = Math.max(1, ...u.branches.map((b) => b.lignes.length));
  // un circuit qui alimente un coffret porte son nom au-dessus de sa tige : on garde la place
  const reserve = u.branches.some((b) => b.coffret !== undefined) ? 40 : 0;
  const profondeur = (g: GroupeUnifilaire): number => (g.enfants.length === 0 ? 0 : 1 + Math.max(...g.enfants.map(profondeur)));
  const etages = Math.max(0, ...u.groupes.map(profondeur));
  const disponible = PAGE_A4.yBarre - PAGE_A4.hautSocle - PAGE_A4.margeHaut - reserve - etages * DEC_ENFANT;
  let pasLigne = maxLignes <= 1 ? PAGE_A4.pasLigneMax : Math.min(PAGE_A4.pasLigneMax, disponible / (maxLignes - 1));
  // les fourches (double allumage) prennent plus de place : on resserre le pas pour que tout tienne sur la page
  if (u.branches.some((b) => b.lignes.some((l) => nbBranchesFourche(l) >= 2))) {
    const hauteur = (pas: number) => Math.max(0, ...u.branches.map((b) => decalagesLignes(b.lignes, pas).at(-1) ?? 0));
    while (pasLigne > 14 && hauteur(pasLigne) > disponible) pasLigne -= 1;
  }

  const arriveeDisposee = disposerArrivee(u.tableau, 70, u.chaine);
  const pages: PageUnifilaire[] = [];
  const nouvellePage = (): PageUnifilaire => ({
    numero: pages.length + 1,
    nomTableau: u.tableau.nom,
    avecArrivee: pages.length === 0,
    branches: [],
    groupes: [],
    arrivee: pages.length === 0 ? arriveeDisposee.elements : [],
    xJonction: arriveeDisposee.xFin,
    yArrivee: PAGE_A4.yChaine,
    alim: { x0: PAGE_A4.xDebut - 10, x1: PAGE_A4.xDebut, y: PAGE_A4.yAlim },
  });
  let page = nouvellePage();
  pages.push(page);
  let curseur: number = PAGE_A4.xDebutPremiere;

  // le haut d'un différentiel posé sur une barre : sa propre barre est DEC_ENFANT plus haut
  const largeurGroupe = (g: GroupeUnifilaire): number =>
    Math.max(
      largeurMiniGroupe(g.differentiel),
      g.branches.reduce((n, b) => n + largeurBranche(b, params.largeurSymbole), 0) + g.enfants.reduce((n, e) => n + largeurGroupe(e), 0),
    );

  let poses = 0; // éléments déjà posés sur la barre du groupe de tête en cours
  const ouvrir = (g: GroupeUnifilaire, suite: boolean): GroupeDispose => {
    poses = 0;
    const gd: GroupeDispose = {
      ...(g.differentielId !== undefined && { differentielId: g.differentielId }),
      ...(g.differentiel !== undefined && { differentiel: g.differentiel }),
      suite,
      circuitIds: [],
      xMin: curseur,
      xMax: curseur,
      xBarre0: curseur + 6,
      xBarre1: curseur,
      xDiff: curseur + 20,
      xPlus: curseur,
      y: PAGE_A4.yBarre,
      ySource: PAGE_A4.yAlim,
      enfant: false,
      ...(g.differentiel !== undefined && { textes: texteDifferentiel(g.differentiel) }),
    };
    page.groupes.push(gd);
    return gd;
  };
  const fermer = (gd: GroupeDispose, mini: number) => {
    gd.xMax = Math.max(gd.xMin + mini, curseur);
    gd.xBarre1 = gd.xMax - 12;
    gd.xPlus = gd.xMax + ESPACE_GROUPES / 2;
    curseur = gd.xMax + ESPACE_GROUPES;
  };
  const poserBranche = (b: BrancheUnifilaire, w: number, gd: GroupeDispose, base: number) => {
    const x = curseur + ESPACE_GAUCHE;
    const decalages = decalagesLignes(b.lignes, pasLigne);
    const yLignes = b.lignes.map((_, k) => base - PAGE_A4.hautSocle - (decalages[k] ?? 0));
    const xSymboles = b.lignes.map((l) => positionsLigne(l, x, params.largeurSymbole).xs);
    page.branches.push({ ...b, x, xMin: curseur, xMax: curseur + w, yLignes, xSymboles, base });
    gd.circuitIds.push(b.circuitId);
    curseur += w;
  };
  /** Différentiel posé sur une barre, comme un disjoncteur : sa barre est au-dessus, ses circuits partent d'elle. */
  const poserEnfant = (c: GroupeUnifilaire, baseParent: number) => {
    const base = baseParent - DEC_ENFANT;
    const x0 = curseur;
    const w = largeurGroupe(c);
    const gd: GroupeDispose = {
      ...(c.differentielId !== undefined && { differentielId: c.differentielId }),
      ...(c.differentiel !== undefined && { differentiel: c.differentiel }),
      suite: false,
      circuitIds: [],
      xMin: x0,
      xMax: x0 + w,
      xBarre0: x0 + 6,
      xBarre1: x0 + w - 12,
      xDiff: x0 + ESPACE_GAUCHE,
      xPlus: x0 + w + 3,
      y: base,
      ySource: baseParent,
      enfant: true,
      ...(c.differentiel !== undefined && { textes: texteDifferentiel(c.differentiel) }),
    };
    page.groupes.push(gd);
    c.branches.forEach((b) => poserBranche(b, largeurBranche(b, params.largeurSymbole), gd, base));
    c.enfants.forEach((e) => poserEnfant(e, base));
    curseur = x0 + w;
  };

  for (const g of u.groupes) {
    const mini = largeurMiniGroupe(g.differentiel);
    const largeurs = g.branches.map((b) => largeurBranche(b, params.largeurSymbole));
    const total = Math.max(mini, largeurs.reduce((n, w) => n + w, 0) + g.enfants.reduce((n, e) => n + largeurGroupe(e), 0));
    // Un groupe qui tient sur une page n'est pas coupé : il passe en entier à la page suivante.
    if (curseur + total > PAGE_A4.xFin && page.groupes.length > 0 && total <= PAGE_A4.xFin - PAGE_A4.xDebut) {
      page = nouvellePage();
      pages.push(page);
      curseur = PAGE_A4.xDebut;
    }
    let gd = ouvrir(g, false);
    const saut = () => {
      fermer(gd, mini);
      page = nouvellePage();
      pages.push(page);
      curseur = PAGE_A4.xDebut;
      gd = ouvrir(g, true);
    };
    g.branches.forEach((b, i) => {
      const w = largeurs[i] ?? LARGEUR_MIN_BRANCHE;
      if (curseur + w > PAGE_A4.xFin && poses > 0) saut();
      poserBranche(b, w, gd, PAGE_A4.yBarre);
      poses += 1;
    });
    // les différentiels posés sur la barre : un bloc entier, jamais coupé entre deux pages
    g.enfants.forEach((e) => {
      if (curseur + largeurGroupe(e) > PAGE_A4.xFin && poses > 0) saut();
      poserEnfant(e, PAGE_A4.yBarre);
      poses += 1;
    });
    fermer(gd, mini);
  }

  pages.forEach((pg, i) => {
    const xs = pg.groupes.filter((gd) => !gd.enfant).map((gd) => gd.xDiff);
    const xMax = xs.length > 0 ? Math.max(...xs) : undefined;
    const derniere = i === pages.length - 1;
    // La ligne d'alimentation va de l'arrivée (page 1) ou du bord (suite) jusqu'au dernier différentiel.
    const bornes = [...xs, ...(pg.avecArrivee ? [pg.xJonction] : [])];
    const fin = bornes.length > 0 ? Math.max(...bornes) : PAGE_A4.xDebut + 40;
    const debut = pg.avecArrivee ? Math.min(pg.xJonction, ...(xs.length > 0 ? [Math.min(...xs)] : [])) : PAGE_A4.xDebut - 10;
    if (derniere) {
      // le « + » se place après le dernier différentiel et après la jonction de l'arrivée
      pg.xPlusDifferentiel = Math.max(xMax ?? fin, fin) + 34;
      pg.alim = { x0: debut, x1: pg.xPlusDifferentiel - 10, y: PAGE_A4.yAlim };
    } else {
      pg.alim = { x0: debut, x1: fin, y: PAGE_A4.yAlim };
    }
  });
  return { pages, pasLigne, tableau: u.tableau, sansCircuit: u.sansCircuit };
}

// ---------------------------------------------------------------------------
// Où tombe un point de la page ? (glisser-déposer, clic droit sur une zone vide)
// ---------------------------------------------------------------------------

export interface CibleUnifilaire {
  circuitId: Id;
  /** Numéro de la ligne visée, ou null : en dehors de toute ligne = nouvelle ligne du circuit */
  numero: number | null;
}

/** Circuit (colonne) et ligne sous le point (x, y) de la page ; null hors de toute branche. */
export function cibleUnifilaire(page: PageUnifilaire, x: number, y: number, pasLigne: number): CibleUnifilaire | null {
  const b = page.branches.find((br) => x >= br.xMin && x < br.xMax);
  if (b === undefined || y > b.base + 4) return null;
  let meilleur: { numero: number; ecart: number } | null = null;
  b.lignes.forEach((l, i) => {
    const ecart = Math.abs(y - (b.yLignes[i] ?? 0));
    if (ecart <= Math.max(pasLigne, 20) / 2 && (meilleur === null || ecart < meilleur.ecart)) meilleur = { numero: l.numero, ecart };
  });
  const m = meilleur as { numero: number } | null;
  return { circuitId: b.circuitId, numero: m === null ? null : m.numero };
}

// ---------------------------------------------------------------------------
// Liens interrupteur → lampe (même circuit, même numéro de ligne)
// ---------------------------------------------------------------------------

export interface LienCommande {
  commandeId: Id;
  chargeId: Id;
  circuitId: Id;
  numero: number;
}

/**
 * Les symboles « commande » (interrupteur, va-et-vient…) et « charge » (lampe, prise…) d'une même ligne d'un
 * circuit sont liés. Un va-et-vient donne deux liens vers la même lampe. Les liens ne traversent pas les étages.
 */
export function liensCommande(p: Projet, bib: Bibliotheque): LienCommande[] {
  const points = numerosPoints(p);
  const groupes = new Map<string, { circuitId: Id; numero: number; commandes: Id[]; charges: Id[] }>();
  for (const el of Object.values(p.elements)) {
    const s = bib.get(el.symboleId);
    if (s?.categorie === 'terre') continue;
    if (el.circuitId === undefined || !(el.circuitId in p.circuits)) continue;
    const numero = points.get(el.id) ?? 1;
    const cle = `${el.circuitId}|${numero}`;
    const g = groupes.get(cle) ?? { circuitId: el.circuitId, numero, commandes: [], charges: [] };
    (s?.unifilaire?.role === 'commande' ? g.commandes : g.charges).push(el.id);
    groupes.set(cle, g);
  }
  const res: LienCommande[] = [];
  for (const g of groupes.values()) {
    for (const co of g.commandes) {
      for (const ch of g.charges) {
        if (p.elements[co]?.etageId !== p.elements[ch]?.etageId) continue;
        res.push({ commandeId: co, chargeId: ch, circuitId: g.circuitId, numero: g.numero });
      }
    }
  }
  return res;
}
