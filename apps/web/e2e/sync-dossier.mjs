import assert from 'node:assert/strict';
import { lancer, clic } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
// faux « dossier Drive » : un dossier du système de fichiers privé du navigateur
await page.addInitScript(() => {
  window.showDirectoryPicker = async () => {
    const racine = await navigator.storage.getDirectory();
    return racine.getDirectoryHandle('faux-drive', { create: true });
  };
});
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(async () => { indexedDB.deleteDatabase('dessin-rgie'); const r = await navigator.storage.getDirectory(); await r.removeEntry('faux-drive', { recursive: true }).catch(() => {}); });
await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);

const fichiers = (sous) => page.evaluate(async (sous) => {
  const r = await navigator.storage.getDirectory();
  let d = await r.getDirectoryHandle('faux-drive', { create: true });
  if (sous) d = await d.getDirectoryHandle(sous).catch(() => null);
  if (d === null) return [];
  const res = [];
  for await (const [nom, h] of d.entries()) if (h.kind === 'file') res.push({ nom, texte: await (await h.getFile()).text() });
  return res;
}, sous);

// 1. choisir le dossier
await page.locator('[data-action="sync-ouvrir"]').click();
await page.locator('[data-action="sync-choisir"]').click();
await page.waitForSelector('[data-zone="sync-nom"]');
assert.equal(await page.locator('[data-zone="sync-nom"]').textContent(), 'faux-drive');
assert.ok(await page.locator('.sync-ok').count() === 1, 'état actif');
await page.locator('.sync-panneau').getByRole('button', { name: 'Fermer' }).click();
ok('choisir le dossier de sauvegarde active la sauvegarde automatique');

// 2. un dessin est enregistré tout seul dans le dossier
await clic(page, 1000, 1000); await clic(page, 4000, 1000); await page.keyboard.press('Escape');
await page.waitForTimeout(2500);
let f = (await fichiers()).filter((x) => x.nom.endsWith('.dessin-rgie.json'));
assert.equal(f.length, 1, JSON.stringify(f.map((x) => x.nom)));
assert.ok(Object.keys(JSON.parse(f[0].texte).murs).length >= 1, 'le mur est dans le fichier');
ok('le projet est écrit automatiquement dans le dossier à chaque modification');

// 3. une modification de plus met le même fichier à jour
await clic(page, 4000, 1000); await clic(page, 4000, 3000); await page.keyboard.press('Escape');
await page.waitForTimeout(2500);
const f2 = (await fichiers()).filter((x) => x.nom.endsWith('.dessin-rgie.json'));
assert.equal(f2.length, 1);
assert.ok(Object.keys(JSON.parse(f2[0].texte).murs).length > Object.keys(JSON.parse(f[0].texte).murs).length);
ok('le fichier est mis à jour (pas de doublon)');

// 4. « Exporter » écrit une copie datée dans Exports
await page.getByRole('button', { name: 'Exporter', exact: true }).first().click();
await page.waitForTimeout(500);
const ex = await fichiers('Exports');
assert.equal(ex.length, 1, 'une copie dans Exports');
assert.match(ex[0].nom, /\d{4}-\d{2}-\d{2} \d{2}h\d{2}\.dessin-rgie\.json$/);
ok('l’export va dans le sous-dossier Exports avec la date');

// 5. le dossier est retenu après rechargement et la sauvegarde reprend
await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(500);
await page.locator('[data-action="sync-ouvrir"]').click();
assert.equal(await page.locator('[data-zone="sync-nom"]').textContent(), 'faux-drive');
await page.locator('.sync-panneau').getByRole('button', { name: 'Fermer' }).click();
const avant = JSON.parse((await fichiers()).find((x) => x.nom.endsWith('.dessin-rgie.json')).texte);
await clic(page, 1500, 2000); await clic(page, 3000, 2000); await page.keyboard.press('Escape');
await page.waitForTimeout(2500);
const apres = JSON.parse((await fichiers()).find((x) => x.nom.endsWith('.dessin-rgie.json')).texte);
assert.ok(Object.keys(apres.murs).length > Object.keys(avant.murs).length);
ok('le dossier est mémorisé : la sauvegarde reprend après rechargement');

// 6. désactiver
await page.locator('[data-action="sync-ouvrir"]').click();
await page.locator('[data-action="sync-desactiver"]').click();
await page.waitForTimeout(300);
assert.equal(await page.locator('[data-zone="sync-nom"]').count(), 0);
ok('désactiver oublie le dossier');

assert.equal(erreurs.filter((e) => !/accounts\.google|ERR_|403|favicon/.test(e)).length, 0, erreurs.join('\n'));
await navigateur.close();
console.log(`\n${n} vérifications OK`);
