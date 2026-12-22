// Arborescence des tableaux : le tableau principal, puis les coffrets alimentés par un circuit.
import type { Circuit, Id, Projet, SousTableau } from '../model/types.ts';

/** Coffret dont part ce circuit ; undefined = tableau principal (ou coffret supprimé). */
export function tableauDuCircuit(p: Projet, c: Pick<Circuit, 'tableauId'>): Id | undefined {
  return c.tableauId !== undefined && p.sousTableaux?.[c.tableauId] !== undefined ? c.tableauId : undefined;
}

/** Coffret que ce circuit alimente, s'il y en a un. */
export function coffretAlimente(p: Projet, circuitId: Id): SousTableau | undefined {
  return Object.values(p.sousTableaux ?? {}).find((s) => s.circuitAmontId === circuitId);
}

/** Tableau (undefined = principal) dans lequel se trouve le circuit qui alimente ce coffret. */
export function tableauParent(p: Projet, st: SousTableau): Id | undefined {
  const amont = p.circuits[st.circuitAmontId];
  return amont === undefined ? undefined : tableauDuCircuit(p, amont);
}

/** Tous les coffrets en aval d'un circuit (le coffret qu'il alimente, ceux alimentés par ses circuits, etc.). */
export function coffretsEnAval(p: Projet, circuitId: Id): Set<Id> {
  const res = new Set<Id>();
  const file = [circuitId];
  while (file.length > 0) {
    const cid = file.pop() as Id;
    const st = coffretAlimente(p, cid);
    if (st === undefined || res.has(st.id)) continue;
    res.add(st.id);
    for (const c of Object.values(p.circuits)) if (c.tableauId === st.id) file.push(c.id);
  }
  return res;
}

export interface TableauListe {
  /** undefined = tableau principal */
  id: Id | undefined;
  nom: string;
  /** 0 pour le principal, 1 pour un coffret alimenté par lui, etc. */
  niveau: number;
  /** Circuit qui l'alimente (coffrets seulement) */
  circuitAmontId?: Id;
}

/** Le tableau principal, puis ses coffrets en parcours « en profondeur » (chaque coffret suivi de ses sous-coffrets). */
export function listeTableaux(p: Projet, nomPrincipal: string): TableauListe[] {
  const res: TableauListe[] = [{ id: undefined, nom: nomPrincipal, niveau: 0 }];
  const vus = new Set<Id>();
  const visiter = (parent: Id | undefined, niveau: number) => {
    const fils = Object.values(p.sousTableaux ?? {}).filter((s) => tableauParent(p, s) === parent && !vus.has(s.id));
    for (const s of fils) {
      vus.add(s.id);
      res.push({ id: s.id, nom: s.nom, niveau, circuitAmontId: s.circuitAmontId });
      visiter(s.id, niveau + 1);
    }
  };
  visiter(undefined, 1);
  return res;
}
