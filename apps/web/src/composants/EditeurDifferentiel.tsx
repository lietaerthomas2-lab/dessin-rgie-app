import { differentielsAvecGeneral, nomsDifferentiels, TABLEAU_PAR_DEFAUT } from '@dessin-rgie/core';
import type { Commande, Differentiel, Id, Projet, TypeDifferentiel } from '@dessin-rgie/core';
import { T } from '../textes.ts';
import { ChampNombreLibre } from './Champs.tsx';
import { Icone } from './Icones.tsx';

export const DIFFERENTIEL_PAR_DEFAUT: Omit<Differentiel, 'id'> = { type: 'A', sensibiliteMa: 30, calibreA: 40, poles: 2, pouvoirCoupureA: 3000 };

interface Props {
  projet: Projet;
  differentielId: Id;
  onCommande: (c: Commande) => void;
  /** Montre « Ajouter un disjoncteur » et les boutons de déplacement (menu de l'unifilaire) */
  onAjouterDisjoncteur?: () => void;
  onSupprime?: () => void;
}

/** Fiche d'un différentiel : même formulaire dans le panneau « Tableau » et dans le menu de l'unifilaire. */
export function EditeurDifferentiel({ projet, differentielId, onCommande, onAjouterDisjoncteur, onSupprime }: Props) {
  const tab = projet.infos.tableau ?? TABLEAU_PAR_DEFAUT;
  const liste = tab.differentiels;
  const general = tab.differentielGeneral?.id === differentielId;
  const i = general ? -1 : liste.findIndex((d) => d.id === differentielId);
  const d = general ? tab.differentielGeneral : liste[i];
  if (d === undefined) return null;
  const maj = (patch: Partial<Omit<Differentiel, 'id'>>) => onCommande({ type: 'modifierDifferentiel', id: d.id, patch });
  return (
    <div className="differentiel" data-differentiel={d.id}>
      <p className="differentiel-nom" data-differentiel-nom>
        {nomsDifferentiels(projet).get(d.id) ?? ''}
      </p>
      <div className="ligne-champs">
        <label className="champ champ-texte">
          <span>{T.typeDifferentiel}</span>
          <select value={d.type} onChange={(e) => maj({ type: e.currentTarget.value as TypeDifferentiel })}>
            {(['AC', 'A', 'F', 'B'] as const).map((x) => (
              <option key={x} value={x}>
                {x}
              </option>
            ))}
          </select>
        </label>
        <ChampNombreLibre label={T.sensibiliteMa} valeur={d.sensibiliteMa} onValider={(v) => maj({ sensibiliteMa: v })} />
        <ChampNombreLibre label={T.calibreA} valeur={d.calibreA} onValider={(v) => maj({ calibreA: v })} />
        <label className="champ champ-texte">
          <span>{T.poles}</span>
          <select value={d.poles} onChange={(e) => maj({ poles: Number(e.currentTarget.value) as 2 | 4 })}>
            <option value={2}>2P</option>
            <option value={4}>4P</option>
          </select>
        </label>
        <ChampNombreLibre label={T.pouvoirCoupure} valeur={d.pouvoirCoupureA} onValider={(v) => maj({ pouvoirCoupureA: v })} />
      </div>
      <div className="actions">
        {onAjouterDisjoncteur !== undefined && (
          <button type="button" onClick={onAjouterDisjoncteur}>
            {T.ajouterDisjoncteur}
          </button>
        )}
        <button type="button" disabled={general || i === 0} onClick={() => onCommande({ type: 'deplacerDifferentiel', id: d.id, sens: -1 })}>
          {T.decalerGauche}
        </button>
        <button type="button" disabled={general || i === liste.length - 1} onClick={() => onCommande({ type: 'deplacerDifferentiel', id: d.id, sens: 1 })}>
          {T.decalerDroite}
        </button>
        <button
          type="button"
          className="danger"
          title={T.supprimerDifferentielAide}
          onClick={() => {
            onCommande({ type: 'supprimerDifferentiel', id: d.id });
            onSupprime?.();
          }}
        >
          <Icone nom="supprimer" /> {T.supprimerDifferentiel}
        </button>
      </div>
    </div>
  );
}
