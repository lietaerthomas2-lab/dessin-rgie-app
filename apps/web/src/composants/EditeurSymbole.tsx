import { numerosPoints, prochainPoint } from '@dessin-rgie/core';
import type { Commande, Id, Projet } from '@dessin-rgie/core';
import { bibliotheque, parCategorie } from '../symboles.ts';
import { T } from '../textes.ts';
import { ChampNombreLibre } from './Champs.tsx';
import { Icone } from './Icones.tsx';

interface Props {
  projet: Projet;
  /** Les éléments du plan représentés par le symbole cliqué (plusieurs si « x6 ») */
  elementIds: Id[];
  onCommande: (c: Commande) => void;
  onAllerAuPlan: (elementId: Id) => void;
  onFermer: () => void;
}

/** Fiche d'un symbole de l'unifilaire : symbole, circuit, ligne, hauteur. Les changements valent pour tout le groupe. */
export function EditeurSymbole({ projet, elementIds, onCommande, onAllerAuPlan, onFermer }: Props) {
  const ids = elementIds.filter((id) => id in projet.elements);
  const premier = ids[0] !== undefined ? projet.elements[ids[0]] : undefined;
  if (premier === undefined) return null;
  const lot = (commandes: Commande[]) => onCommande(commandes.length === 1 && commandes[0] !== undefined ? commandes[0] : { type: 'lot', commandes });
  const points = numerosPoints(projet);
  const ligne = points.get(premier.id);
  const autresSurLaLigne =
    premier.circuitId !== undefined &&
    Object.values(projet.elements).some((e) => !ids.includes(e.id) && e.circuitId === premier.circuitId && points.get(e.id) === ligne);

  const changerSymbole = (symboleId: string) => {
    const ancien = bibliotheque.get(premier.symboleId);
    const nouveau = bibliotheque.get(symboleId);
    lot(
      ids.map((id) => {
        const el = projet.elements[id];
        // La hauteur suit le nouveau symbole seulement si elle était celle par défaut de l'ancien.
        const suit = nouveau !== undefined && el !== undefined && ancien !== undefined && el.hauteurCm === ancien.hauteurDefautCm;
        return { type: 'changerSymbole', id, symboleId, ...(suit && { hauteurCm: nouveau.hauteurDefautCm }) } as Commande;
      }),
    );
  };

  return (
    <div className="editeur-symbole">
      {ids.length > 1 && (
        <p className="aide">
          {ids.length} {T.identiques}
        </p>
      )}
      <label className="champ champ-texte">
        <span>{T.symbole}</span>
        <select value={premier.symboleId} onChange={(e) => changerSymbole(e.currentTarget.value)}>
          {parCategorie(projet.organisationSymboles).map(([categorie, liste]) => (
            <optgroup key={categorie} label={categorie}>
              {liste.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nom}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      </label>
      <label className="champ champ-texte">
        <span>{T.circuit}</span>
        <select
          value={premier.circuitId ?? ''}
          onChange={(e) => {
            const id = e.currentTarget.value;
            if (id === '') lot(ids.map((elementId) => ({ type: 'affecterCircuit', elementId, circuitId: null }) as Commande));
            else {
              const n = prochainPoint(projet, id);
              lot(ids.map((elementId) => ({ type: 'affecterCircuit', elementId, circuitId: id, point: n }) as Commande));
            }
          }}
        >
          <option value="">{T.aucunCircuit}</option>
          {Object.values(projet.circuits).map((c) => (
            <option key={c.id} value={c.id}>
              {c.nom}
            </option>
          ))}
        </select>
      </label>
      {premier.circuitId !== undefined && ligne !== undefined && (
        <ChampNombreLibre label={T.numeroPoint} valeur={ligne} onValider={(v) => lot(ids.map((id) => ({ type: 'modifierElement', id, patch: { point: Math.round(v) } }) as Commande))} />
      )}
      <ChampNombreLibre label={T.hauteurCm} valeur={premier.hauteurCm} min={0} onValider={(v) => lot(ids.map((id) => ({ type: 'modifierElement', id, patch: { hauteurCm: v } }) as Commande))} />
      <div className="actions">
        <button type="button" onClick={() => { onAllerAuPlan(premier.id); onFermer(); }}>
          {T.voirSurPlan}
        </button>
        {premier.circuitId !== undefined && ids.length > 1 && (
          <button type="button" onClick={() => onCommande({ type: 'delierElement', id: ids[ids.length - 1] as Id })}>
            {T.detacherUn}
          </button>
        )}
        {premier.circuitId !== undefined && ids.length === 1 && autresSurLaLigne && (
          <button type="button" title={T.delierAide} onClick={() => onCommande({ type: 'delierElement', id: premier.id })}>
            {T.delier}
          </button>
        )}
        <button type="button" className="danger" onClick={() => { lot(ids.map((id) => ({ type: 'supprimerElement', id }) as Commande)); onFermer(); }}>
          <Icone nom="supprimer" /> {T.supprimer}
        </button>
      </div>
    </div>
  );
}
