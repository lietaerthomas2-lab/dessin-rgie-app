import { contourMur, etiquettesElements } from '@dessin-rgie/core';
import type { Id, Projet } from '@dessin-rgie/core';
import { couleurCircuit } from '../lib/circuits.ts';
import { EscalierSvg } from './EscalierSvg.tsx';
import { OuvertureSvg } from './OuvertureSvg.tsx';
import { PiecesSvg } from './PiecesSvg.tsx';
import { SymbolePose } from './Plan.tsx';

interface Props {
  projet: Projet;
  etageId: Id;
  /** Pixels (ou unités de page) par mm : sert aux traits minimaux et aux textes */
  k: number;
  /** Mur surligné, avec la face regardée (flèche) */
  murSurligne?: { murId: Id; cote: 1 | -1 } | undefined;
  /** Rend les murs cliquables (point cliqué en mm) */
  surMur?: ((murId: Id, point: { x: number; y: number }) => void) | undefined;
  avecEtiquettes?: boolean;
  /** Ne dessine que les symboles pour lesquels la fonction répond vrai (schéma de terre) */
  filtreSymbole?: ((symboleId: string) => boolean) | undefined;
  /** Affiche le nom des pièces */
  avecPieces?: boolean;
  /** Anneaux de couleur des circuits autour des symboles (écran ; pas dans le dossier) */
  avecCouleursCircuits?: boolean;
}

/** Plan d'un étage, sans interaction : murs, portes et fenêtres, escaliers, symboles. Coordonnées en mm. */
export function PlanStatique({ projet, etageId, k, murSurligne, surMur, avecEtiquettes = true, filtreSymbole, avecPieces = false, avecCouleursCircuits = true }: Props) {
  const murs = Object.values(projet.murs).filter((m) => m.etageId === etageId);
  const elements = Object.values(projet.elements).filter((e) => e.etageId === etageId && (filtreSymbole === undefined || filtreSymbole(e.symboleId)));
  const ouvertures = Object.values(projet.ouvertures).filter((o) => o.etageId === etageId);
  const escaliers = Object.values(projet.escaliers).filter((e) => e.etageId === etageId);
  const etiquettes = etiquettesElements(projet);
  const mur = murSurligne !== undefined ? projet.murs[murSurligne.murId] : undefined;
  return (
    <g className="plan-statique">
      {avecPieces && <PiecesSvg projet={projet} etageId={etageId} k={k} />}
      {escaliers.map((e) => (
        <EscalierSvg key={e.id} escalier={e} />
      ))}
      {murs.map((m) => (
        <polygon key={m.id} points={contourMur(murs, m, (x) => Math.max(x.epaisseurMm, 1.2 / k)).map((q) => `${q.x},${q.y}`).join(' ')} className="mur-poly" />
      ))}
      {ouvertures.map((o) => {
        const m = projet.murs[o.murId];
        return m === undefined ? null : <OuvertureSvg key={o.id} mur={m} ouverture={o} k={k} />;
      })}
      {elements.map((el) => (
        <SymbolePose key={el.id} symboleId={el.symboleId} position={el.position} rotationDeg={el.rotationDeg} k={k} elementId={el.id} couleur={avecCouleursCircuits ? couleurCircuit(projet, el.circuitId) : null} />
      ))}
      {avecEtiquettes &&
        elements.map((el) => {
          const e = etiquettes.get(el.id);
          return e === undefined ? null : (
            <text key={el.id} x={el.position.x + 90} y={el.position.y + 190} fontSize={Math.max(110, 6 / k)} className="etiquette-element" pointerEvents="none">
              {e}
            </text>
          );
        })}
      {mur !== undefined && murSurligne !== undefined && <SurligneMur mur={mur} cote={murSurligne.cote} k={k} />}
      {surMur !== undefined &&
        murs.map((m) => (
          <line
            key={`c${m.id}`}
            data-mur-id={m.id}
            x1={m.a.x}
            y1={m.a.y}
            x2={m.b.x}
            y2={m.b.y}
            className="mur-cible"
            strokeWidth={Math.max(m.epaisseurMm, 14 / k)}
            onPointerDown={(e) => {
              const el = e.currentTarget;
              const ctm = el.getScreenCTM();
              const svg = el.ownerSVGElement;
              if (ctm === null || svg === null) return;
              const pt = svg.createSVGPoint();
              pt.x = e.clientX;
              pt.y = e.clientY;
              const q = pt.matrixTransform(ctm.inverse());
              surMur(m.id, { x: q.x, y: q.y });
            }}
          />
        ))}
    </g>
  );
}

function SurligneMur({ mur, cote, k }: { mur: Projet['murs'][string]; cote: 1 | -1; k: number }) {
  const dx = mur.b.x - mur.a.x;
  const dy = mur.b.y - mur.a.y;
  const l = Math.hypot(dx, dy) || 1;
  const n = { x: (-dy / l) * cote, y: (dx / l) * cote };
  const mx = (mur.a.x + mur.b.x) / 2;
  const my = (mur.a.y + mur.b.y) / 2;
  const d = Math.max(mur.epaisseurMm, 12 / k) / 2 + 250;
  const taille = 14 / k;
  // flèche : du côté du spectateur, dirigée vers le mur
  const p0 = { x: mx + n.x * (d + 5 * taille), y: my + n.y * (d + 5 * taille) };
  const p1 = { x: mx + n.x * d, y: my + n.y * d };
  const perp = { x: -n.y, y: n.x };
  return (
    <g className="mur-vise" pointerEvents="none">
      <line x1={mur.a.x} y1={mur.a.y} x2={mur.b.x} y2={mur.b.y} strokeWidth={Math.max(mur.epaisseurMm, 3 / k) * 1.3} className="mur-vise-trait" />
      <line x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} className="mur-vise-fleche" strokeWidth={2 / k} />
      <polygon points={`${p1.x},${p1.y} ${p1.x + (n.x * 0.9 + perp.x * 0.5) * taille * 2},${p1.y + (n.y * 0.9 + perp.y * 0.5) * taille * 2} ${p1.x + (n.x * 0.9 - perp.x * 0.5) * taille * 2},${p1.y + (n.y * 0.9 - perp.y * 0.5) * taille * 2}`} className="mur-vise-pointe" />
    </g>
  );
}
