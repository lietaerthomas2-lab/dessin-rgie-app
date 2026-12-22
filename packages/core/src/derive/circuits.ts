import type { Element, Id, Projet } from '../model/types.ts';

export interface LigneCircuit {
  circuitId: Id;
  nom: string;
  protection?: string;
  sectionMm2?: number;
  nbElements: number;
}

export function listeCircuits(p: Projet): LigneCircuit[] {
  const nb = new Map<Id, number>();
  for (const el of Object.values(p.elements)) {
    if (el.circuitId !== undefined) nb.set(el.circuitId, (nb.get(el.circuitId) ?? 0) + 1);
  }
  return Object.values(p.circuits)
    .map((c) => ({
      circuitId: c.id,
      nom: c.nom,
      ...(c.protection !== undefined && { protection: c.protection }),
      ...(c.sectionMm2 !== undefined && { sectionMm2: c.sectionMm2 }),
      nbElements: nb.get(c.id) ?? 0,
    }))
    .sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
}

/** Utile pour avertir l'utilisateur avant d'exporter le dossier. */
export function elementsSansCircuit(p: Projet): Element[] {
  return Object.values(p.elements).filter((e) => e.circuitId === undefined);
}
