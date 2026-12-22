import { cheminLiaison, longueurLiaisonMm } from '../geometry/geometrie.ts';
import type { Bibliotheque } from '../model/symbole.ts';
import type { Element, Id, Liaison, Point, Projet, TypeLiaison } from '../model/types.ts';

/** Symboles du schéma de terre : tout ce qui est de catégorie « terre » dans la bibliothèque. */
export function estSymboleTerre(bib: Bibliotheque, symboleId: string): boolean {
  return bib.get(symboleId)?.categorie === 'terre';
}

export const SYMBOLE_PRISE_TERRE = 'prise-de-terre';
export const SYMBOLE_BARRETTE_TERRE = 'barrette-terre';

/** Masses couramment reliées : propositions du menu, la saisie reste libre. */
export const MASSES_EQUIPOTENTIELLES = ["Conduite d'eau", 'Conduite de gaz', 'Chauffage central', 'Structure métallique', 'Évacuation'] as const;

export const LIBELLE_TYPE_LIAISON: Record<TypeLiaison, string> = {
  conducteur_principal: 'Conducteur de terre principal',
  equipotentielle: 'Liaison équipotentielle',
  protection: 'Conducteur de protection',
};

export interface LiaisonTerre {
  liaison: Liaison;
  chemin: Point[];
  longueurMm: number;
  /** Texte affiché le long du conducteur : section et masse reliée */
  etiquette: string;
}

export interface AnalyseTerre {
  prises: Element[];
  barrettes: Element[];
  liaisons: LiaisonTerre[];
  avertissements: string[];
}

/** Les éléments de terre d'un étage (ou de tous si `etageId` est absent). */
export function elementsTerre(p: Projet, bib: Bibliotheque, etageId?: Id): Element[] {
  return Object.values(p.elements).filter((e) => (etageId === undefined || e.etageId === etageId) && estSymboleTerre(bib, e.symboleId));
}

/** Les liaisons de terre d'un étage, avec chemin résolu, longueur et étiquette. Les liaisons cassées sont ignorées. */
export function liaisonsTerre(p: Projet, bib: Bibliotheque, etageId?: Id): LiaisonTerre[] {
  const res: LiaisonTerre[] = [];
  for (const l of Object.values(p.liaisons)) {
    if (etageId !== undefined && l.etageId !== etageId) continue;
    let chemin: Point[];
    let longueurMm: number;
    try {
      chemin = cheminLiaison(p, bib, l);
      longueurMm = longueurLiaisonMm(p, bib, l);
    } catch {
      continue;
    }
    const morceaux = [l.sectionMm2 !== undefined ? `${l.sectionMm2} mm²` : '', l.cible ?? ''].filter((t) => t !== '');
    res.push({ liaison: l, chemin, longueurMm, etiquette: morceaux.join(' — ') });
  }
  const ordre: Record<TypeLiaison, number> = { conducteur_principal: 0, equipotentielle: 1, protection: 2 };
  return res.sort((a, b) => ordre[a.liaison.type] - ordre[b.liaison.type] || a.liaison.id.localeCompare(b.liaison.id));
}

const refereElement = (l: Liaison, id: Id): boolean => (l.de.type === 'symbole' && l.de.elementId === id) || (l.vers.type === 'symbole' && l.vers.elementId === id);

/** Boîte (mm) qui contient les éléments de terre et tous les tracés d'un étage, avec une marge. */
export function boiteTerre(liaisons: LiaisonTerre[], elements: Element[], marge = 500): { x0: number; y0: number; x1: number; y1: number } | null {
  const pts: Point[] = [...elements.map((e) => e.position), ...liaisons.flatMap((l) => l.chemin)];
  if (pts.length === 0) return null;
  const xs = pts.map((q) => q.x);
  const ys = pts.map((q) => q.y);
  return { x0: Math.min(...xs) - marge, y0: Math.min(...ys) - marge, x1: Math.max(...xs) + marge, y1: Math.max(...ys) + marge };
}

/** Ce qui manque ou semble incohérent dans le schéma de terre (affiché, jamais bloquant). */
export function analyserTerre(p: Projet, bib: Bibliotheque): AnalyseTerre {
  const els = elementsTerre(p, bib);
  const prises = els.filter((e) => e.symboleId === SYMBOLE_PRISE_TERRE);
  const barrettes = els.filter((e) => e.symboleId === SYMBOLE_BARRETTE_TERRE);
  const liaisons = liaisonsTerre(p, bib);
  const av: string[] = [];
  const principaux = liaisons.filter((l) => l.liaison.type === 'conducteur_principal').map((l) => l.liaison);
  if (prises.length === 0) av.push('Aucune prise de terre posée.');
  if (barrettes.length === 0) av.push('Aucune barrette de terre posée.');
  for (const pr of prises) if (!principaux.some((l) => refereElement(l, pr.id))) av.push('Une prise de terre n’est reliée à aucun conducteur principal.');
  for (const b of barrettes) {
    if (!principaux.some((l) => refereElement(l, b.id))) av.push('Une barrette de terre n’est reliée à aucun conducteur principal.');
  }
  for (const l of principaux) if (l.sectionMm2 === undefined) av.push('Un conducteur principal n’a pas de section.');
  for (const { liaison: l } of liaisons) {
    if (l.type !== 'equipotentielle') continue;
    if (l.cible === undefined) av.push('Une liaison équipotentielle ne dit pas quelle masse elle relie.');
    if (l.sectionMm2 === undefined) av.push('Une liaison équipotentielle n’a pas de section.');
    if (!barrettes.some((b) => refereElement(l, b.id))) av.push('Une liaison équipotentielle ne part pas d’une barrette de terre.');
  }
  // un même message n'est pas répété
  return { prises, barrettes, liaisons, avertissements: [...new Set(av)] };
}
