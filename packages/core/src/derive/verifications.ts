import type { Circuit, Id, Projet } from '../model/types.ts';

/**
 * Vérifications « en direct » d'un circuit. Aide à la relecture, pas un contrôle officiel :
 * seules les règles vérifiées sont codées (voir LIMITES_SECTION), les autres se complètent ici.
 */
export interface AlerteCircuit {
  circuitId: Id;
  code: 'sans-disjoncteur' | 'sans-cable' | 'calibre-trop-fort';
  message: string;
}

/**
 * Calibre maximal du disjoncteur selon la section du câble (cuivre) : 1,5 mm² → 16 A, 2,5 mm² → 20 A
 * (RGIE, tableau section / protection ; cf. Vinçotte, « Whitepaper RGIE »).
 */
export const LIMITES_SECTION: ReadonlyMap<number, number> = new Map([
  [1.5, 16],
  [2.5, 20],
]);

/** Section (mm²) lue dans la désignation du câble : « VOB Eca 3G2,5 » → 2,5 ; « XVB 4x10 » → 10. */
export function sectionDuCable(cable: string | undefined): number | null {
  if (cable === undefined) return null;
  const m = /\d+\s*[Gg×xX]\s*(\d+(?:[.,]\d+)?)/.exec(cable);
  if (m?.[1] === undefined) return null;
  const v = Number(m[1].replace(',', '.'));
  return Number.isFinite(v) && v > 0 ? v : null;
}

export function alertesCircuit(c: Circuit): AlerteCircuit[] {
  const res: AlerteCircuit[] = [];
  const alerte = (code: AlerteCircuit['code'], message: string) => res.push({ circuitId: c.id, code, message });
  if (c.disjoncteur === undefined && (c.protection === undefined || c.protection.trim() === '')) alerte('sans-disjoncteur', 'Aucune protection indiquée.');
  if (c.cable === undefined || c.cable.trim() === '') alerte('sans-cable', 'Aucun câble indiqué.');
  const section = c.sectionMm2 ?? sectionDuCable(c.cable);
  const max = section === null ? undefined : LIMITES_SECTION.get(section);
  if (c.disjoncteur !== undefined && section !== null && max !== undefined && c.disjoncteur.calibreA > max) {
    alerte('calibre-trop-fort', `Disjoncteur de ${c.disjoncteur.calibreA} A trop fort pour du ${String(section).replace('.', ',')} mm² (maximum ${max} A).`);
  }
  return res;
}

export function alertesProjet(p: Projet): AlerteCircuit[] {
  return Object.values(p.circuits).flatMap(alertesCircuit);
}
