import { affichageUnifilaire } from '../symboles.ts';

/**
 * Dessin d'un symbole sur le schéma unifilaire, à placer dans un <svg> : l'axe de la ligne (y = 0) passe en (x, y).
 * `echelle` agrandit le dessin (1 = taille d'origine du fichier).
 */
export function GlypheUnifilaireG({ id, x, y, echelle = 1 }: { id: string; x: number; y: number; echelle?: number }) {
  const g = affichageUnifilaire(id);
  if (g === undefined) return null;
  return <g className="glyphe-uni" transform={`translate(${x} ${y}) scale(${echelle})`} dangerouslySetInnerHTML={{ __html: g.interieur }} />;
}

/** Largeur d'un glyphe (unités du schéma) ; 0 si le symbole n'a pas de dessin d'unifilaire. */
export function largeurGlyphe(id: string): number {
  return affichageUnifilaire(id)?.vw ?? 0;
}

/** Vignette autonome (galerie). */
export function GlypheUnifilaireVignette({ id, hauteur = 48 }: { id: string; hauteur?: number }) {
  const g = affichageUnifilaire(id);
  if (g === undefined) return null;
  const echelle = hauteur / g.vh;
  return (
    <svg className="glyphe-vignette" width={g.vw * echelle} height={hauteur} viewBox={`0 ${g.minY} ${g.vw} ${g.vh}`} aria-hidden="true">
      <g dangerouslySetInnerHTML={{ __html: g.interieur }} />
    </svg>
  );
}
