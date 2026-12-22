import { FACES_MUR } from '../model/symbole.ts';
import type { Bibliotheque, Symbole } from '../model/symbole.ts';

export type ResultatValidation =
  | { ok: true; symbole: Symbole }
  | { ok: false; erreurs: string[] };

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

function estObjet(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}
const estNombre = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const estTexte = (x: unknown): x is string => typeof x === 'string';

/** Valide un fichier JSON de symbole (sans dépendance externe). */
export function validerSymbole(brut: unknown): ResultatValidation {
  const erreurs: string[] = [];
  if (!estObjet(brut)) return { ok: false, erreurs: ['Le symbole doit être un objet JSON'] };

  if (!estTexte(brut.id) || !SLUG.test(brut.id)) erreurs.push('id : slug en minuscules requis');
  if (!estTexte(brut.nom) || brut.nom.trim() === '') erreurs.push('nom : texte non vide requis');
  if (!estTexte(brut.categorie) || brut.categorie.trim() === '') erreurs.push('categorie requise');
  if (!estTexte(brut.svg) || !brut.svg.endsWith('.svg')) erreurs.push('svg : nom de fichier .svg requis');

  const t = brut.tailleMm;
  if (!estObjet(t) || !estNombre(t.w) || !estNombre(t.h) || t.w <= 0 || t.h <= 0) {
    erreurs.push('tailleMm : { w, h } positifs requis');
  }
  const a = brut.ancre;
  if (!estObjet(a) || !estNombre(a.x) || !estNombre(a.y)) erreurs.push('ancre : { x, y } requis');
  if (!estNombre(brut.hauteurDefautCm) || brut.hauteurDefautCm < 0) {
    erreurs.push('hauteurDefautCm : nombre >= 0 requis');
  }

  if (!Array.isArray(brut.pointsAccroche)) erreurs.push('pointsAccroche : tableau requis');
  else {
    const vus = new Set<string>();
    for (const pa of brut.pointsAccroche) {
      if (!estObjet(pa) || !estTexte(pa.id) || !estNombre(pa.x) || !estNombre(pa.y)) {
        erreurs.push('pointsAccroche : chaque point doit avoir { id, x, y }');
      } else if (vus.has(pa.id)) erreurs.push(`pointsAccroche : id en double « ${pa.id} »`);
      else vus.add(pa.id);
    }
  }

  if (brut.faceMur !== undefined && !FACES_MUR.includes(brut.faceMur as never)) {
    erreurs.push(`faceMur : une des valeurs ${FACES_MUR.join(', ')} (ou absent pour une pose libre)`);
  }

  const uni = brut.unifilaire;
  if (uni !== undefined) {
    if (!estObjet(uni) || !estTexte(uni.svg) || !uni.svg.endsWith('.svg') || (uni.role !== 'commande' && uni.role !== 'charge')) {
      erreurs.push("unifilaire : { svg: 'x.svg', role: 'commande' | 'charge' } requis");
    } else if (uni.noeuds !== undefined) {
      const n = uni.noeuds;
      if (!Array.isArray(n) || n.length > 12) erreurs.push('unifilaire.noeuds : liste de 12 nœuds au plus');
      else {
        const ids = new Set<string>();
        for (const x of n) {
          const o = x as Record<string, unknown>;
          const bon = estObjet(x) && estTexte(o.id) && o.id !== '' && !ids.has(o.id as string) && Number.isFinite(o.x) && Number.isFinite(o.y) && Math.abs(o.x as number) <= 1000 && Math.abs(o.y as number) <= 1000 && (o.genre === 'entree' || o.genre === 'sortie');
          if (!bon) erreurs.push('unifilaire.noeuds : { id, x, y, genre: entree | sortie } requis, identifiants distincts');
          else ids.add(o.id as string);
        }
      }
    }
  }
  if (brut.aValider !== undefined && typeof brut.aValider !== 'boolean') erreurs.push('aValider : booléen attendu');
  if (brut.description !== undefined && !estTexte(brut.description)) erreurs.push('description : texte attendu');

  const art = brut.article;
  if (art !== undefined) {
    if (!estObjet(art) || !estTexte(art.ref) || !estTexte(art.designation) || art.designation === '') {
      erreurs.push('article : { ref, designation } requis (ref peut être vide)');
    }
  }

  if (erreurs.length > 0) return { ok: false, erreurs };
  return { ok: true, symbole: brut as unknown as Symbole };
}

export function construireBibliotheque(symboles: readonly Symbole[]): Bibliotheque {
  const m = new Map<string, Symbole>();
  for (const s of symboles) {
    if (m.has(s.id)) throw new Error(`Symbole en double dans la bibliothèque : ${s.id}`);
    m.set(s.id, s);
  }
  return m;
}
