import type { Bibliotheque, Symbole } from '../model/symbole.ts';
import type { Element, Extremite, Liaison, Point, Projet } from '../model/types.ts';

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export interface Projection {
  point: Point;
  /** Position le long du segment, de 0 (a) à 1 (b) */
  t: number;
  distance: number;
}

export function projeterSurSegment(p: Point, a: Point, b: Point): Projection {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const brut = l2 === 0 ? 0 : ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2;
  const t = Math.max(0, Math.min(1, brut));
  const point = { x: a.x + t * dx, y: a.y + t * dy };
  return { point, t, distance: distance(p, point) };
}

export function pivoter(p: Point, degres: number): Point {
  const r = (degres * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  return { x: p.x * c - p.y * s, y: p.x * s + p.y * c };
}

/** Position absolue (mm monde) d'un point d'accroche d'un élément posé. */
export function positionPointAccroche(el: Element, symbole: Symbole, pointId: string): Point {
  const pa = symbole.pointsAccroche.find((x) => x.id === pointId);
  if (pa === undefined) {
    throw new Error(`Point d'accroche « ${pointId} » inconnu sur le symbole ${symbole.id}`);
  }
  const r = pivoter({ x: pa.x, y: pa.y }, el.rotationDeg);
  return { x: el.position.x + r.x, y: el.position.y + r.y };
}

/** Calcule la position réelle d'une extrémité : elle suit donc les murs et symboles déplacés. */
export function resoudreExtremite(p: Projet, bib: Bibliotheque, e: Extremite): Point {
  switch (e.type) {
    case 'libre':
      return { x: e.x, y: e.y };
    case 'mur': {
      const mur = p.murs[e.murId];
      if (mur === undefined) throw new Error(`Mur inconnu : ${e.murId}`);
      return { x: mur.a.x + e.t * (mur.b.x - mur.a.x), y: mur.a.y + e.t * (mur.b.y - mur.a.y) };
    }
    case 'symbole': {
      const el = p.elements[e.elementId];
      if (el === undefined) throw new Error(`Élément inconnu : ${e.elementId}`);
      const sym = bib.get(el.symboleId);
      if (sym === undefined) throw new Error(`Symbole inconnu : ${el.symboleId}`);
      return positionPointAccroche(el, sym, e.pointId);
    }
  }
}

export function cheminLiaison(p: Projet, bib: Bibliotheque, l: Liaison): Point[] {
  return [resoudreExtremite(p, bib, l.de), ...l.via, resoudreExtremite(p, bib, l.vers)];
}

export function longueurLiaisonMm(p: Projet, bib: Bibliotheque, l: Liaison): number {
  const chemin = cheminLiaison(p, bib, l);
  let total = 0;
  for (let i = 1; i < chemin.length; i++) {
    const prec = chemin[i - 1];
    const cour = chemin[i];
    if (prec !== undefined && cour !== undefined) total += distance(prec, cour);
  }
  return total;
}
