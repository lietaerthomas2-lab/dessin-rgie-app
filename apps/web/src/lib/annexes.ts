import type { Annexe, PageAnnexe } from '@dessin-rgie/core';
import { genererId } from '@dessin-rgie/core';

/** Plus grand côté d'une image d'annexe, en pixels (≈ 170 dpi sur une feuille A4) */
const COTE_MAX = 2000;
export const PAGES_MAX_PAR_PDF = 60;

function versJpeg(source: CanvasImageSource, largeur: number, hauteur: number): PageAnnexe {
  const echelle = Math.min(1, COTE_MAX / Math.max(largeur, hauteur));
  const w = Math.max(1, Math.round(largeur * echelle));
  const h = Math.max(1, Math.round(hauteur * echelle));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (ctx === null) throw new Error("Impossible de préparer l'image");
  ctx.fillStyle = '#fff'; // les PNG transparents sont posés sur fond blanc
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(source, 0, 0, w, h);
  return { image: canvas.toDataURL('image/jpeg', 0.85), largeur: w, hauteur: h };
}

async function lirePhoto(fichier: File): Promise<PageAnnexe[]> {
  // « from-image » : respecte l'orientation enregistrée par l'appareil photo
  const bitmap = await createImageBitmap(fichier, { imageOrientation: 'from-image' });
  try {
    return [versJpeg(bitmap, bitmap.width, bitmap.height)];
  } finally {
    bitmap.close();
  }
}

async function lirePdf(fichier: File): Promise<PageAnnexe[]> {
  const adresse = './pdf-lecteur.js';
  let lecteur: { rendrePdf: (d: ArrayBuffer, o: { coteMax: number; maxPages: number }) => Promise<PageAnnexe[]> };
  try {
    lecteur = (await import(/* @vite-ignore */ adresse)) as typeof lecteur;
  } catch {
    throw new Error("Le lecteur de PDF n'est pas installé : lancez « npm install » puis relancez le programme.");
  }
  return lecteur.rendrePdf(await fichier.arrayBuffer(), { coteMax: COTE_MAX, maxPages: PAGES_MAX_PAR_PDF });
}

/** Transforme un fichier choisi par l'utilisateur (photo ou PDF) en annexe : une image JPEG par page. */
export async function annexeDepuisFichier(fichier: File): Promise<Annexe> {
  const estPdf = fichier.type === 'application/pdf' || /\.pdf$/i.test(fichier.name);
  const nom = fichier.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim() || 'Annexe';
  const pages = estPdf ? await lirePdf(fichier) : await lirePhoto(fichier);
  return { id: genererId('annexe'), nom, origine: estPdf ? 'pdf' : 'photo', pleinePage: estPdf, pages };
}
