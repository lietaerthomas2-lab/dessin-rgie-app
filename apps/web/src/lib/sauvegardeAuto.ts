// Point d'entrée unique de la sauvegarde automatique : dossier de l'ordinateur (Drive pour ordinateur) et/ou Google Drive direct.
import { dossierChoisi, dossierPret, ecrireDansDossier } from './dossierSync.ts';
import { driveActive, driveEcrire } from './driveApi.ts';

/** Résultat par destination : true = écrit, false = échec, null = destination non utilisée. */
export interface ResultatAuto {
  dossier: boolean | null;
  drive: boolean | null;
}

export async function ecrireAuto(nom: string, contenu: Blob | string, sousDossier?: string): Promise<ResultatAuto> {
  const [dossier, drive] = await Promise.all([
    dossierChoisi() ? ecrireDansDossier(nom, contenu, sousDossier) : Promise.resolve(null),
    driveActive() ? driveEcrire(nom, contenu, sousDossier) : Promise.resolve(null),
  ]);
  return { dossier, drive };
}

export const auMoinsUn = (r: ResultatAuto): boolean => r.dossier === true || r.drive === true;

/** Vrai si une sauvegarde automatique est utilisable tout de suite. */
export async function autoPret(): Promise<boolean> {
  return (await dossierPret()) || driveActive();
}
