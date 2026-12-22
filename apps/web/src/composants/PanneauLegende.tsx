import { genererLegende } from '@dessin-rgie/core';
import type { Projet } from '@dessin-rgie/core';
import { bibliotheque } from '../symboles.ts';
import { T } from '../textes.ts';
import { SymboleIcone } from './SymboleIcone.tsx';
import { Bloc } from './Bloc.tsx';

/** Légende dynamique : uniquement les symboles présents sur le plan. */
export function PanneauLegende({ projet, etageId }: { projet: Projet; etageId: string }) {
  const lignes = genererLegende(projet, bibliotheque, etageId);
  const total = lignes.reduce((n, l) => n + l.quantite, 0);
  return (
    <Bloc titre={T.legende}>
      {lignes.length === 0 ? (
        <p className="aide">{T.legendeVide}</p>
      ) : (
        <>
          <ul className="legende">
            {lignes.map((l) => (
              <li key={l.symboleId}>
                <SymboleIcone id={l.symboleId} taille={28} />
                <span className="legende-nom">{l.nom}</span>
                <span className="legende-qte">{l.quantite}</span>
              </li>
            ))}
          </ul>
          <p className="legende-total">
            {T.total} : <strong>{total}</strong>
          </p>
        </>
      )}
    </Bloc>
  );
}
