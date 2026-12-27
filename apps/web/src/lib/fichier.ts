// Export / import d'un projet au format .json (lisible, versionné).
import { validerProjet } from '@dessin-rgie/core';
import type { Projet } from '@dessin-rgie/core';
import { auMoinsUn, autoPret, ecrireAuto } from './sauvegardeAuto.ts';

export function nomDeFichier(titre: string): string {
  const base = titre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 ._-]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
  return `${base === '' ? 'projet' : base}.dessin-rgie.json`;
}

export type Destination = 'dossier' | 'telechargement';

/** Déclenche le téléchargement d'un fichier par le navigateur. */
export function telecharger(nom: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nom;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Enregistre un fichier dans le dossier de sauvegarde (sous-dossier « Exports ») s'il est actif, sinon le télécharge. */
export async function enregistrerFichier(nom: string, blob: Blob, sousDossier = 'Exports'): Promise<Destination> {
  if (auMoinsUn(await ecrireAuto(nom, blob, sousDossier))) return 'dossier';
  telecharger(nom, blob);
  return 'telechargement';
}

export function projetEnJson(projet: Projet): Blob {
  return new Blob([JSON.stringify(projet, null, 2)], { type: 'application/json' });
}

/** Copie datée du projet (export manuel) : dans le dossier de sauvegarde si actif, sinon téléchargement. */
export async function exporterProjet(projet: Projet): Promise<Destination> {
  const d = new Date();
  const deux = (n: number) => String(n).padStart(2, '0');
  const date = `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())} ${deux(d.getHours())}h${deux(d.getMinutes())}`;
  const base = nomDeFichier(projet.infos.titre);
  const nom = ((await autoPret()) ? base.replace('.dessin-rgie.json', ` ${date}.dessin-rgie.json`) : base);
  return enregistrerFichier(nom, projetEnJson(projet));
}

export async function lireFichierProjet(fichier: File): Promise<Projet | null> {
  try {
    const r = validerProjet(JSON.parse(await fichier.text()));
    return r.ok ? r.projet : null;
  } catch {
    return null;
  }
}
