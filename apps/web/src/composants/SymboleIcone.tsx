import { affichage } from '../symboles.ts';

/** Petite vignette d'un symbole (palette, légende, panneau de sélection). */
export function SymboleIcone({ id, taille = 32 }: { id: string; taille?: number }) {
  const a = affichage(id);
  if (a === undefined) return <span className="icone-symbole inconnu" style={{ width: taille, height: taille }}>?</span>;
  return (
    <svg
      className="icone-symbole"
      width={taille}
      height={taille}
      viewBox={`0 0 ${a.vw} ${a.vh}`}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: a.interieur }}
    />
  );
}
