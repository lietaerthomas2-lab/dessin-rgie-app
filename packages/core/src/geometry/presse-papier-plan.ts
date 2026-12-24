import type { Commande } from '../commands/commandes.ts';
import { appliquer } from '../commands/commandes.ts';
import { genererId } from '../model/ids.ts';
import type { Element, Escalier, Id, Mur, Ouverture, Point, Projet } from '../model/types.ts';
import { commandesDeplacerMur } from './murs.ts';
import type { CleObjet } from './murs.ts';

/** Copie d'une sélection du plan : les portes/fenêtres et les symboles posés contre un mur copié partent avec lui. */
export interface PressePapierPlan {
  murs: Mur[];
  ouvertures: Ouverture[];
  elements: Element[];
  escaliers: Escalier[];
}

export const presseVide = (): PressePapierPlan => ({ murs: [], ouvertures: [], elements: [], escaliers: [] });
export const presseEstVide = (c: PressePapierPlan): boolean => c.murs.length + c.ouvertures.length + c.elements.length + c.escaliers.length === 0;

export function copierPlan(p: Projet, cles: CleObjet[]): PressePapierPlan {
  const murIds = new Set(cles.filter((c) => c.type === 'mur' && c.id in p.murs).map((c) => c.id));
  const ouvIds = new Set(cles.filter((c) => c.type === 'ouverture').map((c) => c.id));
  const elIds = new Set(cles.filter((c) => c.type === 'element').map((c) => c.id));
  const escIds = new Set(cles.filter((c) => c.type === 'escalier').map((c) => c.id));
  for (const o of Object.values(p.ouvertures)) if (murIds.has(o.murId)) ouvIds.add(o.id);
  for (const e of Object.values(p.elements)) if (e.murId !== undefined && murIds.has(e.murId)) elIds.add(e.id);
  return {
    murs: [...murIds].map((id) => p.murs[id]).filter((m): m is Mur => m !== undefined),
    // une porte dont le mur n'est pas copié n'a nulle part où aller
    ouvertures: [...ouvIds].map((id) => p.ouvertures[id]).filter((o): o is Ouverture => o !== undefined && murIds.has(o.murId)),
    elements: [...elIds].map((id) => p.elements[id]).filter((e): e is Element => e !== undefined),
    escaliers: [...escIds].map((id) => p.escaliers[id]).filter((e): e is Escalier => e !== undefined),
  };
}

const decale = (q: Point, d: Point): Point => ({ x: Math.round(q.x + d.x), y: Math.round(q.y + d.y) });

/**
 * Commandes de collage sur l'étage `etageId`, décalé de `delta`. Les objets reçoivent de nouveaux identifiants ;
 * les symboles collés ne sont rattachés à aucun circuit (on les affecte ensuite).
 * Renvoie aussi les clés des nouveaux objets, pour les sélectionner après le collage.
 */
export function commandesCollerPlan(c: PressePapierPlan, etageId: Id, delta: Point): { commandes: Commande[]; cles: CleObjet[] } {
  const commandes: Commande[] = [];
  const cles: CleObjet[] = [];
  const murs = new Map<Id, Id>();
  const arcs = new Map<Id, Id>();
  for (const m of c.murs) {
    const id = genererId('mur');
    murs.set(m.id, id);
    let arcId: Id | undefined;
    if (m.arcId !== undefined) {
      arcId = arcs.get(m.arcId) ?? genererId('arc');
      arcs.set(m.arcId, arcId);
    }
    const { arcId: _ancien, ...base } = m;
    commandes.push({ type: 'ajouterMur', mur: { ...base, id, etageId, a: decale(m.a, delta), b: decale(m.b, delta), ...(arcId !== undefined && { arcId }) } });
    cles.push({ type: 'mur', id });
  }
  for (const o of c.ouvertures) {
    const murId = murs.get(o.murId);
    if (murId === undefined) continue;
    const id = genererId('ouv');
    commandes.push({ type: 'ajouterOuverture', ouverture: { ...o, id, etageId, murId } });
    cles.push({ type: 'ouverture', id });
  }
  for (const e of c.elements) {
    const id = genererId('el');
    const { circuitId: _c, point: _p, aPlacer: _a, murId: ancienMur, ...base } = e;
    const murId = ancienMur !== undefined ? murs.get(ancienMur) : undefined;
    commandes.push({ type: 'ajouterElement', element: { ...base, id, etageId, position: decale(e.position, delta), ...(murId !== undefined && { murId }) } });
    cles.push({ type: 'element', id });
  }
  for (const e of c.escaliers) {
    const id = genererId('esc');
    commandes.push({ type: 'ajouterEscalier', escalier: { ...e, id, etageId, position: decale(e.position, delta) } });
    cles.push({ type: 'escalier', id });
  }
  return { commandes, cles };
}

const meme = (p: Point, q: Point): boolean => Math.abs(p.x - q.x) < 0.5 && Math.abs(p.y - q.y) < 0.5;

/**
 * Remet des murs à l'horizontale ou à la verticale (`axe` : celui qui est le plus proche si « auto »).
 * L'extrémité `a` reste en place ; les murs voisins dont une extrémité touchait l'extrémité déplacée la suivent.
 * Un mur dont les portes ne tiendraient plus est laissé tel quel. Les murs d'un arc de cercle sont ignorés.
 */
export function commandesRedresserMurs(p: Projet, murIds: Id[], axe: 'auto' | 'horizontal' | 'vertical' = 'auto'): Commande[] {
  let courant = p;
  const sortie: Commande[] = [];
  const essayer = (cmds: Commande[]): boolean => {
    try {
      courant = cmds.reduce(appliquer, courant);
      sortie.push(...cmds);
      return true;
    } catch {
      return false;
    }
  };
  for (const id of murIds) {
    const m = courant.murs[id];
    if (m === undefined || m.arcId !== undefined) continue;
    const dx = m.b.x - m.a.x;
    const dy = m.b.y - m.a.y;
    const horizontal = axe === 'horizontal' ? true : axe === 'vertical' ? false : Math.abs(dx) >= Math.abs(dy);
    const nb: Point = horizontal ? { x: m.b.x, y: m.a.y } : { x: m.a.x, y: m.b.y };
    if (meme(nb, m.b)) continue;
    if (!essayer(commandesDeplacerMur(courant, id, m.a, nb))) continue;
    for (const o of Object.values(courant.murs)) {
      if (o.id === id || o.etageId !== m.etageId || o.arcId !== undefined) continue;
      if (meme(o.a, m.b)) essayer(commandesDeplacerMur(courant, o.id, nb, o.b));
      else if (meme(o.b, m.b)) essayer(commandesDeplacerMur(courant, o.id, o.a, nb));
    }
  }
  return sortie;
}
