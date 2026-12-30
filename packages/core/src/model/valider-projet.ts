import { validerSymbolePerso } from '../symbols/perso.ts';
import { codeInfluence } from '../derive/influences.ts';
import { migrerProjet } from './migration.ts';
import { erreurModelesPieces } from './modeles-pieces.ts';
import { MODES_POSE, NATURES_PASSE } from './types.ts';
import type { Extremite, Projet } from './types.ts';

export type ResultatProjet = { ok: true; projet: Projet } | { ok: false; erreurs: string[] };

const estObjet = (x: unknown): x is Record<string, unknown> =>
  typeof x === 'object' && x !== null && !Array.isArray(x);

const TENSIONS = ['mono_230', 'tri_3x230', 'tri_3x400_n'];

/**
 * Contrôle la structure d'un projet lu depuis un fichier ou le stockage local :
 * version, présence des tables, et références (étage, mur, circuit, élément) qui doivent exister.
 */
export function validerProjet(brut: unknown): ResultatProjet {
  const erreurs: string[] = [];
  if (!estObjet(brut)) return { ok: false, erreurs: ['Le fichier ne contient pas un projet'] };
  if (brut.schemaVersion !== 1) {
    return { ok: false, erreurs: [`Version de projet non prise en charge : ${String(brut.schemaVersion)}`] };
  }

  const tables = ['etages', 'pieces', 'murs', 'elements', 'circuits', 'liaisons', 'influences'] as const;
  for (const t of tables) if (!estObjet(brut[t])) erreurs.push(`Table manquante ou invalide : ${t}`);
  // Ajoutées après la première version du format : absentes d'un ancien fichier, ce qui est normal.
  for (const t of ['ouvertures', 'escaliers'] as const) {
    if (brut[t] !== undefined && !estObjet(brut[t])) erreurs.push(`Table invalide : ${t}`);
  }
  const infos = brut.infos;
  if (!estObjet(infos) || !estObjet(infos.installation) || typeof infos.revision !== 'number') {
    erreurs.push('Informations du projet manquantes ou invalides');
  } else if (!TENSIONS.includes(String(infos.installation.tension))) {
    erreurs.push('Type de tension inconnu');
  } else {
    for (const r of ['client', 'dessinateur', 'controleur']) {
      for (const cle of ['logo', 'signature'] as const) {
        const img = estObjet(infos[r]) ? infos[r][cle] : undefined;
        if (img !== undefined && (typeof img !== 'string' || !img.startsWith('data:image/'))) erreurs.push(cle === 'logo' ? 'Logo invalide' : 'Signature invalide');
      }
    }
  }
  if (erreurs.length > 0) return { ok: false, erreurs };

  const p = migrerProjet({ ...brut, ouvertures: brut.ouvertures ?? {}, escaliers: brut.escaliers ?? {} } as unknown as Projet);
  const point = (x: unknown) =>
    estObjet(x) && Number.isFinite(x.x) && Number.isFinite(x.y);

  for (const [id, m] of Object.entries(p.murs)) {
    if (!(m.etageId in p.etages)) erreurs.push(`Mur ${id} : étage inconnu`);
    if (!point(m.a) || !point(m.b)) erreurs.push(`Mur ${id} : coordonnées invalides`);
  }
  for (const [id, e] of Object.entries(p.elements)) {
    if (!(e.etageId in p.etages)) erreurs.push(`Élément ${id} : étage inconnu`);
    if (!point(e.position)) erreurs.push(`Élément ${id} : position invalide`);
    if (e.murId !== undefined && !(e.murId in p.murs)) erreurs.push(`Élément ${id} : mur inconnu`);
    if (e.circuitId !== undefined && !(e.circuitId in p.circuits)) erreurs.push(`Élément ${id} : circuit inconnu`);
    if (e.note !== undefined && typeof e.note !== 'string') erreurs.push(`Élément ${id} : note invalide`);
  }
  for (const [id, st] of Object.entries(p.sousTableaux ?? {})) {
    if (!(st.circuitAmontId in p.circuits)) erreurs.push(`Coffret ${id} : circuit d'alimentation inconnu`);
  }
  for (const [id, c] of Object.entries(p.circuits)) {
    if (c.tableauId !== undefined && !(c.tableauId in (p.sousTableaux ?? {}))) erreurs.push(`Circuit ${id} : coffret inconnu`);
    if (c.pose !== undefined && !MODES_POSE.includes(c.pose.mode)) erreurs.push(`Circuit ${id} : pose du câble inconnue`);
  }
  for (const [id, o] of Object.entries(p.ouvertures)) {
    const mur = p.murs[o.murId];
    if (mur === undefined) erreurs.push(`Ouverture ${id} : mur inconnu`);
    else if (!(o.etageId in p.etages)) erreurs.push(`Ouverture ${id} : étage inconnu`);
    if (o.type !== 'porte' && o.type !== 'fenetre' && o.type !== 'baie') erreurs.push(`Ouverture ${id} : type inconnu`);
    if (![o.distanceMm, o.largeurMm, o.hauteurMm, o.allegeMm].every(Number.isFinite)) {
      erreurs.push(`Ouverture ${id} : dimensions invalides`);
    }
    if (o.cote !== 1 && o.cote !== -1) erreurs.push(`Ouverture ${id} : côté invalide`);
  }
  for (const [id, e] of Object.entries(p.escaliers)) {
    if (!(e.etageId in p.etages)) erreurs.push(`Escalier ${id} : étage inconnu`);
    if (!point(e.position)) erreurs.push(`Escalier ${id} : position invalide`);
    if (![e.rotationDeg, e.largeurMm, e.longueurMm, e.nbMarches].every(Number.isFinite)) {
      erreurs.push(`Escalier ${id} : dimensions invalides`);
    }
  }
  const extremiteOk = (e: Extremite): boolean => {
    if (!estObjet(e)) return false;
    if (e.type === 'libre') return point(e);
    if (e.type === 'mur') return e.murId in p.murs && e.t >= 0 && e.t <= 1;
    if (e.type === 'symbole') return e.elementId in p.elements && typeof e.pointId === 'string';
    return false;
  };
  for (const [id, l] of Object.entries(p.liaisons)) {
    if (!(l.etageId in p.etages)) erreurs.push(`Liaison ${id} : étage inconnu`);
    if (!extremiteOk(l.de) || !extremiteOk(l.vers)) erreurs.push(`Liaison ${id} : extrémité invalide`);
  }
  if (p.canevas !== undefined) {
    const cv = p.canevas;
    if (!estObjet(cv.noeuds) || !estObjet(cv.fils)) erreurs.push('Schéma libre invalide');
    else {
      const diffs = [...(p.infos.tableau?.differentiels ?? []), ...(p.infos.tableau?.differentielGeneral !== undefined ? [p.infos.tableau.differentielGeneral] : [])].map((d) => d.id);
      for (const [id, n] of Object.entries(cv.noeuds)) {
        if (!point(n.position)) erreurs.push(`Élément ${id} du schéma : position invalide`);
        if (n.circuitId !== undefined && !(n.circuitId in p.circuits)) erreurs.push(`Élément ${id} du schéma : circuit inconnu`);
        if (n.elementId !== undefined && !(n.elementId in p.elements)) erreurs.push(`Élément ${id} du schéma : symbole inconnu`);
        if (n.differentielId !== undefined && !diffs.includes(n.differentielId)) erreurs.push(`Élément ${id} du schéma : différentiel inconnu`);
      }
      for (const [id, f] of Object.entries(cv.fils)) {
        if (!(f.de?.noeudId in cv.noeuds) || !(f.vers?.noeudId in cv.noeuds)) erreurs.push(`Fil ${id} : élément inconnu`);
      }
    }
  }
  for (const [id, e] of Object.entries(p.elevations ?? {})) {
    if (p.murs[e.murId] === undefined) erreurs.push(`Élévation ${id} : mur inconnu`);
    else if (e.cote !== 1 && e.cote !== -1) erreurs.push(`Élévation ${id} : côté invalide`);
    for (const ps of e.passes ?? []) {
      if (!Array.isArray(ps.points) || ps.points.length < 2) erreurs.push(`Élévation ${id} : passage ${ps.id} sans tracé`);
      if (!NATURES_PASSE.includes(ps.nature)) erreurs.push(`Élévation ${id} : passage ${ps.id} de nature inconnue`);
    }
  }
  for (const [id, i] of Object.entries(p.influences)) {
    if (!estObjet(i) || !Array.isArray(i.ecarts)) {
      erreurs.push(`Influences ${id} : ligne invalide`);
      continue;
    }
    if (i.pieceId !== undefined && !(i.pieceId in p.pieces)) erreurs.push(`Influences ${id} : pièce inconnue`);
    for (const e of i.ecarts) if (codeInfluence(e.code)?.valeurs.includes(e.valeur) !== true) erreurs.push(`Influences ${id} : écart ${String(e.code)} invalide`);
  }
  if (p.organisationSymboles !== undefined) {
    const o = p.organisationSymboles as unknown;
    const liste = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === 'string');
    if (!estObjet(o)) erreurs.push('Organisation des symboles invalide');
    else {
      if (o['ordreCategories'] !== undefined && !liste(o['ordreCategories'])) erreurs.push('Organisation des symboles : ordre des catégories invalide');
      if (o['ordreSymboles'] !== undefined && (!estObjet(o['ordreSymboles']) || !Object.values(o['ordreSymboles']).every(liste))) erreurs.push('Organisation des symboles : ordre des symboles invalide');
      if (o['categorieDe'] !== undefined && (!estObjet(o['categorieDe']) || !Object.values(o['categorieDe']).every((x) => typeof x === 'string' && x.trim() !== ''))) erreurs.push('Organisation des symboles : catégorie invalide');
    }
  }
  if (p.modelesPieces !== undefined) {
    const e = erreurModelesPieces(p.modelesPieces);
    if (e !== null) erreurs.push(e);
  }
  if (p.annexes !== undefined) {
    if (!Array.isArray(p.annexes)) erreurs.push('Annexes invalides');
    else {
      for (const a of p.annexes) {
        if (!estObjet(a) || typeof a.nom !== 'string' || !Array.isArray(a.pages) || a.pages.length === 0) erreurs.push('Annexe invalide');
        else if (a.pages.some((q) => typeof q.image !== 'string' || !q.image.startsWith('data:image/'))) erreurs.push(`Annexe « ${a.nom} » : page invalide`);
      }
    }
  }
  if (p.symbolesPerso !== undefined) {
    if (!estObjet(p.symbolesPerso)) erreurs.push('Symboles personnalisés invalides');
    else {
      for (const [id, sp] of Object.entries(p.symbolesPerso)) {
        const r = validerSymbolePerso(sp);
        if (!r.ok) erreurs.push(`Symbole personnalisé ${id} : ${r.erreurs.join(' ; ')}`);
        else if (r.perso.symbole.id !== id) erreurs.push(`Symbole personnalisé ${id} : identifiant incohérent`);
      }
    }
  }
  return erreurs.length > 0 ? { ok: false, erreurs } : { ok: true, projet: p };
}
