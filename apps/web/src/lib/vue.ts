// Transformation monde (mm) <-> écran (px). écran = monde * k + (tx, ty).
import type { Point } from '@dessin-rgie/core';

export interface Vue {
  tx: number;
  ty: number;
  /** pixels par millimètre */
  k: number;
}

export const K_MIN = 0.004; // ~ 1 m = 4 px
export const K_MAX = 3; // ~ 1 cm = 30 px

export const limiterK = (k: number): number => Math.min(K_MAX, Math.max(K_MIN, k));

export function ecranVersMonde(v: Vue, sx: number, sy: number): Point {
  return { x: (sx - v.tx) / v.k, y: (sy - v.ty) / v.k };
}

export function mondeVersEcran(v: Vue, p: Point): Point {
  return { x: p.x * v.k + v.tx, y: p.y * v.k + v.ty };
}

/** Zoom en gardant fixe le point de l'écran (sx, sy), typiquement le curseur. */
export function zoomerAutour(v: Vue, sx: number, sy: number, facteur: number): Vue {
  const k = limiterK(v.k * facteur);
  const monde = ecranVersMonde(v, sx, sy);
  return { k, tx: sx - monde.x * k, ty: sy - monde.y * k };
}

export interface Boite {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Vue qui montre toute la boîte (mm monde) dans une zone de largeur × hauteur px. */
export function ajusterA(b: Boite, largeur: number, hauteur: number, margePx = 40): Vue {
  const w = Math.max(b.x1 - b.x0, 1);
  const h = Math.max(b.y1 - b.y0, 1);
  const k = limiterK(
    Math.min((largeur - 2 * margePx) / w, (hauteur - 2 * margePx) / h),
  );
  const cx = (b.x0 + b.x1) / 2;
  const cy = (b.y0 + b.y1) / 2;
  return { k, tx: largeur / 2 - cx * k, ty: hauteur / 2 - cy * k };
}

export interface DebutPincement {
  vue: Vue;
  a: Point;
  b: Point;
}

/** Zoom + déplacement à deux doigts : le point sous le milieu des doigts reste sous les doigts. */
export function pincer(debut: DebutPincement, a: Point, b: Point): Vue {
  const d0 = Math.max(Math.hypot(debut.b.x - debut.a.x, debut.b.y - debut.a.y), 1);
  const d1 = Math.hypot(b.x - a.x, b.y - a.y);
  const m0 = { x: (debut.a.x + debut.b.x) / 2, y: (debut.a.y + debut.b.y) / 2 };
  const m1 = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  const k = limiterK(debut.vue.k * (d1 / d0));
  const monde = ecranVersMonde(debut.vue, m0.x, m0.y);
  return { k, tx: m1.x - monde.x * k, ty: m1.y - monde.y * k };
}

export const VUE_INITIALE: Vue = { tx: 40, ty: 40, k: 0.08 };
