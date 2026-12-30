import { useMemo, useState } from 'react';
import type { OrganisationSymboles } from '@dessin-rgie/core';
import { listeSymboles, parCategorie } from '../symboles.ts';
import { T } from '../textes.ts';
import { SymboleIcone } from './SymboleIcone.tsx';

/** Symboles qu'on peut ajouter depuis l'unifilaire (la terre a son propre schéma ; seuls ceux qui ont un dessin d'unifilaire). */
export const symbolesAjoutables = (): typeof listeSymboles => listeSymboles.filter((s) => s.categorie !== 'terre' && s.unifilaire !== undefined);

const sansAccent = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * Grille de symboles à toucher pour en choisir un, avec recherche et filtre par catégorie (la bibliothèque compte
 * une centaine de symboles). `actif` : celui qui est déjà choisi.
 */
export function AjoutSymbole({ onChoisir, actif, organisation }: { onChoisir: (symboleId: string) => void; actif?: string | null; organisation?: OrganisationSymboles }) {
  const [categorie, setCategorie] = useState('');
  const [recherche, setRecherche] = useState('');
  const ajoutables = new Set(symbolesAjoutables().map((s) => s.id));
  // Ordre et catégories choisis dans la Galerie (« Organiser »).
  const groupes = useMemo(
    () => parCategorie(organisation).map(([c, l]) => [c, l.filter((s) => ajoutables.has(s.id))] as const).filter(([, l]) => l.length > 0),
    [organisation], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const tous = groupes.flatMap(([c, l]) => l.map((s) => ({ ...s, categorie: c })));
  const categories = groupes.map(([c]) => c);
  const q = sansAccent(recherche.trim());
  const visibles = tous.filter((s) => (categorie === '' || s.categorie === categorie) && (q === '' || sansAccent(s.nom).includes(q)));
  return (
    <div className="ajout-symbole">
      <div className="ajout-filtres">
        <input type="search" value={recherche} placeholder={T.ajoutRecherche} aria-label={T.ajoutRecherche} onChange={(e) => setRecherche(e.currentTarget.value)} />
        <select value={categorie} aria-label={T.ajoutCategorie} onChange={(e) => setCategorie(e.currentTarget.value)}>
          <option value="">{T.ajoutToutes}</option>
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>
      <div className="grille-ajout" role="group">
        {visibles.map((s) => (
          <button key={s.id} type="button" className="puce-symbole" aria-pressed={actif === s.id} title={s.nom} onClick={() => onChoisir(s.id)}>
            <SymboleIcone id={s.id} taille={30} />
            <span>{s.nom}</span>
          </button>
        ))}
        {visibles.length === 0 && <p className="aide">{T.ajoutAucun}</p>}
      </div>
    </div>
  );
}
