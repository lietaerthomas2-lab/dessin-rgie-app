import { geometrieOuverture } from '@dessin-rgie/core';
import type { Mur, Ouverture, Point } from '@dessin-rgie/core';

interface Props {
  mur: Mur;
  ouverture: Ouverture;
  k: number;
  selectionne?: boolean;
  /** Zone de sélection (absente pour l'aperçu fantôme) */
  cible?: boolean;
}

/** Porte (vantail + arc de battement), fenêtre (double trait + vitrage) ou baie (passage libre) dessinée dans l'épaisseur du mur. */
export function OuvertureSvg({ mur, ouverture: o, k, selectionne, cible }: Props) {
  const g = geometrieOuverture(mur, o);
  const demi = mur.epaisseurMm / 2;
  const { u, normale: n } = g;
  const P = (base: Point, du: number, dn: number): Point => ({
    x: base.x + u.x * du + n.x * dn,
    y: base.y + u.y * du + n.y * dn,
  });
  const a1 = P(g.debut, 0, -demi);
  const a2 = P(g.debut, 0, demi);
  const b1 = P(g.fin, 0, -demi);
  const b2 = P(g.fin, 0, demi);
  const pts = (...ps: Point[]) => ps.map((q) => `${q.x},${q.y}`).join(' ');

  let corps;
  if (o.type === 'fenetre') {
    const m1 = P(g.debut, 0, 0);
    const m2 = P(g.fin, 0, 0);
    corps = (
      <>
        <polygon points={pts(a1, b1, b2, a2)} className="ouv-trait" />
        <line x1={m1.x} y1={m1.y} x2={m2.x} y2={m2.y} className="ouv-trait ouv-vitre" />
      </>
    );
  } else if (o.type === 'baie') {
    // Passage libre : deux jambages et un trait pointillé (linteau) au milieu
    const m1 = P(g.debut, 0, 0);
    const m2 = P(g.fin, 0, 0);
    corps = (
      <>
        <line x1={a1.x} y1={a1.y} x2={a2.x} y2={a2.y} className="ouv-trait" />
        <line x1={b1.x} y1={b1.y} x2={b2.x} y2={b2.y} className="ouv-trait" />
        <line x1={m1.x} y1={m1.y} x2={m2.x} y2={m2.y} className="ouv-trait ouv-baie" />
      </>
    );
  } else {
    // Charnière vue depuis le côté d'ouverture : on regarde vers -n, la gauche est (-n.y, n.x).
    const gauche = { x: -n.y, y: n.x };
    const gaucheVersFin = gauche.x * u.x + gauche.y * u.y > 0;
    const charniereEnFin = (o.charniere === 'gauche') === gaucheVersFin;
    const axe = charniereEnFin ? g.fin : g.debut;
    const dirFermee = charniereEnFin ? { x: -u.x, y: -u.y } : u;
    const H = P(axe, 0, demi); // charnière, sur la face du mur côté ouverture
    const pointe = { x: H.x + n.x * o.largeurMm, y: H.y + n.y * o.largeurMm };
    const fermee = { x: H.x + dirFermee.x * o.largeurMm, y: H.y + dirFermee.y * o.largeurMm };
    const balayage = n.x * dirFermee.y - n.y * dirFermee.x > 0 ? 1 : 0;
    corps = (
      <>
        <line x1={a1.x} y1={a1.y} x2={a2.x} y2={a2.y} className="ouv-trait" />
        <line x1={b1.x} y1={b1.y} x2={b2.x} y2={b2.y} className="ouv-trait" />
        <line x1={H.x} y1={H.y} x2={pointe.x} y2={pointe.y} className="ouv-trait ouv-vantail" />
        <path
          d={`M${pointe.x} ${pointe.y}A${o.largeurMm} ${o.largeurMm} 0 0 ${balayage} ${fermee.x} ${fermee.y}`}
          className="ouv-trait ouv-battement"
        />
      </>
    );
  }

  return (
    <g className={selectionne ? 'ouverture selectionne' : 'ouverture'}>
      {/* Efface le mur sous l'ouverture */}
      <line x1={g.debut.x} y1={g.debut.y} x2={g.fin.x} y2={g.fin.y} className="ouv-vide" strokeWidth={mur.epaisseurMm + 6} />
      {corps}
      {cible === true && (
        <line
          data-ouverture-id={o.id}
          x1={g.debut.x}
          y1={g.debut.y}
          x2={g.fin.x}
          y2={g.fin.y}
          className="ouv-cible"
          strokeWidth={Math.max(mur.epaisseurMm, 24 / k)}
        />
      )}
    </g>
  );
}
