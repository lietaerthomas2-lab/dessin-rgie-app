import type { Commande } from '../commands/commandes.ts';
import type { Id, Mur, Point, Projet } from '../model/types.ts';
import { longueurDuMur } from './ouverture.ts';

const meme = (p: Point, q: Point): boolean => Math.abs(p.x - q.x) < 1e-6 && Math.abs(p.y - q.y) < 1e-6;
const rond = (n: number): number => Math.round(n * 10) / 10;

/**
 * Commandes pour déplacer un mur, allonger/raccourcir une extrémité ou le faire pivoter, en emmenant
 * avec lui ses portes/fenêtres/baies et les symboles posés contre lui.
 * - une seule extrémité bouge : le reste garde sa distance à l'extrémité qui ne bouge pas ;
 * - les deux bougent (déplacement du mur) : tout suit.
 * Renvoie [] si rien ne change.
 */
export function commandesDeplacerMur(p: Projet, murId: Id, a: Point, b: Point): Commande[] {
  const mur = p.murs[murId];
  if (mur === undefined) return [];
  const aBouge = !meme(mur.a, a);
  const bBouge = !meme(mur.b, b);
  if (!aBouge && !bBouge) return [];

  const ancienneLongueur = longueurDuMur(mur) || 1;
  const nouveauMur = { ...mur, a, b };
  const nouvelleLongueur = longueurDuMur(nouveauMur) || 1;
  const ux0 = (mur.b.x - mur.a.x) / ancienneLongueur;
  const uy0 = (mur.b.y - mur.a.y) / ancienneLongueur;
  const ux1 = (b.x - a.x) / nouvelleLongueur;
  const uy1 = (b.y - a.y) / nouvelleLongueur;
  const deltaAngle = (Math.atan2(uy1, ux1) - Math.atan2(uy0, ux0)) * (180 / Math.PI);

  /** Nouvelle abscisse d'un point d'abscisse `s` (depuis a) selon l'extrémité qui reste fixe. */
  const nouvelleAbscisse = (s: number): number => {
    if (aBouge && !bBouge) return s + (nouvelleLongueur - ancienneLongueur);
    if (bBouge && !aBouge) return s;
    return Math.abs(nouvelleLongueur - ancienneLongueur) < 1e-6 ? s : (s * nouvelleLongueur) / ancienneLongueur;
  };

  const ouvertures = Object.values(p.ouvertures).filter((o) => o.murId === murId);
  const decalage = nouvelleAbscisse(0);
  const commandesOuvertures: Commande[] = [...ouvertures]
    .sort((x, y) => (decalage > 0 ? y.distanceMm - x.distanceMm : x.distanceMm - y.distanceMm))
    .map((o): Commande => ({ type: 'deplacerOuverture', id: o.id, distanceMm: rond(nouvelleAbscisse(o.distanceMm)) }))
    .filter((c) => c.type === 'deplacerOuverture' && c.distanceMm !== ouvertures.find((o) => o.id === c.id)?.distanceMm);

  const commandesElements: Commande[] = [];
  for (const el of Object.values(p.elements)) {
    if (el.murId !== murId) continue;
    const dx = el.position.x - mur.a.x;
    const dy = el.position.y - mur.a.y;
    const s = dx * ux0 + dy * uy0;
    const d = -dx * uy0 + dy * ux0; // décalage perpendiculaire (normale (-uy, ux))
    const s2 = Math.min(nouvelleLongueur, Math.max(0, nouvelleAbscisse(s)));
    commandesElements.push({
      type: 'deplacerElement',
      id: el.id,
      position: { x: rond(a.x + ux1 * s2 - uy1 * d), y: rond(a.y + uy1 * s2 + ux1 * d) },
      rotationDeg: el.rotationDeg + deltaAngle,
      murId,
    });
  }

  const deplacer: Commande = { type: 'deplacerMur', id: murId, a, b };
  const ordre =
    nouvelleLongueur >= ancienneLongueur
      ? [deplacer, ...commandesOuvertures, ...commandesElements]
      : [...commandesOuvertures, deplacer, ...commandesElements];
  return ordre;
}

/** Distance (mm) en dessous de laquelle deux extrémités de murs comptent pour un même coin. */
const TOLERANCE_COIN_MM = 2;
const LONGUEUR_MIN_LIEE_MM = 50;

/**
 * Comme `commandesDeplacerMur`, mais les murs du même étage qui partageaient un coin avec les
 * extrémités déplacées suivent : leur extrémité commune bouge avec lui (portes et symboles
 * de ces murs suivent aussi). Un mur voisin qui deviendrait trop court reste en place.
 */
export function commandesDeplacerMurLie(p: Projet, murId: Id, a: Point, b: Point): Commande[] {
  const mur = p.murs[murId];
  if (mur === undefined) return [];
  const principal = commandesDeplacerMur(p, murId, a, b);
  if (principal.length === 0) return [];
  const proche = (u: Point, v: Point): boolean => Math.hypot(u.x - v.x, u.y - v.y) <= TOLERANCE_COIN_MM;
  const aBouge = !meme(mur.a, a);
  const bBouge = !meme(mur.b, b);
  const suites: Commande[] = [];
  for (const autre of Object.values(p.murs)) {
    if (autre.id === murId || autre.etageId !== mur.etageId) continue;
    let na = autre.a;
    let nb = autre.b;
    if (aBouge && proche(autre.a, mur.a)) na = a;
    else if (bBouge && proche(autre.a, mur.b)) na = b;
    if (aBouge && proche(autre.b, mur.a)) nb = a;
    else if (bBouge && proche(autre.b, mur.b)) nb = b;
    if (meme(na, autre.a) && meme(nb, autre.b)) continue;
    if (Math.hypot(nb.x - na.x, nb.y - na.y) < LONGUEUR_MIN_LIEE_MM) continue;
    suites.push(...commandesDeplacerMur(p, autre.id, na, nb));
  }
  return [...principal, ...suites];
}

/** Nouvelle extrémité `b` pour donner au mur la longueur demandée (a reste en place). */
export function extremiteALongueur(p: Projet, murId: Id, longueurMm: number): Point | null {
  const mur = p.murs[murId];
  if (mur === undefined) return null;
  const l = longueurDuMur(mur);
  if (l === 0 || !(longueurMm > 0)) return null;
  return {
    x: Math.round(mur.a.x + ((mur.b.x - mur.a.x) / l) * longueurMm),
    y: Math.round(mur.a.y + ((mur.b.y - mur.a.y) / l) * longueurMm),
  };
}

/** Un objet du plan désigné pour une action de groupe (déplacer, pivoter, supprimer). */
export interface CleObjet {
  type: 'element' | 'mur' | 'ouverture' | 'escalier';
  id: Id;
}

/** Centre (moyenne des points de référence) d'un groupe d'objets. */
export function centreDuGroupe(p: Projet, cles: CleObjet[]): Point {
  const pts: Point[] = [];
  for (const c of cles) {
    if (c.type === 'mur') {
      const m = p.murs[c.id];
      if (m !== undefined) pts.push(m.a, m.b);
    } else if (c.type === 'element') {
      const e = p.elements[c.id];
      if (e !== undefined) pts.push(e.position);
    } else if (c.type === 'escalier') {
      const e = p.escaliers[c.id];
      if (e !== undefined) pts.push(e.position);
    }
  }
  if (pts.length === 0) return { x: 0, y: 0 };
  const xs = pts.map((q) => q.x);
  const ys = pts.map((q) => q.y);
  return { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
}

/** Boîte englobante des points de référence d'un groupe (null si le groupe est vide). */
export function boiteDuGroupe(p: Projet, cles: CleObjet[]): { min: Point; max: Point } | null {
  const pts: Point[] = [];
  for (const c of cles) {
    if (c.type === 'mur') {
      const m = p.murs[c.id];
      if (m !== undefined) pts.push(m.a, m.b);
    } else if (c.type === 'element') {
      const e = p.elements[c.id];
      if (e !== undefined) pts.push(e.position);
    } else if (c.type === 'escalier') {
      const e = p.escaliers[c.id];
      if (e !== undefined) pts.push(e.position);
    }
  }
  if (pts.length === 0) return null;
  const xs = pts.map((q) => q.x);
  const ys = pts.map((q) => q.y);
  return { min: { x: Math.min(...xs), y: Math.min(...ys) }, max: { x: Math.max(...xs), y: Math.max(...ys) } };
}

/** Homothétie de centre `centre` et de rapport `k` (résultat arrondi au mm). */
export function homothetie(centre: Point, k: number): (q: Point) => Point {
  return (q) => ({ x: Math.round(centre.x + k * (q.x - centre.x)), y: Math.round(centre.y + k * (q.y - centre.y)) });
}

/**
 * Commandes qui appliquent une même transformation (translation ou rotation) à un groupe :
 * `f` transforme un point, `deltaDeg` est l'angle ajouté aux objets orientés.
 * Les portes/fenêtres suivent leur mur ; les symboles posés contre un mur sélectionné aussi.
 */
export function commandesTransformerGroupe(
  p: Projet,
  cles: CleObjet[],
  f: (q: Point) => Point,
  deltaDeg: number,
  /** Rapport d'échelle : agrandit aussi les escaliers (les symboles gardent leur taille) */
  facteur = 1,
): Commande[] {
  const murs = new Set(cles.filter((c) => c.type === 'mur' && c.id in p.murs).map((c) => c.id));
  const commandes: Commande[] = [];
  for (const id of murs) {
    const m = p.murs[id];
    if (m !== undefined) commandes.push(...commandesDeplacerMur(p, id, f(m.a), f(m.b)));
  }
  for (const c of cles) {
    if (c.type === 'element') {
      const e = p.elements[c.id];
      if (e === undefined || (e.murId !== undefined && murs.has(e.murId))) continue;
      const q = f(e.position);
      commandes.push({
        type: 'deplacerElement',
        id: e.id,
        position: { x: Math.round(q.x), y: Math.round(q.y) },
        rotationDeg: e.rotationDeg + deltaDeg,
        murId: null,
      });
    } else if (c.type === 'escalier') {
      const e = p.escaliers[c.id];
      if (e === undefined) continue;
      const q = f(e.position);
      commandes.push({
        type: 'deplacerEscalier',
        id: e.id,
        position: { x: Math.round(q.x), y: Math.round(q.y) },
        rotationDeg: e.rotationDeg + deltaDeg,
      });
      if (facteur !== 1) {
        commandes.push({
          type: 'modifierEscalier',
          id: e.id,
          patch: { largeurMm: Math.max(300, Math.round(e.largeurMm * facteur)), longueurMm: Math.max(300, Math.round(e.longueurMm * facteur)) },
        });
      }
    }
  }
  return commandes;
}

/** Commandes de suppression d'un groupe (les ouvertures d'un mur supprimé partent avec lui). */
export function commandesSupprimerGroupe(p: Projet, cles: CleObjet[]): Commande[] {
  const murs = new Set(cles.filter((c) => c.type === 'mur').map((c) => c.id));
  const commandes: Commande[] = [];
  for (const c of cles) {
    if (c.type === 'ouverture') {
      const o = p.ouvertures[c.id];
      if (o !== undefined && !murs.has(o.murId)) commandes.push({ type: 'supprimerOuverture', id: c.id });
    } else if (c.type === 'element' && c.id in p.elements) commandes.push({ type: 'supprimerElement', id: c.id });
    else if (c.type === 'escalier' && c.id in p.escaliers) commandes.push({ type: 'supprimerEscalier', id: c.id });
  }
  for (const id of murs) if (id in p.murs) commandes.push({ type: 'supprimerMur', id });
  return commandes;
}

/** Rotation de 90° (sens horaire à l'écran si `quart` = 1) autour d'un centre. */
export function rotationQuart(centre: Point, quart: 1 | -1): (q: Point) => Point {
  return (q) => ({
    x: centre.x - quart * (q.y - centre.y),
    y: centre.y + quart * (q.x - centre.x),
  });
}

/**
 * Contour d'un mur (4 points) avec jonctions propres. À chaque extrémité, les autres murs qui y arrivent
 * sont triés par angle ; chaque côté du mur est coupé en onglet avec son voisin angulaire (2 murs : angle
 * quelconque ; 3 murs ou plus : en T, en croix, en étoile). Murs alignés : coupe franche. Extrémité libre,
 * murs superposés ou pointe trop longue : bout carré (prolongé d'une demi-épaisseur).
 * `epaisseur` permet d'imposer une épaisseur minimale d'affichage (zoom arrière).
 */
export function contourMur(murs: readonly Mur[], m: Mur, epaisseur: (x: Mur) => number = (x) => x.epaisseurMm): Point[] {
  const dx = m.b.x - m.a.x;
  const dy = m.b.y - m.a.y;
  const L = Math.hypot(dx, dy);
  if (L < 1e-9) return [m.a, m.b];
  const d = { x: dx / L, y: dy / L };
  const nd = { x: -d.y, y: d.x };
  const h = epaisseur(m) / 2;
  const proche = (p: Point, q: Point): boolean => Math.abs(p.x - q.x) < 2 && Math.abs(p.y - q.y) < 2;
  const memeEtage = murs.filter((n) => n.id !== m.id && n.etageId === m.etageId);

  /** Coin du côté `sd` (±1 par rapport à nd) à l'extrémité P ; `fin` = true pour b. */
  const coin = (P: Point, fin: boolean, sd: number): Point => {
    const u = fin ? { x: -d.x, y: -d.y } : d; // de P vers l'intérieur du mur
    const carre: Point = { x: P.x + sd * nd.x * h - u.x * h, y: P.y + sd * nd.y * h - u.y * h };
    const plat: Point = { x: P.x + sd * nd.x * h, y: P.y + sd * nd.y * h };
    // voisins arrivant en P, avec leur angle (antihoraire) par rapport à u, dans ]0, 2π[
    const voisins: { n: Mur; v: Point; ang: number }[] = [];
    for (const n of memeEtage) {
      if (!proche(n.a, P) && !proche(n.b, P)) continue;
      const autre = proche(n.a, P) ? n.b : n.a;
      const lv = Math.hypot(autre.x - P.x, autre.y - P.y);
      if (lv < 1e-9) continue;
      const v = { x: (autre.x - P.x) / lv, y: (autre.y - P.y) / lv };
      let ang = Math.atan2(u.x * v.y - u.y * v.x, u.x * v.x + u.y * v.y);
      if (ang < 0) ang += 2 * Math.PI;
      voisins.push({ n, v, ang });
    }
    if (voisins.length === 0) {
      // Extrémité posée au milieu d'un autre mur (T) : on prolonge les bords jusqu'à l'axe de ce mur,
      // sans quoi un mur oblique laisse des triangles vides contre le mur traversant.
      for (const n of memeEtage) {
        const ex = n.b.x - n.a.x;
        const ey = n.b.y - n.a.y;
        const ln = Math.hypot(ex, ey);
        if (ln < 1e-9) continue;
        const w = { x: ex / ln, y: ey / ln };
        const t0 = (P.x - n.a.x) * w.x + (P.y - n.a.y) * w.y;
        const dist = Math.abs((P.x - n.a.x) * w.y - (P.y - n.a.y) * w.x);
        if (dist >= 2 || t0 <= 2 || t0 >= ln - 2) continue;
        const croixW = u.x * w.y - u.y * w.x;
        if (Math.abs(croixW) < 0.02) continue; // parallèles : bout carré
        // bord du mur : Q + s*u ; axe du mur traversant : P + r*w  → s = ((P - Q) × w) / (u × w)
        const Q = { x: P.x + sd * nd.x * h, y: P.y + sd * nd.y * h };
        const s = ((P.x - Q.x) * w.y - (P.y - Q.y) * w.x) / croixW;
        const pt = { x: Q.x + s * u.x, y: Q.y + s * u.y };
        if (Math.hypot(pt.x - P.x, pt.y - P.y) > 4 * (h + epaisseur(n) / 2)) continue;
        return pt;
      }
      return carre;
    }
    const nu = { x: -u.y, y: u.x };
    const sideU = fin ? -sd : sd; // +1 : côté gauche de u
    // côté gauche : voisin d'angle le plus petit ; côté droit : voisin d'angle le plus grand
    const choisi = voisins.reduce((a, b) => ((sideU > 0 ? b.ang < a.ang : b.ang > a.ang) ? b : a));
    const { n, v } = choisi;
    const croix = u.x * v.y - u.y * v.x;
    if (Math.abs(croix) < 0.02) return choisi.ang > Math.PI / 2 && choisi.ang < (3 * Math.PI) / 2 ? plat : carre; // aligné / superposé
    const hn = epaisseur(n) / 2;
    const nv = { x: -v.y, y: v.x };
    const p1 = { x: P.x + sideU * nu.x * h, y: P.y + sideU * nu.y * h };
    const p2 = { x: P.x - sideU * nv.x * hn, y: P.y - sideU * nv.y * hn };
    const s = ((p2.x - p1.x) * v.y - (p2.y - p1.y) * v.x) / croix;
    const pt = { x: p1.x + s * u.x, y: p1.y + s * u.y };
    if (Math.hypot(pt.x - P.x, pt.y - P.y) > 4 * (h + hn)) return carre; // pointe trop longue
    return pt;
  };

  return [coin(m.a, false, 1), coin(m.b, true, 1), coin(m.b, true, -1), coin(m.a, false, -1)];
}
