import { genererMateriel } from '@dessin-rgie/core';
import type { Projet } from '@dessin-rgie/core';
import { bibliotheque } from '../symboles.ts';
import { T } from '../textes.ts';
import { Bloc } from './Bloc.tsx';

export function PanneauMateriel({ projet }: { projet: Projet }) {
  const lignes = genererMateriel(projet, bibliotheque);
  return (
    <Bloc titre={T.materiel}>
      {lignes.length === 0 ? (
        <p className="aide">{T.materielVide}</p>
      ) : (
        <ul className="legende materiel">
          {lignes.map((l) => (
            <li key={l.designation}>
              <span className="legende-nom">{l.designation}</span>
              <span className="legende-qte">
                {l.quantite} {l.unite}
              </span>
            </li>
          ))}
        </ul>
      )}
    </Bloc>
  );
}
