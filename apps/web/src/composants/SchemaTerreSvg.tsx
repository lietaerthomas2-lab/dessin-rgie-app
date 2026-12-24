import { boiteTerre, elementsTerre, estSymboleTerre, liaisonsTerre, SYMBOLE_BARRETTE_TERRE, SYMBOLE_PRISE_TERRE } from '@dessin-rgie/core';
import type { Id, LiaisonTerre, Point, Projet, TypeLiaison } from '@dessin-rgie/core';
import { bibliotheque } from '../symboles.ts';
import { T } from '../textes.ts';
import { boiteDuContenu } from './Plan.tsx';
import { PlanStatique } from './PlanStatique.tsx';

export interface TraceEnCours {
  points: Point[];
  curseur: Point | null;
  type: TypeLiaison;
}

interface Props {
  projet: Projet;
  etageId: Id;
  /** Unités du dessin (px ou unités de page) par mm */
  k: number;
  liaisonSelectionnee?: Id | null | undefined;
  elementSelectionne?: Id | null | undefined;
  /** Sélection multiple (rectangle) */
  liaisonsMultiples?: readonly Id[] | undefined;
  elementsMultiples?: readonly Id[] | undefined;
  trace?: TraceEnCours | null | undefined;
  /** Rend les tracés cliquables */
  interactif?: boolean;
}

/** Boîte (mm) du schéma de terre d'un étage : le plan et tous les tracés. */
export function boiteSchemaTerre(projet: Projet, etageId: Id): { x0: number; y0: number; x1: number; y1: number } {
  const b = boiteDuContenu(projet, etageId);
  const t = boiteTerre(liaisonsTerre(projet, bibliotheque, etageId), elementsTerre(projet, bibliotheque, etageId));
  return t === null ? b : { x0: Math.min(b.x0, t.x0), y0: Math.min(b.y0, t.y0), x1: Math.max(b.x1, t.x1), y1: Math.max(b.y1, t.y1) };
}

/** Milieu du plus long segment d'un tracé, et l'angle de ce segment (pour poser le texte à côté). */
function placeEtiquette(chemin: Point[]): { x: number; y: number; angle: number } {
  let meilleur = { longueur: -1, a: chemin[0] as Point, b: chemin[1] as Point };
  for (let i = 1; i < chemin.length; i++) {
    const a = chemin[i - 1] as Point;
    const b = chemin[i] as Point;
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (l > meilleur.longueur) meilleur = { longueur: l, a, b };
  }
  const { a, b } = meilleur;
  let angle = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
  if (angle > 90) angle -= 180;
  if (angle < -90) angle += 180;
  return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, angle };
}

function Tracé({ l, k, selectionne, interactif }: { l: LiaisonTerre; k: number; selectionne: boolean; interactif: boolean }) {
  const type = l.liaison.type;
  const pts = l.chemin.map((q) => `${q.x},${q.y}`).join(' ');
  const epaisseur = (type === 'conducteur_principal' ? 2.6 : 1.7) / k;
  const e = l.etiquette !== '' && l.chemin.length >= 2 ? placeEtiquette(l.chemin) : null;
  return (
    <g data-liaison-id={l.liaison.id} data-liaison-type={type}>
      {selectionne && <polyline points={pts} className="terre-halo" strokeWidth={9 / k} fill="none" />}
      <polyline
        points={pts}
        className={`terre-trace terre-${type}`}
        fill="none"
        strokeWidth={epaisseur}
        strokeLinejoin="round"
        {...(type === 'equipotentielle' && { strokeDasharray: `${7 / k} ${4.5 / k}` })}
        {...(type === 'protection' && { strokeDasharray: `${1.5 / k} ${3 / k}` })}
      />
      {e !== null && (
        <text x={0} y={0} transform={`translate(${e.x} ${e.y}) rotate(${e.angle}) translate(0 ${-5 / k})`} fontSize={10 / k} textAnchor="middle" className="terre-etiquette">
          {l.etiquette}
        </text>
      )}
      {interactif && <polyline points={pts} className="terre-cible" fill="none" strokeWidth={16 / k} data-liaison-cible={l.liaison.id} />}
    </g>
  );
}

/** Schéma de terre : le plan allégé (murs, portes, fenêtres), les symboles de terre et les conducteurs. Coordonnées en mm. */
export function SchemaTerreSvg({ projet, etageId, k, liaisonSelectionnee, elementSelectionne, liaisonsMultiples = [], elementsMultiples = [], trace, interactif = false }: Props) {
  const liaisons = liaisonsTerre(projet, bibliotheque, etageId);
  const sel = liaisons.find((l) => l.liaison.id === liaisonSelectionnee);
  const el = elementSelectionne != null ? projet.elements[elementSelectionne] : undefined;
  return (
    <g className="schema-terre">
      <g className="terre-fond">
        <PlanStatique projet={projet} etageId={etageId} k={k} avecEtiquettes={false} filtreSymbole={(id) => estSymboleTerre(bibliotheque, id)} />
      </g>
      {elementsTerre(projet, bibliotheque, etageId).map((e) => (
        <g key={e.id} className="terre-repere" pointerEvents="none" data-terre-repere={e.symboleId}>
          <text
            x={e.symboleId === SYMBOLE_BARRETTE_TERRE ? e.position.x - 190 : e.position.x}
            y={e.symboleId === SYMBOLE_BARRETTE_TERRE ? e.position.y + 3 / k : e.position.y + 200 + 11 / k}
            fontSize={9 / k}
            textAnchor={e.symboleId === SYMBOLE_BARRETTE_TERRE ? 'end' : 'middle'}
            className="terre-etiquette"
          >
            {e.symboleId === SYMBOLE_PRISE_TERRE ? T.terreLegendePrise : e.symboleId === SYMBOLE_BARRETTE_TERRE ? T.terreLegendeBarrette : (bibliotheque.get(e.symboleId)?.nom ?? '')}
          </text>
        </g>
      ))}
      {liaisons.map((l) => (
        <Tracé key={l.liaison.id} l={l} k={k} selectionne={l.liaison.id === liaisonSelectionnee || liaisonsMultiples.includes(l.liaison.id)} interactif={interactif} />
      ))}
      {el !== undefined && <circle cx={el.position.x} cy={el.position.y} r={170} className="terre-selection-element" fill="none" strokeWidth={2 / k} data-selection-element={el.id} />}
      {elementsMultiples.map((id) => {
        const m = projet.elements[id];
        return m === undefined ? null : <circle key={id} cx={m.position.x} cy={m.position.y} r={170} className="terre-selection-element" fill="none" strokeWidth={2 / k} data-selection-multiple={id} />;
      })}
      {interactif &&
        sel?.liaison.via.map((q, i) => (
          <circle key={i} cx={q.x} cy={q.y} r={7 / k} className="terre-poignee" data-via-index={i} data-liaison-id={sel.liaison.id} />
        ))}
      {trace != null && trace.points.length > 0 && (
        <g className="terre-en-cours" pointerEvents="none">
          <polyline
            points={[...trace.points, ...(trace.curseur !== null ? [trace.curseur] : [])].map((q) => `${q.x},${q.y}`).join(' ')}
            fill="none"
            strokeWidth={2 / k}
            strokeDasharray={`${6 / k} ${4 / k}`}
          />
          {trace.points.map((q, i) => (
            <circle key={i} cx={q.x} cy={q.y} r={4 / k} />
          ))}
        </g>
      )}
    </g>
  );
}
