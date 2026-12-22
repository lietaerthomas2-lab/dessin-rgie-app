import type { Point } from '../model/types.ts';
import type { MurImporte } from './dxf.ts';

/** Image en niveaux de gris (0 = noir, 255 = blanc), ligne par ligne. */
export interface ImageGris {
  largeur: number;
  hauteur: number;
  gris: ArrayLike<number>;
}

export interface OptionsDetection {
  /** Un pixel plus sombre que ce seuil est considéré comme du trait (0-255) */
  seuil: number;
  /** Épaisseur minimale d'un mur en pixels : en dessous, c'est une cote, une hachure ou du bruit */
  epaisseurMinPx: number;
  /** Épaisseur maximale en pixels (au-delà : aplat noir, pas un mur) */
  epaisseurMaxPx: number;
  /** Longueur minimale d'un mur en pixels */
  longueurMinPx: number;
}

export interface MurPixels {
  a: Point;
  b: Point;
  epaisseurPx: number;
}

/** Seuil automatique (méthode d'Otsu) : sépare le fond clair du trait sombre. */
export function seuilOtsu(img: ImageGris): number {
  const h = new Array<number>(256).fill(0);
  const n = img.largeur * img.hauteur;
  for (let i = 0; i < n; i++) h[Math.max(0, Math.min(255, Math.round(img.gris[i] ?? 255)))]!++;
  let somme = 0;
  for (let t = 0; t < 256; t++) somme += t * (h[t] ?? 0);
  let sb = 0;
  let wb = 0;
  let maxi = 0;
  let seuil = 128;
  for (let t = 0; t < 256; t++) {
    wb += h[t] ?? 0;
    if (wb === 0) continue;
    const wf = n - wb;
    if (wf === 0) break;
    sb += t * (h[t] ?? 0);
    const mb = sb / wb;
    const mf = (somme - sb) / wf;
    const v = wb * wf * (mb - mf) * (mb - mf);
    if (v > maxi) {
      maxi = v;
      seuil = t;
    }
  }
  // les pixels strictement plus sombres que le seuil sont du trait : on prend la première valeur de la classe claire
  return seuil + 1;
}

interface Rect {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  vivant: boolean;
}

/** Bandes sombres horizontales d'au moins `longueurMin` de long et d'épaisseur dans [epMin, epMax]. */
function bandes(sombre: (x: number, y: number) => boolean, L: number, H: number, o: OptionsDetection): Rect[] {
  const fin: Rect[] = [];
  let actifs: Rect[] = [];
  for (let y = 0; y <= H; y++) {
    const runs: [number, number][] = [];
    if (y < H) {
      let x = 0;
      while (x < L) {
        if (!sombre(x, y)) {
          x++;
          continue;
        }
        const d = x;
        while (x < L && sombre(x, y)) x++;
        if (x - d >= o.longueurMinPx) runs.push([d, x - 1]);
      }
    }
    const suivants: Rect[] = [];
    const pris = new Set<Rect>();
    for (const [d, f] of runs) {
      const r = actifs.find((a) => !pris.has(a) && Math.abs(a.x0 - d) <= Math.max(3, o.epaisseurMaxPx / 2) && Math.abs(a.x1 - f) <= Math.max(3, o.epaisseurMaxPx / 2));
      if (r !== undefined) {
        pris.add(r);
        r.y1 = y;
        r.x0 = Math.min(r.x0, d);
        r.x1 = Math.max(r.x1, f);
        suivants.push(r);
      } else suivants.push({ x0: d, x1: f, y0: y, y1: y, vivant: true });
    }
    for (const a of actifs) if (!pris.has(a)) fin.push(a);
    actifs = suivants;
  }
  return fin.filter((r) => {
    const ep = r.y1 - r.y0 + 1;
    return ep >= o.epaisseurMinPx && ep <= o.epaisseurMaxPx && r.x1 - r.x0 + 1 >= o.longueurMinPx;
  });
}

/**
 * Cherche les murs droits (horizontaux et verticaux) d'un plan scanné ou photographié bien à plat :
 * bandes sombres assez épaisses et assez longues. Les traits fins (cotes, meubles, texte) sont ignorés.
 * Les extrémités sont ensuite raccordées aux murs voisins pour fermer les angles.
 */
export function detecterMurs(img: ImageGris, o: OptionsDetection): MurPixels[] {
  const { largeur: L, hauteur: H, gris } = img;
  const sombre = (x: number, y: number) => (gris[y * L + x] ?? 255) < o.seuil;
  const hori = bandes(sombre, L, H, o).map((r): MurPixels => ({ a: { x: r.x0, y: (r.y0 + r.y1) / 2 }, b: { x: r.x1, y: (r.y0 + r.y1) / 2 }, epaisseurPx: r.y1 - r.y0 + 1 }));
  const vert = bandes((y, x) => sombre(x, y), H, L, o).map((r): MurPixels => ({ a: { x: (r.y0 + r.y1) / 2, y: r.x0 }, b: { x: (r.y0 + r.y1) / 2, y: r.x1 }, epaisseurPx: r.y1 - r.y0 + 1 }));
  // raccord des angles : une extrémité va jusqu'à l'axe du mur perpendiculaire voisin
  const tol = (o.epaisseurMaxPx + 2) * 1.2;
  for (const h of hori) {
    for (const k of ['a', 'b'] as const) {
      const p = h[k];
      const v = vert.find((w) => Math.abs(w.a.x - p.x) <= tol + w.epaisseurPx / 2 && p.y >= w.a.y - tol && p.y <= w.b.y + tol);
      if (v !== undefined) h[k] = { x: v.a.x, y: p.y };
    }
  }
  for (const v of vert) {
    for (const k of ['a', 'b'] as const) {
      const p = v[k];
      const h = hori.find((w) => Math.abs(w.a.y - p.y) <= tol + w.epaisseurPx / 2 && p.x >= Math.min(w.a.x, w.b.x) - tol && p.x <= Math.max(w.a.x, w.b.x) + tol);
      if (h !== undefined) v[k] = { x: p.x, y: h.a.y };
    }
  }
  return [...hori, ...vert].filter((m) => Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y) >= o.longueurMinPx);
}

/** Convertit des murs en pixels en murs en mm : échelle donnée, coin en haut à gauche calé à (1000, 1000). */
export function mursImageEnMm(murs: MurPixels[], mmParPixel: number): MurImporte[] {
  if (!(mmParPixel > 0)) throw new Error("L'échelle doit être strictement positive.");
  if (murs.length === 0) return [];
  const x0 = Math.min(...murs.flatMap((m) => [m.a.x, m.b.x]));
  const y0 = Math.min(...murs.flatMap((m) => [m.a.y, m.b.y]));
  const c = (p: Point): Point => ({ x: Math.round(1000 + (p.x - x0) * mmParPixel), y: Math.round(1000 + (p.y - y0) * mmParPixel) });
  return murs.map((m) => ({ a: c(m.a), b: c(m.b), epaisseurMm: Math.max(50, Math.round(m.epaisseurPx * mmParPixel)) }));
}

/** Échelle (mm par pixel) à partir de deux points cliqués sur l'image et de la distance réelle qui les sépare. */
export function echelleDepuisDistance(a: Point, b: Point, distanceMm: number): number {
  const d = Math.hypot(b.x - a.x, b.y - a.y);
  if (d < 1 || !(distanceMm > 0)) throw new Error('Cliquez deux points distincts et indiquez la distance réelle.');
  return distanceMm / d;
}
