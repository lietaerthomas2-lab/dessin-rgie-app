// TOUTE modification du projet passe par une commande sérialisable (JSON).
// La souris, le tactile, la voix et l'IA produisent les mêmes commandes.
import { ouvertureTient, ouverturesSeChevauchent } from '../geometry/ouverture.ts';
import { alimentants, borneValide, hauteurNoeud, largeurNoeud, disjoncteurLibre, filsDe, memeBorne, repereSuivant, synchroniserCircuits } from '../derive/canevas.ts';
import { coffretAlimente, coffretsEnAval } from '../derive/coffrets.ts';
import { codeInfluence, ecartsCanoniques } from '../derive/influences.ts';
import { NATURES_PASSE } from '../model/types.ts';
import { differentielsAvecGeneral, numerosPoints, prochainPoint, TABLEAU_PAR_DEFAUT } from '../derive/unifilaire.ts';
import { validerSymbolePerso } from '../symbols/perso.ts';
import { erreurModelesPieces } from '../model/modeles-pieces.ts';
import { avecTitreAuto } from '../model/titre-dossier.ts';
import type { SymbolePerso } from '../model/symbole.ts';
import type {
  Annexe,
  Elevation,
  Etage,
  ParametresDossier,
  ModelePieceSauve,
  OrganisationSymboles,
  Canevas,
  Circuit,
  Differentiel,
  Disjoncteur,
  Element,
  Escalier,
  Extremite,
  SousTableau,
  PasseCable,
  NaturePasse,
  Fil,
  Id,
  InfosProjet,
  Influence,
  Liaison,
  Mur,
  NoeudCanevas,
  Ouverture,
  Point,
  Projet,
  TypeLiaison,
} from '../model/types.ts';

export type Commande =
  | { type: 'ajouterEtage'; etage: Etage; position?: 'debut' | 'fin' }
  | { type: 'supprimerEtage'; id: Id }
  | { type: 'deplacerEtage'; id: Id; sens: 1 | -1 }
  | { type: 'modifierEtage'; id: Id; patch: { nom?: string; hauteurPlafondMm?: number } }
  | { type: 'ajouterElevation'; elevation: Elevation }
  | { type: 'ajouterPasse'; elevationId: Id; passe: PasseCable }
  | { type: 'modifierPasse'; elevationId: Id; id: Id; patch: { nature?: NaturePasse; cable?: string | null; circuitId?: Id | null; points?: Point[] } }
  | { type: 'supprimerPasse'; elevationId: Id; id: Id }
  | { type: 'modifierElevation'; id: Id; patch: { nom?: string; murId?: Id; cote?: 1 | -1; dansDossier?: boolean } }
  | { type: 'supprimerElevation'; id: Id }
  | { type: 'modifierDossier'; patch: Partial<ParametresDossier> }
  /** Ordre et catégories des symboles de la palette ; null = ordre d'origine */
  | { type: 'organiserSymboles'; organisation: OrganisationSymboles | null }
  | { type: 'enregistrerModelesPieces'; modeles: ModelePieceSauve[] | null }
  | { type: 'ajouterAnnexe'; annexe: Annexe }
  | { type: 'supprimerAnnexe'; id: Id }
  | { type: 'modifierAnnexe'; id: Id; patch: Partial<Pick<Annexe, 'nom' | 'pleinePage'>> }
  | { type: 'deplacerAnnexe'; id: Id; sens: -1 | 1 }
  /** position: null = remettre le nom au centre de la pièce */
  | { type: 'deplacerEtiquettePiece'; id: Id; position: Point | null }
  /** Crée ou remplace un symbole personnalisé (SVG nettoyés à l'enregistrement) */
  | { type: 'enregistrerSymbolePerso'; perso: SymbolePerso }
  | { type: 'supprimerSymbolePerso'; id: Id }
  | { type: 'ajouterMur'; mur: Mur }
  | { type: 'deplacerMur'; id: Id; a: Point; b: Point }
  | { type: 'modifierMur'; id: Id; patch: { epaisseurMm?: number } }
  | { type: 'supprimerMur'; id: Id }
  | { type: 'ajouterElement'; element: Element }
  /** murId: un id = rattacher à ce mur ; null = détacher ; absent = inchangé */
  | { type: 'deplacerElement'; id: Id; position: Point; murId?: Id | null; rotationDeg?: number }
  | { type: 'modifierElement'; id: Id; patch: { rotationDeg?: number; hauteurCm?: number; point?: number; /** texte vide ou null : efface la note */ note?: string | null } }
  | { type: 'supprimerElement'; id: Id }
  | { type: 'ajouterOuverture'; ouverture: Ouverture }
  /** Déplacer le long du mur, ou vers un autre mur (murId), éventuellement en changeant de côté */
  | { type: 'deplacerOuverture'; id: Id; distanceMm: number; murId?: Id; cote?: 1 | -1 }
  | {
      type: 'modifierOuverture';
      id: Id;
      patch: Partial<Pick<Ouverture, 'type' | 'largeurMm' | 'hauteurMm' | 'allegeMm' | 'cote' | 'charniere'>>;
    }
  | { type: 'supprimerOuverture'; id: Id }
  | { type: 'ajouterEscalier'; escalier: Escalier }
  | { type: 'deplacerEscalier'; id: Id; position: Point; rotationDeg?: number }
  | {
      type: 'modifierEscalier';
      id: Id;
      patch: Partial<Pick<Escalier, 'largeurMm' | 'longueurMm' | 'nbMarches' | 'rotationDeg' | 'forme' | 'sens'>>;
    }
  | { type: 'supprimerEscalier'; id: Id }
  | { type: 'creerCircuit'; circuit: Circuit }
  | { type: 'renommerPiece'; id: Id; nom: string }
  | { type: 'modifierCircuit'; id: Id; patch: Partial<Omit<Circuit, 'id' | 'differentielId' | 'tableauId'>> & { differentielId?: Id | null; tableauId?: Id | null } }
  | { type: 'ajouterDifferentiel'; differentiel: Differentiel }
  | { type: 'modifierDifferentiel'; id: Id; patch: Partial<Omit<Differentiel, 'id'>> }
  /** Les circuits du différentiel supprimé restent, hors différentiel */
  | { type: 'supprimerDifferentiel'; id: Id }
  /** Décale un différentiel d'un cran vers la gauche (-1) ou la droite (1) de l'unifilaire */
  | { type: 'deplacerDifferentiel'; id: Id; sens: -1 | 1 }
  | { type: 'supprimerCircuit'; id: Id }
  // ---- coffrets (sous-tableaux alimentés par un circuit) ----
  | { type: 'ajouterSousTableau'; sousTableau: SousTableau }
  | { type: 'modifierSousTableau'; id: Id; patch: { nom?: string; disjoncteurGeneral?: Disjoncteur | null } }
  /** Les circuits du coffret supprimé retournent au tableau principal */
  | { type: 'supprimerSousTableau'; id: Id }
  // ---- schéma libre ----
  | { type: 'ajouterNoeud'; noeud: NoeudCanevas }
  | { type: 'deplacerNoeud'; id: Id; position: Point }
  | { type: 'modifierNoeud'; id: Id; patch: { largeur?: number; hauteur?: number; texte?: string; repere?: string; disjoncteur?: Disjoncteur } }
  /** Retire l'élément et ses fils ; le circuit ou le différentiel qu'il représente reste dans le projet */
  | { type: 'supprimerNoeud'; id: Id }
  /**
   * Change la nature d'un appareil du schéma, en gardant sa place et ses fils : disjoncteur sans circuit → différentiel
   * (un différentiel du tableau est créé), différentiel → disjoncteur sans circuit (le différentiel du tableau est retiré
   * s'il n'est plus dessiné nulle part).
   */
  /** Crée un coffret à partir des nœuds sélectionnés à la souris (barre, disjoncteurs, différentiels…) : les circuits qu'ils portent y sont rangés, un cadre est tracé. */
  | { type: 'creerCoffretDepuisNoeuds'; id: Id; nom: string; noeudIds: Id[] }
  /** Range des circuits dans un coffret existant (coffretId) ou les remet dans le tableau principal (null). */
  | { type: 'affecterCoffret'; circuitIds: Id[]; coffretId: Id | null }
  | { type: 'transformerNoeud'; id: Id; vers: 'disjoncteur' | 'differentiel' }
  | { type: 'ajouterFil'; fil: Fil }
  | { type: 'modifierFil'; id: Id; cable: string }
  | { type: 'supprimerFil'; id: Id }
  /** Remplace tout le schéma libre (disposition automatique) */
  | { type: 'remplacerCanevas'; canevas: Canevas }
  /** `point` : numéro de la ligne du circuit où placer le symbole (ignoré si circuitId est null) */
  | { type: 'affecterCircuit'; elementId: Id; circuitId: Id | null; point?: number }
  /** Même symbole de remplacement (prise simple → double…) : position, rotation, circuit et ligne sont conservés */
  | { type: 'changerSymbole'; id: Id; symboleId: string; hauteurCm?: number }
  /** Rattache une charge (lampe…) à une commande (interrupteur…) : elles partagent circuit et numéro de ligne */
  | { type: 'lierElements'; commandeId: Id; chargeId: Id }
  /** Sort un symbole de sa ligne : il passe sur une nouvelle ligne du même circuit */
  | { type: 'delierElement'; id: Id }
  /** Plusieurs commandes en une seule étape d'historique (un seul « annuler ») */
  | { type: 'lot'; commandes: Commande[] }
  | { type: 'ajouterInfluence'; influence: Influence }
  | { type: 'modifierInfluence'; id: Id; patch: { batiment?: string | null; local?: string; explication?: string } }
  /** Fixe l'écart d'un code pour une ligne ; `valeur` null ou valeur non spécifique = retire l'écart */
  | { type: 'definirEcartInfluence'; id: Id; code: string; valeur: number | null }
  | { type: 'supprimerInfluence'; id: Id }
  /** Oublie les lignes supprimées à la main : celles des pièces du plan sont recréées */
  | { type: 'retablirInfluencesPieces' }
  | { type: 'ajouterLiaison'; liaison: Liaison }
  | { type: 'modifierLiaison'; id: Id; patch: { type?: TypeLiaison; sectionMm2?: number | null; cible?: string | null; via?: Point[] } }
  | { type: 'supprimerLiaison'; id: Id }
  | { type: 'modifierInfos'; patch: Partial<InfosProjet> }
  | { type: 'nouvelleRevision' };

export class ErreurCommande extends Error {}

function exiger(condition: boolean, message: string): asserts condition {
  if (!condition) throw new ErreurCommande(message);
}

function extremiteValide(p: Projet, e: Extremite): boolean {
  switch (e.type) {
    case 'libre':
      return true;
    case 'mur':
      return e.murId in p.murs && e.t >= 0 && e.t <= 1;
    case 'symbole':
      return e.elementId in p.elements;
  }
}

/** Ramène un angle dans [0, 360). */
export function normaliserAngle(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

function verifierOuverture(p: Projet, o: Ouverture): void {
  const mur = p.murs[o.murId];
  exiger(mur !== undefined, `Mur inconnu : ${o.murId}`);
  exiger(o.etageId in p.etages, `Étage inconnu : ${o.etageId}`);
  exiger(mur.etageId === o.etageId, "L'ouverture et le mur doivent être sur le même étage");
  exiger(Number.isFinite(o.largeurMm) && o.largeurMm >= 100, 'Largeur invalide (100 mm minimum)');
  exiger(Number.isFinite(o.hauteurMm) && o.hauteurMm > 0, 'Hauteur invalide');
  exiger(Number.isFinite(o.allegeMm) && o.allegeMm >= 0, 'Allège invalide (nombre >= 0 requis)');
  exiger(Number.isFinite(o.distanceMm), 'Position invalide');
  exiger(ouvertureTient(mur, o.distanceMm, o.largeurMm), "L'ouverture dépasse du mur");
  for (const autre of Object.values(p.ouvertures)) {
    if (autre.id === o.id || autre.murId !== o.murId) continue;
    exiger(!ouverturesSeChevauchent(o, autre), "L'ouverture chevauche une autre porte ou fenêtre");
  }
}

function verifierEscalier(p: Projet, e: Escalier): void {
  exiger(e.etageId in p.etages, `Étage inconnu : ${e.etageId}`);
  exiger(Number.isFinite(e.position.x) && Number.isFinite(e.position.y), 'Position invalide');
  exiger(Number.isFinite(e.rotationDeg), 'Rotation invalide');
  exiger(Number.isFinite(e.largeurMm) && e.largeurMm >= 300, 'Largeur invalide (300 mm minimum)');
  exiger(Number.isFinite(e.longueurMm) && e.longueurMm >= 300, 'Longueur invalide (300 mm minimum)');
  exiger(
    Number.isInteger(e.nbMarches) && e.nbMarches >= 2 && e.nbMarches <= 60,
    'Nombre de marches invalide (entier entre 2 et 60)',
  );
}

function refereElement(e: Extremite, elementId: Id): boolean {
  return e.type === 'symbole' && e.elementId === elementId;
}

/** Applique une commande et renvoie un NOUVEAU projet (l'ancien n'est jamais modifié). */
/** Applique une commande, puis renumérote les lignes des circuits : toujours 1, 2, 3… sans trou, dans l'ordre. */
export function appliquer(p: Projet, c: Commande): Projet {
  return normaliserPoints(appliquerBrut(p, c));
}

/** Numéros de ligne enregistrés = numéros affichés (compacts). Ne touche que les éléments qui ont un numéro enregistré. */
export function normaliserPoints(p: Projet): Projet {
  const points = numerosPoints(p);
  let elements: Projet['elements'] | undefined;
  for (const el of Object.values(p.elements)) {
    const n = points.get(el.id);
    if (el.point === undefined || n === undefined || el.point === n) continue;
    elements ??= { ...p.elements };
    elements[el.id] = { ...el, point: n };
  }
  return elements === undefined ? p : { ...p, elements };
}

function appliquerBrut(p: Projet, c: Commande): Projet {
  switch (c.type) {
    case 'ajouterMur': {
      exiger(c.mur.etageId in p.etages, `Étage inconnu : ${c.mur.etageId}`);
      exiger(!(c.mur.id in p.murs), `Mur déjà existant : ${c.mur.id}`);
      return { ...p, murs: { ...p.murs, [c.mur.id]: c.mur } };
    }
    case 'modifierMur': {
      const mur = p.murs[c.id];
      exiger(mur !== undefined, `Mur inconnu : ${c.id}`);
      const e = c.patch.epaisseurMm;
      if (e !== undefined) exiger(Number.isFinite(e) && e >= 20 && e <= 2000, 'Épaisseur invalide (entre 20 et 2000 mm)');
      return { ...p, murs: { ...p.murs, [c.id]: { ...mur, ...(e !== undefined && { epaisseurMm: Math.round(e) }) } } };
    }
    case 'deplacerMur': {
      const mur = p.murs[c.id];
      exiger(mur !== undefined, `Mur inconnu : ${c.id}`);
      const deplace = { ...mur, a: c.a, b: c.b };
      for (const o of Object.values(p.ouvertures)) {
        if (o.murId === c.id) {
          exiger(ouvertureTient(deplace, o.distanceMm, o.largeurMm), 'Une porte ou une fenêtre ne tient plus sur ce mur');
        }
      }
      return { ...p, murs: { ...p.murs, [c.id]: deplace } };
    }
    case 'supprimerMur': {
      const mur = p.murs[c.id];
      exiger(mur !== undefined, `Mur inconnu : ${c.id}`);
      const { [c.id]: _supprime, ...murs } = p.murs;
      // Les éléments restent sur le plan, simplement détachés du mur.
      const elements = Object.fromEntries(
        Object.entries(p.elements).map(([id, el]) => {
          if (el.murId !== c.id) return [id, el];
          const { murId: _retire, ...sansMur } = el;
          return [id, sansMur];
        }),
      );
      // Les liaisons accrochées au mur le restent à l'endroit où elles étaient (extrémité libre).
      const delibrer = (e: Extremite): Extremite =>
        e.type === 'mur' && e.murId === c.id
          ? {
              type: 'libre',
              x: mur.a.x + e.t * (mur.b.x - mur.a.x),
              y: mur.a.y + e.t * (mur.b.y - mur.a.y),
            }
          : e;
      const liaisons = Object.fromEntries(
        Object.entries(p.liaisons).map(([id, l]) => [
          id,
          { ...l, de: delibrer(l.de), vers: delibrer(l.vers) },
        ]),
      );
      // Les portes et fenêtres de ce mur disparaissent avec lui.
      const ouvertures = Object.fromEntries(
        Object.entries(p.ouvertures).filter(([, o]) => o.murId !== c.id),
      );
      const elevations = p.elevations === undefined ? undefined : Object.fromEntries(Object.entries(p.elevations).filter(([, e]) => e.murId !== c.id));
      return { ...p, murs, elements, liaisons, ouvertures, ...(elevations !== undefined && { elevations }) };
    }
    case 'ajouterElement': {
      const e = c.element;
      exiger(e.etageId in p.etages, `Étage inconnu : ${e.etageId}`);
      exiger(!(e.id in p.elements), `Élément déjà existant : ${e.id}`);
      exiger(e.murId === undefined || e.murId in p.murs, `Mur inconnu : ${e.murId}`);
      exiger(
        e.circuitId === undefined || e.circuitId in p.circuits,
        `Circuit inconnu : ${e.circuitId}`,
      );
      return { ...p, elements: { ...p.elements, [e.id]: e } };
    }
    case 'deplacerElement': {
      const el = p.elements[c.id];
      exiger(el !== undefined, `Élément inconnu : ${c.id}`);
      exiger(typeof c.murId !== 'string' || c.murId in p.murs, `Mur inconnu : ${c.murId}`);
      const { murId: _ancien, aPlacer: _provisoire, ...sansMur } = el;
      const murId = c.murId === undefined ? el.murId : c.murId;
      const suivant: Element = {
        ...sansMur,
        position: c.position,
        rotationDeg: c.rotationDeg === undefined ? el.rotationDeg : normaliserAngle(c.rotationDeg),
        ...(murId !== undefined && murId !== null && { murId }),
      };
      return { ...p, elements: { ...p.elements, [c.id]: suivant } };
    }
    case 'modifierElement': {
      const el = p.elements[c.id];
      exiger(el !== undefined, `Élément inconnu : ${c.id}`);
      const { rotationDeg, hauteurCm, point, note } = c.patch;
      exiger(note === undefined || note === null || (typeof note === 'string' && note.length <= 2000), 'Note invalide (2000 caractères maximum)');
      exiger(point === undefined || (Number.isInteger(point) && point >= 1), 'Numéro de point invalide (entier >= 1 requis)');
      exiger(
        hauteurCm === undefined || (Number.isFinite(hauteurCm) && hauteurCm >= 0),
        'Hauteur invalide (nombre >= 0 requis)',
      );
      exiger(rotationDeg === undefined || Number.isFinite(rotationDeg), 'Rotation invalide');
      const { note: _noteAvant, ...sansNote } = el;
      const noteFinale = note === undefined ? el.note : (note ?? '').trim() === '' ? undefined : (note ?? '').trim();
      const suivant: Element = {
        ...sansNote,
        ...(rotationDeg !== undefined && { rotationDeg: normaliserAngle(rotationDeg) }),
        ...(hauteurCm !== undefined && { hauteurCm }),
        ...(point !== undefined && { point }),
        ...(noteFinale !== undefined && { note: noteFinale }),
      };
      return { ...p, elements: { ...p.elements, [c.id]: suivant } };
    }
    case 'supprimerElement': {
      exiger(c.id in p.elements, `Élément inconnu : ${c.id}`);
      const { [c.id]: _supprime, ...elements } = p.elements;
      // Les liaisons attachées à l'élément supprimé le sont aussi.
      const liaisons = Object.fromEntries(
        Object.entries(p.liaisons).filter(
          ([, l]) => !refereElement(l.de, c.id) && !refereElement(l.vers, c.id),
        ),
      );
      return retirerDuCanevas({ ...p, elements, liaisons }, (n) => n.elementId === c.id);
    }
    case 'ajouterOuverture': {
      const o = c.ouverture;
      exiger(!(o.id in p.ouvertures), `Ouverture déjà existante : ${o.id}`);
      verifierOuverture(p, o);
      return { ...p, ouvertures: { ...p.ouvertures, [o.id]: o } };
    }
    case 'deplacerOuverture': {
      const o = p.ouvertures[c.id];
      exiger(o !== undefined, `Ouverture inconnue : ${c.id}`);
      const suivante: Ouverture = {
        ...o,
        distanceMm: c.distanceMm,
        murId: c.murId ?? o.murId,
        cote: c.cote ?? o.cote,
      };
      verifierOuverture(p, suivante);
      return { ...p, ouvertures: { ...p.ouvertures, [c.id]: suivante } };
    }
    case 'modifierOuverture': {
      const o = p.ouvertures[c.id];
      exiger(o !== undefined, `Ouverture inconnue : ${c.id}`);
      exiger(c.patch.type === undefined || ['porte', 'fenetre', 'baie'].includes(c.patch.type), "Type d'ouverture inconnu");
      const suivante: Ouverture = { ...o, ...c.patch };
      verifierOuverture(p, suivante);
      return { ...p, ouvertures: { ...p.ouvertures, [c.id]: suivante } };
    }
    case 'supprimerOuverture': {
      exiger(c.id in p.ouvertures, `Ouverture inconnue : ${c.id}`);
      const { [c.id]: _supprimee, ...ouvertures } = p.ouvertures;
      return { ...p, ouvertures };
    }
    case 'ajouterEscalier': {
      exiger(!(c.escalier.id in p.escaliers), `Escalier déjà existant : ${c.escalier.id}`);
      verifierEscalier(p, c.escalier);
      return { ...p, escaliers: { ...p.escaliers, [c.escalier.id]: c.escalier } };
    }
    case 'deplacerEscalier': {
      const e = p.escaliers[c.id];
      exiger(e !== undefined, `Escalier inconnu : ${c.id}`);
      const suivant: Escalier = {
        ...e,
        position: c.position,
        rotationDeg: c.rotationDeg === undefined ? e.rotationDeg : normaliserAngle(c.rotationDeg),
      };
      verifierEscalier(p, suivant);
      return { ...p, escaliers: { ...p.escaliers, [c.id]: suivant } };
    }
    case 'modifierEscalier': {
      const e = p.escaliers[c.id];
      exiger(e !== undefined, `Escalier inconnu : ${c.id}`);
      const suivant: Escalier = { ...e, ...c.patch };
      if (c.patch.rotationDeg !== undefined) suivant.rotationDeg = normaliserAngle(c.patch.rotationDeg);
      if (suivant.forme === 'colimacon') {
        // Un colimaçon est un cercle : une seule dimension (le diamètre)
        const diametre = c.patch.largeurMm ?? c.patch.longueurMm ?? suivant.largeurMm;
        suivant.largeurMm = diametre;
        suivant.longueurMm = diametre;
      }
      verifierEscalier(p, suivant);
      return { ...p, escaliers: { ...p.escaliers, [c.id]: suivant } };
    }
    case 'supprimerEscalier': {
      exiger(c.id in p.escaliers, `Escalier inconnu : ${c.id}`);
      const { [c.id]: _supprime, ...escaliers } = p.escaliers;
      return { ...p, escaliers };
    }
    case 'creerCircuit': {
      exiger(!(c.circuit.id in p.circuits), `Circuit déjà existant : ${c.circuit.id}`);
      exiger(c.circuit.nom.trim() !== '', 'Le circuit doit avoir un nom');
      exiger(c.circuit.differentielId === undefined || differentielExiste(p, c.circuit.differentielId), `Différentiel inconnu : ${String(c.circuit.differentielId)}`);
      exiger(c.circuit.tableauId === undefined || c.circuit.tableauId in (p.sousTableaux ?? {}), `Coffret inconnu : ${String(c.circuit.tableauId)}`);
      return { ...p, circuits: { ...p.circuits, [c.circuit.id]: c.circuit } };
    }
    case 'renommerPiece': {
      const piece = p.pieces[c.id];
      exiger(piece !== undefined, `Pièce inconnue : ${c.id}`);
      exiger(c.nom.trim() !== '', 'La pièce doit avoir un nom');
      const { nomAuto: _auto, ...reste } = piece;
      return { ...p, pieces: { ...p.pieces, [c.id]: { ...reste, nom: c.nom.trim() } } };
    }
    case 'modifierCircuit': {
      const circuit = p.circuits[c.id];
      exiger(circuit !== undefined, `Circuit inconnu : ${c.id}`);
      const { differentielId: diff, tableauId: tab, ...patch } = c.patch;
      // Saisir un nom à la main met fin au nom automatique (sauf demande explicite)
      const sansAuto = patch.nom !== undefined && patch.nomAuto === undefined ? { nomAuto: false } : {};
      const { differentielId: _ancien, tableauId: _ancienTab, ...brut } = { ...circuit, ...patch, ...sansAuto, id: circuit.id };
      const { nomAuto: auto, ...sansNomAuto } = brut;
      const sansDiff = auto === true ? { ...sansNomAuto, nomAuto: true } : sansNomAuto;
      exiger(diff === null || diff === undefined || differentielExiste(p, diff), `Différentiel inconnu : ${String(diff)}`);
      exiger(tab === null || tab === undefined || tab in (p.sousTableaux ?? {}), `Coffret inconnu : ${String(tab)}`);
      exiger(tab === null || tab === undefined || !coffretsEnAval(p, c.id).has(tab), 'Un circuit ne peut pas partir du coffret qu\'il alimente');
      const choisi = diff === undefined ? circuit.differentielId : diff === null ? undefined : diff;
      const choisiTab = tab === undefined ? circuit.tableauId : tab === null ? undefined : tab;
      const nouveau: Circuit = { ...sansDiff, ...(choisi !== undefined && { differentielId: choisi }), ...(choisiTab !== undefined && { tableauId: choisiTab }) };
      exiger(nouveau.nom.trim() !== '', 'Le circuit doit avoir un nom');
      return { ...p, circuits: { ...p.circuits, [c.id]: nouveau } };
    }
    case 'ajouterDifferentiel': {
      const d = c.differentiel;
      const t = p.infos.tableau ?? TABLEAU_PAR_DEFAUT;
      exiger(typeof d.id === 'string' && d.id !== '', 'Identifiant de différentiel invalide');
      exiger(!t.differentiels.some((x) => x.id === d.id), `Différentiel déjà existant : ${d.id}`);
      exiger(d.coffretId === undefined || d.coffretId in (p.sousTableaux ?? {}), `Coffret inconnu : ${String(d.coffretId)}`);
      exiger(d.coffretId === undefined || !t.differentiels.some((x) => x.coffretId === d.coffretId), 'Ce coffret a déjà un différentiel de tête');
      exiger(d.surBarre === undefined || d.surBarre === 'principal' || t.differentiels.some((x) => x.id === d.surBarre && x.coffretId === undefined), `Barre inconnue : ${String(d.surBarre)}`);
      exiger([d.sensibiliteMa, d.calibreA, d.pouvoirCoupureA].every((v) => Number.isFinite(v) && v > 0), 'Valeurs de différentiel invalides');
      return { ...p, infos: { ...p.infos, tableau: { ...t, differentiels: [...t.differentiels, d] } } };
    }
    case 'modifierDifferentiel': {
      const t = p.infos.tableau ?? TABLEAU_PAR_DEFAUT;
      if (t.differentielGeneral?.id === c.id) {
        const g: Differentiel = { ...t.differentielGeneral, ...c.patch, id: c.id };
        exiger([g.sensibiliteMa, g.calibreA, g.pouvoirCoupureA].every((v) => Number.isFinite(v) && v > 0), 'Valeurs de différentiel invalides');
        return { ...p, infos: { ...p.infos, tableau: { ...t, differentielGeneral: g } } };
      }
      const d = t.differentiels.find((x) => x.id === c.id);
      exiger(d !== undefined, `Différentiel inconnu : ${c.id}`);
      const nouveau: Differentiel = { ...d, ...c.patch, id: d.id };
      exiger([nouveau.sensibiliteMa, nouveau.calibreA, nouveau.pouvoirCoupureA].every((v) => Number.isFinite(v) && v > 0), 'Valeurs de différentiel invalides');
      const differentiels = t.differentiels.map((x) => (x.id === c.id ? nouveau : x));
      return { ...p, infos: { ...p.infos, tableau: { ...t, differentiels } } };
    }
    case 'supprimerDifferentiel': {
      const t = p.infos.tableau ?? TABLEAU_PAR_DEFAUT;
      if (t.differentielGeneral?.id === c.id) {
        const { differentielGeneral: _g, ...sansGeneral } = t;
        return retirerDuCanevas({ ...p, infos: { ...p.infos, tableau: sansGeneral } }, (n) => n.differentielId === c.id);
      }
      exiger(t.differentiels.some((x) => x.id === c.id), `Différentiel inconnu : ${c.id}`);
      const circuits = Object.fromEntries(
        Object.entries(p.circuits).map(([id, ci]) => {
          if (ci.differentielId !== c.id) return [id, ci];
          const { differentielId: _d, ...reste } = ci;
          return [id, reste];
        }),
      );
      const differentiels = t.differentiels.filter((x) => x.id !== c.id);
      return retirerDuCanevas({ ...p, circuits, infos: { ...p.infos, tableau: { ...t, differentiels } } }, (n) => n.differentielId === c.id);
    }
    case 'deplacerDifferentiel': {
      const t = p.infos.tableau ?? TABLEAU_PAR_DEFAUT;
      const i = t.differentiels.findIndex((x) => x.id === c.id);
      exiger(i >= 0, `Différentiel inconnu : ${c.id}`);
      const j = i + c.sens;
      exiger(j >= 0 && j < t.differentiels.length, 'Déjà au bout du tableau');
      const differentiels = [...t.differentiels];
      [differentiels[i], differentiels[j]] = [differentiels[j] as Differentiel, differentiels[i] as Differentiel];
      return { ...p, infos: { ...p.infos, tableau: { ...t, differentiels } } };
    }
    case 'supprimerCircuit': {
      exiger(c.id in p.circuits, `Circuit inconnu : ${c.id}`);
      const { [c.id]: _retire, ...circuits } = p.circuits;
      // Les éléments du circuit supprimé redeviennent « sans circuit ».
      const elements = Object.fromEntries(
        Object.entries(p.elements).map(([id, el]) => {
          if (el.circuitId !== c.id) return [id, el];
          const { circuitId: _c, point: _pt, ...reste } = el;
          return [id, reste];
        }),
      );
      const coffret = coffretAlimente(p, c.id);
      const q = { ...p, circuits, elements };
      return retirerDuCanevas(coffret === undefined ? q : retirerCoffret(q, coffret.id), (n) => n.circuitId === c.id);
    }
    case 'ajouterSousTableau': {
      const st = c.sousTableau;
      exiger(typeof st.id === 'string' && st.id !== '', 'Identifiant de coffret invalide');
      exiger(!(st.id in (p.sousTableaux ?? {})), `Coffret déjà existant : ${st.id}`);
      exiger(st.nom.trim() !== '', 'Le coffret doit avoir un nom');
      const amont = p.circuits[st.circuitAmontId];
      exiger(amont !== undefined, `Circuit inconnu : ${st.circuitAmontId}`);
      exiger(coffretAlimente(p, st.circuitAmontId) === undefined, 'Ce circuit alimente déjà un coffret');
      return { ...p, sousTableaux: { ...(p.sousTableaux ?? {}), [st.id]: { ...st, nom: st.nom.trim() } } };
    }
    case 'modifierSousTableau': {
      const st = p.sousTableaux?.[c.id];
      exiger(st !== undefined, `Coffret inconnu : ${c.id}`);
      const nom = c.patch.nom ?? st.nom;
      exiger(nom.trim() !== '', 'Le coffret doit avoir un nom');
      const { disjoncteurGeneral: _ancien, ...sansDisj } = st;
      const dg = c.patch.disjoncteurGeneral === undefined ? st.disjoncteurGeneral : c.patch.disjoncteurGeneral === null ? undefined : c.patch.disjoncteurGeneral;
      return { ...p, sousTableaux: { ...(p.sousTableaux ?? {}), [c.id]: { ...sansDisj, nom: nom.trim(), ...(dg !== undefined && { disjoncteurGeneral: dg }) } } };
    }
    case 'supprimerSousTableau': {
      exiger(p.sousTableaux?.[c.id] !== undefined, `Coffret inconnu : ${c.id}`);
      return retirerCoffret(p, c.id);
    }
    case 'ajouterNoeud': {
      const n = c.noeud;
      const cv = p.canevas ?? VIDE;
      exiger(!(n.id in cv.noeuds), `Élément déjà existant : ${n.id}`);
      exiger(Number.isFinite(n.position.x) && Number.isFinite(n.position.y), 'Position invalide');
      noeudValide(p, cv, n);
      const pose = [n.circuitId, n.elementId, n.differentielId];
      const masques = (cv.masques ?? []).filter((x) => !pose.includes(x));
      const { masques: _anciens, ...sansMasquesCv } = cv;
      return synchroniserCircuits({ ...p, canevas: { ...sansMasquesCv, noeuds: { ...cv.noeuds, [n.id]: n }, ...(masques.length > 0 && { masques }) } });
    }
    case 'deplacerNoeud': {
      const { cv, n } = noeudDe(p, c.id);
      exiger(Number.isFinite(c.position.x) && Number.isFinite(c.position.y), 'Position invalide');
      return { ...p, canevas: { ...cv, noeuds: { ...cv.noeuds, [n.id]: { ...n, position: c.position } } } };
    }
    case 'modifierNoeud': {
      const { cv, n } = noeudDe(p, c.id);
      const { largeur, hauteur, repere, disjoncteur } = c.patch;
      exiger(repere === undefined || repere === '' || !Object.values(cv.noeuds).some((o) => o.id !== n.id && o.repere === repere), `Le repère ${repere ?? ''} est déjà pris`);
      exiger(disjoncteur === undefined || (n.type === 'disjoncteur' && n.circuitId === undefined && disjoncteur.calibreA > 0 && disjoncteur.pouvoirCoupureA >= 0), 'Caractéristiques de disjoncteur sans objet');
      exiger(largeur === undefined || (n.type === 'barre' || n.type === 'tableau') && largeur >= 20, 'Largeur invalide');
      exiger(hauteur === undefined || (n.type === 'tableau' && hauteur >= 20), 'Hauteur invalide');
      const { repere: _r, ...sansRepere } = n;
      const base = c.patch.repere !== undefined ? sansRepere : n;
      const { repere: nr, ...reste } = c.patch;
      return { ...p, canevas: { ...cv, noeuds: { ...cv.noeuds, [n.id]: { ...base, ...reste, ...(nr !== undefined && nr !== '' && { repere: nr }) } } } };
    }
    case 'creerCoffretDepuisNoeuds': {
      const cv = p.canevas;
      exiger(cv !== undefined, 'Pas de schéma libre');
      exiger(c.nom.trim() !== '', 'Le coffret doit avoir un nom');
      exiger(!(c.id in (p.sousTableaux ?? {})), `Coffret déjà existant : ${c.id}`);
      const choisis = c.noeudIds.map((i) => cv.noeuds[i]).filter((n): n is NonNullable<typeof n> => n !== undefined);
      exiger(choisis.length > 0, 'Sélectionnez d’abord des éléments');
      const disjs = choisis.filter((n) => n.type === 'disjoncteur' && n.circuitId !== undefined && n.circuitId in p.circuits);
      exiger(disjs.length > 0, 'Le coffret doit contenir au moins un disjoncteur de circuit');
      const circuitsChoisis = new Set(disjs.map((n) => n.circuitId as Id));
      const idsChoisis = new Set(choisis.map((n) => n.id));
      // circuit qui alimente la sélection : le premier disjoncteur de circuit rencontré en remontant, hors sélection
      const amonts = new Set<Id>();
      for (const d of disjs) {
        const vus = new Set<Id>([d.id]);
        let niveau = alimentants(cv, d.id);
        let trouve: Id | undefined;
        while (niveau.length > 0 && trouve === undefined) {
          const suivant: NoeudCanevas[] = [];
          for (const x of niveau) {
            if (vus.has(x.id)) continue;
            vus.add(x.id);
            if (x.type === 'disjoncteur' && x.circuitId !== undefined && !circuitsChoisis.has(x.circuitId) && !idsChoisis.has(x.id)) {
              trouve = x.circuitId;
              break;
            }
            suivant.push(...alimentants(cv, x.id));
          }
          niveau = suivant;
        }
        if (trouve !== undefined) amonts.add(trouve);
      }
      exiger(amonts.size > 0, 'La sélection doit être câblée sous le disjoncteur d’un circuit (celui qui alimente le coffret)');
      exiger(amonts.size === 1, 'Les éléments sélectionnés ne partent pas du même disjoncteur');
      const amont = [...amonts][0] as Id;
      exiger(coffretAlimente(p, amont) === undefined, 'Ce circuit alimente déjà un coffret : ajoutez-y la sélection');
      exiger(![...circuitsChoisis].some((ci) => coffretsEnAval(p, ci).has(p.circuits[amont]?.tableauId ?? '')), 'Le coffret s’alimenterait lui-même');
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const n of choisis) {
        const l = n.type === 'barre' || n.type === 'tableau' ? largeurNoeud(n) : n.type === 'symbole' ? 150 : 100;
        const hauteur = n.type === 'symbole' || n.type === 'barre' ? 0 : hauteurNoeud(n);
        x0 = Math.min(x0, n.position.x - (n.type === 'barre' || n.type === 'tableau' ? 0 : 50));
        x1 = Math.max(x1, n.position.x + l);
        y0 = Math.min(y0, n.position.y - hauteur - (n.type === 'disjoncteur' && n.circuitId !== undefined ? 90 : 20));
        y1 = Math.max(y1, n.position.y + 20);
      }
      const cadre: NoeudCanevas = { id: `${c.id}-cadre`, type: 'tableau', position: { x: x0 - 20, y: y0 - 20 }, largeur: x1 - x0 + 40, hauteur: y1 - y0 + 40, texte: c.nom.trim() };
      let circuits = p.circuits;
      for (const ci of circuitsChoisis) circuits = { ...circuits, [ci]: { ...(circuits[ci] as Circuit), tableauId: c.id } };
      const st: SousTableau = { id: c.id, nom: c.nom.trim(), circuitAmontId: amont };
      const q: Projet = { ...p, circuits, sousTableaux: { ...(p.sousTableaux ?? {}), [c.id]: st }, canevas: { ...cv, noeuds: { ...cv.noeuds, [cadre.id]: cadre } } };
      return synchroniserCircuits(q);
    }
    case 'affecterCoffret': {
      if (c.coffretId !== null) exiger(p.sousTableaux?.[c.coffretId] !== undefined, `Coffret inconnu : ${c.coffretId}`);
      let circuits = p.circuits;
      for (const ci of c.circuitIds) {
        const circuit = circuits[ci];
        exiger(circuit !== undefined, `Circuit inconnu : ${ci}`);
        if (c.coffretId !== null) {
          const st = p.sousTableaux?.[c.coffretId] as SousTableau;
          exiger(st.circuitAmontId !== ci && !coffretsEnAval(p, ci).has(c.coffretId), 'Un circuit ne peut pas être rangé dans le coffret qu’il alimente');
        }
        const { tableauId: _ancien, ...reste } = circuit;
        circuits = { ...circuits, [ci]: c.coffretId === null ? reste : { ...reste, tableauId: c.coffretId } };
      }
      return synchroniserCircuits({ ...p, circuits });
    }
    case 'transformerNoeud': {
      const { cv, n } = noeudDe(p, c.id);
      const t = p.infos.tableau ?? TABLEAU_PAR_DEFAUT;
      const { repere: _ancienRepere, disjoncteur: _dj, differentielId: _did, ...base } = n;
      if (c.vers === 'differentiel') {
        exiger(n.type === 'disjoncteur', 'Seul un disjoncteur peut devenir un différentiel');
        exiger(n.circuitId === undefined, 'Ce disjoncteur protège un circuit : il ne peut pas devenir un différentiel');
        const d = disjoncteurLibre(n);
        let did = `diff-${n.id}`;
        for (let i = 2; t.differentiels.some((x) => x.id === did); i += 1) did = `diff-${n.id}-${i}`;
        const diff: Differentiel = { id: did, type: 'A', sensibiliteMa: 30, calibreA: Math.max(40, d.calibreA), poles: d.poles >= 3 ? 4 : 2, pouvoirCoupureA: d.pouvoirCoupureA };
        const repere = repereSuivant({ ...cv, noeuds: Object.fromEntries(Object.entries(cv.noeuds).filter(([id]) => id !== n.id)) }, 'differentiel');
        const noeud: NoeudCanevas = { ...base, type: 'differentiel', differentielId: did, ...(repere !== undefined && { repere }) };
        const q: Projet = { ...p, infos: { ...p.infos, tableau: { ...t, differentiels: [...t.differentiels, diff] } }, canevas: { ...cv, noeuds: { ...cv.noeuds, [n.id]: noeud } } };
        return synchroniserCircuits(q);
      }
      exiger(n.type === 'differentiel', 'Seul un différentiel peut devenir un disjoncteur');
      const diff = t.differentiels.find((x) => x.id === n.differentielId);
      const autres = Object.values(cv.noeuds).some((o) => o.id !== n.id && o.differentielId !== undefined && o.differentielId === n.differentielId);
      const libre: Disjoncteur = { poles: diff?.poles ?? 2, courbe: 'C', calibreA: diff?.calibreA ?? 32, pouvoirCoupureA: diff?.pouvoirCoupureA ?? 3000 };
      const repere = repereSuivant({ ...cv, noeuds: Object.fromEntries(Object.entries(cv.noeuds).filter(([id]) => id !== n.id)) }, 'disjoncteur');
      const noeud: NoeudCanevas = { ...base, type: 'disjoncteur', disjoncteur: libre, ...(repere !== undefined && { repere }) };
      const circuits = autres || diff === undefined ? p.circuits : Object.fromEntries(Object.entries(p.circuits).map(([id, ci]) => {
        if (ci.differentielId !== diff.id) return [id, ci];
        const { differentielId: _d, ...reste } = ci;
        return [id, reste];
      }));
      const differentiels = autres || diff === undefined ? t.differentiels : t.differentiels.filter((x) => x.id !== diff.id);
      return synchroniserCircuits({ ...p, circuits, infos: { ...p.infos, tableau: { ...t, differentiels } }, canevas: { ...cv, noeuds: { ...cv.noeuds, [n.id]: noeud } } });
    }
    case 'supprimerNoeud': {
      const { cv, n } = noeudDe(p, c.id);
      const { [n.id]: _retire, ...noeuds } = cv.noeuds;
      const fils = Object.fromEntries(Object.entries(cv.fils).filter(([, f]) => f.de.noeudId !== n.id && f.vers.noeudId !== n.id));
      // ce qu'on retire à la main du schéma n'y revient pas à la prochaine mise en page
      const retire = [n.circuitId, n.elementId, n.differentielId].filter((x): x is Id => x !== undefined);
      const masques = [...new Set([...(cv.masques ?? []), ...retire])];
      return synchroniserCircuits({ ...p, canevas: { ...cv, noeuds, fils, ...(masques.length > 0 && { masques }) } });
    }
    case 'ajouterFil': {
      const f = c.fil;
      const cv = p.canevas ?? VIDE;
      exiger(!(f.id in cv.fils), `Fil déjà existant : ${f.id}`);
      exiger(f.de.noeudId !== f.vers.noeudId, 'Un fil relie deux éléments différents');
      for (const b of [f.de, f.vers]) {
        const n = cv.noeuds[b.noeudId];
        exiger(n !== undefined, `Élément inconnu : ${b.noeudId}`);
        exiger(borneValide(n.type, b.borne), 'Borne invalide');
        exiger(n.type === 'barre' || (b.borne === 'aval' && n.type !== 'symbole') || filsDe(cv, b.noeudId, b.borne).length === 0, 'Cette borne est déjà reliée');
      }
      exiger(
        !Object.values(cv.fils).some((g) => (memeBorne(g.de, f.de) && memeBorne(g.vers, f.vers)) || (memeBorne(g.de, f.vers) && memeBorne(g.vers, f.de))),
        'Ces deux bornes sont déjà reliées',
      );
      return synchroniserCircuits({ ...p, canevas: { ...cv, fils: { ...cv.fils, [f.id]: f } } });
    }
    case 'modifierFil': {
      const cv = p.canevas ?? VIDE;
      const f = cv.fils[c.id];
      exiger(f !== undefined, `Fil inconnu : ${c.id}`);
      const { cable: _c, ...reste } = f;
      return { ...p, canevas: { ...cv, fils: { ...cv.fils, [f.id]: c.cable === '' ? reste : { ...reste, cable: c.cable } } } };
    }
    case 'supprimerFil': {
      const cv = p.canevas ?? VIDE;
      exiger(c.id in cv.fils, `Fil inconnu : ${c.id}`);
      const { [c.id]: _retire, ...fils } = cv.fils;
      return synchroniserCircuits({ ...p, canevas: { ...cv, fils } });
    }
    case 'ajouterEtage': {
      const e = c.etage;
      exiger(!(e.id in p.etages), `Étage déjà existant : ${e.id}`);
      exiger(e.nom.trim() !== '', 'Nom d’étage requis');
      exiger(!Object.values(p.etages).some((x) => x.nom.trim().toLowerCase() === e.nom.trim().toLowerCase()), `Un étage s'appelle déjà « ${e.nom} »`);
      const nouveau: Etage = { ...e, nom: e.nom.trim() };
      return { ...p, etages: c.position === 'debut' ? { [e.id]: nouveau, ...p.etages } : { ...p.etages, [e.id]: nouveau } };
    }
    case 'supprimerEtage': {
      exiger(c.id in p.etages, `Étage inconnu : ${c.id}`);
      exiger(Object.keys(p.etages).length > 1, 'Il faut garder au moins un étage');
      const occupe =
        Object.values(p.murs).some((x) => x.etageId === c.id) ||
        Object.values(p.elements).some((x) => x.etageId === c.id) ||
        Object.values(p.ouvertures).some((x) => x.etageId === c.id) ||
        Object.values(p.escaliers).some((x) => x.etageId === c.id) ||
        Object.values(p.liaisons).some((x) => x.etageId === c.id) ||
        Object.values(p.elevations ?? {}).some((x) => x.etageId === c.id);
      exiger(!occupe, "L'étage n'est pas vide");
      const { [c.id]: _retire, ...etages } = p.etages;
      const pieces = Object.fromEntries(Object.entries(p.pieces).filter(([, x]) => x.etageId !== c.id));
      return { ...p, etages, pieces };
    }
    case 'deplacerEtage': {
      const ids = Object.keys(p.etages);
      const i = ids.indexOf(c.id);
      exiger(i >= 0, `Étage inconnu : ${c.id}`);
      const j = i + c.sens;
      if (j < 0 || j >= ids.length) return p;
      const [moved] = ids.splice(i, 1);
      ids.splice(j, 0, moved as Id);
      return { ...p, etages: Object.fromEntries(ids.map((id) => [id, p.etages[id] as Etage])) };
    }
    case 'modifierEtage': {
      const e = p.etages[c.id];
      exiger(e !== undefined, `Étage inconnu : ${c.id}`);
      const h = c.patch.hauteurPlafondMm;
      exiger(h === undefined || (Number.isFinite(h) && h >= 1800 && h <= 6000), 'Hauteur sous plafond invalide (1,8 m à 6 m)');
      exiger(c.patch.nom === undefined || c.patch.nom.trim() !== '', 'Nom d’étage requis');
      return { ...p, etages: { ...p.etages, [c.id]: { ...e, ...(c.patch.nom !== undefined && { nom: c.patch.nom.trim() }), ...(h !== undefined && { hauteurPlafondMm: Math.round(h) }) } } };
    }
    case 'ajouterElevation': {
      const e = c.elevation;
      exiger(!(e.id in (p.elevations ?? {})), `Élévation déjà existante : ${e.id}`);
      exiger(e.etageId in p.etages, `Étage inconnu : ${e.etageId}`);
      exiger(p.murs[e.murId]?.etageId === e.etageId, `Mur inconnu : ${e.murId}`);
      exiger(e.cote === 1 || e.cote === -1, 'Côté invalide');
      return { ...p, elevations: { ...(p.elevations ?? {}), [e.id]: e } };
    }
    case 'modifierElevation': {
      const e = p.elevations?.[c.id];
      exiger(e !== undefined, `Élévation inconnue : ${c.id}`);
      exiger(c.patch.murId === undefined || p.murs[c.patch.murId]?.etageId === e.etageId, `Mur inconnu : ${c.patch.murId}`);
      exiger(c.patch.cote === undefined || c.patch.cote === 1 || c.patch.cote === -1, 'Côté invalide');
      // changer de face = regarder le mur de l'autre côté : les passages se retournent avec lui
      let passes = e.passes;
      if (passes !== undefined && c.patch.cote !== undefined && c.patch.cote !== e.cote) {
        const m = p.murs[e.murId];
        const L = m === undefined ? 0 : Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y);
        passes = passes.map((ps) => ({ ...ps, points: ps.points.map((pt) => ({ x: Math.round(L - pt.x), y: pt.y })) }));
      }
      return { ...p, elevations: { ...(p.elevations ?? {}), [c.id]: { ...e, ...c.patch, ...(passes !== undefined && { passes }) } } };
    }
    case 'ajouterPasse': {
      const e = p.elevations?.[c.elevationId];
      exiger(e !== undefined, `Élévation inconnue : ${c.elevationId}`);
      verifierPasse(p, c.passe);
      exiger(!(e.passes ?? []).some((x) => x.id === c.passe.id), `Passage déjà existant : ${c.passe.id}`);
      return { ...p, elevations: { ...(p.elevations ?? {}), [e.id]: { ...e, passes: [...(e.passes ?? []), c.passe] } } };
    }
    case 'modifierPasse': {
      const e = p.elevations?.[c.elevationId];
      exiger(e !== undefined, `Élévation inconnue : ${c.elevationId}`);
      const ancien = (e.passes ?? []).find((x) => x.id === c.id);
      exiger(ancien !== undefined, `Passage inconnu : ${c.id}`);
      const { cable, circuitId, ...reste } = c.patch;
      const { cable: _c, circuitId: _ci, ...base } = ancien;
      const cableF = cable === undefined ? ancien.cable : cable === null || cable.trim() === '' ? undefined : cable.trim();
      const circF = circuitId === undefined ? ancien.circuitId : circuitId === null ? undefined : circuitId;
      const nouveau: PasseCable = { ...base, ...reste, ...(cableF !== undefined && { cable: cableF }), ...(circF !== undefined && { circuitId: circF }) };
      verifierPasse(p, nouveau);
      return { ...p, elevations: { ...(p.elevations ?? {}), [e.id]: { ...e, passes: (e.passes ?? []).map((x) => (x.id === c.id ? nouveau : x)) } } };
    }
    case 'supprimerPasse': {
      const e = p.elevations?.[c.elevationId];
      exiger(e !== undefined, `Élévation inconnue : ${c.elevationId}`);
      exiger((e.passes ?? []).some((x) => x.id === c.id), `Passage inconnu : ${c.id}`);
      return { ...p, elevations: { ...(p.elevations ?? {}), [e.id]: { ...e, passes: (e.passes ?? []).filter((x) => x.id !== c.id) } } };
    }
    case 'supprimerElevation': {
      exiger(p.elevations !== undefined && c.id in p.elevations, `Élévation inconnue : ${c.id}`);
      const { [c.id]: _retiree, ...reste } = p.elevations ?? {};
      return { ...p, elevations: reste };
    }
    case 'ajouterAnnexe': {
      const liste = p.annexes ?? [];
      exiger(!liste.some((a) => a.id === c.annexe.id), `Annexe déjà existante : ${c.annexe.id}`);
      exiger(c.annexe.pages.length > 0, "L'annexe n'a aucune page");
      exiger(c.annexe.pages.every((q) => q.image.startsWith('data:image/') && q.largeur > 0 && q.hauteur > 0), "Page d'annexe invalide");
      return { ...p, annexes: [...liste, c.annexe] };
    }
    case 'supprimerAnnexe': {
      exiger((p.annexes ?? []).some((a) => a.id === c.id), `Annexe inconnue : ${c.id}`);
      return { ...p, annexes: (p.annexes ?? []).filter((a) => a.id !== c.id) };
    }
    case 'modifierAnnexe': {
      exiger((p.annexes ?? []).some((a) => a.id === c.id), `Annexe inconnue : ${c.id}`);
      exiger(c.patch.nom === undefined || c.patch.nom.trim() !== '', "L'annexe doit avoir un nom");
      return { ...p, annexes: (p.annexes ?? []).map((a) => (a.id === c.id ? { ...a, ...c.patch, ...(c.patch.nom !== undefined && { nom: c.patch.nom.trim() }) } : a)) };
    }
    case 'deplacerAnnexe': {
      const liste = [...(p.annexes ?? [])];
      const i = liste.findIndex((a) => a.id === c.id);
      exiger(i >= 0, `Annexe inconnue : ${c.id}`);
      const j = i + c.sens;
      if (j < 0 || j >= liste.length) return p;
      [liste[i], liste[j]] = [liste[j] as Annexe, liste[i] as Annexe];
      return { ...p, annexes: liste };
    }
    case 'deplacerEtiquettePiece': {
      const piece = p.pieces[c.id];
      exiger(piece !== undefined, `Pièce inconnue : ${c.id}`);
      const { etiquette: _ancienne, ...reste } = piece;
      return { ...p, pieces: { ...p.pieces, [c.id]: c.position === null ? reste : { ...reste, etiquette: { x: Math.round(c.position.x), y: Math.round(c.position.y) } } } };
    }
    case 'organiserSymboles': {
      const { organisationSymboles: _ancienne, ...reste } = p;
      if (c.organisation === null) return reste;
      const o = c.organisation;
      const listeValide = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === 'string');
      exiger(o.ordreCategories === undefined || listeValide(o.ordreCategories), 'Ordre des catégories invalide');
      exiger(o.ordreSymboles === undefined || Object.values(o.ordreSymboles).every(listeValide), 'Ordre des symboles invalide');
      exiger(o.categorieDe === undefined || Object.values(o.categorieDe).every((x) => typeof x === 'string' && x.trim() !== ''), 'Catégorie invalide');
      return { ...reste, organisationSymboles: o };
    }
    case 'enregistrerModelesPieces': {
      const { modelesPieces: _anciens, ...reste } = p;
      if (c.modeles === null || c.modeles.length === 0) return reste;
      const erreur = erreurModelesPieces(c.modeles);
      exiger(erreur === null, erreur ?? '');
      return { ...reste, modelesPieces: c.modeles };
    }
    case 'modifierDossier':
      return { ...p, dossier: { ...(p.dossier ?? {}), ...c.patch } };
    case 'enregistrerSymbolePerso': {
      const r = validerSymbolePerso(c.perso);
      exiger(r.ok, r.ok ? '' : `Symbole invalide : ${r.erreurs.join(' ; ')}`);
      if (!r.ok) return p;
      return { ...p, symbolesPerso: { ...(p.symbolesPerso ?? {}), [r.perso.symbole.id]: r.perso } };
    }
    case 'supprimerSymbolePerso': {
      exiger(p.symbolesPerso !== undefined && c.id in p.symbolesPerso, `Symbole inconnu : ${c.id}`);
      exiger(!Object.values(p.elements).some((e) => e.symboleId === c.id), 'Ce symbole est encore posé sur le plan');
      const { [c.id]: _retire, ...reste } = p.symbolesPerso ?? {};
      return { ...p, symbolesPerso: reste };
    }
    case 'remplacerCanevas': {
      const vide: Canevas = { noeuds: {}, fils: {}, sens: 'montant' };
      let cv = vide;
      let q: Projet = { ...p, canevas: vide };
      for (const n of Object.values(c.canevas.noeuds)) {
        noeudValide(q, cv, n);
        cv = { ...cv, noeuds: { ...cv.noeuds, [n.id]: n } };
        q = { ...q, canevas: cv };
      }
      for (const f of Object.values(c.canevas.fils)) {
        for (const b of [f.de, f.vers]) {
          const n = cv.noeuds[b.noeudId];
          exiger(n !== undefined && borneValide(n.type, b.borne), 'Fil invalide');
        }
      }
      return synchroniserCircuits({ ...p, canevas: { ...c.canevas, sens: 'montant' } });
    }
    case 'affecterCircuit': {
      const el = p.elements[c.elementId];
      exiger(el !== undefined, `Élément inconnu : ${c.elementId}`);
      if (c.circuitId === null) {
        const { circuitId: _retire, point: _point, ...sansCircuit } = el;
        return { ...p, elements: { ...p.elements, [c.elementId]: sansCircuit } };
      }
      exiger(c.circuitId in p.circuits, `Circuit inconnu : ${c.circuitId}`);
      exiger(c.point === undefined || (Number.isInteger(c.point) && c.point >= 1), 'Numéro de point invalide (entier >= 1 requis)');
      const { point: _ancien, ...base } = el;
      return {
        ...p,
        elements: {
          ...p.elements,
          [c.elementId]: { ...base, circuitId: c.circuitId, ...(c.point !== undefined && { point: c.point }) },
        },
      };
    }
    case 'changerSymbole': {
      const el = p.elements[c.id];
      exiger(el !== undefined, `Élément inconnu : ${c.id}`);
      exiger(typeof c.symboleId === 'string' && c.symboleId !== '', 'Symbole invalide');
      exiger(c.hauteurCm === undefined || (Number.isFinite(c.hauteurCm) && c.hauteurCm >= 0), 'Hauteur invalide');
      return {
        ...p,
        elements: {
          ...p.elements,
          [c.id]: { ...el, symboleId: c.symboleId, ...(c.hauteurCm !== undefined && { hauteurCm: c.hauteurCm }) },
        },
      };
    }
    case 'lierElements': {
      const com = p.elements[c.commandeId];
      const cha = p.elements[c.chargeId];
      exiger(com !== undefined, `Élément inconnu : ${c.commandeId}`);
      exiger(cha !== undefined, `Élément inconnu : ${c.chargeId}`);
      exiger(com.id !== cha.id, 'Choisissez deux symboles différents');
      const circuitId = com.circuitId ?? cha.circuitId;
      exiger(circuitId !== undefined && circuitId in p.circuits, "Affectez d'abord un circuit à l'interrupteur ou à la lampe");
      const points = numerosPoints({ ...p, elements: { ...p.elements, [com.id]: { ...com, circuitId }, [cha.id]: { ...cha, circuitId } } });
      // La ligne est celle de la commande (sinon celle de la charge) ; l'autre symbole la rejoint.
      const numero = com.circuitId !== undefined ? (points.get(com.id) ?? 1) : (points.get(cha.id) ?? 1);
      const rejoindre = (e: Element): Element => ({ ...e, circuitId, point: numero });
      return { ...p, elements: { ...p.elements, [com.id]: rejoindre(com), [cha.id]: rejoindre(cha) } };
    }
    case 'delierElement': {
      const el = p.elements[c.id];
      exiger(el !== undefined, `Élément inconnu : ${c.id}`);
      exiger(el.circuitId !== undefined && el.circuitId in p.circuits, "Ce symbole n'est sur aucun circuit");
      const points = numerosPoints(p);
      const n = points.get(el.id);
      const voisins = Object.values(p.elements).filter(
        (e) => e.id !== el.id && e.circuitId === el.circuitId && points.get(e.id) === n,
      );
      exiger(voisins.length > 0, 'Ce symbole est déjà seul sur sa ligne');
      return { ...p, elements: { ...p.elements, [el.id]: { ...el, point: prochainPoint(p, el.circuitId) } } };
    }
    case 'lot':
      return c.commandes.reduce<Projet>((acc, sous) => appliquerBrut(acc, sous), p);
    case 'ajouterLiaison': {
      const l = c.liaison;
      exiger(l.etageId in p.etages, `Étage inconnu : ${l.etageId}`);
      exiger(!(l.id in p.liaisons), `Liaison déjà existante : ${l.id}`);
      exiger(extremiteValide(p, l.de), 'Extrémité de départ invalide');
      exiger(extremiteValide(p, l.vers), "Extrémité d'arrivée invalide");
      return { ...p, liaisons: { ...p.liaisons, [l.id]: l } };
    }
    case 'ajouterInfluence': {
      const i = c.influence;
      exiger(!(i.id in p.influences), `Ligne d'influences déjà existante : ${i.id}`);
      exiger(typeof i.local === 'string', 'Le local doit être nommé');
      exiger(i.pieceId === undefined || i.pieceId in p.pieces, `Pièce inconnue : ${String(i.pieceId)}`);
      for (const e of i.ecarts) exiger(codeInfluence(e.code)?.valeurs.includes(e.valeur) === true, `Influence invalide : ${e.code} ${e.valeur}`);
      return { ...p, influences: { ...p.influences, [i.id]: { ...i, ecarts: ecartsCanoniques(i.ecarts) } } };
    }
    case 'modifierInfluence': {
      const i = p.influences[c.id];
      exiger(i !== undefined, `Ligne d'influences inconnue : ${c.id}`);
      const { batiment, local, explication } = c.patch;
      const { batiment: _b, ...reste } = i;
      const bat = batiment === undefined ? i.batiment : (batiment?.trim() ?? '');
      return {
        ...p,
        influences: {
          ...p.influences,
          [c.id]: { ...reste, ...(bat !== undefined && bat !== '' && { batiment: bat }), ...(local !== undefined && { local: local.trim() }), ...(explication !== undefined && { explication }) },
        },
      };
    }
    case 'definirEcartInfluence': {
      const i = p.influences[c.id];
      exiger(i !== undefined, `Ligne d'influences inconnue : ${c.id}`);
      const def = codeInfluence(c.code);
      exiger(def !== undefined, `Code d'influence inconnu : ${c.code}`);
      exiger(c.valeur === null || def.valeurs.includes(c.valeur), `Valeur invalide pour ${c.code} : ${String(c.valeur)}`);
      const sans = i.ecarts.filter((e) => e.code !== c.code);
      const ecarts = c.valeur === null || def.normales.includes(c.valeur) ? sans : ecartsCanoniques([...sans, { code: c.code, valeur: c.valeur }]);
      return { ...p, influences: { ...p.influences, [c.id]: { ...i, ecarts } } };
    }
    case 'supprimerInfluence': {
      exiger(c.id in p.influences, `Ligne d'influences inconnue : ${c.id}`);
      const { [c.id]: _retiree, ...influences } = p.influences;
      const piece = p.influences[c.id]?.pieceId;
      const ignorees = piece !== undefined && piece in p.pieces ? [...new Set([...(p.piecesSansInfluence ?? []), piece])] : p.piecesSansInfluence;
      return { ...p, influences, ...(ignorees !== undefined && { piecesSansInfluence: ignorees }) };
    }
    case 'retablirInfluencesPieces': {
      const { piecesSansInfluence: _oubliees, ...reste } = p;
      return reste;
    }
    case 'modifierLiaison': {
      const l = p.liaisons[c.id];
      exiger(l !== undefined, `Liaison inconnue : ${c.id}`);
      const { type, sectionMm2, cible, via } = c.patch;
      exiger(type === undefined || ['conducteur_principal', 'equipotentielle', 'protection'].includes(type), `Type de liaison inconnu : ${String(type)}`);
      exiger(sectionMm2 === undefined || sectionMm2 === null || (Number.isFinite(sectionMm2) && sectionMm2 > 0), 'Section invalide');
      exiger(via === undefined || via.every((q) => Number.isFinite(q.x) && Number.isFinite(q.y)), 'Tracé invalide');
      const { sectionMm2: _s, cible: _c, ...reste } = l;
      const section = sectionMm2 === undefined ? l.sectionMm2 : (sectionMm2 ?? undefined);
      const masse = cible === undefined ? l.cible : (cible?.trim() ?? '');
      const suivant: Liaison = {
        ...reste,
        ...(type !== undefined && { type }),
        ...(via !== undefined && { via }),
        ...(section !== undefined && { sectionMm2: section }),
        ...(masse !== undefined && masse !== '' && { cible: masse }),
      };
      return { ...p, liaisons: { ...p.liaisons, [c.id]: suivant } };
    }
    case 'supprimerLiaison': {
      exiger(c.id in p.liaisons, `Liaison inconnue : ${c.id}`);
      const { [c.id]: _retiree, ...liaisons } = p.liaisons;
      return { ...p, liaisons };
    }
    case 'modifierInfos': {
      // Saisir le titre à la main le fixe ; « titreManuel: false » rend la main au nom automatique.
      const patch = c.patch.titre !== undefined && c.patch.titreManuel === undefined ? { ...c.patch, titreManuel: true } : c.patch;
      return { ...p, infos: avecTitreAuto({ ...p.infos, ...patch }) };
    }
    case 'nouvelleRevision':
      return { ...p, infos: { ...p.infos, revision: p.infos.revision + 1 } };
  }
}

function differentielExiste(p: Projet, id: Id): boolean {
  return differentielsAvecGeneral(p.infos.tableau ?? TABLEAU_PAR_DEFAUT).some((d) => d.id === id);
}

const VIDE: Canevas = { noeuds: {}, fils: {}, sens: 'montant' };

function noeudDe(p: Projet, id: Id): { cv: Canevas; n: NoeudCanevas } {
  const cv = p.canevas ?? VIDE;
  const n = cv.noeuds[id];
  exiger(n !== undefined, `Élément inconnu : ${id}`);
  return { cv, n };
}

function noeudValide(p: Projet, cv: Canevas, n: NoeudCanevas): void {
  const autres = Object.values(cv.noeuds);
  exiger(n.repere === undefined || !autres.some((o) => o.id !== n.id && o.repere === n.repere), `Le repère ${n.repere ?? ''} est déjà pris`);
  if (n.type === 'disjoncteur') {
    if (n.circuitId !== undefined) {
      exiger(n.circuitId in p.circuits, 'Circuit inconnu');
      exiger(!autres.some((o) => o.circuitId === n.circuitId), 'Ce circuit est déjà sur le schéma');
      exiger(n.disjoncteur === undefined, 'Les caractéristiques d\'un disjoncteur de circuit sont celles du circuit');
    }
  } else if (n.type === 'differentiel') {
    exiger(n.differentielId !== undefined && differentielExiste(p, n.differentielId), 'Un différentiel représente un différentiel du tableau');
    exiger(!autres.some((o) => o.differentielId === n.differentielId), 'Ce différentiel est déjà sur le schéma');
  } else if (n.type === 'symbole') {
    exiger(n.elementId !== undefined && n.elementId in p.elements, 'Un symbole de schéma représente un symbole du plan existant');
    exiger(!autres.some((o) => o.elementId === n.elementId), 'Ce symbole est déjà sur le schéma');
  } else {
    exiger(n.circuitId === undefined && n.differentielId === undefined && n.elementId === undefined, 'Cet élément ne représente ni circuit, ni différentiel, ni symbole');
  }
}

/** Retire du schéma libre les éléments qui répondent au critère, avec leurs fils. */
function verifierPasse(p: Projet, ps: PasseCable): void {
  exiger(typeof ps.id === 'string' && ps.id !== '', 'Identifiant de passage invalide');
  exiger(ps.points.length >= 2, 'Un passage de câbles a au moins deux points');
  exiger(ps.points.every((q) => Number.isFinite(q.x) && Number.isFinite(q.y)), 'Point de passage invalide');
  exiger(NATURES_PASSE.includes(ps.nature), `Nature de passage inconnue : ${String(ps.nature)}`);
  exiger(ps.circuitId === undefined || ps.circuitId in p.circuits, `Circuit inconnu : ${String(ps.circuitId)}`);
}

/** Retire un coffret : ses circuits retournent au tableau principal. */
function retirerCoffret(p: Projet, id: Id): Projet {
  const { [id]: _retire, ...sousTableaux } = p.sousTableaux ?? {};
  const t = p.infos.tableau ?? TABLEAU_PAR_DEFAUT;
  const tetes = new Set(t.differentiels.filter((d) => d.coffretId === id).map((d) => d.id));
  const circuits = Object.fromEntries(
    Object.entries(p.circuits).map(([cid, ci]) => {
      const { tableauId, differentielId, ...reste } = ci;
      if (tableauId !== id && !(differentielId !== undefined && tetes.has(differentielId))) return [cid, ci];
      return [cid, { ...reste, ...(tableauId !== undefined && tableauId !== id && { tableauId }), ...(differentielId !== undefined && !tetes.has(differentielId) && { differentielId }) }];
    }),
  );
  const q: Projet = { ...p, circuits, sousTableaux, ...(tetes.size > 0 && { infos: { ...p.infos, tableau: { ...t, differentiels: t.differentiels.filter((d) => !tetes.has(d.id)) } } }) };
  return tetes.size > 0 ? retirerDuCanevas(q, (n) => n.differentielId !== undefined && tetes.has(n.differentielId)) : q;
}

function retirerDuCanevas(p: Projet, critere: (n: NoeudCanevas) => boolean): Projet {
  const cv = p.canevas;
  if (cv === undefined) return p;
  const ids = new Set(Object.values(cv.noeuds).filter(critere).map((n) => n.id));
  if (ids.size === 0) return p;
  const noeuds = Object.fromEntries(Object.entries(cv.noeuds).filter(([id]) => !ids.has(id)));
  const fils = Object.fromEntries(Object.entries(cv.fils).filter(([, f]) => !ids.has(f.de.noeudId) && !ids.has(f.vers.noeudId)));
  return synchroniserCircuits({ ...p, canevas: { ...cv, noeuds, fils } });
}
