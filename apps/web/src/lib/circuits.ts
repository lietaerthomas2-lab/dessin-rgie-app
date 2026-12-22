import type { Projet } from '@dessin-rgie/core';

/** Palette de repères visuels (lisibles sur fond clair) : un circuit = une couleur, stable tant que la liste ne change pas. */
const COULEURS = ['#e03e3e', '#2b8a3e', '#1971c2', '#e67700', '#9c36b5', '#0c8599', '#c2255c', '#5c7cfa'];

export function couleurCircuit(p: Projet, circuitId: string | undefined): string | null {
  if (circuitId === undefined) return null;
  const ids = Object.keys(p.circuits).sort();
  const i = ids.indexOf(circuitId);
  return i < 0 ? null : (COULEURS[i % COULEURS.length] ?? null);
}
