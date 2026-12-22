import type { Escalier } from '@dessin-rgie/core';

interface Props {
  escalier: Escalier;
  selectionne?: boolean;
  cible?: boolean;
}

/** Escalier droit : contour, marches, flèche de montée (vers le haut avant rotation) et point de départ. */
export function EscalierSvg({ escalier: e, selectionne, cible }: Props) {
  if (e.forme === 'colimacon') return <Colimacon escalier={e} selectionne={selectionne} cible={cible} />;
  const w = e.largeurMm;
  const l = e.longueurMm;
  const traits = Array.from({ length: e.nbMarches - 1 }, (_, i) => -l / 2 + ((i + 1) * l) / e.nbMarches);
  const yFleche = l * 0.38;
  const tete = Math.min(w * 0.16, 160);
  return (
    <g
      transform={`translate(${e.position.x} ${e.position.y}) rotate(${e.rotationDeg})`}
      className={selectionne ? 'escalier selectionne' : 'escalier'}
      data-escalier-id={cible === true ? e.id : undefined}
    >
      <rect x={-w / 2} y={-l / 2} width={w} height={l} className="escalier-contour" />
      {traits.map((y) => (
        <line key={y} x1={-w / 2} y1={y} x2={w / 2} y2={y} className="escalier-marche" />
      ))}
      <line x1={0} y1={yFleche} x2={0} y2={-yFleche} className="escalier-fleche" />
      <path
        d={`M${-tete} ${-yFleche + tete * 1.5}L0 ${-yFleche}L${tete} ${-yFleche + tete * 1.5}`}
        className="escalier-fleche"
      />
      <circle cx={0} cy={yFleche} r={Math.min(w, l) * 0.035} className="escalier-depart" />
    </g>
  );
}

/** Escalier en colimaçon : cercle, marches rayonnantes autour du noyau, flèche de montée dans le sens choisi. */
function Colimacon({ escalier: e, selectionne, cible }: Props) {
  const r = e.largeurMm / 2;
  const n = e.nbMarches;
  const sens = e.sens ?? 1;
  const noyau = Math.max(r * 0.1, 40);
  const marches = Array.from({ length: n }, (_, i) => {
    const a = (-90 + (i * 360) / n) * (Math.PI / 180);
    return { x1: Math.cos(a) * noyau, y1: Math.sin(a) * noyau, x2: Math.cos(a) * r, y2: Math.sin(a) * r };
  });
  // Flèche : arc de 270° à 62 % du rayon, du départ (en haut) dans le sens de la montée
  const rf = r * 0.62;
  const fin = (-90 + sens * 270) * (Math.PI / 180);
  const debut = (-90 * Math.PI) / 180;
  const pt = (a: number, rr: number) => `${Math.cos(a) * rr} ${Math.sin(a) * rr}`;
  const tete = Math.min(r * 0.14, 140);
  const tangente = fin + (sens * Math.PI) / 2;
  const pointe = { x: Math.cos(fin) * rf, y: Math.sin(fin) * rf };
  const aile = (d: number) => `${pointe.x - Math.cos(tangente + d) * tete} ${pointe.y - Math.sin(tangente + d) * tete}`;
  return (
    <g
      transform={`translate(${e.position.x} ${e.position.y}) rotate(${e.rotationDeg})`}
      className={selectionne ? 'escalier colimacon selectionne' : 'escalier colimacon'}
      data-escalier-id={cible === true ? e.id : undefined}
    >
      <circle r={r} className="escalier-contour" />
      {marches.map((m, i) => (
        <line key={i} x1={m.x1} y1={m.y1} x2={m.x2} y2={m.y2} className="escalier-marche" />
      ))}
      <circle r={noyau} className="escalier-noyau" />
      <path d={`M${pt(debut, rf)}A${rf} ${rf} 0 1 ${sens === 1 ? 1 : 0} ${pt(fin, rf)}`} className="escalier-fleche" />
      <path d={`M${aile(0.5)}L${pointe.x} ${pointe.y}L${aile(-0.5)}`} className="escalier-fleche" />
      <circle cx={0} cy={-rf} r={Math.max(r * 0.05, 30)} className="escalier-depart" />
    </g>
  );
}
