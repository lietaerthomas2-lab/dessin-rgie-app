import { useState } from 'react';
import { alertesCircuit, CABLE_PAR_DEFAUT, POSE_PAR_DEFAUT, prochaineLettreCircuit, elementsSansCircuit, genererId, lettresCircuits, listeCircuits, nomAutomatique } from '@dessin-rgie/core';
import type { Commande, Projet } from '@dessin-rgie/core';
import { couleurCircuit } from '../lib/circuits.ts';
import { bibliotheque } from '../symboles.ts';
import { T } from '../textes.ts';
import { EditeurCircuit } from './EditeurCircuit.tsx';
import { Bloc } from './Bloc.tsx';

interface Props {
  projet: Projet;
  onCommande: (c: Commande) => void;
}

export function PanneauCircuits({ projet, onCommande }: Props) {
  const [nom, setNom] = useState('');
  const [ouvert, setOuvert] = useState<string | null>(null);
  const lettres = lettresCircuits(projet);
  const lignes = listeCircuits(projet)
    .map((l) => ({ ...l, lettre: lettres.get(l.circuitId) ?? '?' }))
    .sort((a, b) => a.lettre.length - b.lettre.length || a.lettre.localeCompare(b.lettre));
  const sans = elementsSansCircuit(projet).length;

  const creer = () => {
    const n = nom.trim();
    if (n === '') return;
    const id = genererId('circ');
    onCommande({ type: 'creerCircuit', circuit: { id, nom: n } });
    setNom('');
    setOuvert(id);
  };

  const creerAuto = () => {
    const id = genererId('circ');
    onCommande({ type: 'creerCircuit', circuit: { id, nom: `${T.prefixeCircuit} ${prochaineLettreCircuit(projet)}`, nomAuto: true, cable: CABLE_PAR_DEFAUT, pose: POSE_PAR_DEFAUT } });
    setOuvert(id);
  };
  const nommerTous = () => {
    const commandes: Commande[] = [];
    for (const c of Object.values(projet.circuits)) {
      const nom = nomAutomatique(projet, bibliotheque, c.id);
      if (nom !== null) commandes.push({ type: 'modifierCircuit', id: c.id, patch: { nomAuto: true, nom } });
    }
    if (commandes.length > 0) onCommande({ type: 'lot', commandes });
  };

  return (
    <Bloc titre={T.circuits} ouvertParDefaut>
      {lignes.length === 0 && <p className="aide">{T.circuitsVide}</p>}
      <ul className="circuits">
        {lignes.map((l) => {
          const c = projet.circuits[l.circuitId];
          if (c === undefined) return null;
          const couleur = couleurCircuit(projet, c.id) ?? '#888';
          const detail = ouvert === c.id;
          const alertes = alertesCircuit(c);
          return (
            <li key={c.id} className="circuit">
              <div className="circuit-ligne">
                <span className="pastille" style={{ background: couleur }} aria-hidden="true" />
                <button type="button" className="circuit-nom" onClick={() => setOuvert(detail ? null : c.id)} aria-expanded={detail}>
                  <strong className="circuit-lettre">{l.lettre}</strong> {l.nom}
                </button>
                {alertes.length > 0 && (
                  <span className="alerte-circuit" role="img" data-alerte={alertes.map((a) => a.code).join(' ')} title={alertes.map((a) => a.message).join('\n')} aria-label={alertes.map((a) => a.message).join(' ')}>
                    ⚠
                  </span>
                )}
                <span className="legende-qte" title={T.elementsCount}>
                  {l.nbElements}
                </span>
              </div>
              {detail && alertes.length > 0 && (
                <ul className="alertes-circuit" data-zone="alertes-circuit">
                  {alertes.map((a) => (
                    <li key={a.code}>{a.message}</li>
                  ))}
                </ul>
              )}
              {detail && (
                <EditeurCircuit projet={projet} circuitId={c.id} onCommande={onCommande} onSupprime={() => setOuvert(null)} />
              )}
            </li>
          );
        })}
      </ul>
      {sans > 0 && lignes.length > 0 && (
        <p className="avertissement">
          {sans} {T.sansCircuit}
        </p>
      )}
      <form
        className="ajout-circuit"
        onSubmit={(e) => {
          e.preventDefault();
          creer();
        }}
      >
        <input type="text" value={nom} onChange={(e) => setNom(e.target.value)} placeholder={T.nomCircuitExemple} aria-label={T.nouveauCircuit} />
        <button type="submit" disabled={nom.trim() === ''}>
          {T.ajouter}
        </button>
      </form>
      <div className="actions">
        <button type="button" data-action="circuit-auto" onClick={creerAuto}>
          {T.circuitAuto}
        </button>
        {lignes.length > 0 && (
          <button type="button" data-action="circuits-nommer-tous" onClick={nommerTous}>
            {T.nommerTous}
          </button>
        )}
      </div>
    </Bloc>
  );
}
