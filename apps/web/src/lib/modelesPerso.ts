// Pièces types personnelles : on dessine ou retouche une pièce sur le plan, puis on l'enregistre comme modèle
// (nouveau, ou en remplacement d'un modèle fourni). Les modèles sont enregistrés dans le projet.
import { genererId } from '@dessin-rgie/core';
import type { Commande, Element as ElementPlan, Id, ModelePieceSauve, Mur, Ouverture, Point, Projet } from '@dessin-rgie/core';

export type ModeleSauve = ModelePieceSauve;

export type CleSel = { type: 'element' | 'ouverture' | 'escalier' | 'mur'; id: Id };

/** Fige la sélection (murs + ouvertures + symboles) en modèle, positions relatives au coin haut-gauche des murs. */
export function modeleDepuisSelection(projet: Projet, cles: CleSel[], nom: string, cle: string, remplace?: string): ModeleSauve | null {
  const murs = cles.filter((c) => c.type === 'mur').map((c) => projet.murs[c.id]).filter((m): m is Mur => m !== undefined);
  if (murs.length === 0) return null;
  const xs = murs.flatMap((m) => [m.a.x, m.b.x]);
  const ys = murs.flatMap((m) => [m.a.y, m.b.y]);
  const x0 = Math.min(...xs);
  const y0 = Math.min(...ys);
  const rel = (p: Point): Point => ({ x: Math.round(p.x - x0), y: Math.round(p.y - y0) });
  const index = new Map(murs.map((m, i) => [m.id, i] as const));
  const ouvertures = cles
    .filter((c) => c.type === 'ouverture')
    .map((c) => projet.ouvertures[c.id])
    .filter((o): o is Ouverture => o !== undefined && index.has(o.murId))
    .map((o) => {
      const { id: _i, etageId: _e, murId, ...reste } = o;
      return { ...reste, mur: index.get(murId) as number };
    });
  const elements = cles
    .filter((c) => c.type === 'element')
    .map((c) => projet.elements[c.id])
    .filter((e): e is ElementPlan => e !== undefined)
    .map((e) => ({
      symboleId: e.symboleId,
      position: rel(e.position),
      rotationDeg: e.rotationDeg,
      hauteurCm: e.hauteurCm,
      ...(e.murId !== undefined && index.has(e.murId) && { mur: index.get(e.murId) as number }),
    }));
  return {
    cle,
    nom,
    ...(remplace !== undefined && { remplace }),
    largeurMm: Math.round(Math.max(...xs) - x0),
    profondeurMm: Math.round(Math.max(...ys) - y0),
    murs: murs.map((m) => ({ a: rel(m.a), b: rel(m.b), epaisseurMm: m.epaisseurMm })),
    ouvertures,
    elements,
  };
}

/** Commandes qui recréent le modèle avec son coin haut-gauche en `origine`. */
export function commandesModeleSauve(etageId: Id, m: ModeleSauve, origine: Point): { commandes: Commande[]; murs: Id[]; ouvertures: Id[]; elements: Id[] } {
  const ox = Math.round(origine.x);
  const oy = Math.round(origine.y);
  const dec = (p: Point): Point => ({ x: p.x + ox, y: p.y + oy });
  const commandes: Commande[] = [];
  const idsMurs = m.murs.map(() => genererId('mur'));
  m.murs.forEach((mu, i) => commandes.push({ type: 'ajouterMur', mur: { id: idsMurs[i] as Id, etageId, a: dec(mu.a), b: dec(mu.b), epaisseurMm: mu.epaisseurMm } }));
  const ouvertures: Id[] = [];
  for (const o of m.ouvertures) {
    const { mur, ...reste } = o;
    const id = genererId('ouv');
    ouvertures.push(id);
    commandes.push({ type: 'ajouterOuverture', ouverture: { ...reste, id, etageId, murId: idsMurs[mur] as Id } });
  }
  const elements: Id[] = [];
  for (const e of m.elements) {
    const id = genererId('el');
    elements.push(id);
    commandes.push({
      type: 'ajouterElement',
      element: { id, etageId, symboleId: e.symboleId, position: dec(e.position), rotationDeg: e.rotationDeg, hauteurCm: e.hauteurCm, ...(e.mur !== undefined && { murId: idsMurs[e.mur] as Id }) },
    });
  }
  return { commandes, murs: idsMurs, ouvertures, elements };
}
