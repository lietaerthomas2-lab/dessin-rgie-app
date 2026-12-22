import type { Commande, Id, Projet } from '@dessin-rgie/core';
import { NOMS_PIECES_COURANTS } from '@dessin-rgie/core';
import { T } from '../textes.ts';
import { Bloc } from './Bloc.tsx';

interface Props {
  projet: Projet;
  etageId: Id;
  selectionnee: Id | null;
  onChoisir: (id: Id) => void;
  onCommande: (c: Commande) => void;
}

/** Liste des pièces de l'étage : chaque nom se change directement dans la liste (suggestions courantes proposées). */
export function PanneauPieces({ projet, etageId, selectionnee, onChoisir, onCommande }: Props) {
  const pieces = Object.values(projet.pieces)
    .filter((x) => x.etageId === etageId)
    .sort((a, b) => (a.point?.y ?? 0) - (b.point?.y ?? 0) || (a.point?.x ?? 0) - (b.point?.x ?? 0));
  return (
    <Bloc titre={T.pieces} ouvertParDefaut>
      <datalist id="noms-pieces">
        {NOMS_PIECES_COURANTS.map((n) => (
          <option key={n} value={n} />
        ))}
      </datalist>
      {pieces.length === 0 ? <p className="aide">{T.piecesVide}</p> : <p className="aide">{T.piecesAide}</p>}
      <ul className="pieces-liste" data-zone="pieces-liste">
        {pieces.map((x) => (
          <li key={x.id} className={selectionnee === x.id ? 'piece-ligne selectionnee' : 'piece-ligne'}>
            <input
              type="text"
              list="noms-pieces"
              aria-label={T.nomPiece}
              data-piece-nom={x.id}
              key={x.nom}
              defaultValue={x.nom}
              onFocus={() => onChoisir(x.id)}
              onBlur={(e) => {
                const v = e.currentTarget.value.trim();
                if (v !== '' && v !== x.nom) onCommande({ type: 'renommerPiece', id: x.id, nom: v });
                else e.currentTarget.value = x.nom;
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur();
              }}
            />
          </li>
        ))}
      </ul>
    </Bloc>
  );
}
