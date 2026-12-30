// Bibliothèque de symboles chargée depuis packages/symbols (générée au build).
import { construireBibliotheque, nettoyerSvg, validerSymbole } from '@dessin-rgie/core';
import type { Bibliotheque, OrganisationSymboles, Projet, Symbole } from '@dessin-rgie/core';
import { SYMBOLES_BRUTS } from './generated/symboles.ts';

export interface SymboleAffichable {
  symbole: Symbole;
  /** Contenu du SVG sans la balise <svg> */
  interieur: string;
  vw: number;
  vh: number;
}

const affichables = new Map<string, SymboleAffichable>();
const affichablesUni = new Map<string, { interieur: string; vw: number; vh: number; minY: number }>();

function analyserSvg(svg: string): { interieur: string; vw: number; vh: number; minY: number } | null {
  const m = /<svg\b[^>]*\sviewBox="\s*[-\d.]+[\s,]+([-\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)\s*"[^>]*>([\s\S]*)<\/svg>\s*$/i.exec(svg);
  if (!m) return null;
  return {
    minY: Number(m[1]),
    vw: Number(m[2]),
    vh: Number(m[3]),
    interieur: (m[4] ?? '').replace(/<!--[\s\S]*?-->/g, ''),
  };
}

const symboles: Symbole[] = [];
for (const { donnees, svg, svgUni } of SYMBOLES_BRUTS) {
  const r = validerSymbole(donnees);
  const dessin = analyserSvg(svg);
  if (!r.ok || dessin === null) {
    console.warn('Symbole ignoré', r.ok ? 'SVG illisible' : r.erreurs);
    continue;
  }
  symboles.push(r.symbole);
  affichables.set(r.symbole.id, { symbole: r.symbole, interieur: dessin.interieur, vw: dessin.vw, vh: dessin.vh });
  const uni = svgUni !== null ? analyserSvg(svgUni) : null;
  if (uni !== null) affichablesUni.set(r.symbole.id, uni);
}

export const bibliotheque: Bibliotheque = construireBibliotheque(symboles);
export const listeSymboles: readonly Symbole[] = symboles;

export function affichage(id: string): SymboleAffichable | undefined {
  return affichables.get(id);
}

/** Symboles groupés par catégorie, dans l'ordre alphabétique. */
export function parCategorie(org?: OrganisationSymboles): [string, Symbole[]][] {
  const m = new Map<string, Symbole[]>();
  for (const s of symboles) {
    const cat = org?.categorieDe?.[s.id] ?? s.categorie;
    m.set(cat, [...(m.get(cat) ?? []), s]);
  }
  for (const [cat, l] of m) {
    const ordre = org?.ordreSymboles?.[cat];
    if (ordre === undefined) continue;
    const rang = (s: Symbole) => {
      const i = ordre.indexOf(s.id);
      return i === -1 ? Number.MAX_SAFE_INTEGER : i;
    };
    m.set(cat, [...l].sort((a, b) => rang(a) - rang(b)));
  }
  const alpha = [...m.keys()].sort((a, b) => a.localeCompare(b, 'fr'));
  const voulues = (org?.ordreCategories ?? []).filter((c) => m.has(c));
  const noms = [...voulues, ...alpha.filter((c) => !voulues.includes(c))];
  return noms.map((c) => [c, m.get(c) as Symbole[]]);
}

/** Dessin du symbole sur le schéma unifilaire (absent pour les symboles qui n'y figurent pas). */
export function affichageUnifilaire(id: string): { interieur: string; vw: number; vh: number; minY: number } | undefined {
  return affichablesUni.get(id);
}

// ---- symboles personnalisés du projet : ajoutés / retirés de la bibliothèque à chaque changement de projet ----

let persoEnregistres: Projet['symbolesPerso'];

/** Aligne la bibliothèque sur les symboles personnalisés du projet. Les SVG sont nettoyés une seconde fois ici. */
export function synchroniserSymbolesPerso(perso: Projet['symbolesPerso']): void {
  if (perso === persoEnregistres) return;
  persoEnregistres = perso;
  const carte = bibliotheque as Map<string, Symbole>;
  for (let i = symboles.length - 1; i >= 0; i -= 1) {
    const s = symboles[i] as Symbole;
    if (s.perso === true) {
      symboles.splice(i, 1);
      carte.delete(s.id);
      affichables.delete(s.id);
      affichablesUni.delete(s.id);
    }
  }
  for (const sp of Object.values(perso ?? {})) {
    const plan = nettoyerSvg(sp.plan.svg);
    const dessin = plan.ok ? analyserSvg(plan.svg) : null;
    if (dessin === null || carte.has(sp.symbole.id)) continue;
    symboles.push(sp.symbole);
    carte.set(sp.symbole.id, sp.symbole);
    affichables.set(sp.symbole.id, { symbole: sp.symbole, interieur: dessin.interieur, vw: dessin.vw, vh: dessin.vh });
    const uni = sp.uni !== undefined ? nettoyerSvg(sp.uni.svg) : null;
    const dUni = uni?.ok === true ? analyserSvg(uni.svg) : null;
    if (dUni !== null) affichablesUni.set(sp.symbole.id, dUni);
  }
}

/** Symbole intégré à l'application (non modifiable) ? */
export const estIntegre = (id: string): boolean => bibliotheque.get(id)?.perso !== true;
