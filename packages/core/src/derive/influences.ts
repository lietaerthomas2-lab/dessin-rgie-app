import { genererId } from '../model/ids.ts';
import type { EcartInfluence, Influence, Projet } from '../model/types.ts';

export type GroupeInfluence = 'environnement' | 'utilisation' | 'batiment' | 'explosion';

export interface CodeInfluence {
  code: string;
  groupe: GroupeInfluence;
  libelle: string;
  /** Valeurs possibles (chiffres, ou numéros de zone pour les Ex) */
  valeurs: number[];
  /** Valeurs « non spécifiques » : ce qui n'est pas un écart */
  normales: number[];
}

const plage = (max: number): number[] => Array.from({ length: max }, (_, i) => i + 1);

/** Catalogue du tableau des influences externes (RGIE livre 1, d'après le tableau officiel). */
export const CODES_INFLUENCE: readonly CodeInfluence[] = [
  { code: 'AA', groupe: 'environnement', libelle: 'Température ambiante', valeurs: plage(8), normales: [4, 5, 8] },
  { code: 'AB', groupe: 'environnement', libelle: 'Humidité', valeurs: plage(8), normales: [4] },
  { code: 'AC', groupe: 'environnement', libelle: 'Hauteur', valeurs: plage(2), normales: [1] },
  { code: 'AD', groupe: 'environnement', libelle: 'Eau', valeurs: plage(8), normales: [1] },
  { code: 'AE', groupe: 'environnement', libelle: 'Corps solides étrangers', valeurs: plage(4), normales: [1] },
  { code: 'AF', groupe: 'environnement', libelle: 'Matières corrosives/polluantes', valeurs: plage(4), normales: [1] },
  { code: 'AG', groupe: 'environnement', libelle: 'Charge mécanique', valeurs: plage(3), normales: [1] },
  { code: 'AH', groupe: 'environnement', libelle: 'Vibrations', valeurs: plage(3), normales: [1] },
  { code: 'AJ', groupe: 'environnement', libelle: 'Autres influences mécaniques', valeurs: plage(2), normales: [2] },
  { code: 'AK', groupe: 'environnement', libelle: 'Flore', valeurs: plage(2), normales: [1] },
  { code: 'AL', groupe: 'environnement', libelle: 'Faune', valeurs: plage(2), normales: [1] },
  { code: 'AM', groupe: 'environnement', libelle: 'Courants vagabonds et électromagnétiques', valeurs: plage(6), normales: [1] },
  { code: 'AN', groupe: 'environnement', libelle: 'Rayonnement solaire', valeurs: plage(2), normales: [1] },
  { code: 'AP', groupe: 'environnement', libelle: 'Forces sismiques', valeurs: plage(4), normales: [1] },
  { code: 'AQ', groupe: 'environnement', libelle: 'Foudre', valeurs: plage(3), normales: [1] },
  { code: 'AR', groupe: 'environnement', libelle: 'Déplacement d’air', valeurs: plage(3), normales: [1] },
  { code: 'AS', groupe: 'environnement', libelle: 'Vent', valeurs: plage(3), normales: [1] },
  { code: 'BA', groupe: 'utilisation', libelle: 'Aptitude des personnes', valeurs: plage(5), normales: [1] },
  { code: 'BB', groupe: 'utilisation', libelle: 'Résistance du corps', valeurs: plage(3), normales: [1] },
  { code: 'BC', groupe: 'utilisation', libelle: 'Contacts avec le potentiel de terre', valeurs: plage(4), normales: [1, 2, 3] },
  { code: 'BD', groupe: 'utilisation', libelle: 'Évacuation des locaux', valeurs: plage(4), normales: [1] },
  { code: 'BE', groupe: 'utilisation', libelle: 'Nature des marchandises entreposées', valeurs: plage(4), normales: [1] },
  { code: 'CA', groupe: 'batiment', libelle: 'Matériaux de construction', valeurs: plage(2), normales: [1] },
  { code: 'CB', groupe: 'batiment', libelle: 'Structure du bâtiment', valeurs: plage(4), normales: [1] },
  { code: 'GAZ', groupe: 'explosion', libelle: 'Ex-zone (0, 1 ou 2)', valeurs: [0, 1, 2], normales: [] },
  { code: 'POUSSIERE', groupe: 'explosion', libelle: 'Ex-zone (20, 21 ou 22)', valeurs: [20, 21, 22], normales: [] },
];

export const LIBELLE_GROUPE_INFLUENCE: Record<GroupeInfluence, string> = {
  environnement: 'Environnement',
  utilisation: 'Utilisation',
  batiment: 'Bâtiment',
  explosion: 'Explosion',
};

export const codeInfluence = (code: string): CodeInfluence | undefined => CODES_INFLUENCE.find((c) => c.code === code);

/** Texte des valeurs non spécifiques, comme sur le tableau : « 4/5/8 », « 1 », « — ». */
export const texteNormal = (c: CodeInfluence): string => (c.normales.length === 0 ? '' : c.normales.join('/'));

/** Une valeur est-elle un écart ? (hors des valeurs non spécifiques, mais dans la plage permise) */
export const estEcartInfluence = (code: string, valeur: number): boolean => {
  const c = codeInfluence(code);
  return c !== undefined && c.valeurs.includes(valeur) && !c.normales.includes(valeur);
};

/** Valeur saisie pour ce code dans cette ligne (undefined = non spécifique). */
export const valeurEcart = (i: Influence, code: string): number | undefined => i.ecarts.find((e) => e.code === code)?.valeur;

/** Lignes du tableau dans l'ordre de saisie (ordre d'insertion). */
export const lignesInfluences = (p: Projet): Influence[] => Object.values(p.influences);

/** Ecarts triés selon l'ordre du catalogue, sans doublon : forme canonique stockée. */
export function ecartsCanoniques(ecarts: EcartInfluence[]): EcartInfluence[] {
  const res: EcartInfluence[] = [];
  for (const c of CODES_INFLUENCE) {
    const e = ecarts.find((x) => x.code === c.code);
    if (e !== undefined) res.push({ code: e.code, valeur: e.valeur });
  }
  return res;
}

/**
 * Une ligne du tableau par pièce du plan, créée automatiquement (sans écart : à compléter) ; le nom du local suit celui de la pièce.
 * Une ligne supprimée à la main n'est pas recréée ; une pièce disparue laisse sa ligne si elle contient des écarts.
 * Renvoie le même objet si rien ne change.
 */
export function synchroniserInfluences(p: Projet): Projet {
  const ignorees = new Set(p.piecesSansInfluence ?? []);
  let influences = p.influences;
  const ecrire = (i: Influence) => {
    if (influences === p.influences) influences = { ...p.influences };
    influences[i.id] = i;
  };
  const retirer = (id: string) => {
    if (influences === p.influences) influences = { ...p.influences };
    delete influences[id];
  };
  const liees = new Map<string, Influence>();
  for (const l of Object.values(p.influences)) if (l.pieceId !== undefined) liees.set(l.pieceId, l);
  for (const piece of Object.values(p.pieces)) {
    const ligne = liees.get(piece.id);
    if (ligne !== undefined) {
      if (ligne.local !== piece.nom) ecrire({ ...ligne, local: piece.nom });
    } else if (!ignorees.has(piece.id)) {
      const id = genererId('inf');
      ecrire({ id, local: piece.nom, pieceId: piece.id, auto: true, ecarts: [], explication: '' });
    }
  }
  // lignes automatiques dont la pièce a disparu et qui n'ont rien de saisi
  for (const l of Object.values(p.influences)) {
    if (l.auto !== true || (l.pieceId !== undefined && l.pieceId in p.pieces)) continue;
    if (l.ecarts.length === 0 && l.explication === '') retirer(l.id);
    else {
      const { auto: _auto, ...manuelle } = l;
      ecrire(manuelle);
    }
  }
  const oubliees = (p.piecesSansInfluence ?? []).filter((id) => id in p.pieces);
  const memeListe = oubliees.length === (p.piecesSansInfluence ?? []).length;
  if (influences === p.influences && memeListe) return p;
  const { piecesSansInfluence: _ancienne, ...reste } = p;
  return { ...reste, influences, ...(oubliees.length > 0 && { piecesSansInfluence: oubliees }) };
}
