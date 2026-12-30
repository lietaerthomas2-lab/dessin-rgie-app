import type { MouseEvent, ReactNode } from 'react';
import { useTelephone } from '../lib/useTelephone.ts';
import { Icone } from './Icones.tsx';
import { BoutonsHistorique } from './BoutonsHistorique.tsx';
import { SymboleIcone } from './SymboleIcone.tsx';
import type { NomIcone } from './Icones.tsx';

/**
 * Colonne d'outils à icônes (même style que celle du plan de position).
 * `repliable` : sur téléphone, les outils passent dans un menu dépliant « Outils » pour laisser la place au dessin.
 */
export function ColonneOutils({ label, className = '', repliable = false, children }: { label: string; className?: string; repliable?: boolean; children: ReactNode }) {
  const telephone = useTelephone();
  const colonne = (
    <div className={`colonne-outils ${className}`.trim()} role="toolbar" aria-label={label}>
      <BoutonsHistorique />
      <SeparateurOutils />
      {children}
    </div>
  );
  if (!repliable || !telephone) return colonne;
  return (
    <details className="outils-repliables" data-zone="outils-repliables">
      <summary>{label} ▾</summary>
      {colonne}
    </details>
  );
}

export function TitreOutils({ children }: { children: ReactNode }) {
  return <p className="outils-titre">{children}</p>;
}

export function SeparateurOutils() {
  return <div className="outils-sep" role="separator" />;
}

interface Props {
  icone: NomIcone;
  /** Si fourni : on affiche la vignette de ce symbole de la bibliothèque (celle du plan) au lieu de l'icône */
  symboleId?: string;
  texte: string;
  /** Nom accessible (par défaut : le titre, sinon le texte) */
  nom?: string;
  titre?: string;
  /** Bouton à bascule : surligné quand vrai */
  actif?: boolean;
  danger?: boolean;
  desactive?: boolean;
  compact?: boolean;
  /** Petit compteur affiché sur le bouton */
  badge?: string | undefined;
  donnees?: Record<string, string>;
  onClick: (e: MouseEvent<HTMLButtonElement>) => void;
}

export function BoutonOutil({ icone, symboleId, texte, nom, titre, actif, danger = false, desactive = false, compact = false, badge, donnees = {}, onClick }: Props) {
  return (
    <button
      type="button"
      className={`outil-bouton${danger ? ' danger' : ''}${compact ? ' compact' : ''}`}
      aria-label={nom ?? titre ?? texte}
      title={titre ?? nom ?? texte}
      {...(actif !== undefined && { 'aria-pressed': actif })}
      disabled={desactive}
      onClick={onClick}
      {...donnees}
    >
      {symboleId !== undefined ? <SymboleIcone id={symboleId} taille={26} /> : <Icone nom={icone} />}
      {texte !== '' && <span>{texte}</span>}
      {badge !== undefined && <i className="outil-badge" aria-hidden="true">{badge}</i>}
    </button>
  );
}
