/**
 * Lit une longueur tapée au clavier et la renvoie en millimètres (ou null si illisible).
 * - « 3500 » (entier seul) = 3500 mm ; « 350 cm » ; « 3,5 m » ; « 3,5 » (avec virgule ou point) = 3,5 m.
 */
export function analyserLongueur(texte: string): number | null {
  const t = texte.trim().toLowerCase().replace(/\s+/g, '').replace(',', '.');
  const m = /^(\d+(?:\.\d+)?|\.\d+)(mm|cm|m)?$/.exec(t);
  if (m === null) return null;
  const n = Number(m[1]);
  if (!Number.isFinite(n) || n <= 0) return null;
  const unite = m[2] ?? (m[1]?.includes('.') === true ? 'm' : 'mm');
  const mm = unite === 'm' ? n * 1000 : unite === 'cm' ? n * 10 : n;
  const r = Math.round(mm);
  return r > 0 && r <= 200000 ? r : null;
}
