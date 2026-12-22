// Outils communs des tests de bout en bout : serveur statique + navigateur piloté.
// Chrome : celui de Playwright (npx playwright install chromium), ou CHROME_PATH=<chemin de chrome>.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const dist = join(dirname(fileURLToPath(import.meta.url)), '../dist');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.mjs': 'text/javascript', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png' };

function serveur() {
  const s = createServer(async (req, rep) => {
    const chemin = normalize(decodeURIComponent(new globalThis.URL(req.url ?? '/', 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '');
    const fichier = join(dist, chemin.endsWith('/') ? chemin + 'index.html' : chemin);
    try {
      const donnees = await readFile(fichier);
      rep.writeHead(200, { 'Content-Type': TYPES[extname(fichier)] ?? 'application/octet-stream' });
      rep.end(donnees);
    } catch {
      rep.writeHead(404).end('introuvable');
    }
  });
  return new Promise((resolve) => s.listen(0, '127.0.0.1', () => resolve({ s, url: `http://localhost:${s.address().port}/` })));
}

export async function lancer(options = {}) {
  const { s, url } = await serveur();
  const navigateur = await chromium.launch(
    process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH, args: ['--no-sandbox'] } : {},
  );
  const fermer = navigateur.close.bind(navigateur);
  navigateur.close = async () => { await fermer(); s.close(); };
  const contexte = await navigateur.newContext({ viewport: { width: 1280, height: 847 }, acceptDownloads: true, ...options });
  const page = await contexte.newPage();
  // les blocs du panneau de droite sont repliés par défaut : les tests les ouvrent tous
  await page.addInitScript(() => { try { localStorage.setItem('dessin-rgie:palette', '*'); for (const g of ['Client', 'Contrôleur', 'Dessinateur', 'Compteur']) localStorage.setItem('dessin-rgie:groupe:' + g, '1'); for (const t of ['Légende', 'Matériel', 'Tableau et arrivée', 'Informations du dossier']) localStorage.setItem('dessin-rgie:bloc:' + t, '1'); } catch {} });
  const erreurs = [];
  page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  page.on('pageerror', (e) => erreurs.push('pageerror: ' + e.message));
  return { url, navigateur, contexte, page, erreurs };
}

export async function vue(page) {
  return page.evaluate(() => {
    const g = document.querySelector('svg.plan > g');
    const m = /translate\(([-\d.e]+) ([-\d.e]+)\) scale\(([-\d.e]+)\)/.exec(g.getAttribute('transform'));
    const r = document.querySelector('svg.plan').getBoundingClientRect();
    return { tx: +m[1], ty: +m[2], k: +m[3], left: r.left, top: r.top };
  });
}
/** Coordonnées écran d'un point du plan (en mm). */
export async function ecran(page, x, y) { const v = await vue(page); return { x: v.left + v.tx + x * v.k, y: v.top + v.ty + y * v.k }; }
export async function clic(page, x, y, opts) { const p = await ecran(page, x, y); await page.mouse.click(p.x, p.y, opts); }
