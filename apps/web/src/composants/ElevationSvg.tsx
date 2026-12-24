import type { Id, NaturePasse, Point, VueElevation } from '@dessin-rgie/core';
import { NOMS_NATURES } from '../textes.ts';
import { affichage } from '../symboles.ts';

export type SelectionVue = { type: 'element' | 'ouverture' | 'passe'; id: Id } | null;

interface Props {
  vue: VueElevation;
  selection?: SelectionVue;
  /** Sélection multiple (rectangle) : identifiants d'éléments, d'ouvertures et de passages */
  multiple?: readonly Id[];
  /** Positions provisoires pendant un glissement */
  apercu?: { type: 'element' | 'ouverture'; id: Id; x: number; y?: number } | null;
  /** Taille de texte imposée (mm du dessin), pour une impression à l'échelle */
  police?: number;
  /** Couleur d'un circuit (null : noir) */
  couleurDe?: ((circuitId: Id) => string | null) | undefined;
  /** Tracé en cours (outil câble) */
  tracage?: { points: Point[]; nature: NaturePasse; curseur: Point | null } | null;
  /** Légende des natures utilisées, dans la marge du haut */
  legende?: boolean;
}

/** Tracé d'un passage de câbles, style selon sa nature (tout en mm du dessin, proportionnel à la police). */
function TraitPasse({ pts, nature, couleur, fs, apercu = false }: { pts: Point[]; nature: NaturePasse; couleur: string; fs: number; apercu?: boolean }) {
  const d = pts.map((q) => `${q.x},${q.y}`).join(' ');
  const base = { fill: 'none', strokeLinejoin: 'round' as const, opacity: apercu ? 0.65 : 1 };
  switch (nature) {
    case 'encastre':
      return <polyline points={d} {...base} stroke={couleur} strokeWidth={fs * 0.22} strokeDasharray={`${fs * 1.1} ${fs * 0.6}`} />;
    case 'saillie':
      return <polyline points={d} {...base} stroke={couleur} strokeWidth={fs * 0.32} />;
    case 'goulotte':
      return (
        <>
          <polyline points={d} {...base} stroke={couleur} strokeWidth={fs * 1.0} />
          <polyline points={d} {...base} stroke="#fff" strokeWidth={fs * 0.7} />
        </>
      );
    case 'tube':
      return (
        <>
          <polyline points={d} {...base} stroke={couleur} strokeWidth={fs * 0.18} />
          <polyline points={d} {...base} stroke={couleur} strokeWidth={fs * 0.6} strokeLinecap="round" strokeDasharray={`0 ${fs * 1.0}`} />
        </>
      );
    case 'chemin':
      return (
        <>
          <polyline points={d} {...base} stroke={couleur} strokeWidth={fs * 1.1} />
          <polyline points={d} {...base} stroke="#fff" strokeWidth={fs * 0.9} />
          <polyline points={d} {...base} stroke={couleur} strokeWidth={fs * 0.9} strokeDasharray={`${fs * 0.14} ${fs * 0.9}`} />
        </>
      );
  }
}

/** Taille de texte (mm du dessin) qui reste lisible quelle que soit la longueur du mur. */
export const taillePolice = (v: VueElevation, police?: number): number => police ?? Math.max(v.longueurMm, 3000) / 62;

/** Marges autour de la vue (mm du dessin) : à gauche la cote de hauteur, en dessous la chaîne de cotes. */
export function margesVue(v: VueElevation, police?: number) {
  const fs = taillePolice(v, police);
  return { gauche: fs * 4.5, droite: fs * 1.5, haut: fs * 2, bas: fs * 5.5 };
}

/**
 * Dessin d'une élévation. Repère : x en mm depuis le bord gauche du mur, y en mm DEPUIS LE PLAFOND vers le bas
 * (le sol est à y = hauteur). À placer dans un <svg> dont le viewBox est donné par `cadreVue`.
 */
export function cadreVue(v: VueElevation, police?: number) {
  const m = margesVue(v, police);
  return { x: -m.gauche, y: -m.haut, w: v.longueurMm + m.gauche + m.droite, h: v.hauteurMm + m.haut + m.bas };
}

export function ElevationSvg({ vue: v, selection = null, multiple = [], apercu = null, police, couleurDe, tracage = null, legende = false }: Props) {
  const H = v.hauteurMm;
  const L = v.longueurMm;
  const fs = taillePolice(v, police);
  const sel = (type: 'element' | 'ouverture' | 'passe', id: Id) => (selection?.type === type && selection.id === id) || multiple.includes(id);
  const yBas = H + fs * 1.6;
  return (
    <g className="elevation">
      {/* murs : sol, plafond, extrémités */}
      <rect x={0} y={0} width={L} height={H} className="ev-fond" />
      <line x1={-fs} y1={H} x2={L + fs} y2={H} className="ev-sol" />
      <line x1={0} y1={0} x2={L} y2={0} className="ev-plafond" />
      <line x1={0} y1={0} x2={0} y2={H} className="ev-bord" />
      <line x1={L} y1={0} x2={L} y2={H} className="ev-bord" />

      {v.ouvertures.map((o) => {
        const x = apercu?.type === 'ouverture' && apercu.id === o.id ? apercu.x - o.largeurMm / 2 : o.x;
        const y = H - o.allegeMm - o.hauteurMm;
        return (
          <g key={o.id} data-ouverture-id={o.id} className={`ev-ouverture ${o.type}${sel('ouverture', o.id) ? ' selectionne' : ''}`}>
            <rect x={x} y={y} width={o.largeurMm} height={o.hauteurMm} className="ev-ouverture-cadre" />
            {o.type === 'baie' ? null : o.type === 'fenetre' ? (
              <>
                <line x1={x + o.largeurMm / 2} y1={y} x2={x + o.largeurMm / 2} y2={y + o.hauteurMm} className="ev-ouverture-trait" />
                <line x1={x} y1={y + o.hauteurMm / 2} x2={x + o.largeurMm} y2={y + o.hauteurMm / 2} className="ev-ouverture-trait" />
              </>
            ) : (
              <circle cx={x + o.largeurMm * 0.88} cy={y + o.hauteurMm * 0.52} r={fs * 0.3} className="ev-ouverture-poignee" />
            )}
          </g>
        );
      })}

      {/* passages de câbles : sous les symboles */}
      {v.passes.map((ps) => {
        const pts = ps.points.map((q) => ({ x: q.x, y: H - q.y }));
        const couleur = (ps.circuitId !== undefined ? couleurDe?.(ps.circuitId) : null) ?? '#111';
        // étiquette sur le plus long segment
        let meilleur = 0;
        let milieu = pts[0] as Point;
        for (let i = 0; i + 1 < pts.length; i += 1) {
          const a = pts[i] as Point;
          const b = pts[i + 1] as Point;
          const l = Math.hypot(b.x - a.x, b.y - a.y);
          if (l > meilleur) {
            meilleur = l;
            milieu = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
          }
        }
        const texte = [ps.lettre !== undefined ? `${ps.lettre} :` : '', ps.cable ?? ''].filter((t) => t !== '').join(' ');
        return (
          <g key={ps.id} data-passe-id={ps.id} className={`ev-passe ${ps.nature}${sel('passe', ps.id) ? ' selectionne' : ''}`}>
            {sel('passe', ps.id) && <polyline points={pts.map((q) => `${q.x},${q.y}`).join(' ')} fill="none" stroke="#1a56c4" strokeOpacity={0.25} strokeWidth={fs * 1.8} strokeLinejoin="round" />}
            <TraitPasse pts={pts} nature={ps.nature} couleur={couleur} fs={fs} />
            {texte !== '' && (
              <text x={milieu.x + fs * 0.7} y={milieu.y - fs * 0.7} fontSize={fs * 0.8} className="ev-passe-texte" fill={couleur}>
                {texte}
              </text>
            )}
            <polyline points={pts.map((q) => `${q.x},${q.y}`).join(' ')} fill="none" stroke="transparent" strokeWidth={Math.max(fs * 1.8, 90)} className="ev-passe-cible" />
          </g>
        );
      })}
      {tracage !== null && tracage.points.length > 0 && (
        <g pointerEvents="none" className="ev-trace">
          <TraitPasse pts={[...tracage.points, ...(tracage.curseur !== null ? [tracage.curseur] : [])].map((q) => ({ x: q.x, y: H - q.y }))} nature={tracage.nature} couleur="#1a56c4" fs={fs} apercu />
          {tracage.points.map((q, i) => (
            <circle key={i} cx={q.x} cy={H - q.y} r={fs * 0.45} fill="#1a56c4" />
          ))}
        </g>
      )}

      {v.elements.map((el) => {
        const a = affichage(el.symboleId);
        const x = apercu?.type === 'element' && apercu.id === el.elementId ? apercu.x : el.x;
        const yMm = apercu?.type === 'element' && apercu.id === el.elementId && apercu.y !== undefined ? apercu.y : el.y;
        const y = H - yMm;
        const rayon = a === undefined ? 100 : Math.max(a.symbole.tailleMm.w, a.symbole.tailleMm.h) / 2;
        const cm = Math.round(yMm / 10);
        return (
          <g key={el.elementId} data-element-id={el.elementId} className={`ev-element${sel('element', el.elementId) ? ' selectionne' : ''}`}>
            <line x1={x} y1={H} x2={x} y2={y + rayon} className="ev-aplomb" />
            <text x={x + fs * 0.25} y={H - fs * 0.4} fontSize={fs * 0.9} className="ev-cote-hauteur">
              {cm}
            </text>
            {sel('element', el.elementId) && <circle cx={x} cy={y} r={rayon * 1.5} className="ev-anneau" />}
            <circle cx={x} cy={y} r={rayon * 0.95} className="fond-symbole" />
            {a !== undefined ? (
              <g transform={`translate(${x} ${y}) translate(${-a.symbole.ancre.x} ${-a.symbole.ancre.y}) scale(${a.symbole.tailleMm.w / a.vw} ${a.symbole.tailleMm.h / a.vh})`} className="symbole-svg" dangerouslySetInnerHTML={{ __html: a.interieur }} />
            ) : (
              <text x={x} y={y} fontSize={fs} textAnchor="middle" fill="crimson">
                ?
              </text>
            )}
            {el.etiquette !== undefined && (
              <text x={x + rayon * 1.05} y={y - rayon * 0.9} fontSize={fs * 0.85} className="etiquette-element">
                {el.etiquette}
              </text>
            )}
            <circle cx={x} cy={y} r={Math.max(rayon * 1.2, fs)} className="ev-cible" />
          </g>
        );
      })}

      {legende && v.passes.length > 0 && (
        <g className="ev-legende">
          {([...new Set(v.passes.map((ps) => ps.nature))] as NaturePasse[]).map((nat, i) => {
            const x = i * fs * 13;
            return (
              <g key={nat} transform={`translate(${x} ${-fs * 0.7})`}>
                <TraitPasse pts={[{ x: 0, y: 0 }, { x: fs * 3.5, y: 0 }]} nature={nat} couleur="#111" fs={fs * 0.8} />
                <text x={fs * 4.2} y={fs * 0.3} fontSize={fs * 0.85} className="ev-cote-texte">
                  {NOMS_NATURES[nat]}
                </text>
              </g>
            );
          })}
        </g>
      )}

      {/* cote de hauteur sous plafond */}
      <g className="ev-cotes">
        <line x1={-fs * 1.6} y1={0} x2={-fs * 1.6} y2={H} className="ev-cote-trait" />
        <line x1={-fs * 2} y1={0} x2={-fs * 1.2} y2={0} className="ev-cote-trait" />
        <line x1={-fs * 2} y1={H} x2={-fs * 1.2} y2={H} className="ev-cote-trait" />
        <text x={-fs * 2.1} y={H / 2} fontSize={fs} textAnchor="middle" transform={`rotate(-90 ${-fs * 2.1} ${H / 2})`} className="ev-cote-texte">
          {Math.round(H / 10)}
        </text>
        {/* chaîne de cotes horizontales (cm) */}
        <line x1={0} y1={yBas} x2={L} y2={yBas} className="ev-cote-trait" />
        {[...new Set(v.cotes.flatMap((c) => [c.x0, c.x1]))].map((x) => (
          <line key={x} x1={x} y1={yBas - fs * 0.45} x2={x} y2={yBas + fs * 0.45} className="ev-cote-trait" />
        ))}
        {v.cotes.map((c) => (
          <text key={`${c.x0}-${c.x1}`} x={(c.x0 + c.x1) / 2} y={yBas + fs * 1.5} fontSize={fs * 0.9} textAnchor="middle" className="ev-cote-texte">
            {Math.round(c.mm / 10)}
          </text>
        ))}
        <text x={L / 2} y={yBas + fs * 3.2} fontSize={fs * 0.9} textAnchor="middle" className="ev-cote-total">
          {Math.round(L / 10)}
        </text>
      </g>
    </g>
  );
}
