import type { Id, Projet } from '../model/types.ts';
import { differentielsAvecGeneral, lettresCircuits, TABLEAU_PAR_DEFAUT } from './unifilaire.ts';

function tri(a: string, b: string): number {
  return a.length - b.length || a.localeCompare(b, 'fr');
}

/**
 * Nom automatique de chaque différentiel : sa sensibilité puis les disjoncteurs qu'il protège,
 * de la première à la dernière lettre. Ex. « Diff30 A->E » (circuits A à E), « Diff30 A » (un seul),
 * « Diff30 (vide) » (aucun circuit), « Diff300 général ».
 */
export function nomsDifferentiels(p: Projet): Map<Id, string> {
  const t = p.infos.tableau ?? TABLEAU_PAR_DEFAUT;
  const lettres = lettresCircuits(p);
  const res = new Map<Id, string>();
  const vus = new Map<string, number>();
  for (const d of differentielsAvecGeneral(t)) {
    const base = `Diff${d.sensibiliteMa}`;
    let nom: string;
    if (t.differentielGeneral?.id === d.id) nom = `${base} général`;
    else {
      const l = Object.values(p.circuits)
        .filter((c) => c.differentielId === d.id)
        .map((c) => lettres.get(c.id) ?? '')
        .filter((x) => x !== '')
        .sort(tri);
      const premiere = l[0];
      const derniere = l[l.length - 1];
      nom = premiere === undefined || derniere === undefined ? `${base} (vide)` : premiere === derniere ? `${base} ${premiere}` : `${base} ${premiere}->${derniere}`;
    }
    const n = (vus.get(nom) ?? 0) + 1;
    vus.set(nom, n);
    res.set(d.id, n === 1 ? nom : `${nom} (${n})`);
  }
  return res;
}
