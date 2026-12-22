// Lecteur de PDF (pdf.js) chargé seulement quand on ajoute un PDF en annexe : chaque page devient une image.
// Construit à part par scripts/build.mjs (dist/pdf-lecteur.js) pour ne pas alourdir l'application.
import * as pdfjs from 'pdfjs-dist-entree';

pdfjs.GlobalWorkerOptions.workerSrc = new URL('./pdf.worker.min.mjs', import.meta.url).href;

/**
 * @param {ArrayBuffer} donnees contenu du fichier PDF
 * @param {{ coteMax: number; maxPages: number }} options
 * @returns {Promise<{ image: string; largeur: number; hauteur: number }[]>}
 */
export async function rendrePdf(donnees, { coteMax, maxPages }) {
  const base = new URL('.', import.meta.url).href;
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(donnees),
    standardFontDataUrl: `${base}pdf-standard_fonts/`,
    cMapUrl: `${base}pdf-cmaps/`,
    cMapPacked: true,
  }).promise;
  if (doc.numPages > maxPages) throw new Error(`Ce PDF a ${doc.numPages} pages ; le maximum est ${maxPages}.`);
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const page = await doc.getPage(i);
    const base1 = page.getViewport({ scale: 1 });
    const echelle = coteMax / Math.max(base1.width, base1.height);
    const viewport = page.getViewport({ scale: echelle });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvas, canvasContext: ctx, viewport }).promise;
    pages.push({ image: canvas.toDataURL('image/jpeg', 0.85), largeur: canvas.width, hauteur: canvas.height });
    try { page.cleanup?.(); } catch { /* idem */ }
  }
  try { await doc.destroy?.(); } catch { /* sans importance : les pages sont déjà rendues */ }
  return pages;
}
