import type { Outil } from '../composants/Plan.tsx';

/** Touche (une lettre) qui active chaque outil du plan de position. */
export const TOUCHE_OUTIL: Record<Outil, string> = {
  selection: 'V',
  mur: 'M',
  arc: 'A',
  porte: 'P',
  fenetre: 'F',
  baie: 'B',
  escalier: 'E',
  colimacon: 'C',
  symbole: 'S',
  lier: 'L',
};
export const TOUCHE_GRILLE = 'G';
export const TOUCHE_ORTHO = 'O';

/** Infobulle d'un bouton : « Mur (M) ». */
export const avecTouche = (libelle: string, touche: string): string => `${libelle} (${touche})`;

export interface GroupeRaccourcis {
  titre: string;
  lignes: { touches: string; action: string }[];
}

/** Liste affichée dans la fenêtre d'aide (touche « ? »). */
export const GROUPES_RACCOURCIS: GroupeRaccourcis[] = [
  {
    titre: 'Partout',
    lignes: [
      { touches: 'Ctrl + Z', action: 'Annuler' },
      { touches: 'Ctrl + Y  ou  Ctrl + Maj + Z', action: 'Rétablir' },
      { touches: '?', action: 'Afficher cette aide' },
      { touches: 'Échap', action: 'Annuler le geste en cours / désélectionner' },
    ],
  },
  {
    titre: 'Plan de position — outils',
    lignes: [
      { touches: 'V', action: 'Sélection' },
      { touches: 'M', action: 'Mur' },
      { touches: 'A', action: 'Mur en arc' },
      { touches: 'P', action: 'Porte' },
      { touches: 'F', action: 'Fenêtre' },
      { touches: 'B', action: 'Baie' },
      { touches: 'E', action: 'Escalier droit' },
      { touches: 'C', action: 'Escalier colimaçon' },
      { touches: 'S', action: 'Symbole' },
      { touches: 'L', action: 'Lier (interrupteur ↔ lampe)' },
      { touches: 'G', action: 'Grille magnétique on / off' },
      { touches: 'O', action: 'Murs orthogonaux on / off' },
    ],
  },
  {
    titre: 'Plan de position — édition',
    lignes: [
      { touches: 'Ctrl + C / Ctrl + V', action: 'Copier / coller la sélection' },
      { touches: 'Suppr', action: 'Supprimer la sélection' },
      { touches: 'R  /  Maj + R', action: 'Pivoter de 90° (droite / gauche)' },
      { touches: 'Espace + glisser', action: 'Déplacer la vue' },
      { touches: 'Maj + clic', action: 'Ajouter ou retirer un objet de la sélection' },
      { touches: 'Clic droit + glisser', action: 'Sélectionner avec un rectangle' },
      { touches: '0–9 (pendant un mur)', action: 'Taper la longueur du mur au clavier' },
      { touches: 'Poignée de coin', action: 'Agrandir / réduire une sélection multiple' },
    ],
  },
];
