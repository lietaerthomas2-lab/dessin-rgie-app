import { useMemo, useState } from 'react';
import { listeSymboles } from '../symboles.ts';
import { T } from '../textes.ts';
import { SymboleIcone } from './SymboleIcone.tsx';

/** Symboles qu'on peut ajouter depuis l'unifilaire (la terre a son propre schéma ; seuls ceux qui ont un dessin d'unifilaire). */
export const symbolesAjoutables = (): typeof listeSymboles => listeSymboles.filter((s) => s.categorie !== 'terre' && s.unifilaire !== undefined);

const sansAccent = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/**
 * Grille de symboles à toucher pour en choisir un, avec recherche et filtre par catégorie (la bibliothèque compte
 * une centaine de symboles). `actif` : celui qui est déjà choisi.
 */
export function AjoutSymbole({ onChoisir, actif }: { onChoisir: (symboleId: string) => void; actif?: string | null }) {
  const [categorie, setCategorie] = useState('');
  const [recherche, setRecherche] = useState('');
  const tous = symbolesAjoutables();
  const categories = useMemo(() => [...new Set(tous.map((s) => s.categorie))].sort((a, b) => a.localeCompare(b, 'fr')), [tous]);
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
