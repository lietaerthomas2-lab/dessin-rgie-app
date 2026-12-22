// État du projet : historique immuable + abonnements (compatible useSyncExternalStore).
import { useSyncExternalStore } from 'react';
import { annuler, appliquer, completerCanevas, creerHistorique, creerProjetVide, executer, rafraichirNomsAuto, refaire, synchroniserInfluences, synchroniserPieces } from '@dessin-rgie/core';
import type { Commande, Historique, Projet } from '@dessin-rgie/core';
import { bibliotheque, synchroniserSymbolesPerso } from './symboles.ts';
import { T } from './textes.ts';

let historique: Historique = creerHistorique(creerProjetVide({ titre: T.projetParDefaut }));
const abonnes = new Set<() => void>();
const emettre = () => {
  synchroniserSymbolesPerso(historique.present.symbolesPerso);
  abonnes.forEach((f) => f());
};

/**
 * Garde le projet cohérent : les pièces suivent les murs (nom conservé ou proposé), puis les circuits en nom
 * automatique suivent leurs symboles et les noms de pièces. Fait dans la même étape d'historique que la commande.
 */
function synchroniser(avant: Projet | null, p: Projet): Projet {
  let q = p;
  if (avant === null || q.murs !== avant.murs || q.etages !== avant.etages) q = synchroniserPieces(q);
  if (avant === null || q.circuits !== avant.circuits || q.elements !== avant.elements || q.pieces !== avant.pieces) q = rafraichirNomsAuto(q, bibliotheque);
  if (avant === null || q.pieces !== avant.pieces || q.piecesSansInfluence !== avant.piecesSansInfluence) q = synchroniserInfluences(q);
  return q;
}

export const getHistorique = (): Historique => historique;

export function subscribe(f: () => void): () => void {
  abonnes.add(f);
  return () => abonnes.delete(f);
}

/** Lance une commande. Une commande invalide lève ErreurCommande (le projet reste intact). */
export function dispatch(c: Commande): void {
  const avant = historique.present;
  let h = executer(historique, c);
  h = { ...h, present: synchroniser(avant, h.present) };
  // Un schéma libre déjà dessiné suit le modèle : ce qui vient d'apparaître (circuit, symbole affecté) y est ajouté,
  // dans la même étape d'historique que la commande (un seul « Annuler »).
  if (c.type !== 'remplacerCanevas') {
    const complet = completerCanevas(h.present, bibliotheque, avant);
    if (complet !== undefined) {
      try {
        h = { ...h, present: appliquer(h.present, { type: 'remplacerCanevas', canevas: complet }) };
      } catch {
        // le complément est un confort : en cas de souci, le projet reste tel que la commande l'a laissé
      }
    }
  }
  historique = h;
  emettre();
}

export function undo(): void {
  const h = annuler(historique);
  if (h !== historique) {
    historique = h;
    emettre();
  }
}

export function redo(): void {
  const h = refaire(historique);
  if (h !== historique) {
    historique = h;
    emettre();
  }
}

/** Remplace tout le projet (ouverture, nouveau) et vide l'historique. */
export function remplacerProjet(p: Projet): void {
  historique = creerHistorique(synchroniser(null, p));
  emettre();
}

export function useHistorique(): Historique {
  return useSyncExternalStore(subscribe, getHistorique);
}
