// Export / import d'un projet au format .json (lisible, versionné).
import { validerProjet } from '@dessin-rgie/core';
import type { Projet } from '@dessin-rgie/core';

export function nomDeFichier(titre: string): string {
  const base = titre
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 ._-]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
  return `${base === '' ? 'projet' : base}.dessin-rgie.json`;
}

export function exporterProjet(projet: Projet): void {
  const blob = new Blob([JSON.stringify(projet, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nomDeFichier(projet.infos.titre);
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function lireFichierProjet(fichier: File): Promise<Projet | null> {
  try {
    const r = validerProjet(JSON.parse(await fichier.text()));
    return r.ok ? r.projet : null;
  } catch {
    return null;
  }
}
