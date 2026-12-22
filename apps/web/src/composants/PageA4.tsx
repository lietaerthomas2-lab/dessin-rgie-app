import type { ReactNode } from 'react';
import type { Cartouche as DonneesCartouche } from '@dessin-rgie/core';
import { PAGE_A4 } from '@dessin-rgie/core';
import { Cartouche, HAUTEUR_CARTOUCHE } from './Cartouche.tsx';

interface Props {
  cartouche: DonneesCartouche;
  titrePage: string;
  children: ReactNode;
  etiquette?: string;
}

const X_CARTOUCHE = 354;

/** Une feuille A4 paysage : cadre, dessin, cartouche en bas à droite. Les coordonnées sont celles de PAGE_A4. */
export function PageA4({ cartouche, titrePage, children, etiquette }: Props) {
  const { largeur, hauteur, cadre } = PAGE_A4;
  return (
    <svg className="page-a4" viewBox={`0 0 ${largeur} ${hauteur}`} role="img" aria-label={etiquette ?? titrePage} data-page={cartouche.page}>
      <rect x={0} y={0} width={largeur} height={hauteur} className="uni-fond" />
      <rect x={cadre} y={cadre} width={largeur - 2 * cadre} height={hauteur - 2 * cadre} className="page-cadre" />
      {children}
      <Cartouche
        c={cartouche}
        titrePage={titrePage}
        x={X_CARTOUCHE}
        y={hauteur - cadre - HAUTEUR_CARTOUCHE}
        largeur={largeur - cadre - X_CARTOUCHE}
      />
    </svg>
  );
}
