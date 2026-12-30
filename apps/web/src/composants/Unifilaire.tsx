import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as PointerReact } from 'react';
import {
  cibleUnifilaire,
  construireCartouche,
  disposerUnifilaire,
  genererId,
  genererUnifilaire,
  listeTableaux,
  LARGEUR_FOURCHE,
  LARGEUR_SANS_DESSIN,
  ecartFourche,
  indexFourche,
  lettresCircuits,
  numerosPoints,
  PAGE_A4,
  TABLEAU_PAR_DEFAUT,
  CABLE_PAR_DEFAUT,
  POSE_PAR_DEFAUT,
  prochaineLettreCircuit,
  BARRE_PRINCIPALE,
  differentielsAvecGeneral,
  texteDifferentiel,
  nomsDifferentiels,
  prochainPoint,
} from '@dessin-rgie/core';
import type { PoseCable as PoseCableType, BrancheDisposee, Commande, ElementArrivee, GroupeDispose, Id, PageUnifilaire, Projet } from '@dessin-rgie/core';
import { positionParDefaut } from '../lib/aplacer.ts';
import { bibliotheque } from '../symboles.ts';
import { T } from '../textes.ts';
import { AjoutSymbole } from './AjoutSymbole.tsx';
import { BoutonOutil, ColonneOutils, SeparateurOutils, TitreOutils } from './ColonneOutils.tsx';
import { ChampsDisjoncteur, ChampTexte, DISJONCTEUR_PAR_DEFAUT } from './Champs.tsx';
import { EditeurCircuit } from './EditeurCircuit.tsx';
import { DIFFERENTIEL_PAR_DEFAUT, EditeurDifferentiel } from './EditeurDifferentiel.tsx';
import { EditeurSymbole } from './EditeurSymbole.tsx';
import { Icone } from './Icones.tsx';
import { GlypheUnifilaireG, GlypheUnifilaireVignette, largeurGlyphe } from './GlypheUnifilaire.tsx';
import { MenuContextuel } from './MenuContextuel.tsx';
import { PageA4 } from './PageA4.tsx';
import { PanneauTableau } from './PanneauTableau.tsx';

const B = PAGE_A4.yBarre;

/** Sélection multiple de la page A4 : symboles (éléments) et circuits */
export interface Selection {
  elements: Id[];
  circuits: Id[];
}
const SELECTION_VIDE: Selection = { elements: [], circuits: [] };

/** Interrupteur ouvert : un point, une barre oblique. L'axe de la ligne passe par (x, y). */
function Coupure({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <line x1={x} y1={y} x2={x + 10} y2={y - 20} className="uni-trait uni-fort" />
      <circle cx={x} cy={y} r={2} className="uni-point" />
    </g>
  );
}

/** Prise de terre et sectionneur de terre ; le conducteur monte jusqu'au jeu de barres, prolongé vers la gauche pour le rejoindre. */
/** La terre (et sa barrette) se raccorde à la barre d'alimentation, entre le différentiel général (300 mA) et les différentiels 30 mA. */
function Terre({ x, y, yBarre, xBarre }: { x: number; y: number; yBarre: number; xBarre: number }) {
  return (
    <g className="uni-terre" data-arrivee="terre">
      <line x1={x} y1={yBarre} x2={x} y2={y} className="uni-trait" />
      <line x1={x} y1={yBarre} x2={xBarre} y2={yBarre} className="uni-trait" data-liaison="terre-barre" />
      <circle cx={x} cy={yBarre} r={2} className="uni-point" />
      <line x1={x} y1={y} x2={x} y2={y + 62} className="uni-trait" />
      <line x1={x - 10} y1={y + 12} x2={x + 10} y2={y + 12} className="uni-trait" />
      <line x1={x - 10} y1={y + 18} x2={x + 10} y2={y + 18} className="uni-trait" />
      <line x1={x - 10} y1={y + 42} x2={x + 10} y2={y + 42} className="uni-trait" />
      <line x1={x - 10} y1={y + 48} x2={x + 10} y2={y + 48} className="uni-trait" />
      <line x1={x - 12} y1={y + 62} x2={x + 12} y2={y + 62} className="uni-trait uni-fort" />
      <line x1={x - 8} y1={y + 67} x2={x + 8} y2={y + 67} className="uni-trait uni-fort" />
      <line x1={x - 4} y1={y + 72} x2={x + 4} y2={y + 72} className="uni-trait uni-fort" />
    </g>
  );
}

function Arrivee({ elements, yA, xJonction, xDebut }: { elements: ElementArrivee[]; yA: number; xJonction: number; xDebut: number }) {
  const yAlim = PAGE_A4.yAlim;
  return (
    <g className="uni-arrivee uni-cible" data-cible="arrivee">
      <rect x={xDebut - 6} y={yA - 26} width={xJonction - xDebut + 12} height={80} fill="transparent" />
      <line x1={xDebut} y1={yA} x2={xJonction} y2={yA} className="uni-trait" />
      <line x1={xJonction} y1={yA} x2={xJonction} y2={yAlim} className="uni-trait" />
      {elements.map((e, i) => {
        const cx = e.x + e.largeur / 2;
        if (e.kind === 'compteur') {
          return (
            <g key={i} data-arrivee="compteur">
              <rect x={cx - 26} y={yA - 17} width={52} height={34} className="uni-boite uni-fort-boite" />
              <line x1={cx - 26} y1={yA - 7} x2={cx + 26} y2={yA - 7} className="uni-trait" />
              <text x={cx} y={yA + 11} className="uni-texte" textAnchor="middle">
                kWh
              </text>
            </g>
          );
        }
        if (e.kind === 'cable') {
          const demi = e.largeur / 2 - 14;
          return (
            <g key={i} data-arrivee="cable">
              {e.pose !== undefined && (
                // le câble est horizontal : on tourne le symbole de pose (dessiné pour un câble vertical) d'un quart de tour
                <g transform={`translate(${cx} ${yA}) rotate(90)`}>
                  <PoseCable x={0} bas={demi} haut={-demi} pose={e.pose} />
                </g>
              )}
              <text x={cx} y={yA + 14} className="uni-texte" textAnchor="middle">
                {e.textes[0]}
              </text>
            </g>
          );
        }
        return (
          <g key={i} data-arrivee={e.kind}>
            <rect x={cx - 22} y={yA - 4} width={44} height={8} fill="#fff" stroke="none" />
            <path d={`M${cx - 24} ${yA} H${cx - 12}`} className="uni-trait" />
            <line x1={cx - 12} y1={yA} x2={cx + 10} y2={yA - 10} className="uni-trait uni-fort" />
            <circle cx={cx - 12} cy={yA} r={2} className="uni-point" />
            <rect x={cx - 17} y={yA + 7} width={34} height={11} className="uni-boite-mince" />
            <text x={cx} y={yA + 16} className="uni-texte" textAnchor="middle">
              {e.coupure}
            </text>
            <text x={cx} y={yA + 29} className="uni-texte" textAnchor="middle">
              {e.textes[0]}
            </text>
            {e.textes[1] !== undefined && (
              <text x={cx} y={yA + 40} className="uni-texte" textAnchor="middle">
                {e.textes[1]}
              </text>
            )}
          </g>
        );
      })}
    </g>
  );
}

/** Bouton rond « + » : dessiné à l'écran seulement (masqué à l'impression). */
function Plus({ x, y, cible, differentielId, circuitId, titre }: { x: number; y: number; cible: 'ajout-circuit' | 'ajout-differentiel' | 'ajout-symbole'; differentielId?: Id; circuitId?: Id; titre: string }) {
  return (
    <g className="uni-outil" data-cible={cible} data-differentiel-id={differentielId ?? ''} data-circuit-id={circuitId ?? ''} role="button" aria-label={titre}>
      <title>{titre}</title>
      <circle cx={x} cy={y} r={9} />
      <line x1={x - 4} y1={y} x2={x + 4} y2={y} />
      <line x1={x} y1={y - 4} x2={x} y2={y + 4} />
    </g>
  );
}

/** Un différentiel et la barre qu'il alimente. */
function Groupe({ g }: { g: GroupeDispose }) {
  const yB = g.y;
  const x = g.xDiff;
  const d = g.differentiel;
  const plus = <Plus x={g.xPlus} y={yB} cible="ajout-circuit" {...(g.differentielId !== undefined && { differentielId: g.differentielId })} titre={T.plusDisjoncteur} />;
  const barre = (
    <>
      <line x1={g.xBarre0} y1={yB} x2={g.xBarre1} y2={yB} className="uni-barre" />
    </>
  );
  if (g.enfant && d !== undefined && g.textes !== undefined) {
    // différentiel posé sur la barre du dessous, comme un disjoncteur : tige vers le haut, puis sa propre barre
    const yS = g.ySource;
    const y1 = yS - 30;
    return (
      <g className="uni-groupe uni-groupe-enfant" data-differentiel-id={g.differentielId ?? ''}>
        {barre}
        <g className="uni-cible" data-cible="differentiel" data-differentiel-id={d.id}>
          <rect x={x - 16} y={yB} width={Math.max(60, g.xMax - x + 10)} height={yS - yB} fill="transparent" />
          <line x1={x} y1={yS} x2={x} y2={y1} className="uni-trait" />
          <circle cx={x} cy={y1} r={2} className="uni-point" />
          <line x1={x} y1={y1} x2={x + 10} y2={y1 - 20} className="uni-trait uni-fort" />
          <rect x={x + 2} y={y1 - 13} width={6} height={6} className="uni-boite-mince" />
          <line x1={x} y1={y1 - 24} x2={x} y2={yB} className="uni-trait" />
          <text x={x + 16} y={yS - 54} className="uni-texte-petit">
            {g.textes.type}
          </text>
          <text x={x + 16} y={yS - 44} className="uni-texte-petit">
            {g.textes.calibre}
          </text>
          <rect x={x + 16} y={yS - 40} width={34} height={11} className="uni-boite-mince" />
          <text x={x + 33} y={yS - 31.5} className="uni-texte-petit" textAnchor="middle">
            {g.textes.coupure}
          </text>
        </g>
        {plus}
      </g>
    );
  }
  const yA = g.ySource;
  const y1 = yA - 12;
  return (
    <g className="uni-groupe" data-differentiel-id={g.differentielId ?? ''}>
      {barre}
      {d === undefined || g.textes === undefined ? (
        <line x1={x} y1={yA} x2={x} y2={yB} className="uni-trait" />
      ) : (
        <g className="uni-cible" data-cible="differentiel" data-differentiel-id={d.id}>
          <rect x={g.xMin} y={yB + 2} width={Math.max(20, g.xMax - g.xMin - 4)} height={yA - yB - 2} fill="transparent" />
          <line x1={x} y1={yA} x2={x} y2={y1} className="uni-trait" />
          <circle cx={x} cy={y1} r={2} className="uni-point" />
          <line x1={x} y1={y1} x2={x + 10} y2={y1 - 20} className="uni-trait uni-fort" />
          <rect x={x + 2} y={y1 - 13} width={6} height={6} className="uni-boite-mince" />
          <line x1={x} y1={y1 - 24} x2={x} y2={yB} className="uni-trait" />
          <text x={x + 16} y={yB + 14} className="uni-texte">
            {g.textes.type}
          </text>
          <text x={x + 16} y={yB + 25} className="uni-texte">
            {g.textes.calibre}
          </text>
          <rect x={x + 16} y={yB + 29} width={34} height={11} className="uni-boite-mince" />
          <text x={x + 33} y={yB + 38} className="uni-texte" textAnchor="middle">
            {g.textes.coupure}
          </text>
          {g.suite && (
            <text x={x + 54} y={yB + 38} className="uni-texte-petit">
              ({T.suite})
            </text>
          )}
        </g>
      )}
      {plus}
    </g>
  );
}

/** Où tomberait le symbole glissé : la ligne visée, ou l'emplacement d'une nouvelle ligne. */
function Surbrillance({ b, numero, pas }: { b: BrancheDisposee; numero: number | null; pas: number }) {
  const B = b.base;
  const i = numero === null ? -1 : b.lignes.findIndex((l) => l.numero === numero);
  const haut = b.yLignes.length > 0 ? (b.yLignes[b.yLignes.length - 1] ?? B - 100) : B - PAGE_A4.hautSocle;
  const y = i >= 0 ? (b.yLignes[i] ?? 0) : b.yLignes.length > 0 ? haut - Math.max(pas, 20) : haut;
  const h = Math.max(pas, 20) - 2;
  return (
    <g className="uni-depot" pointerEvents="none">
      <rect x={b.xMin + 6} y={y - h / 2} width={b.xMax - b.xMin - 12} height={h} rx={4} />
      {i < 0 && (
        <text x={b.xMin + 10} y={y + 3.5} className="uni-texte-petit">
          + {T.nouvelleLigne}
        </text>
      )}
    </g>
  );
}

/** Symboles de pose du câble, à gauche du câble : dans une paroi, sur une paroi, souterrain, aérien ; un petit cercle si le câble est dans un conduit. */
function PoseCable({ x, bas, haut, pose }: { x: number; bas: number; haut: number; pose: PoseCableType }) {
  const conduit = pose.conduit === true;
  const glyphe = (y: number, cle: string) => {
    switch (pose.mode) {
      case 'paroi':
        // un « E » : dos à gauche, les trois dents vers le câble
        return <path key={cle} d={`M${x - 15} ${y - 7} V${y + 7} M${x - 15} ${y - 7} H${x - 5} M${x - 15} ${y} H${x - 5} M${x - 15} ${y + 7} H${x - 5}`} className="uni-pose" />;
      case 'sur-paroi':
        // un « E » retourné : dos contre le câble, les dents vers l'extérieur
        return <path key={cle} d={`M${x - 5} ${y - 7} V${y + 7} M${x - 5} ${y - 7} H${x - 15} M${x - 5} ${y} H${x - 15} M${x - 5} ${y + 7} H${x - 15}`} className="uni-pose" />;
      case 'souterrain':
        return (
          <g key={cle} className="uni-pose">
            <path d={`M${x - 16} ${y - 8} V${y + 8}`} />
            <path d={`M${x - 11} ${y - 6} V${y + 6}`} />
            <path d={`M${x - 6} ${y - 3.5} V${y + 3.5}`} />
          </g>
        );
      case 'aerien':
        return null;
    }
  };
  return (
    <g className="uni-pose-groupe" data-pose={pose.mode} data-conduit={conduit ? '1' : '0'}>
      {pose.mode === 'aerien' ? <circle cx={x} cy={haut} r={4} className="uni-pose uni-pose-plein" /> : conduit && pose.mode === 'souterrain' ? null : glyphe(haut, 'h')}
      {conduit && (
        <circle
          cx={pose.mode === 'aerien' ? x - 12 : pose.mode === 'souterrain' ? x - 11 : x - 10}
          cy={pose.mode === 'paroi' || pose.mode === 'sur-paroi' ? (haut + bas) / 2 : haut}
          r={4}
          className="uni-pose"
        />
      )}
      {pose.mode !== 'aerien' && glyphe(bas, 'b')}
    </g>
  );
}

/** Nom du circuit, en haut de la branche, à la verticale (raccourci si la place manque jusqu'au cadre). */
function NomCircuit({ b, yDebut }: { b: BrancheDisposee; yDebut: number }) {
  const place = yDebut - (PAGE_A4.cadre + 6);
  const max = Math.max(3, Math.floor(place / 5.2));
  const nom = b.nom.length > max ? `${b.nom.slice(0, Math.max(1, max - 1))}…` : b.nom;
  return (
    <g className="uni-cible" data-cible="circuit" data-circuit-id={b.circuitId}>
      <rect transform={`translate(${b.x + 3} ${yDebut}) rotate(-90)`} x={-2} y={-11} width={nom.length * 5.4 + 6} height={14} fill="transparent" />
      <text transform={`translate(${b.x + 3} ${yDebut}) rotate(-90)`} className="uni-nom-circuit">
        {nom}
      </text>
    </g>
  );
}

function Branche({ b, pas, cible, onCoffret, selection }: { b: BrancheDisposee; pas: number; cible: { circuitId: Id; numero: number | null } | null; onCoffret?: ((id: Id) => void) | undefined; selection?: Selection | undefined }) {
  const B = b.base; // barre sur laquelle part la branche (plus haut si elle est derrière un différentiel posé sur une barre)
  const yHaut = b.yLignes.length > 0 ? (b.yLignes[b.yLignes.length - 1] ?? B - 100) : B - 100;
  const yDisj = B - 14;
  const yPlus = Math.min(yHaut - 16, B - 128); // au-dessus du câble, de son texte et des symboles de pose
  return (
    <g className="uni-branche" data-circuit-id={b.circuitId} data-lettre={b.lettre}>
      {selection?.circuits.includes(b.circuitId) === true && <rect x={b.xMin + 3} y={yPlus - 22 - 70} width={b.xMax - b.xMin - 6} height={B - yPlus + 22 + 70 + 8} rx={4} className="uni-sel" data-selection="circuit" />}
      {cible !== null && cible.circuitId === b.circuitId && <Surbrillance b={b} numero={cible.numero} pas={pas} />}
      {/* zone de la protection : disjoncteur, lettre, pouvoir de coupure, texte */}
      <g className="uni-cible" data-cible="protection" data-circuit-id={b.circuitId}>
        <rect x={b.x - 16} y={B - 44} width={58} height={48} fill="transparent" />
      </g>
      {/* tige : jeu de barres → disjoncteur (ouvert) → câble → lignes */}
      <line x1={b.x} y1={B} x2={b.x} y2={yDisj} className="uni-trait" />
      <Coupure x={b.x} y={yDisj} />
      <line x1={b.x} y1={yDisj - 24} x2={b.x} y2={b.coffret !== undefined ? yHaut - 22 : yHaut} className="uni-trait" />
      <NomCircuit b={b} yDebut={b.coffret !== undefined ? yHaut - 54 : yPlus - 14} />
      {b.coffret === undefined && <Plus x={b.x} y={yPlus} cible="ajout-symbole" circuitId={b.circuitId} titre={T.plusSymbole} />}
      {b.coffret !== undefined && (
        <g className="uni-coffret" data-cible="coffret" data-coffret-id={b.coffret.id} onClick={onCoffret !== undefined ? () => onCoffret(b.coffret?.id ?? '') : undefined}>
          <rect x={b.x - 50} y={yHaut - 50} width={100} height={32} fill="transparent" />
          <polygon points={`${b.x - 5},${yHaut - 20} ${b.x + 5},${yHaut - 20} ${b.x},${yHaut - 30}`} className="uni-coffret-pointe" />
          <text x={b.x} y={yHaut - 36} textAnchor="middle" className="uni-coffret-texte">
            {b.coffret.nom}
          </text>
        </g>
      )}
      <text x={b.x - 5} y={B - 11} className="uni-lettre" textAnchor="end">
        {b.lettre}
      </text>
      {/* calibre, pôles, courbe, pouvoir de coupure : à l'horizontale, à droite du disjoncteur */}
      <text x={b.x + 14} y={B - 26} className={b.protection === undefined ? 'uni-texte-petit uni-doute' : 'uni-texte-petit'}>
        {b.protection ?? T.protectionAConfirmer}
      </text>
      {b.pouvoirCoupureA !== undefined && (
        <g>
          <rect x={b.x + 14} y={B - 21} width={34} height={11} className="uni-boite-mince" />
          <text x={b.x + 31} y={B - 12.5} className="uni-texte-petit" textAnchor="middle">
            {b.pouvoirCoupureA}
          </text>
        </g>
      )}
      {b.cable !== undefined && (
        <g className="uni-cible" data-cible="cable" data-circuit-id={b.circuitId}>
          <rect transform={`translate(${b.x + 12} ${B - 66}) rotate(-90)`} x={-2} y={-11} width={b.cable.length * 5.4 + 6} height={13} fill="transparent" />
          <PoseCable x={b.x} bas={B - 56} haut={B - 106} pose={b.pose} />
          <text transform={`translate(${b.x + 12} ${B - 66}) rotate(-90)`} className="uni-texte">
            {b.cable}
          </text>
        </g>
      )}
      {b.lignes.map((l, i) => {
        const y = b.yLignes[i] ?? 0;
        return (
          <g key={l.numero} className="uni-ligne" data-numero={l.numero} data-cible="ligne" data-circuit-id={b.circuitId}>
            <text x={b.x - 6} y={y + 3.5} className="uni-numero" textAnchor="end">
              {l.numero}
            </text>
            <line x1={b.x} y1={y} x2={b.x + 8} y2={y} className="uni-trait" />
            {(() => {
              const fourche = indexFourche(l) >= 0;
              const nbBranches = fourche ? l.symboles.filter((s) => s.role === 'charge' && !s.sansDessin).reduce((n, s) => n + s.quantite, 0) : 0;
              const ecart = ecartFourche(pas);
              const yBranche = (k: number) => y + (k - (nbBranches - 1) / 2) * 2 * ecart;
              let deja = 0; // charges déjà posées dans la fourche
              const premier = l.symboles.findIndex((s) => s.role === 'charge' && !s.sansDessin);
              const xCol = fourche ? (b.xSymboles[i]?.[premier] ?? b.x) : 0;
              return (
                <>
                  {fourche && (
                    <g className="uni-fourche" data-zone="fourche">
                      <line x1={xCol - LARGEUR_FOURCHE} y1={y} x2={xCol - LARGEUR_FOURCHE + 6} y2={y} className="uni-trait" />
                      <line x1={xCol - LARGEUR_FOURCHE + 6} y1={yBranche(0)} x2={xCol - LARGEUR_FOURCHE + 6} y2={yBranche(nbBranches - 1)} className="uni-trait" />
                      {Array.from({ length: nbBranches }, (_, k) => (
                        <line key={k} x1={xCol - LARGEUR_FOURCHE + 6} y1={yBranche(k)} x2={xCol} y2={yBranche(k)} className="uni-trait" />
                      ))}
                    </g>
                  )}
                  {l.symboles.map((s, j) => {
                    const xs = b.xSymboles[i]?.[j] ?? b.x;
                    const w = s.sansDessin ? LARGEUR_SANS_DESSIN : largeurGlyphe(s.symboleId);
                    const enFourche = fourche && s.role === 'charge' && !s.sansDessin;
                    const ys = enFourche ? Array.from({ length: s.quantite }, (_, k) => yBranche(deja + k)) : [y];
                    if (enFourche) deja += s.quantite;
                    const choisi = s.elementIds.some((id) => selection?.elements.includes(id) === true);
                    return (
                      <g
                        key={s.symboleId}
                        data-symbole-id={s.symboleId}
                        className="uni-symbole"
                        data-cible="symbole"
                        data-circuit-id={b.circuitId}
                        data-numero={l.numero}
                        data-element-ids={s.elementIds.join(',')}
                      >
                        {ys.map((yy, k) => (
                          <g key={k}>
                            <rect x={xs} y={yy - (enFourche ? ecart : 18)} width={w} height={enFourche ? 2 * ecart : 36} fill="transparent" />
                            {choisi && <rect x={xs - 2} y={yy - (enFourche ? ecart : 18) - 1} width={w + 4} height={(enFourche ? 2 * ecart : 36) + 2} rx={3} className="uni-sel" data-selection="symbole" />}
                            {s.sansDessin ? (
                              <>
                                <line x1={xs} y1={yy} x2={xs + 6} y2={yy} className="uni-trait" />
                                <rect x={xs + 6} y={yy - 8} width={14} height={16} className="uni-boite-mince" />
                                <text x={xs + 13} y={yy + 4} className="uni-texte-petit" textAnchor="middle">
                                  ?
                                </text>
                              </>
                            ) : (
                              <GlypheUnifilaireG id={s.symboleId} x={xs} y={yy} />
                            )}
                          </g>
                        ))}
                        {s.quantite > 1 && !enFourche && (
                          <text x={xs + w / 2} y={y - 19} className="uni-texte-petit" textAnchor="middle">
                            x{s.quantite}
                          </text>
                        )}
                      </g>
                    );
                  })}
                </>
              );
            })()}
          </g>
        );
      })}
    </g>
  );
}

export function PageDessin({
  page,
  avecSansCircuit,
  sansCircuit,
  pas,
  cible,
  onCoffret,
  selection,
}: {
  page: PageUnifilaire;
  avecSansCircuit: boolean;
  sansCircuit: { symboleId: string; nom: string; quantite: number; elementIds: Id[] }[];
  pas: number;
  cible: { circuitId: Id; numero: number | null } | null;
  onCoffret?: ((id: Id) => void) | undefined;
  /** Éléments et circuits choisis (sélection multiple) */
  selection?: Selection | undefined;
}) {
  const yA = PAGE_A4.yAlim;
  return (
    <>
      <line x1={page.alim.x0} y1={yA} x2={page.alim.x1} y2={yA} className="uni-trait" />
      {!page.avecArrivee && (
        <text x={page.alim.x0 + 4} y={yA + 11} className="uni-texte-petit">
          {T.alimentationPage1}
        </text>
      )}
      {page.avecArrivee && (
        <>
          <Terre x={42} y={page.yArrivee - 28} yBarre={PAGE_A4.yAlim} xBarre={page.alim.x0} />
          <Arrivee elements={page.arrivee} yA={page.yArrivee} xJonction={page.xJonction} xDebut={58} />
          <text x={page.xJonction + 8} y={page.yArrivee + 4} className="uni-nom-tableau">
            {page.nomTableau}
          </text>
        </>
      )}
      {page.groupes.map((g, i) => (
        <Groupe key={`${g.differentielId ?? 'sans'}-${i}`} g={g} />
      ))}
      {page.xPlusDifferentiel !== undefined && <Plus x={page.xPlusDifferentiel} y={yA} cible="ajout-differentiel" titre={T.plusDifferentiel} />}
      {page.branches.map((b) => (
        <Branche key={b.circuitId} b={b} pas={pas} cible={cible} onCoffret={onCoffret} selection={selection} />
      ))}
      {avecSansCircuit && (
        <g className="uni-sans-circuit">
          <rect x={30} y={28} width={230} height={26 + sansCircuit.length * 16} rx={4} className="uni-boite uni-alerte" />
          <text x={42} y={46} className="uni-nom">
            {T.sansCircuitTitre}
          </text>
          {sansCircuit.map((c, i) => (
            <text
              key={c.symboleId}
              x={42}
              y={64 + i * 16}
              className="uni-texte uni-symbole"
              data-cible="symbole"
              data-circuit-id=""
              data-symbole-id={c.symboleId}
              data-element-ids={c.elementIds.join(',')}
            >
              {c.quantite} × {c.nom}
            </text>
          ))}
        </g>
      )}
    </>
  );
}

type CibleMenu =
  | { type: 'symbole'; elementIds: Id[] }
  | { type: 'cable' | 'protection' | 'circuit'; circuitId: Id }
  | { type: 'ligne'; circuitId: Id; numero: number }
  | { type: 'differentiel'; id: Id }
  | { type: 'arrivee' };

interface MenuOuvert {
  x: number;
  y: number;
  cible: CibleMenu;
}

interface Presse {
  pointerId: number;
  x: number;
  y: number;
  elementIds: Id[];
  /** Circuits sélectionnés qui suivent le glissement */
  circuitIds: Id[];
  /** Mode sélection multiple : un simple clic (sans glisser) sur un élément déjà sélectionné le désélectionne */
  bascule: { elements: Id[]; circuit: Id | null } | null;
  symboleId: string;
  deplace: boolean;
  /** Doigt / stylet : maintenu assez longtemps, le symbole est « saisi » et le défilement est bloqué */
  saisi: boolean;
  tactile: boolean;
  minuterie: number | undefined;
  minuterieSaisie: number | undefined;
}

interface Glisse {
  x: number;
  y: number;
  symboleId: string;
  /** Nombre d'éléments déplacés (symboles + circuits) */
  nombre: number;
  cible: Depot | null;
}

/** Ce qui se trouve sous le pointeur : une ligne ou une colonne d'une page, ou la boîte « sans circuit ». */
type Depot = { type: 'circuit'; circuitId: Id; numero: number | null; page: number } | { type: 'sans' };

const SEUIL_GLISSEMENT_PX = 8;
const DUREE_APPUI_LONG_MS = 550;
const DUREE_SAISIE_MS = 250;

interface Props {
  projet: Projet;
  etageId: Id;
  onCommande: (c: Commande) => void;
  /** Sélectionne l'élément sur le plan et affiche le plan */
  onAllerAuPlan: (elementId: Id) => void;
  onMessage: (texte: string) => void;
}

/** Disposition de l'unifilaire automatique, pour le dossier PDF. */
export function disposerPourDossier(projet: Projet, tableauId?: Id) {
  const u = genererUnifilaire(projet, bibliotheque, tableauId);
  const d = disposerUnifilaire(u, { largeurSymbole: (id) => largeurGlyphe(id) || LARGEUR_SANS_DESSIN });
  return { u, d };
}

export function Unifilaire({ projet, etageId, onCommande, onAllerAuPlan, onMessage }: Props) {
  const [tableauVu, setTableauVu] = useState<Id | undefined>(undefined);
  const tableauAffiche = tableauVu !== undefined && projet.sousTableaux?.[tableauVu] !== undefined ? tableauVu : undefined;
  const coffretAffiche = tableauAffiche !== undefined ? projet.sousTableaux?.[tableauAffiche] : undefined;
  const teteDiff = coffretAffiche !== undefined ? (projet.infos.tableau ?? TABLEAU_PAR_DEFAUT).differentiels.find((d) => d.coffretId === coffretAffiche.id) : undefined;
  const tableaux = listeTableaux(projet, (projet.infos.tableau ?? TABLEAU_PAR_DEFAUT).nom);
  const u = genererUnifilaire(projet, bibliotheque, tableauAffiche);
  const d = disposerUnifilaire(u, { largeurSymbole: (id) => largeurGlyphe(id) || LARGEUR_SANS_DESSIN });
  const total = d.pages.length;
  const vide = u.branches.length === 0;
  const lettres = lettresCircuits(projet);

  const [menu, setMenu] = useState<MenuOuvert | null>(null);
  const [ajout, setAjout] = useState<string | null>(null);
  const [glisse, setGlisse] = useState<Glisse | null>(null);
  const [survol, setSurvol] = useState<Depot | null>(null);
  const presse = useRef<Presse | null>(null);
  const zone = useRef<HTMLDivElement>(null);
  const [panneauSymboles, setPanneauSymboles] = useState(false);
  const [multi, setMulti] = useState(false);
  const [selection, setSelection] = useState<Selection>(SELECTION_VIDE);
  const [lasso, setLasso] = useState<{ x0: number; y0: number; x1: number; y1: number; ajoute: boolean } | null>(null);
  const lassoId = useRef<number | null>(null);
  const [presse_papiers, setPressePapiers] = useState<Selection>(SELECTION_VIDE);
  const [choixBarre, setChoixBarre] = useState<{ x: number; y: number; differentielId: Id | undefined } | null>(null);
  const [choixSymbole, setChoixSymbole] = useState<{ x: number; y: number; circuitId: Id } | null>(null);
  const [zoom, setZoom] = useState(1);
  const zoomer = useCallback((f: number) => setZoom((z) => Math.min(4, Math.max(0.4, Math.round(z * f * 100) / 100))), []);
  const fermerMenu = useCallback(() => setMenu(null), []);

  // Au doigt, le navigateur prend le geste pour un défilement dès qu'on bouge : une fois le symbole « saisi »
  // (appui de 250 ms sans bouger), on annule les mouvements pour que le doigt le déplace au lieu de faire défiler.
  useEffect(() => {
    const el = zone.current;
    if (el === null) return;
    const bloquer = (ev: TouchEvent) => {
      if ((presse.current?.saisi ?? false) && ev.cancelable) ev.preventDefault();
    };
    el.addEventListener('touchmove', bloquer, { passive: false });
    // zoom : Ctrl (ou ⌘) + molette, ou pincement à deux doigts
    const molette = (ev: WheelEvent) => {
      if (!ev.ctrlKey && !ev.metaKey) return;
      ev.preventDefault();
      zoomer(ev.deltaY > 0 ? 0.9 : 1.1);
    };
    let ecart = 0;
    const distance = (ev: TouchEvent) => Math.hypot((ev.touches[0]?.clientX ?? 0) - (ev.touches[1]?.clientX ?? 0), (ev.touches[0]?.clientY ?? 0) - (ev.touches[1]?.clientY ?? 0));
    const pincerDebut = (ev: TouchEvent) => {
      ecart = ev.touches.length === 2 ? distance(ev) : 0;
    };
    const pincer = (ev: TouchEvent) => {
      if (ev.touches.length !== 2 || ecart === 0) return;
      ev.preventDefault();
      const d = distance(ev);
      zoomer(d / ecart);
      ecart = d;
    };
    el.addEventListener('wheel', molette, { passive: false });
    el.addEventListener('touchstart', pincerDebut, { passive: true });
    el.addEventListener('touchmove', pincer, { passive: false });
    return () => {
      el.removeEventListener('touchmove', bloquer);
      el.removeEventListener('wheel', molette);
      el.removeEventListener('touchstart', pincerDebut);
      el.removeEventListener('touchmove', pincer);
    };
  }, [zoomer]);

  // ---- qu'y a-t-il sous le pointeur ? ----
  const depotSous = (clientX: number, clientY: number): Depot | null => {
    const els = document.elementsFromPoint(clientX, clientY);
    if (els.some((el) => el.closest('.uni-sans-circuit') !== null)) return { type: 'sans' };
    const svg = els.find((el): el is SVGSVGElement => el instanceof SVGSVGElement && el.classList.contains('page-a4'));
    const m = svg?.getScreenCTM();
    if (svg === undefined || m === null || m === undefined) return null;
    const pt = svg.createSVGPoint();
    pt.x = clientX;
    pt.y = clientY;
    const q = pt.matrixTransform(m.inverse());
    const numeroPage = Number.parseInt(svg.dataset.page ?? '1', 10);
    const page = d.pages.find((pg) => pg.numero === numeroPage);
    if (page === undefined) return null;
    const c = cibleUnifilaire(page, q.x, q.y, d.pasLigne);
    return c === null ? null : { type: 'circuit', circuitId: c.circuitId, numero: c.numero, page: numeroPage };
  };

  const cibleDuMenu = (cible: EventTarget | null, clientX: number, clientY: number): CibleMenu | null => {
    const noeud = cible instanceof Element ? cible.closest('[data-cible]') : null;
    const genre = noeud?.getAttribute('data-cible');
    const circuitId = noeud?.getAttribute('data-circuit-id') ?? '';
    if (genre === 'arrivee') return { type: 'arrivee' };
    if (genre === 'differentiel' && noeud !== null) return { type: 'differentiel', id: noeud.getAttribute('data-differentiel-id') ?? '' };
    if (genre === 'symbole' && noeud !== null) {
      const elementIds = (noeud.getAttribute('data-element-ids') ?? '').split(',').filter((x) => x !== '');
      return elementIds.length > 0 ? { type: 'symbole', elementIds } : null;
    }
    if ((genre === 'cable' || genre === 'protection') && circuitId !== '') return { type: genre, circuitId };
    // Zone vide : la ligne ou la colonne sous le pointeur
    const dep = depotSous(clientX, clientY);
    if (dep?.type === 'circuit') {
      return dep.numero === null ? { type: 'circuit', circuitId: dep.circuitId } : { type: 'ligne', circuitId: dep.circuitId, numero: dep.numero };
    }
    return null;
  };

  const ouvrirMenu = (cible: EventTarget | null, x: number, y: number): boolean => {
    const c = cibleDuMenu(cible, x, y);
    if (c === null) return false;
    setMenu({ x, y, cible: c });
    return true;
  };

  // ---- dessiner le tableau : différentiels et disjoncteurs, avant même d'avoir posé une prise ----
  const ajouterCircuit = (differentielId: Id | undefined, x: number, y: number) => {
    const id = genererId('circ');
    onCommande({
      type: 'creerCircuit',
      circuit: {
        id,
        nom: `${T.prefixeCircuit} ${prochaineLettreCircuit(projet)}`,
        nomAuto: true,
        disjoncteur: DISJONCTEUR_PAR_DEFAUT,
        cable: CABLE_PAR_DEFAUT,
        pose: POSE_PAR_DEFAUT,
        ...(differentielId !== undefined && { differentielId }),
        ...(tableauAffiche !== undefined && { tableauId: tableauAffiche }),
      },
    });
    setMenu({ x, y, cible: { type: 'protection', circuitId: id } });
  };
  const ajouterDifferentiel = (x: number, y: number, surBarre?: Id) => {
    const id = genererId('diff');
    onCommande({ type: 'ajouterDifferentiel', differentiel: { ...DIFFERENTIEL_PAR_DEFAUT, id, ...(surBarre !== undefined && { surBarre }) } });
    setMenu({ x, y, cible: { type: 'differentiel', id } });
  };
  const derniersDiffs = tableauAffiche !== undefined ? [] : (projet.infos.tableau ?? TABLEAU_PAR_DEFAUT).differentiels.filter((d) => d.coffretId === undefined);

  // ---- ajout d'un symbole ----
  const ajouterSymbole = (symboleId: string, circuitId: Id, numero: number | null) => {
    const sym = bibliotheque.get(symboleId);
    if (sym === undefined || !(circuitId in projet.circuits)) return;
    onCommande({
      type: 'ajouterElement',
      element: {
        id: genererId('el'),
        etageId,
        symboleId,
        position: positionParDefaut(projet, etageId),
        rotationDeg: 0,
        hauteurCm: sym.hauteurDefautCm,
        circuitId,
        point: numero ?? prochainPoint(projet, circuitId),
        aPlacer: true,
      },
    });
    onMessage(`${sym.nom} : ${T.ajouteAPlacer}`);
  };

  // ---- déplacer un symbole vers une autre ligne / un autre circuit ----
  const deposer = (elementIds: Id[], dep: Depot, circuitIds: Id[] = []) => {
    const circuits = circuitIds.filter((id) => id in projet.circuits);
    // les symboles d'un circuit déplacé le suivent : inutile de les affecter à part
    const ids = elementIds.filter((id) => id in projet.elements && !circuits.includes(projet.elements[id]?.circuitId ?? ''));
    const commandes: Commande[] = [];
    if (dep.type === 'sans') {
      commandes.push(...ids.filter((id) => projet.elements[id]?.circuitId !== undefined).map((elementId) => ({ type: 'affecterCircuit', elementId, circuitId: null }) as Commande));
    } else {
      const point = dep.numero ?? prochainPoint(projet, dep.circuitId);
      commandes.push(...ids.map((elementId) => ({ type: 'affecterCircuit', elementId, circuitId: dep.circuitId, point }) as Commande));
      // les circuits rejoignent la barre (différentiel / coffret) du circuit visé
      const cible = projet.circuits[dep.circuitId];
      if (cible !== undefined) {
        for (const id of circuits) {
          const c = projet.circuits[id];
          if (c === undefined || id === dep.circuitId) continue;
          if (c.differentielId === cible.differentielId && c.tableauId === cible.tableauId) continue;
          commandes.push({ type: 'modifierCircuit', id, patch: { differentielId: cible.differentielId ?? null, tableauId: cible.tableauId ?? null } });
        }
      }
    }
    if (commandes.length === 0) return;
    onCommande(commandes.length === 1 && commandes[0] !== undefined ? commandes[0] : { type: 'lot', commandes });
  };

  // ---- sélection multiple, copier / coller ----
  const selValide: Selection = {
    elements: selection.elements.filter((id) => id in projet.elements),
    circuits: selection.circuits.filter((id) => id in projet.circuits),
  };
  const nbSel = selValide.elements.length + selValide.circuits.length;
  const basculer = (liste: Id[], ids: Id[]): Id[] => (ids.every((i) => liste.includes(i)) ? liste.filter((i) => !ids.includes(i)) : [...new Set([...liste, ...ids])]);
  const basculerElements = (ids: Id[]) => setSelection((s0) => ({ ...s0, elements: basculer(s0.elements, ids) }));
  const basculerCircuit = (id: Id) => setSelection((s0) => ({ ...s0, circuits: basculer(s0.circuits, [id]) }));
  const toutDeselectionner = () => setSelection(SELECTION_VIDE);

  const copier = () => {
    if (nbSel === 0) return;
    setPressePapiers(selValide);
    onMessage(`${nbSel} ${T.copies}`);
  };
  const coller = () => {
    const clip = { elements: presse_papiers.elements.filter((id) => id in projet.elements), circuits: presse_papiers.circuits.filter((id) => id in projet.circuits) };
    if (clip.elements.length + clip.circuits.length === 0) return;
    const points = numerosPoints(projet);
    const commandes: Commande[] = [];
    const nouveauxCircuits: Id[] = [];
    const clone = (e: Projet['elements'][Id], circuitId: Id | undefined, point: number): Commande => {
      const { circuitId: _c, point: _p, ...reste } = e;
      return { type: 'ajouterElement', element: { ...reste, id: genererId('el'), position: positionParDefaut(projet, e.etageId), aPlacer: true, ...(circuitId !== undefined && { circuitId, point }) } };
    };
    // circuits : copie du circuit (disjoncteur, câble, pose…) avec ses symboles, lettre attribuée automatiquement
    for (const cid of clip.circuits) {
      const c = projet.circuits[cid];
      if (c === undefined) continue;
      const { lettre: _l, ...reste } = c;
      const nid = genererId('circ');
      nouveauxCircuits.push(nid);
      commandes.push({ type: 'creerCircuit', circuit: { ...reste, id: nid, nom: `${c.nom} ${T.copieSuffixe}` } });
      for (const e of Object.values(projet.elements)) if (e.circuitId === cid) commandes.push(clone(e, nid, points.get(e.id) ?? 1));
    }
    // symboles seuls : dans le circuit sélectionné s'il n'y en a qu'un, sinon dans leur circuit d'origine, sur de nouvelles lignes
    // « l'endroit sélectionné » : le circuit choisi (clic sur le circuit) ou celui du symbole choisi
    const circuitsVises = new Set<Id>([...selValide.circuits, ...selValide.elements.map((id) => projet.elements[id]?.circuitId).filter((c): c is Id => c !== undefined)]);
    const cibleUnique = clip.circuits.length === 0 && circuitsVises.size === 1 ? [...circuitsVises][0] : undefined;
    const lignes = new Map<string, number>();
    const suivants = new Map<Id, number>();
    for (const eid of clip.elements) {
      const e = projet.elements[eid];
      if (e === undefined || (e.circuitId !== undefined && clip.circuits.includes(e.circuitId))) continue;
      const cible = cibleUnique ?? e.circuitId;
      if (cible === undefined) {
        commandes.push(clone(e, undefined, 0));
        continue;
      }
      const cle = `${e.circuitId ?? ''}|${points.get(e.id) ?? 1}|${cible}`;
      let numero = lignes.get(cle);
      if (numero === undefined) {
        numero = suivants.get(cible) ?? prochainPoint(projet, cible);
        suivants.set(cible, numero + 1);
        lignes.set(cle, numero);
      }
      commandes.push(clone(e, cible, numero));
    }
    if (commandes.length === 0) return;
    onCommande(commandes.length === 1 && commandes[0] !== undefined ? commandes[0] : { type: 'lot', commandes });
    setSelection({ elements: [], circuits: nouveauxCircuits });
    onMessage(`${commandes.length} ${T.colles}`);
  };
  const supprimerSelection = () => {
    if (nbSel === 0) return;
    const commandes: Commande[] = [
      ...selValide.circuits.map((id) => ({ type: 'supprimerCircuit', id }) as Commande),
      ...selValide.elements.filter((id) => !selValide.circuits.includes(projet.elements[id]?.circuitId ?? '')).map((id) => ({ type: 'supprimerElement', id }) as Commande),
    ];
    onCommande(commandes.length === 1 && commandes[0] !== undefined ? commandes[0] : { type: 'lot', commandes });
    toutDeselectionner();
  };

  // raccourcis clavier : Ctrl/⌘ + C, V ; Suppr ; Échap
  useEffect(() => {
    const touche = (ev: KeyboardEvent) => {
      const cible = ev.target;
      if (cible instanceof HTMLElement && /^(INPUT|SELECT|TEXTAREA)$/.test(cible.tagName)) return;
      const ctrl = ev.ctrlKey || ev.metaKey;
      if (ctrl && ev.key.toLowerCase() === 'c' && nbSel > 0) {
        ev.preventDefault();
        copier();
      } else if (ctrl && ev.key.toLowerCase() === 'v') {
        ev.preventDefault();
        coller();
      } else if ((ev.key === 'Delete' || ev.key === 'Backspace') && nbSel > 0) {
        ev.preventDefault();
        supprimerSelection();
      } else if (ev.key === 'Escape' && nbSel > 0) {
        toutDeselectionner();
      }
    };
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  });

  // ---- gestes ----
  const surBas = (e: PointerReact<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const plus = e.target instanceof Element ? e.target.closest('[data-cible="ajout-circuit"],[data-cible="ajout-differentiel"],[data-cible="ajout-symbole"]') : null;
    if (plus !== null) {
      if (plus.getAttribute('data-cible') === 'ajout-symbole') {
        setChoixSymbole({ x: e.clientX, y: e.clientY, circuitId: plus.getAttribute('data-circuit-id') ?? '' });
        return;
      }
      if (plus.getAttribute('data-cible') === 'ajout-differentiel') ajouterDifferentiel(e.clientX, e.clientY);
      else setChoixBarre({ x: e.clientX, y: e.clientY, differentielId: plus.getAttribute('data-differentiel-id') || undefined });
      return;
    }
    if (ajout !== null) {
      const dep = depotSous(e.clientX, e.clientY);
      if (dep?.type === 'circuit') ajouterSymbole(ajout, dep.circuitId, dep.numero);
      return;
    }
    const noeud = e.target instanceof Element ? e.target.closest('[data-cible="symbole"]') : null;
    const poignee = e.target instanceof Element ? e.target.closest('[data-cible="protection"],[data-cible="cable"],[data-cible="circuit"]') : null;
    const idsNoeud = noeud === null ? [] : (noeud.getAttribute('data-element-ids') ?? '').split(',').filter((x) => x !== '');
    const idPoignee = poignee?.getAttribute('data-circuit-id') ?? '';
    const noeudSelectionne = idsNoeud.some((id) => selValide.elements.includes(id));
    const poigneeSelectionnee = poignee !== null && selValide.circuits.includes(idPoignee);
    const modif = e.shiftKey || e.ctrlKey || e.metaKey;
    // glisser un élément déjà sélectionné : toute la sélection le suit
    const saisieSelection = !modif && (noeudSelectionne || poigneeSelectionnee);
    // sélection multiple : mode « Sélection multiple », ou Maj / Ctrl + clic
    if ((multi || modif) && !saisieSelection) {
      setMenu(null);
      if (noeud !== null) {
        basculerElements(idsNoeud);
        return;
      }
      if (poignee !== null) {
        basculerCircuit(idPoignee);
        return;
      }
      if (multi) {
        // rectangle de sélection
        e.currentTarget.setPointerCapture(e.pointerId);
        lassoId.current = e.pointerId;
        setLasso({ x0: e.clientX, y0: e.clientY, x1: e.clientX, y1: e.clientY, ajoute: e.shiftKey || e.ctrlKey || e.metaKey });
      }
      return;
    }
    if (noeud === null && !poigneeSelectionnee) return;
    if (noeud !== null && idsNoeud.length === 0) return;
    const elementIds = noeud === null || noeudSelectionne ? selValide.elements : idsNoeud;
    const circuitIds = noeud === null || noeudSelectionne ? selValide.circuits : [];
    const premier = noeud === null ? projet.elements[selValide.elements[0] ?? '']?.symboleId : undefined;
    e.currentTarget.setPointerCapture(e.pointerId);
    const cibleAppui = e.target;
    const { clientX: x, clientY: y } = e;
    presse.current = {
      pointerId: e.pointerId,
      x,
      y,
      elementIds,
      circuitIds,
      bascule: multi && saisieSelection ? { elements: noeud === null ? [] : idsNoeud, circuit: noeud === null ? idPoignee : null } : null,
      symboleId: noeud?.getAttribute('data-symbole-id') ?? premier ?? '',
      deplace: false,
      tactile: e.pointerType !== 'mouse',
      saisi: false,
      minuterieSaisie:
        e.pointerType === 'mouse'
          ? undefined
          : window.setTimeout(() => {
              const p = presse.current;
              if (p === null || p.deplace) return;
              p.saisi = true;
              navigator.vibrate?.(12);
            }, DUREE_SAISIE_MS),
      // Doigt ou stylet : un appui long tient lieu de clic droit.
      minuterie:
        e.pointerType === 'mouse'
          ? undefined
          : window.setTimeout(() => {
              const p = presse.current;
              if (p === null || p.deplace) return;
              window.clearTimeout(p.minuterieSaisie);
              presse.current = null;
              ouvrirMenu(cibleAppui, x, y);
            }, DUREE_APPUI_LONG_MS),
    };
  };

  const surMouvement = (e: PointerReact<HTMLDivElement>) => {
    if (lassoId.current === e.pointerId) {
      setLasso((l) => (l === null ? l : { ...l, x1: e.clientX, y1: e.clientY }));
      return;
    }
    const p = presse.current;
    if (p !== null && p.pointerId === e.pointerId) {
      if (!p.deplace && Math.hypot(e.clientX - p.x, e.clientY - p.y) > SEUIL_GLISSEMENT_PX) {
        if (p.tactile && !p.saisi) {
          // Le doigt a bougé avant la saisie : c'est un défilement, pas un déplacement de symbole.
          window.clearTimeout(p.minuterie);
          window.clearTimeout(p.minuterieSaisie);
          presse.current = null;
          return;
        }
        p.deplace = true;
        window.clearTimeout(p.minuterie);
        setMenu(null);
      }
      if (p.deplace) setGlisse({ x: e.clientX, y: e.clientY, symboleId: p.symboleId, nombre: p.elementIds.length + p.circuitIds.length, cible: depotSous(e.clientX, e.clientY) });
      return;
    }
    if (ajout !== null) setSurvol(depotSous(e.clientX, e.clientY));
  };

  const finirGeste = (e: PointerReact<HTMLDivElement>, annule: boolean) => {
    if (lassoId.current === e.pointerId) {
      lassoId.current = null;
      const l = lasso;
      setLasso(null);
      if (l === null || annule) return;
      const x0 = Math.min(l.x0, e.clientX);
      const x1 = Math.max(l.x0, e.clientX);
      const y0 = Math.min(l.y0, e.clientY);
      const y1 = Math.max(l.y0, e.clientY);
      const dedans = (el: Element) => {
        const r = el.getBoundingClientRect();
        return r.right >= x0 && r.left <= x1 && r.bottom >= y0 && r.top <= y1;
      };
      const racine = zone.current;
      if (racine === null) return;
      const elements = [...racine.querySelectorAll('[data-cible="symbole"]')].filter(dedans).flatMap((el) => (el.getAttribute('data-element-ids') ?? '').split(',').filter((x) => x !== ''));
      const circuits = [...racine.querySelectorAll('[data-cible="protection"]')].filter(dedans).map((el) => el.getAttribute('data-circuit-id') ?? '').filter((x) => x !== '');
      setSelection((s0) => (l.ajoute ? { elements: [...new Set([...s0.elements, ...elements])], circuits: [...new Set([...s0.circuits, ...circuits])] } : { elements: [...new Set(elements)], circuits: [...new Set(circuits)] }));
      return;
    }
    const p = presse.current;
    if (p === null || p.pointerId !== e.pointerId) return;
    window.clearTimeout(p.minuterie);
    window.clearTimeout(p.minuterieSaisie);
    presse.current = null;
    setGlisse(null);
    if (!annule && p.deplace) {
      const dep = depotSous(e.clientX, e.clientY);
      if (dep !== null) {
        deposer(p.elementIds, dep, p.circuitIds);
      }
    } else if (!annule && p.bascule !== null) {
      // simple clic en mode sélection multiple : on désélectionne
      if (p.bascule.circuit !== null) basculerCircuit(p.bascule.circuit);
      else basculerElements(p.bascule.elements);
    }
  };

  const depotAffiche = glisse?.cible ?? (ajout !== null ? survol : null);
  const surlignage = depotAffiche?.type === 'circuit' ? depotAffiche : null;

  const titreMenu = (c: CibleMenu): string => {
    switch (c.type) {
      case 'symbole':
        return bibliotheque.get(projet.elements[c.elementIds[0] ?? '']?.symboleId ?? '')?.nom ?? T.symbole;
      case 'ligne':
        return `${T.ligneN} ${lettres.get(c.circuitId) ?? ''}${c.numero}`;
      case 'arrivee':
        return T.tableau;
      case 'differentiel':
        return `${nomsDifferentiels(projet).get(c.id) ?? T.differentiel} — ${(() => {
          const d = differentielsAvecGeneral(projet.infos.tableau ?? TABLEAU_PAR_DEFAUT).find((x) => x.id === c.id);
          return d === undefined ? '' : texteDifferentiel(d).type;
        })()}`;
      default:
        return `${T.circuitEdition} ${lettres.get(c.circuitId) ?? '?'} — ${projet.circuits[c.circuitId]?.nom ?? ''}`;
    }
  };

  return (
    <div className="zone-unifilaire-complete uni-avec-colonne">
      <ColonneOutils className="barre-unifilaire" label={T.unifilaireOutils}>
        <TitreOutils>{T.outilsAjouter}</TitreOutils>
        <BoutonOutil icone="symbole" texte={T.outilSymbole} nom={T.ajouterSymbole} actif={panneauSymboles || ajout !== null} donnees={{ 'data-action': 'uni-symbole' }} onClick={() => setPanneauSymboles((o) => !o)} />
        {tableauAffiche === undefined && (
          <BoutonOutil
            icone="delta"
            texte={T.outilDiff}
            nom={T.plusDifferentiel}
            donnees={{ 'data-action': 'uni-differentiel' }}
            onClick={(e) => {
              const r = e.currentTarget.getBoundingClientRect();
              ajouterDifferentiel(r.right + 4, r.top);
            }}
          />
        )}
        <BoutonOutil
          icone="disjoncteur"
          texte={T.outilDisj}
          nom={T.plusDisjoncteur}
          donnees={{ 'data-action': 'uni-disjoncteur' }}
          onClick={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            ajouterCircuit(derniersDiffs[derniersDiffs.length - 1]?.id, r.right + 4, r.top);
          }}
        />
        {ajout !== null && <BoutonOutil icone="fermer" texte={T.annulerAjout} onClick={() => setAjout(null)} />}
        <SeparateurOutils />
        <TitreOutils>{T.outilsSelection}</TitreOutils>
        <BoutonOutil icone="multiple" texte={T.outilMultiple} nom={T.selectionMultiple} titre={T.selectionMultipleAide} actif={multi} donnees={{ 'data-action': 'multi' }} onClick={() => setMulti((m) => !m)} />
        <BoutonOutil icone="copier" texte={T.copier} desactive={nbSel === 0} donnees={{ 'data-action': 'copier' }} onClick={copier} />
        <BoutonOutil icone="coller" texte={T.coller} desactive={presse_papiers.elements.length + presse_papiers.circuits.length === 0} donnees={{ 'data-action': 'coller' }} onClick={coller} />
        {nbSel > 0 && (
          <span className="aide uni-nb-selection" data-zone="nb-selection">
            {nbSel} {nbSel > 1 ? T.selectionnes : T.selectionne}
          </span>
        )}
        <BoutonOutil icone="supprimer" texte={T.outilSupprimer} nom={T.supprimerSelection} danger desactive={nbSel === 0} donnees={{ 'data-action': 'supprimer-selection' }} onClick={supprimerSelection} />
        <BoutonOutil icone="fermer" texte={T.outilDeselect} nom={T.deselectionner} desactive={nbSel === 0} donnees={{ 'data-action': 'deselectionner' }} onClick={toutDeselectionner} />
        <SeparateurOutils />
        <div className="outil-zoom" role="group" aria-label={T.zoom}>
          <BoutonOutil icone="plus" texte="" nom={T.zoomPlus} compact donnees={{ 'data-action': 'zoom-plus' }} onClick={() => zoomer(1.25)} />
          <button type="button" className="outil-zoom-pct" data-action="zoom-ajuster" title={T.zoomAjuster} onClick={() => setZoom(1)}>
            {Math.round(zoom * 100)} %
          </button>
          <BoutonOutil icone="moins" texte="" nom={T.zoomMoins} compact donnees={{ 'data-action': 'zoom-moins' }} onClick={() => zoomer(1 / 1.25)} />
        </div>
      </ColonneOutils>
      <div className="uni-centre">
      {lasso !== null && <div className="uni-lasso" style={{ left: Math.min(lasso.x0, lasso.x1), top: Math.min(lasso.y0, lasso.y1), width: Math.abs(lasso.x1 - lasso.x0), height: Math.abs(lasso.y1 - lasso.y0) }} />}
      {choixBarre !== null && (
        <>
          <div className="uni-choix-fond" onPointerDown={() => setChoixBarre(null)} />
          <div className="uni-choix-barre" role="dialog" aria-label={T.barreAjouter} style={{ left: Math.max(8, Math.min(choixBarre.x, window.innerWidth - 240)), top: Math.max(8, Math.min(choixBarre.y + 8, window.innerHeight - 140)) }}>
            <strong>{T.barreAjouter}</strong>
            <div className="choix-icones">
            <button
              type="button"
              className="choix-icone"
              title={T.ajouterDisjoncteur}
              aria-label={T.ajouterDisjoncteur}
              data-action="barre-disjoncteur"
              onClick={() => {
                ajouterCircuit(choixBarre.differentielId, choixBarre.x, choixBarre.y);
                setChoixBarre(null);
              }}
            >
              <Icone nom="disjoncteur" />
              <span>{T.outilDisj}</span>
            </button>
            {tableauAffiche === undefined && (
              <button
                type="button"
                className="choix-icone"
                title={T.ajouterDifferentiel}
                aria-label={T.ajouterDifferentiel}
                data-action="barre-differentiel"
                onClick={() => {
                  ajouterDifferentiel(choixBarre.x, choixBarre.y, choixBarre.differentielId ?? BARRE_PRINCIPALE);
                  setChoixBarre(null);
                }}
              >
                <Icone nom="delta" />
                <span>{T.outilDiff}</span>
              </button>
            )}
            </div>
          </div>
        </>
      )}
      {choixSymbole !== null && (
        <>
          <div className="uni-choix-fond" onPointerDown={() => setChoixSymbole(null)} />
          <div className="uni-choix-symbole" role="dialog" aria-label={T.plusSymbole} style={{ left: Math.max(8, Math.min(choixSymbole.x, window.innerWidth - 340)), top: Math.max(8, Math.min(choixSymbole.y + 8, window.innerHeight - 380)) }}>
            <strong>
              {T.ajouterAuCircuit} {lettres.get(choixSymbole.circuitId) ?? ''}
            </strong>
            <AjoutSymbole
 organisation={projet.organisationSymboles}
              onChoisir={(id) => {
                ajouterSymbole(id, choixSymbole.circuitId, null);
                setChoixSymbole(null);
              }}
            />
          </div>
        </>
      )}
      {tableaux.length > 1 && (
        <div className="uni-tableaux" role="tablist" aria-label={T.tableauxUnifilaire}>
          {tableaux.map((t) => (
            <button key={t.id ?? 'principal'} type="button" role="tab" aria-selected={t.id === tableauAffiche} data-tableau-id={t.id ?? ''} style={{ marginLeft: `${t.niveau * 10}px` }} onClick={() => setTableauVu(t.id)}>
              {t.nom}
            </button>
          ))}
        </div>
      )}
      {coffretAffiche !== undefined && (
        <div className="uni-coffret-barre">
          <ChampTexte label={T.nomCoffret} valeur={coffretAffiche.nom} onValider={(nom) => nom.trim() !== '' && onCommande({ type: 'modifierSousTableau', id: coffretAffiche.id, patch: { nom } })} />
          <span className="aide">
            {T.coffretAlimentePar} {u.alimentation?.lettre ?? ''} ({u.alimentation?.tableauNom ?? ''})
          </span>
          <button
            type="button"
            className="danger"
            data-action="supprimer-coffret"
            title={T.coffretAide}
            onClick={() => {
              onCommande({ type: 'supprimerSousTableau', id: coffretAffiche.id });
              setTableauVu(undefined);
            }}
          >
            {T.supprimerCoffret}
          </button>
        </div>
      )}
      {coffretAffiche !== undefined && (
        <details className="uni-coffret-tete" open={coffretAffiche.disjoncteurGeneral !== undefined || teteDiff !== undefined}>
          <summary>{T.coffretTete}</summary>
          <div className="uni-coffret-tete-corps">
            <fieldset className="groupe-champs">
              <legend>{T.coffretDisjoncteurTete}</legend>
              <label className="ligne">
                <input
                  type="checkbox"
                  checked={coffretAffiche.disjoncteurGeneral !== undefined}
                  data-champ="disjoncteur-tete"
                  onChange={(e) => onCommande({ type: 'modifierSousTableau', id: coffretAffiche.id, patch: { disjoncteurGeneral: e.currentTarget.checked ? DISJONCTEUR_PAR_DEFAUT : null } })}
                />
                {T.coffretAvecDisjoncteur}
              </label>
              {coffretAffiche.disjoncteurGeneral !== undefined && (
                <ChampsDisjoncteur valeur={coffretAffiche.disjoncteurGeneral} onChange={(d) => onCommande({ type: 'modifierSousTableau', id: coffretAffiche.id, patch: { disjoncteurGeneral: d ?? null } })} />
              )}
            </fieldset>
            <fieldset className="groupe-champs">
              <legend>{T.coffretDifferentielTete}</legend>
              {teteDiff !== undefined ? (
                <EditeurDifferentiel projet={projet} differentielId={teteDiff.id} onCommande={onCommande} />
              ) : (
                <button type="button" data-action="ajouter-differentiel-tete" onClick={() => onCommande({ type: 'ajouterDifferentiel', differentiel: { ...DIFFERENTIEL_PAR_DEFAUT, id: genererId('diff'), coffretId: coffretAffiche.id } })}>
                  {T.coffretAjouterDifferentiel}
                </button>
              )}
            </fieldset>
          </div>
        </details>
      )}
      <div className="uni-aide-barre">
        <p className="aide">{ajout !== null ? T.ajoutActif : T.aideUnifilaire}</p>
      </div>
      {panneauSymboles && (
        <div className="uni-panneau-symboles" role="dialog" aria-label={T.ajouterSymbole}>
          <div className="uni-panneau-entete">
            <strong>{T.ajouterSymbole}</strong>
            <button type="button" aria-label={T.fermer} onClick={() => setPanneauSymboles(false)}>
              ×
            </button>
          </div>
          <AjoutSymbole
 organisation={projet.organisationSymboles}
            actif={ajout}
            onChoisir={(id) => {
              setAjout((a) => (a === id ? null : id));
              setPanneauSymboles(false);
            }}
          />
        </div>
      )}
      <div
        ref={zone}
        className={`zone-unifilaire${ajout !== null ? ' mode-ajout' : ''}${multi ? ' mode-multi' : ''}`}
        style={{ '--zoom': zoom } as CSSProperties}
        onPointerDown={surBas}
        onPointerMove={surMouvement}
        onPointerUp={(e) => finirGeste(e, false)}
        onPointerCancel={(e) => finirGeste(e, true)}
        onContextMenu={(e) => {
          if (ouvrirMenu(e.target, e.clientX, e.clientY)) e.preventDefault();
        }}
      >
        {d.pages.map((pageBrute, i) => {
          const { xPlusDifferentiel: _plus, ...sansPlus } = pageBrute;
          const page: PageUnifilaire = tableauAffiche === undefined ? pageBrute : sansPlus;
          return (
          <PageA4
            key={page.numero}
            cartouche={construireCartouche(projet, { page: page.numero, total, date: new Date() })}
            titrePage={T.ongletUnifilaire}
          >
            <PageDessin
              page={page}
              avecSansCircuit={i === total - 1 && d.sansCircuit.length > 0}
              sansCircuit={d.sansCircuit}
              pas={d.pasLigne}
              cible={surlignage !== null && surlignage.page === page.numero ? surlignage : null}
              selection={selValide}
              onCoffret={setTableauVu}
            />
            {vide && i === 0 && (
              <text x={PAGE_A4.largeur / 2} y={300} className="uni-texte" textAnchor="middle">
                {T.unifilaireVide}
              </text>
            )}
          </PageA4>
          );
        })}
      </div>
      </div>

      {glisse !== null && (
        <div className="uni-fantome" style={{ left: glisse.x, top: glisse.y }} aria-hidden="true">
          {glisse.symboleId !== '' && <GlypheUnifilaireVignette id={glisse.symboleId} hauteur={40} />}
          {glisse.nombre > 1 && <span className="uni-fantome-nombre">{glisse.nombre}</span>}
        </div>
      )}

      {menu !== null && (
        <MenuContextuel x={menu.x} y={menu.y} titre={titreMenu(menu.cible)} onFermer={fermerMenu}>
          {menu.cible.type === 'symbole' && (
            <>
              <EditeurSymbole projet={projet} elementIds={menu.cible.elementIds} onCommande={onCommande} onAllerAuPlan={onAllerAuPlan} onFermer={fermerMenu} />
              <SurLaLigne projet={projet} elementId={menu.cible.elementIds[0]} onAjouter={ajouterSymbole} onFermer={fermerMenu} />
            </>
          )}
          {(menu.cible.type === 'cable' || menu.cible.type === 'protection') && (
            <EditeurCircuit projet={projet} circuitId={menu.cible.circuitId} onCommande={onCommande} onCoffret={setTableauVu} {...(menu.cible.type === 'cable' && { focus: 'cable' as const })} onSupprime={fermerMenu} />
          )}
          {menu.cible.type === 'circuit' && (
            <>
              <h3 className="menu-titre">{T.ajouterNouvelleLigne}</h3>
              <AjoutSymbole
 organisation={projet.organisationSymboles}
                onChoisir={(id) => {
                  if (menu.cible.type === 'circuit') ajouterSymbole(id, menu.cible.circuitId, null);
                  fermerMenu();
                }}
              />
              <EditeurCircuit projet={projet} circuitId={menu.cible.circuitId} onCommande={onCommande} onCoffret={setTableauVu} onSupprime={fermerMenu} />
            </>
          )}
          {menu.cible.type === 'ligne' && (
            <>
              <h3 className="menu-titre">
                {T.ajouterSurLigne} {lettres.get(menu.cible.circuitId) ?? ''}
                {menu.cible.numero}
              </h3>
              <AjoutSymbole
 organisation={projet.organisationSymboles}
                onChoisir={(id) => {
                  if (menu.cible.type === 'ligne') ajouterSymbole(id, menu.cible.circuitId, menu.cible.numero);
                  fermerMenu();
                }}
              />
              <EditeurCircuit projet={projet} circuitId={menu.cible.circuitId} onCommande={onCommande} onCoffret={setTableauVu} onSupprime={fermerMenu} />
            </>
          )}
          {menu.cible.type === 'differentiel' && (
            <EditeurDifferentiel
              projet={projet}
              differentielId={menu.cible.id}
              onCommande={onCommande}
              onAjouterDisjoncteur={() => menu.cible.type === 'differentiel' && ajouterCircuit(menu.cible.id, menu.x, menu.y)}
              onSupprime={fermerMenu}
            />
          )}
          {menu.cible.type === 'arrivee' && (coffretAffiche === undefined ? <PanneauTableau projet={projet} onCommande={onCommande} /> : <p className="aide">{T.coffretTeteAide}</p>)}
        </MenuContextuel>
      )}
    </div>
  );
}

/** « Ajouter un symbole sur la même ligne » : un nouveau symbole rejoint la ligne du symbole cliqué (donc lui est lié). */
function SurLaLigne({
  projet,
  elementId,
  onAjouter,
  onFermer,
}: {
  projet: Projet;
  elementId: Id | undefined;
  onAjouter: (symboleId: string, circuitId: Id, numero: number | null) => void;
  onFermer: () => void;
}) {
  const el = elementId !== undefined ? projet.elements[elementId] : undefined;
  if (el?.circuitId === undefined) return null;
  const circuitId = el.circuitId;
  const numero = numerosPointsDe(projet, el.id);
  return (
    <details className="ajout-ligne">
      <summary>{T.ajouterSurLigne}</summary>
      <AjoutSymbole
 organisation={projet.organisationSymboles}
        onChoisir={(id) => {
          onAjouter(id, circuitId, numero);
          onFermer();
        }}
      />
    </details>
  );
}

function numerosPointsDe(projet: Projet, elementId: Id): number | null {
  return numerosPoints(projet).get(elementId) ?? null;
}
