// Annuler / rétablir. Les projets sont immuables : on garde simplement les états précédents
// (le partage de structure évite de tout dupliquer).
import type { Projet } from '../model/types.ts';
import { appliquer } from './commandes.ts';
import type { Commande } from './commandes.ts';

export interface Historique {
  passe: Projet[];
  present: Projet;
  futur: Projet[];
}

const TAILLE_MAX = 200;

export function creerHistorique(projet: Projet): Historique {
  return { passe: [], present: projet, futur: [] };
}

export function executer(h: Historique, c: Commande): Historique {
  const suivant = appliquer(h.present, c);
  return { passe: [...h.passe, h.present].slice(-TAILLE_MAX), present: suivant, futur: [] };
}

export function peutAnnuler(h: Historique): boolean {
  return h.passe.length > 0;
}

export function peutRefaire(h: Historique): boolean {
  return h.futur.length > 0;
}

export function annuler(h: Historique): Historique {
  const precedent = h.passe[h.passe.length - 1];
  if (precedent === undefined) return h;
  return { passe: h.passe.slice(0, -1), present: precedent, futur: [h.present, ...h.futur] };
}

export function refaire(h: Historique): Historique {
  const [prochain, ...reste] = h.futur;
  if (prochain === undefined) return h;
  return { passe: [...h.passe, h.present], present: prochain, futur: reste };
}
