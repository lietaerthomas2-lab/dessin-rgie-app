import type { Id, Piece, Point, Projet } from '../model/types.ts';
import { genererId } from '../model/ids.ts';

/** Pièce trouvée dans le dessin des murs (avant rapprochement avec les pièces déjà nommées). */
export interface PieceDetectee {
  polygone: Point[];
  /** Un point à l'intérieur (étiquette) */
  point: Point;
  /** Surface approximative en m², épaisseur des murs déduite */
  surfaceM2: number;
}

const SURFACE_MIN_MM2 = 0.5e6; // 0,5 m²

const dist = (p: Point, q: Point): number => Math.hypot(p.x - q.x, p.y - q.y);

/** Point dans un polygone (règle pair-impair). */
export function pointDansPolygone(pt: Point, poly: readonly Point[]): boolean {
  let dedans = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i] as Point;
    const b = poly[j] as Point;
    if (a.y > pt.y !== b.y > pt.y && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) dedans = !dedans;
  }
  return dedans;
}

function aireSignee(poly: readonly Point[]): number {
  let s = 0;
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i] as Point;
    const b = poly[(i + 1) % poly.length] as Point;
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

function distanceAuSegment(p: Point, a: Point, b: Point): { d: number; t: number } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const l2 = dx * dx + dy * dy;
  const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
  return { d: Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)), t };
}

/** Point à l'intérieur : le centre de gravité s'il tombe dans la pièce, sinon le milieu de la plus longue corde horizontale. */
function pointInterieur(poly: readonly Point[]): Point {
  let cx = 0;
  let cy = 0;
  let a6 = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i] as Point;
    const q = poly[(i + 1) % poly.length] as Point;
    const f = p.x * q.y - q.x * p.y;
    cx += (p.x + q.x) * f;
    cy += (p.y + q.y) * f;
    a6 += f;
  }
  const centre = a6 === 0 ? (poly[0] as Point) : { x: cx / (3 * a6), y: cy / (3 * a6) };
  if (pointDansPolygone(centre, poly)) return { x: Math.round(centre.x), y: Math.round(centre.y) };
  const xs: number[] = [];
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i] as Point;
    const q = poly[(i + 1) % poly.length] as Point;
    if (p.y > centre.y !== q.y > centre.y) xs.push(p.x + ((centre.y - p.y) / (q.y - p.y)) * (q.x - p.x));
  }
  xs.sort((a, b) => a - b);
  let meilleur = { l: -1, x: centre.x };
  for (let i = 0; i + 1 < xs.length; i += 2) {
    const l = (xs[i + 1] as number) - (xs[i] as number);
    if (l > meilleur.l) meilleur = { l, x: ((xs[i] as number) + (xs[i + 1] as number)) / 2 };
  }
  return { x: Math.round(meilleur.x), y: Math.round(centre.y) };
}

/**
 * Détecte les pièces fermées d'un étage à partir de ses murs : les murs sont découpés là où ils se croisent ou
 * se touchent (tolérance = épaisseur), puis on parcourt les faces du graphe. Les pièces sont triées de haut en bas,
 * puis de gauche à droite.
 */
export function detecterPieces(p: Projet, etageId: Id): PieceDetectee[] {
  const murs = Object.values(p.murs).filter((m) => m.etageId === etageId);
  if (murs.length < 3) return [];
  const epaisseurMoy = murs.reduce((s, m) => s + m.epaisseurMm, 0) / murs.length;
  const tol = Math.max(30, epaisseurMoy / 2);

  // 1. Nœuds fusionnés par tolérance
  const noeuds: Point[] = [];
  const noeud = (q: Point): number => {
    const i = noeuds.findIndex((n) => dist(n, q) <= tol);
    if (i >= 0) return i;
    noeuds.push({ x: q.x, y: q.y });
    return noeuds.length - 1;
  };

  // 2. Découpe de chaque mur aux croisements et aux appuis (T)
  const aretes = new Set<string>();
  const ajouterArete = (u: number, v: number) => {
    if (u !== v) aretes.add(u < v ? `${u}-${v}` : `${v}-${u}`);
  };
  for (const m of murs) {
    const coupes: { t: number; pt: Point }[] = [
      { t: 0, pt: m.a },
      { t: 1, pt: m.b },
    ];
    const dx = m.b.x - m.a.x;
    const dy = m.b.y - m.a.y;
    for (const n of murs) {
      if (n === m) continue;
      for (const e of [n.a, n.b]) {
        const r = distanceAuSegment(e, m.a, m.b);
        if (r.d <= tol && r.t > 0 && r.t < 1) coupes.push({ t: r.t, pt: { x: m.a.x + r.t * dx, y: m.a.y + r.t * dy } });
      }
      const ex = n.b.x - n.a.x;
      const ey = n.b.y - n.a.y;
      const den = dx * ey - dy * ex;
      if (Math.abs(den) > 1e-9) {
        const t = ((n.a.x - m.a.x) * ey - (n.a.y - m.a.y) * ex) / den;
        const u = ((n.a.x - m.a.x) * dy - (n.a.y - m.a.y) * dx) / den;
        if (t > 0 && t < 1 && u > 0 && u < 1) coupes.push({ t, pt: { x: m.a.x + t * dx, y: m.a.y + t * dy } });
      }
    }
    coupes.sort((x, y) => x.t - y.t);
    for (let i = 0; i + 1 < coupes.length; i++) ajouterArete(noeud((coupes[i] as { pt: Point }).pt), noeud((coupes[i + 1] as { pt: Point }).pt));
  }

  // 3. Demi-arêtes triées par angle autour de chaque nœud
  const sortants: Map<number, { vers: number; angle: number }[]> = new Map();
  for (const cle of aretes) {
    const [u, v] = cle.split('-').map(Number) as [number, number];
    const nu = noeuds[u] as Point;
    const nv = noeuds[v] as Point;
    (sortants.get(u) ?? sortants.set(u, []).get(u)!).push({ vers: v, angle: Math.atan2(nv.y - nu.y, nv.x - nu.x) });
    (sortants.get(v) ?? sortants.set(v, []).get(v)!).push({ vers: u, angle: Math.atan2(nu.y - nv.y, nu.x - nv.x) });
  }
  for (const l of sortants.values()) l.sort((a, b) => a.angle - b.angle);

  // 4. Parcours des faces : à l'arrivée en v par (u→v), on repart par l'arête précédente (sens trigonométrique) de (v→u)
  const vues = new Set<string>();
  const resultat: PieceDetectee[] = [];
  for (const [u0, liste] of sortants) {
    for (const premiere of liste) {
      const cle0 = `${u0}>${premiere.vers}`;
      if (vues.has(cle0)) continue;
      const poly: Point[] = [];
      let u = u0;
      let v = premiere.vers;
      let garde = 0;
      while (!vues.has(`${u}>${v}`) && garde++ < 10000) {
        vues.add(`${u}>${v}`);
        poly.push(noeuds[u] as Point);
        const autour = sortants.get(v) ?? [];
        const i = autour.findIndex((e) => e.vers === u);
        const suivant = autour[(i - 1 + autour.length) % autour.length];
        if (suivant === undefined) break;
        u = v;
        v = suivant.vers;
      }
      const aire = aireSignee(poly);
      if (aire <= 0 || poly.length < 3) continue; // face extérieure (ou degénérée)
      let perimetre = 0;
      for (let i = 0; i < poly.length; i++) perimetre += dist(poly[i] as Point, poly[(i + 1) % poly.length] as Point);
      const net = aire - (perimetre * epaisseurMoy) / 2 + (poly.length * epaisseurMoy * epaisseurMoy) / 4;
      if (net < SURFACE_MIN_MM2) continue;
      resultat.push({ polygone: poly, point: pointInterieur(poly), surfaceM2: Math.round(net / 1e4) / 100 });
    }
  }
  return resultat.sort((a, b) => Math.round(a.point.y / 500) - Math.round(b.point.y / 500) || a.point.x - b.point.x);
}

/** Mots que l'on peut proposer pour nommer une pièce */
export const NOMS_PIECES_COURANTS = [
  'Salon', 'Salle à manger', 'Séjour', 'Cuisine', 'Hall', 'Couloir', 'Chambre', 'Salle de bain', 'Salle de douche', 'WC',
  'Bureau', 'Buanderie', 'Cave', 'Garage', 'Grenier', 'Dressing', 'Terrasse', 'Local technique', 'Véranda', 'Atelier',
] as const;

/** Nom proposé d'après ce que contient la pièce (sinon « Pièce n »). */
function nomSelonContenu(p: Projet, d: PieceDetectee): string | null {
  const ids = Object.values(p.elements)
    .filter((e) => pointDansPolygone(e.position, d.polygone))
    .map((e) => e.symboleId);
  const a = (re: RegExp) => ids.some((i) => re.test(i));
  if (a(/cuisiniere|four-electrique|micro-ondes|lave-vaisselle|frigo|congelateur/)) return 'Cuisine';
  if (a(/lave-linge|seche-linge/)) return 'Buanderie';
  if (a(/tableau-repartition|compteur|coffret-branchement/)) return 'Local technique';
  if (a(/chauffe-eau/)) return 'Local technique';
  if (a(/borne-recharge/)) return 'Garage';
  return null;
}

const nomDeBase = (nom: string): string => nom.replace(/\s+\d+$/, '');

/**
 * Met les pièces du projet en accord avec les murs : garde le nom (saisi ou proposé) des pièces qui existent
 * toujours, propose un nom aux nouvelles, retire celles qui n'existent plus. Renvoie le même objet si rien ne change.
 */
export function synchroniserPieces(p: Projet): Projet {
  const nouvelles: Record<Id, Piece> = {};
  let change = false;
  for (const etageId of Object.keys(p.etages)) {
    const detectees = detecterPieces(p, etageId);
    const anciennes = Object.values(p.pieces).filter((x) => x.etageId === etageId);
    const prises = new Set<string>();
    const appariement = new Map<number, Piece>();
    // 1. l'ancien point de la pièce est toujours dans la même pièce (la plus petite qui le contient)
    detectees.forEach((d, i) => {
      const candidates = anciennes.filter((a) => !prises.has(a.id) && a.point !== undefined && pointDansPolygone(a.point, d.polygone));
      const choix = candidates[0];
      if (choix !== undefined) {
        prises.add(choix.id);
        appariement.set(i, choix);
      }
    });
    // 2. sinon : l'ancienne pièce la plus proche (mur déplacé), à moins de 1,5 m
    detectees.forEach((d, i) => {
      if (appariement.has(i)) return;
      let meilleure: Piece | undefined;
      let dmin = 1500;
      for (const a of anciennes) {
        if (prises.has(a.id) || a.point === undefined) continue;
        const dd = dist(a.point, d.point);
        if (dd < dmin) {
          dmin = dd;
          meilleure = a;
        }
      }
      if (meilleure !== undefined) {
        prises.add(meilleure.id);
        appariement.set(i, meilleure);
      }
    });
    // 3. noms proposés aux nouvelles pièces ; les numéros continuent ceux déjà pris
    // (les noms des autres étages comptent aussi : « Pièce 4 » au 1er, pas un second « Pièce 1 »)
    const utilises = new Set([...appariement.values()].map((a) => a.nom));
    for (const x of Object.values(p.pieces)) if (x.etageId !== etageId && x.etageId in p.etages) utilises.add(x.nom);
    for (const x of Object.values(nouvelles)) utilises.add(x.nom);
    const compteurs = new Map<string, number>();
    const prochain = (base: string): string => {
      let n = compteurs.get(base) ?? 0;
      let nom: string;
      do {
        n++;
        nom = `${base} ${n}`;
      } while (utilises.has(nom));
      compteurs.set(base, n);
      utilises.add(nom);
      return nom;
    };
    detectees.forEach((d, i) => {
      const ancienne = appariement.get(i);
      if (ancienne !== undefined) {
        const maj: Piece = { ...ancienne, point: d.point, polygone: d.polygone, surfaceM2: d.surfaceM2 };
        if (JSON.stringify([ancienne.point, ancienne.polygone, ancienne.surfaceM2]) !== JSON.stringify([d.point, d.polygone, d.surfaceM2])) change = true;
        nouvelles[ancienne.id] = maj;
        return;
      }
      const base = nomSelonContenu(p, d);
      let nom: string;
      if (base !== null && !utilises.has(base)) {
        nom = base;
        utilises.add(base);
      } else nom = prochain(base !== null ? nomDeBase(base) : 'Pièce');
      const id = genererId('piece');
      nouvelles[id] = { id, etageId, nom, nomAuto: true, point: d.point, polygone: d.polygone, surfaceM2: d.surfaceM2 };
      change = true;
    });
    if (anciennes.some((a) => !(a.id in nouvelles))) change = true;
  }
  // pièces d'un étage qui n'existe plus : retirées aussi
  if (Object.keys(p.pieces).some((id) => !(id in nouvelles))) change = true;
  if (!change) return p;
  const influences = Object.fromEntries(
    Object.entries(p.influences).map(([id, l]) => {
      if (l.pieceId === undefined || l.pieceId in nouvelles) return [id, l];
      const { pieceId: _perdue, ...sans } = l;
      return [id, sans];
    }),
  );
  return { ...p, pieces: nouvelles, influences };
}

/** La pièce de l'étage qui contient ce point (à défaut, celle dont le contour est à moins de `toleranceMm`). */
export function pieceContenant(p: Projet, etageId: Id, pt: Point, toleranceMm = 400): Piece | undefined {
  const pieces = Object.values(p.pieces).filter((x) => x.etageId === etageId && x.polygone !== undefined);
  const dedans = pieces.find((x) => pointDansPolygone(pt, x.polygone as Point[]));
  if (dedans !== undefined) return dedans;
  let meilleure: Piece | undefined;
  let dmin = toleranceMm;
  for (const x of pieces) {
    const poly = x.polygone as Point[];
    for (let i = 0; i < poly.length; i++) {
      const r = distanceAuSegment(pt, poly[i] as Point, poly[(i + 1) % poly.length] as Point);
      if (r.d < dmin) {
        dmin = r.d;
        meilleure = x;
      }
    }
  }
  return meilleure;
}
