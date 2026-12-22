import type { ReactNode } from 'react';

const cle = (titre: string) => `dessin-rgie:bloc:${titre}`;

/** Bloc déroulant du panneau de droite : le titre se touche pour l'ouvrir ou le replier (le choix est gardé). */
export function Bloc({ titre, ouvertParDefaut = false, children }: { titre: string; ouvertParDefaut?: boolean; children: ReactNode }) {
  let ouvert = ouvertParDefaut;
  try {
    const v = window.localStorage.getItem(cle(titre));
    if (v !== null) ouvert = v === '1';
  } catch {
    /* stockage indisponible : on garde la valeur par défaut */
  }
  return (
    <details
      className="bloc deroulant"
      open={ouvert}
      data-bloc={titre}
      aria-label={titre}
      onToggle={(e) => {
        try {
          window.localStorage.setItem(cle(titre), e.currentTarget.open ? '1' : '0');
        } catch {
          /* ignoré */
        }
      }}
    >
      <summary>
        <h2>{titre}</h2>
      </summary>
      <div className="bloc-corps">{children}</div>
    </details>
  );
}
