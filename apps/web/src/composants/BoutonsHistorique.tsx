import { createContext, useContext } from 'react';
import { T } from '../textes.ts';
import { BoutonOutil } from './ColonneOutils.tsx';

export interface EtatHistorique {
  annuler: () => void;
  refaire: () => void;
  nbPasse: number;
  nbFutur: number;
}

/** Fourni par App : les colonnes d'outils de tous les onglets y trouvent Annuler / Rétablir. */
export const ContexteHistorique = createContext<EtatHistorique | null>(null);

/** Plafond d'affichage du compteur (« 99+ »). */
export const compteur = (n: number): string => (n > 99 ? '99+' : String(n));

/** Annuler / Rétablir avec le nombre d'étapes disponibles, en tête de chaque colonne d'outils. */
export function BoutonsHistorique() {
  const h = useContext(ContexteHistorique);
  if (h === null) return null;
  return (
    <div className="outils-historique" data-zone="historique">
      <BoutonOutil icone="annuler" texte={T.annuler} nom={T.annulerAction} titre={`${T.annuler} (Ctrl+Z)`} desactive={h.nbPasse === 0} badge={h.nbPasse > 0 ? compteur(h.nbPasse) : undefined} donnees={{ 'data-action': 'historique-annuler' }} onClick={h.annuler} />
      <BoutonOutil icone="refaire" texte={T.refaire} nom={T.refaireAction} titre={`${T.refaire} (Ctrl+Y)`} desactive={h.nbFutur === 0} badge={h.nbFutur > 0 ? compteur(h.nbFutur) : undefined} donnees={{ 'data-action': 'historique-refaire' }} onClick={h.refaire} />
    </div>
  );
}
