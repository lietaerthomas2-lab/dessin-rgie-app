import type { Commande } from '../commands/commandes.ts';
import { genererId } from '../model/ids.ts';
import type { Etage, Id, Projet } from '../model/types.ts';

/** Nom proposé pour un nouvel étage : « Étage 1 », « Étage 2 »… (ou « Sous-sol », « Sous-sol 2 »…). */
export function nomNouvelEtage(p: Projet, sousSol: boolean): string {
  const noms = new Set(Object.values(p.etages).map((e) => e.nom));
  if (sousSol) {
    if (!noms.has('Sous-sol')) return 'Sous-sol';
    let n = 2;
    while (noms.has(`Sous-sol ${n}`)) n++;
    return `Sous-sol ${n}`;
  }
  let n = 1;
  while (noms.has(`Étage ${n}`)) n++;
  return `Étage ${n}`;
}

/** Commande d'ajout d'un étage (sous-sol : placé avant les autres ; sinon : au-dessus des autres). */
export function commandeAjouterEtage(p: Projet, sousSol: boolean): { id: Id; commande: Commande } {
  const id = genererId('etage');
  const hauteur = Object.values(p.etages).find((e) => e.hauteurPlafondMm !== undefined)?.hauteurPlafondMm;
  const etage: Etage = { id, nom: nomNouvelEtage(p, sousSol), ...(hauteur !== undefined && { hauteurPlafondMm: hauteur }) };
  return { id, commande: { type: 'ajouterEtage', etage, position: sousSol ? 'debut' : 'fin' } };
}

/** Tout ce qui est dessiné sur un étage doit être retiré avant de pouvoir le supprimer. */
export function commandesSupprimerEtage(p: Projet, etageId: Id): Commande[] {
  const cmds: Commande[] = [];
  for (const o of Object.values(p.ouvertures)) if (o.etageId === etageId) cmds.push({ type: 'supprimerOuverture', id: o.id });
  for (const e of Object.values(p.elements)) if (e.etageId === etageId) cmds.push({ type: 'supprimerElement', id: e.id });
  for (const e of Object.values(p.escaliers)) if (e.etageId === etageId) cmds.push({ type: 'supprimerEscalier', id: e.id });
  for (const l of Object.values(p.liaisons)) if (l.etageId === etageId) cmds.push({ type: 'supprimerLiaison', id: l.id });
  for (const m of Object.values(p.murs)) if (m.etageId === etageId) cmds.push({ type: 'supprimerMur', id: m.id });
  for (const e of Object.values(p.elevations ?? {})) if (e.etageId === etageId) cmds.push({ type: 'supprimerElevation', id: e.id });
  cmds.push({ type: 'supprimerEtage', id: etageId });
  return cmds;
}

/**
 * Recopie la structure d'un étage (murs, portes, fenêtres, baies, escaliers) sur un autre, à la même place :
 * point de départ pratique quand les étages se superposent. Les symboles électriques ne sont pas copiés.
 */
export function commandesCopierStructure(p: Projet, depuis: Id, vers: Id): Commande[] {
  const cmds: Commande[] = [];
  const nouveauMur = new Map<Id, Id>();
  for (const m of Object.values(p.murs)) {
    if (m.etageId !== depuis) continue;
    const id = genererId('mur');
    nouveauMur.set(m.id, id);
    cmds.push({ type: 'ajouterMur', mur: { ...m, id, etageId: vers } });
  }
  for (const o of Object.values(p.ouvertures)) {
    const murId = nouveauMur.get(o.murId);
    if (o.etageId === depuis && murId !== undefined) cmds.push({ type: 'ajouterOuverture', ouverture: { ...o, id: genererId('ouv'), etageId: vers, murId } });
  }
  for (const e of Object.values(p.escaliers)) if (e.etageId === depuis) cmds.push({ type: 'ajouterEscalier', escalier: { ...e, id: genererId('esc'), etageId: vers } });
  return cmds;
}
