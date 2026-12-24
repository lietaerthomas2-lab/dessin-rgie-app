import type { Commande } from '../commands/commandes.ts';
import { genererId } from '../model/ids.ts';
import type { Id, Point } from '../model/types.ts';

/**
 * Points d'un arc de cercle qui part de `p1`, passe par `p2` et finit en `p3`.
 * L'arc est découpé en segments d'au plus `pasDeg` degrés (7,5° par défaut : une flèche de moins de 1 % du rayon).
 * Trois points alignés donnent simplement le segment p1 → p3.
 */
export function pointsArc(p1: Point, p2: Point, p3: Point, pasDeg = 7.5): Point[] {
  const d = 2 * (p1.x * (p2.y - p3.y) + p2.x * (p3.y - p1.y) + p3.x * (p1.y - p2.y));
  const a = { x: Math.round(p1.x), y: Math.round(p1.y) };
  const z = { x: Math.round(p3.x), y: Math.round(p3.y) };
  if (Math.abs(d) < 1e-6) return [a, z];
  const s1 = p1.x * p1.x + p1.y * p1.y;
  const s2 = p2.x * p2.x + p2.y * p2.y;
  const s3 = p3.x * p3.x + p3.y * p3.y;
  const cx = (s1 * (p2.y - p3.y) + s2 * (p3.y - p1.y) + s3 * (p1.y - p2.y)) / d;
  const cy = (s1 * (p3.x - p2.x) + s2 * (p1.x - p3.x) + s3 * (p2.x - p1.x)) / d;
  const r = Math.hypot(p1.x - cx, p1.y - cy);
  const tourPlein = 2 * Math.PI;
  const norme = (x: number) => ((x % tourPlein) + tourPlein) % tourPlein;
  const a1 = Math.atan2(p1.y - cy, p1.x - cx);
  const a2 = Math.atan2(p2.y - cy, p2.x - cx);
  const a3 = Math.atan2(p3.y - cy, p3.x - cx);
  const s13 = norme(a3 - a1);
  const s12 = norme(a2 - a1);
  // on tourne dans le sens qui passe par p2
  const balayage = s12 <= s13 ? s13 : -(tourPlein - s13);
  const n = Math.max(2, Math.ceil(Math.abs(balayage) / ((pasDeg * Math.PI) / 180)));
  const pts: Point[] = [a];
  for (let i = 1; i < n; i++) {
    const ang = a1 + (balayage * i) / n;
    pts.push({ x: Math.round(cx + r * Math.cos(ang)), y: Math.round(cy + r * Math.sin(ang)) });
  }
  pts.push(z);
  return pts.filter((q, i) => i === 0 || q.x !== (pts[i - 1] as Point).x || q.y !== (pts[i - 1] as Point).y);
}

/** Commandes qui créent un mur en arc de cercle : une suite de petits murs qui partagent un `arcId`. */
export function commandesMursArc(etageId: Id, p1: Point, p2: Point, p3: Point, epaisseurMm: number): Commande[] {
  const pts = pointsArc(p1, p2, p3);
  const arcId = genererId('arc');
  const commandes: Commande[] = [];
  for (let i = 1; i < pts.length; i++) {
    commandes.push({
      type: 'ajouterMur',
      mur: { id: genererId('mur'), etageId, a: pts[i - 1] as Point, b: pts[i] as Point, epaisseurMm, ...(pts.length > 2 && { arcId }) },
    });
  }
  return commandes;
}
