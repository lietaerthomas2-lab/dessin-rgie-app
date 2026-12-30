import type { InfosProjet } from './types.ts';

/** « Rue de la Station 4, 1000 Bruxelles » → « Rue de la Station 4 » (rue + numéro, sans code postal ni commune). */
export function rueEtNumero(adresse: string | undefined): string {
  const premiere = (adresse ?? '').split(/\r?\n/)[0] ?? '';
  const avantVirgule = premiere.split(',')[0] ?? '';
  return avantVirgule.replace(/\s+\d{4}\s+\D.*$/, '').replace(/\s+/g, ' ').trim();
}

/**
 * Nom automatique du dossier : « 2026-11-24 Dupont - Rue de la station 4 ».
 * Renvoie null tant que ni le client ni l'adresse ne sont connus (le titre actuel est alors conservé).
 */
export function titreDossierAuto(infos: InfosProjet): string | null {
  const client = infos.client.nom.trim();
  const rue = rueEtNumero(infos.client.adresse);
  if (client === '' && rue === '') return null;
  const debut = [infos.dateDossier, client].filter((x): x is string => x !== undefined && x !== '').join(' ');
  return rue === '' ? debut : debut === '' ? rue : `${debut} - ${rue}`;
}

/** Applique le titre automatique si le titre n'a pas été saisi à la main. */
export function avecTitreAuto(infos: InfosProjet): InfosProjet {
  if (infos.titreManuel === true) return infos;
  const t = titreDossierAuto(infos);
  return t === null || t === infos.titre ? infos : { ...infos, titre: t };
}
