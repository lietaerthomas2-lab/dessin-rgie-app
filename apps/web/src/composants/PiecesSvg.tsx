import type { Id, Point, Projet } from '@dessin-rgie/core';

interface Props {
  projet: Projet;
  etageId: Id;
  /** Unités de page par mm : sert à garder les textes lisibles */
  k: number;
  /** Pièce choisie (mise en évidence) */
  selectionnee?: Id | null | undefined;
  /** Les noms captent le clic (plan) ; sinon ils sont transparents (dossier) */
  interactif?: boolean;
  /** Nom en cours de déplacement (aperçu) */
  apercu?: { id: Id; position: Point } | null | undefined;
}

/** Noms des pièces détectées, au centre de chacune ou là où l'utilisateur les a placés. */
export function PiecesSvg({ projet, etageId, k, selectionnee = null, interactif = false, apercu = null }: Props) {
  const pieces = Object.values(projet.pieces).filter((x) => x.etageId === etageId && x.point !== undefined);
  const taille = Math.max(240, 11 / k);
  return (
    <g className="pieces-svg">
      {pieces.map((x) => {
        const pos = apercu?.id === x.id ? apercu.position : (x.etiquette ?? (x.point as Point));
        const choisie = selectionnee === x.id;
        return (
          <g
            key={x.id}
            className={choisie ? 'piece-etiquette selectionnee' : 'piece-etiquette'}
            data-piece-id={interactif ? x.id : undefined}
            pointerEvents={interactif ? 'all' : 'none'}
          >
            <text x={pos.x} y={pos.y} fontSize={taille} textAnchor="middle" className="piece-nom">
              {x.nom}
            </text>
          </g>
        );
      })}
    </g>
  );
}
