import { useState } from 'react';
import type { Element } from '@dessin-rgie/core';
import { bibliotheque, listeSymboles } from '../symboles.ts';
import { T } from '../textes.ts';
import { Icone } from './Icones.tsx';
import { SymboleIcone } from './SymboleIcone.tsx';
import type { Outil } from './Plan.tsx';

const NB_RAPIDES = 8;

function lireListe(cle: string): string[] {
  try {
    const v = JSON.parse(window.localStorage.getItem(cle) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** Symboles proposés en pose rapide : favoris, puis récents, puis les premiers de la bibliothèque. */
export function symbolesRapides(): string[] {
  const vus = new Set<string>();
  const res: string[] = [];
  for (const id of [...lireListe('dessin-rgie:palette-favoris'), ...lireListe('dessin-rgie:palette-recents'), ...listeSymboles.map((s) => s.id)]) {
    if (vus.has(id) || !bibliotheque.has(id)) continue;
    vus.add(id);
    res.push(id);
    if (res.length >= NB_RAPIDES) break;
  }
  return res;
}

interface Props {
  outil: Outil;
  symboleId: string | null;
  onOutil: (o: Outil) => void;
  onChoisirSymbole: (id: string) => void;
  onAnnuler: () => void;
  annulable: boolean;
  /** Symbole sélectionné (pour la note) */
  element: Element | null;
  onNote: (texte: string) => void;
  onMessage: (texte: string) => void;
  onQuitter: () => void;
}

/** Mode chantier : grands boutons en bas de l'écran, pose rapide d'un symbole, note sur un symbole. */
export function BarreChantier({ outil, symboleId, onOutil, onChoisirSymbole, onAnnuler, annulable, element, onNote, onMessage, onQuitter }: Props) {
  const [noteOuverte, setNoteOuverte] = useState(false);
  const [brouillon, setBrouillon] = useState('');
  const bouton = (cle: string, icone: Parameters<typeof Icone>[0]['nom'], texte: string, actif: boolean, onClick: () => void, desactive = false) => (
    <button key={cle} type="button" className="chantier-bouton" data-action={`chantier-${cle}`} aria-pressed={actif} disabled={desactive} onClick={onClick}>
      <Icone nom={icone} />
      <span>{texte}</span>
    </button>
  );
  const ouvrirNote = () => {
    if (element === null) {
      onMessage(T.chantierNoteAucun);
      return;
    }
    setBrouillon(element.note ?? '');
    setNoteOuverte(true);
  };
  return (
    <div className="barre-chantier" data-zone="barre-chantier">
      {outil === 'symbole' && (
        <div className="chantier-rapides" data-zone="chantier-rapides" role="listbox" aria-label={T.chantierRapides}>
          {symbolesRapides().map((id) => (
            <button key={id} type="button" role="option" aria-selected={id === symboleId} className={id === symboleId ? 'chantier-symbole actif' : 'chantier-symbole'} data-symbole={id} title={bibliotheque.get(id)?.nom ?? id} onClick={() => onChoisirSymbole(id)}>
              <SymboleIcone id={id} taille={40} />
            </button>
          ))}
        </div>
      )}
      {noteOuverte && element !== null && (
        <div className="chantier-note" data-zone="chantier-note">
          <label>
            <span>{T.chantierNote} — {bibliotheque.get(element.symboleId)?.nom ?? ''}</span>
            <textarea value={brouillon} rows={3} autoFocus maxLength={2000} data-champ="chantier-note" onChange={(e) => setBrouillon(e.currentTarget.value)} placeholder={T.chantierNoteExemple} />
          </label>
          <div className="actions">
            <button
              type="button"
              data-action="chantier-note-enregistrer"
              onClick={() => {
                onNote(brouillon);
                setNoteOuverte(false);
              }}
            >
              {T.enregistrer}
            </button>
            <button type="button" data-action="chantier-note-annuler" onClick={() => setNoteOuverte(false)}>
              {T.annuler}
            </button>
          </div>
        </div>
      )}
      <div className="chantier-boutons">
        {bouton('selection', 'selection', T.outilSelection, outil === 'selection', () => onOutil('selection'))}
        {bouton('symbole', 'symbole', T.outilSymbole, outil === 'symbole', () => onOutil('symbole'))}
        {bouton('mur', 'mur', T.outilMur, outil === 'mur', () => onOutil('mur'))}
        {bouton('note', 'legende', T.chantierNote, noteOuverte, ouvrirNote)}
        {bouton('annuler', 'annuler', T.annuler, false, onAnnuler, !annulable)}
        {bouton('quitter', 'fermer', T.chantierQuitter, false, onQuitter)}
      </div>
    </div>
  );
}
