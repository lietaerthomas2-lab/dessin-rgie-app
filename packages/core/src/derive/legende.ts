import type { Bibliotheque } from '../model/symbole.ts';
import type { Id, Projet } from '../model/types.ts';

export interface LigneLegende {
  symboleId: string;
  nom: string;
  categorie: string;
  quantite: number;
  /** true si le symbole n'est plus dans la bibliothèque (affiché quand même) */
  inconnu: boolean;
}

/** Légende dynamique : uniquement les symboles réellement présents sur le plan. */
export function genererLegende(p: Projet, bib: Bibliotheque, etageId?: Id): LigneLegende[] {
  const compte = new Map<string, number>();
  for (const el of Object.values(p.elements)) {
    if (etageId !== undefined && el.etageId !== etageId) continue;
    compte.set(el.symboleId, (compte.get(el.symboleId) ?? 0) + 1);
  }
  const lignes: LigneLegende[] = [];
  for (const [symboleId, quantite] of compte) {
    const sym = bib.get(symboleId);
    lignes.push({
      symboleId,
      nom: sym?.nom ?? symboleId,
      categorie: sym?.categorie ?? '',
      quantite,
      inconnu: sym === undefined,
    });
  }
  return lignes.sort(
    (a, b) => a.categorie.localeCompare(b.categorie, 'fr') || a.nom.localeCompare(b.nom, 'fr'),
  );
}
