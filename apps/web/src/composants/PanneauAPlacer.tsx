import type { Id, Projet } from '@dessin-rgie/core';
import { etiquettesElements } from '@dessin-rgie/core';
import { elementsAPlacer } from '../lib/aplacer.ts';
import { bibliotheque } from '../symboles.ts';
import { T } from '../textes.ts';
import { SymboleIcone } from './SymboleIcone.tsx';
import { Bloc } from './Bloc.tsx';

interface Props {
  projet: Projet;
  etageId: Id;
  /** Sélectionne le symbole sur le plan pour qu'on le glisse à sa place */
  onVoir: (elementId: Id) => void;
}

/** Symboles ajoutés depuis l'unifilaire et pas encore posés sur le plan. */
export function PanneauAPlacer({ projet, etageId, onVoir }: Props) {
  const liste = elementsAPlacer(projet, etageId);
  if (liste.length === 0) return null;
  const etiquettes = etiquettesElements(projet);
  return (
    <Bloc titre={T.aPlacerTitre} ouvertParDefaut>
      <p className="aide">{T.aPlacerAide}</p>
      <ul className="a-placer">
        {liste.map((e) => (
          <li key={e.id}>
            <button type="button" onClick={() => onVoir(e.id)}>
              <SymboleIcone id={e.symboleId} taille={28} />
              <span>{bibliotheque.get(e.symboleId)?.nom ?? e.symboleId}</span>
              <strong>{etiquettes.get(e.id) ?? ''}</strong>
            </button>
          </li>
        ))}
      </ul>
    </Bloc>
  );
}
