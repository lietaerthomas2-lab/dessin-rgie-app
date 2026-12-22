import type { Commande } from '../commands/commandes.ts';
import { genererId } from '../model/ids.ts';
import type { Id, Point, Projet } from '../model/types.ts';

/** Un trait lu dans le fichier DXF, en unités du dessin (axe Y vers le haut, comme dans le fichier). */
export interface SegmentDxf {
  couche: string;
  a: Point;
  b: Point;
}

export interface LectureDxf {
  segments: SegmentDxf[];
  /** Couches avec leur nombre de traits, les plus fournies d'abord */
  couches: { nom: string; nb: number }[];
  /** Unité déclarée par le fichier ($INSUNITS) */
  unite: UniteDxf | null;
  /** Éléments non repris (cercles, arcs, textes, blocs…) par type, pour informer l'utilisateur */
  ignores: Record<string, number>;
  /** Plus grande dimension du dessin, en unités du dessin */
  etendue: number;
}

export type UniteDxf = 'mm' | 'cm' | 'm' | 'in' | 'ft';

export const MM_PAR_UNITE: Record<UniteDxf, number> = { mm: 1, cm: 10, m: 1000, in: 25.4, ft: 304.8 };

const UNITES_INSUNITS: Record<number, UniteDxf> = { 1: 'in', 2: 'ft', 4: 'mm', 5: 'cm', 6: 'm' };

/** Garde-fou : au-delà, l'import est refusé (il faut choisir moins de couches). */
export const MAX_SEGMENTS_IMPORT = 4000;

function paires(texte: string): [number, string][] {
  const lignes = texte.split(/\r?\n/);
  const res: [number, string][] = [];
  for (let i = 0; i + 1 < lignes.length; i += 2) {
    const code = Number((lignes[i] ?? '').trim());
    if (Number.isFinite(code)) res.push([code, (lignes[i + 1] ?? '').trim()]);
  }
  return res;
}

/** Lit un fichier DXF texte (format ASCII) : traits (LINE), polylignes (LWPOLYLINE, POLYLINE) ; le reste est compté et ignoré. */
export function lireDxf(texte: string): LectureDxf {
  if (!/^\s*0\s*\r?\n\s*SECTION/m.test(texte.slice(0, 2000)) && !texte.includes('ENTITIES')) throw new Error("Ce fichier n'est pas un DXF texte (un DWG doit d'abord être enregistré en DXF).");
  const p = paires(texte);
  let unite: UniteDxf | null = null;
  const segments: SegmentDxf[] = [];
  const ignores: Record<string, number> = {};
  let section = '';
  let i = 0;
  const ignorer = (type: string) => {
    ignores[type] = (ignores[type] ?? 0) + 1;
  };
  while (i < p.length) {
    const [code, val] = p[i] as [number, string];
    if (code === 0 && val === 'SECTION') {
      section = p[i + 1]?.[1] ?? '';
      i += 2;
      continue;
    }
    if (code === 0 && val === 'ENDSEC') {
      section = '';
      i++;
      continue;
    }
    if (section === 'HEADER' && code === 9 && val === '$INSUNITS') {
      const v = p[i + 1];
      if (v !== undefined) unite = UNITES_INSUNITS[Number(v[1])] ?? null;
      i += 2;
      continue;
    }
    if (section !== 'ENTITIES' || code !== 0) {
      i++;
      continue;
    }
    // une entité : toutes les paires jusqu'au prochain code 0
    const type = val;
    let j = i + 1;
    const champs: [number, string][] = [];
    while (j < p.length && (p[j] as [number, string])[0] !== 0) champs.push(p[j++] as [number, string]);
    const couche = champs.find(([c]) => c === 8)?.[1] ?? '0';
    const nombre = (c: number): number => Number(champs.find(([k]) => k === c)?.[1] ?? 'NaN');
    if (type === 'LINE') {
      const a = { x: nombre(10), y: nombre(20) };
      const b = { x: nombre(11), y: nombre(21) };
      if ([a.x, a.y, b.x, b.y].every(Number.isFinite)) segments.push({ couche, a, b });
    } else if (type === 'LWPOLYLINE') {
      const pts: Point[] = [];
      for (let k = 0; k < champs.length; k++) {
        const [c, v] = champs[k] as [number, string];
        if (c === 10) pts.push({ x: Number(v), y: Number((champs.slice(k + 1).find(([cc]) => cc === 20) ?? [20, 'NaN'])[1]) });
      }
      const ferme = (nombre(70) & 1) === 1;
      ajouterPolyligne(segments, couche, pts, ferme);
    } else if (type === 'POLYLINE') {
      const ferme = (nombre(70) & 1) === 1;
      const pts: Point[] = [];
      j = i + 1;
      // sommets : entités VERTEX jusqu'à SEQEND
      let k = i + 1;
      while (k < p.length) {
        const [c, v] = p[k] as [number, string];
        if (c === 0 && v === 'SEQEND') break;
        if (c === 0 && v === 'VERTEX') {
          let x = NaN;
          let y = NaN;
          k++;
          while (k < p.length && (p[k] as [number, string])[0] !== 0) {
            const [cc, vv] = p[k] as [number, string];
            if (cc === 10) x = Number(vv);
            if (cc === 20) y = Number(vv);
            k++;
          }
          if (Number.isFinite(x) && Number.isFinite(y)) pts.push({ x, y });
          continue;
        }
        k++;
      }
      ajouterPolyligne(segments, couche, pts, ferme);
      j = k;
    } else if (type !== 'VERTEX' && type !== 'SEQEND') ignorer(type);
    i = j;
  }
  const comptes = new Map<string, number>();
  for (const s of segments) comptes.set(s.couche, (comptes.get(s.couche) ?? 0) + 1);
  const couches = [...comptes.entries()].map(([nom, nb]) => ({ nom, nb })).sort((x, y) => y.nb - x.nb || x.nom.localeCompare(y.nom, 'fr'));
  let etendue = 0;
  if (segments.length > 0) {
    const xs = segments.flatMap((s) => [s.a.x, s.b.x]);
    const ys = segments.flatMap((s) => [s.a.y, s.b.y]);
    etendue = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys));
  }
  return { segments, couches, unite, ignores, etendue };
}

function ajouterPolyligne(segments: SegmentDxf[], couche: string, pts: Point[], ferme: boolean): void {
  const ok = pts.filter((q) => Number.isFinite(q.x) && Number.isFinite(q.y));
  for (let k = 0; k + 1 < ok.length; k++) segments.push({ couche, a: ok[k] as Point, b: ok[k + 1] as Point });
  if (ferme && ok.length > 2) segments.push({ couche, a: ok[ok.length - 1] as Point, b: ok[0] as Point });
}

/** Unité probable quand le fichier n'en déclare pas : d'après la taille du dessin (une maison fait 5 à 30 m). */
export function deviner(unite: UniteDxf | null, etendue: number): UniteDxf {
  if (unite !== null) return unite;
  if (etendue < 200) return 'm';
  if (etendue < 3000) return 'cm';
  return 'mm';
}

export interface OptionsImportDxf {
  /** Murs dessinés avec deux traits parallèles : chaque paire devient un mur sur son axe, de l'épaisseur mesurée */
  doubleTrait?: boolean;
  couches: ReadonlySet<string>;
  unite: UniteDxf;
  epaisseurMm: number;
  /** Traits plus courts que ça (mm) : ignorés (hachures, traits parasites) */
  longueurMiniMm?: number;
}

export interface MurImporte {
  a: Point;
  b: Point;
  /** Absent : épaisseur choisie pour l'import */
  epaisseurMm?: number;
}

export interface MursImportes {
  murs: MurImporte[];
  /** Nombre de paires de traits parallèles reconnues comme murs doubles (même si l'option est décochée) */
  paires: number;
  /** Traits écartés : trop courts ou en double */
  ecartes: number;
}

/** Convertit les traits choisis en murs (mm, axe Y vers le bas, calé à 1 m du coin du plan) ; supprime les doubles et traits trop courts. */
export function mursDepuisDxf(lecture: LectureDxf, o: OptionsImportDxf): MursImportes {
  const k = MM_PAR_UNITE[o.unite];
  const mini = o.longueurMiniMm ?? 100;
  const choisis = lecture.segments.filter((s) => o.couches.has(s.couche));
  if (choisis.length === 0) return { murs: [], ecartes: 0, paires: 0 };
  const minX = Math.min(...choisis.flatMap((s) => [s.a.x, s.b.x]));
  const maxY = Math.max(...choisis.flatMap((s) => [s.a.y, s.b.y]));
  const conv = (q: Point): Point => ({ x: Math.round((q.x - minX) * k) + 1000, y: Math.round((maxY - q.y) * k) + 1000 });
  const vus = new Set<string>();
  const murs: MurImporte[] = [];
  let ecartes = 0;
  for (const s of choisis) {
    const a = conv(s.a);
    const b = conv(s.b);
    if (Math.hypot(b.x - a.x, b.y - a.y) < mini) {
      ecartes++;
      continue;
    }
    const cle = [a, b]
      .map((q) => `${Math.round(q.x / 10)},${Math.round(q.y / 10)}`)
      .sort()
      .join('|');
    if (vus.has(cle)) {
      ecartes++;
      continue;
    }
    vus.add(cle);
    murs.push({ a, b });
  }
  const doubles = fusionnerDoublesTraits(murs);
  if (o.doubleTrait === true) {
    return { murs: doubles.murs, ecartes: ecartes + (murs.length - doubles.murs.length) - 0, paires: doubles.paires };
  }
  return { murs, ecartes, paires: doubles.paires };
}

const EPAISSEUR_MIN_MM = 60;
const EPAISSEUR_MAX_MM = 450;

/**
 * Reconnaît les murs dessinés avec deux traits parallèles (écartés de 6 à 45 cm, qui se recouvrent) : chaque paire devient
 * un seul mur sur son axe, avec l'épaisseur mesurée. Aux angles, le mur est prolongé jusqu'à l'axe du mur voisin.
 */
export function fusionnerDoublesTraits(segments: { a: Point; b: Point }[]): { murs: MurImporte[]; paires: number } {
  const info = segments.map((s) => {
    const L = Math.hypot(s.b.x - s.a.x, s.b.y - s.a.y);
    return { s, L, ux: (s.b.x - s.a.x) / L, uy: (s.b.y - s.a.y) / L };
  });
  const ordre = info.map((_, i) => i).sort((i, j) => (info[j]?.L ?? 0) - (info[i]?.L ?? 0));
  const pris = new Set<number>();
  const res: MurImporte[] = [];
  let paires = 0;
  for (const i of ordre) {
    if (pris.has(i)) continue;
    const A = info[i];
    if (A === undefined) continue;
    const nx = -A.uy;
    const ny = A.ux;
    let meilleur: { j: number; d: number; lo: number; hi: number; ecart: number } | null = null;
    for (const j of ordre) {
      if (j === i || pris.has(j)) continue;
      const B = info[j];
      if (B === undefined) continue;
      if (Math.abs(A.ux * B.uy - A.uy * B.ux) > 0.02) continue;
      const d = (B.s.a.x - A.s.a.x) * nx + (B.s.a.y - A.s.a.y) * ny;
      const dAbs = Math.abs(d);
      if (dAbs < EPAISSEUR_MIN_MM || dAbs > EPAISSEUR_MAX_MM) continue;
      const t1 = (B.s.a.x - A.s.a.x) * A.ux + (B.s.a.y - A.s.a.y) * A.uy;
      const t2 = (B.s.b.x - A.s.a.x) * A.ux + (B.s.b.y - A.s.a.y) * A.uy;
      const lo = Math.min(t1, t2);
      const hi = Math.max(t1, t2);
      const recouvrement = Math.min(hi, A.L) - Math.max(lo, 0);
      if (recouvrement < Math.max(300, 0.4 * Math.min(A.L, hi - lo))) continue;
      if (meilleur === null || dAbs < Math.abs(meilleur.d)) meilleur = { j, d, lo, hi, ecart: recouvrement };
    }
    if (meilleur === null) continue;
    const { j, d, lo, hi } = meilleur;
    const ep = Math.abs(d);
    const o0 = Math.max(lo, 0);
    const o1 = Math.min(hi, A.L);
    // à un angle, un trait dépasse l'autre d'une épaisseur : l'axe s'arrête à l'axe du mur voisin
    const debut = Math.abs(lo) >= 0.7 * ep && Math.abs(lo) <= 1.5 * ep + 30 ? o0 - ep / 2 : o0;
    const fin = Math.abs(hi - A.L) >= 0.7 * ep && Math.abs(hi - A.L) <= 1.5 * ep + 30 ? o1 + ep / 2 : o1;
    const px = nx * (d / 2);
    const py = ny * (d / 2);
    res.push({
      a: { x: Math.round(A.s.a.x + A.ux * debut + px), y: Math.round(A.s.a.y + A.uy * debut + py) },
      b: { x: Math.round(A.s.a.x + A.ux * fin + px), y: Math.round(A.s.a.y + A.uy * fin + py) },
      epaisseurMm: Math.round(ep),
    });
    pris.add(i);
    pris.add(j);
    paires++;
  }
  for (const i of ordre) if (!pris.has(i)) res.push({ ...(info[i] as { s: { a: Point; b: Point } }).s });
  return { murs: res, paires };
}

/** Commandes d'ajout des murs importés sur un étage (une seule étape d'annulation). */
export function commandesImporterDxf(p: Projet, etageId: Id, murs: MurImporte[], epaisseurMm: number): Commande[] {
  if (!(etageId in p.etages)) throw new Error(`Étage inconnu : ${etageId}`);
  if (murs.length > MAX_SEGMENTS_IMPORT) throw new Error(`Trop de traits (${murs.length}) : choisissez moins de couches (maximum ${MAX_SEGMENTS_IMPORT}).`);
  return murs.map((m) => ({ type: 'ajouterMur', mur: { id: genererId('mur'), etageId, a: m.a, b: m.b, epaisseurMm: m.epaisseurMm ?? epaisseurMm } }) as Commande);
}
