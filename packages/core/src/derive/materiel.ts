import { longueurLiaisonMm } from '../geometry/geometrie.ts';
import type { Bibliotheque } from '../model/symbole.ts';
import type { Projet, TypeLiaison } from '../model/types.ts';

export interface LigneMateriel {
  designation: string;
  ref: string;
  quantite: number;
  unite: 'pc' | 'm';
}

const LIBELLE_LIAISON: Record<TypeLiaison, string> = {
  conducteur_principal: 'Conducteur de terre principal',
  equipotentielle: 'Liaison équipotentielle',
  protection: 'Conducteur de protection',
};

/** Liste du matériel : pièces comptées par article, conducteurs de terre en mètres. */
export function genererMateriel(p: Projet, bib: Bibliotheque): LigneMateriel[] {
  const pieces = new Map<string, LigneMateriel>();
  for (const el of Object.values(p.elements)) {
    const sym = bib.get(el.symboleId);
    const ref = sym?.article?.ref ?? '';
    const cle = ref !== '' ? `ref:${ref}` : `sym:${el.symboleId}`;
    const ligne = pieces.get(cle);
    if (ligne) ligne.quantite += 1;
    else {
      pieces.set(cle, {
        designation: sym?.article?.designation ?? sym?.nom ?? el.symboleId,
        ref,
        quantite: 1,
        unite: 'pc',
      });
    }
  }

  const metres = new Map<string, LigneMateriel>();
  for (const l of Object.values(p.liaisons)) {
    const section = l.sectionMm2 !== undefined ? ` ${l.sectionMm2} mm²` : ' (section non précisée)';
    const designation = `${LIBELLE_LIAISON[l.type]}${section}`;
    const m = longueurLiaisonMm(p, bib, l) / 1000;
    const ligne = metres.get(designation);
    if (ligne) ligne.quantite += m;
    else metres.set(designation, { designation, ref: '', quantite: m, unite: 'm' });
  }
  for (const ligne of metres.values()) ligne.quantite = Math.round(ligne.quantite * 10) / 10;

  const tri = (a: LigneMateriel, b: LigneMateriel) => a.designation.localeCompare(b.designation, 'fr');
  return [...[...pieces.values()].sort(tri), ...[...metres.values()].sort(tri)];
}
