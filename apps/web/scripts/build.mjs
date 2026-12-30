// Build / serveur de développement. Usage :
//   node scripts/build.mjs            -> dist/ de production (minifié)
//   node scripts/build.mjs --serve    -> http://localhost:5173 avec rechargement
//   node scripts/build.mjs --serve --reseau   -> accessible depuis une tablette du même réseau
import * as esbuild from 'esbuild';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { genererSymboles } from './generer-symboles.mjs';

const ici = dirname(fileURLToPath(import.meta.url));
const racineApp = join(ici, '..');
const serveur = process.argv.includes('--serve');
const reseau = process.argv.includes('--reseau');
const prod = !serveur;
// Dossiers séparés : le développement n'écrase jamais la version de production.
const dist = join(racineApp, prod ? 'dist' : 'dist-dev');

console.log(`${genererSymboles()} symboles chargés`);

rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });
cpSync(join(racineApp, 'public'), dist, { recursive: true });
// Le service worker change de nom de cache à chaque build, pour que les mises à jour arrivent.
const sw = join(dist, 'sw.js');
const BUILD = String(Date.now());
writeFileSync(sw, readFileSync(sw, 'utf8').replaceAll('__BUILD__', BUILD));

// Lecteur de PDF pour les annexes (pdf.js) : bundle à part, chargé à la demande, avec son worker et ses polices.
try {
  // On cherche le paquet et ses fichiers nous-mêmes (leurs noms changent d'une version de pdf.js à l'autre).
  const dossiersPossibles = [join(racineApp, 'node_modules/pdfjs-dist'), join(racineApp, '../../node_modules/pdfjs-dist')];
  const dossierPdfjs = dossiersPossibles.find((d) => existsSync(join(d, 'package.json')));
  if (dossierPdfjs === undefined) throw new Error('paquet pdfjs-dist introuvable dans node_modules');
  const premier = (...noms) => noms.map((n) => join(dossierPdfjs, n)).find((f) => existsSync(f));
  const entree = premier('build/pdf.min.mjs', 'build/pdf.mjs', 'legacy/build/pdf.min.mjs', 'legacy/build/pdf.mjs');
  const worker = premier('build/pdf.worker.min.mjs', 'build/pdf.worker.mjs', 'legacy/build/pdf.worker.min.mjs', 'legacy/build/pdf.worker.mjs');
  if (entree === undefined || worker === undefined) throw new Error(`fichiers de pdf.js introuvables dans ${dossierPdfjs}/build`);
  await esbuild.build({
    entryPoints: [join(racineApp, 'src/pdf/pdf-lecteur.mjs')],
    outfile: join(dist, 'pdf-lecteur.js'),
    alias: { 'pdfjs-dist-entree': entree },
    bundle: true,
    format: 'esm',
    target: 'es2022',
    minify: prod,
    logLevel: 'warning',
  });
  cpSync(worker, join(dist, 'pdf.worker.min.mjs'));
  for (const [source, cible] of [['standard_fonts', 'pdf-standard_fonts'], ['cmaps', 'pdf-cmaps']]) {
    if (existsSync(join(dossierPdfjs, source))) cpSync(join(dossierPdfjs, source), join(dist, cible), { recursive: true });
  }
  // hors ligne : le lecteur et son worker sont mis en cache avec l'application
  writeFileSync(sw, readFileSync(sw, 'utf8').replace("'./app.css',", "'./app.css', './pdf-lecteur.js', './pdf.worker.min.mjs',"));
} catch (e) {
  console.warn(`\n  ⚠ Lecteur de PDF non construit (${e instanceof Error ? e.message : e}). Lancez « npm install » pour pouvoir ajouter des PDF en annexe.\n`);
}

const contexte = await esbuild.context({
  entryPoints: [join(racineApp, 'src/main.tsx')],
  outfile: join(dist, 'app.js'),
  bundle: true,
  format: 'esm',
  target: 'es2022',
  jsx: 'automatic',
  minify: prod,
  sourcemap: !prod,
  alias: { '@dessin-rgie/core': join(racineApp, '../../packages/core/src/index.ts') },
  define: {
    'process.env.NODE_ENV': JSON.stringify(prod ? 'production' : 'development'),
    __PROD__: JSON.stringify(prod),
    __BUILD__: JSON.stringify(BUILD),
  },
  logLevel: 'info',
});

if (serveur) {
  await contexte.watch();
  const { port } = await contexte.serve({ servedir: dist, port: 5173, host: reseau ? '0.0.0.0' : '127.0.0.1' });
  console.log(`\n  Application : http://localhost:${port}\n`);
  if (reseau) console.log('  Depuis une tablette : http://<adresse IP de cet ordinateur>:' + port + '\n');
} else {
  await contexte.rebuild();
  await contexte.dispose();
  console.log(`\n  Build terminé : ${dist}\n`);
}
