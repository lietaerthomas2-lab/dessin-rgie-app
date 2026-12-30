import type { ModelePieceSauve, Point } from './types.ts';

/** Contrôle la forme des pièces types (null = valides). */
export function erreurModelesPieces(v: unknown): string | null {
  if (!Array.isArray(v)) return 'Pièces types invalides';
  const pt = (q: unknown) => typeof q === 'object' && q !== null && Number.isFinite((q as Point).x) && Number.isFinite((q as Point).y);
  const cles = new Set<string>();
  for (const m of v as ModelePieceSauve[]) {
    if (typeof m !== 'object' || m === null || typeof m.cle !== 'string' || m.cle === '' || typeof m.nom !== 'string') return 'Pièce type invalide';
    if (cles.has(m.cle)) return `Pièce type en double : ${m.cle}`;
    cles.add(m.cle);
    if (!Array.isArray(m.murs) || m.murs.length === 0 || !m.murs.every((x) => pt(x.a) && pt(x.b) && x.epaisseurMm > 0)) return `Pièce type « ${m.nom} » : murs invalides`;
    if (!Array.isArray(m.ouvertures) || !m.ouvertures.every((o) => Number.isInteger(o.mur) && o.mur >= 0 && o.mur < m.murs.length)) return `Pièce type « ${m.nom} » : ouvertures invalides`;
    if (!Array.isArray(m.elements) || !m.elements.every((e) => typeof e.symboleId === 'string' && pt(e.position) && (e.mur === undefined || (Number.isInteger(e.mur) && e.mur >= 0 && e.mur < m.murs.length)))) return `Pièce type « ${m.nom} » : symboles invalides`;
  }
  return null;
}
