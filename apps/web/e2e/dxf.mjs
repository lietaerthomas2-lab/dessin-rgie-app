import assert from 'node:assert/strict';
import { lancer } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);

const p = (...l) => l.join('\n') + '\n';
const ligne = (c, x1, y1, x2, y2) => p(0, 'LINE', 8, c, 10, x1, 20, y1, 30, 0, 11, x2, 21, y2, 31, 0);
const dxf =
  p(0, 'SECTION', 2, 'HEADER', 9, '$INSUNITS', 70, 5, 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES') +
  ligne('A-MURS', 0, 0, 800, 0) + ligne('A-MURS', 800, 0, 800, 600) + ligne('A-MURS', 800, 600, 0, 600) + ligne('A-MURS', 0, 600, 0, 0) +
  ligne('COTES', 0, -50, 800, -50) + ligne('COTES', 0, -60, 0, -40) + ligne('COTES', 800, -60, 800, -40) +
  p(0, 'CIRCLE', 8, 'MOBILIER', 10, 100, 20, 100, 40, 30) +
  p(0, 'ENDSEC', 0, 'EOF');

// 1. ouverture et lecture
await page.locator('[data-action="dxf-ouvrir"]').click();
await page.locator('[data-champ="dxf-fichier"]').setInputFiles({ name: 'plan.dxf', mimeType: 'application/dxf', buffer: Buffer.from(dxf) });
await page.waitForSelector('[data-zone="dxf-couches"]');
assert.equal(await page.locator('[data-couche]').count(), 2);
assert.equal(await page.locator('[data-couche="A-MURS"]').isChecked(), true);
assert.equal(await page.locator('[data-couche="COTES"]').isChecked(), false);
assert.equal(await page.locator('[data-champ="dxf-unite"]').inputValue(), 'cm');
assert.match(await page.locator('[data-zone="dxf-resume"]').textContent(), /4 murs seront créés/);
assert.match(await page.locator('[data-zone="import-dxf"]').textContent(), /1 CIRCLE/);
ok('couche « A-MURS » cochée d\'office, unité cm lue dans le fichier, 4 murs annoncés, cercle signalé comme non repris');

// 2. choix des couches
await page.locator('[data-couche="COTES"]').check();
assert.match(await page.locator('[data-zone="dxf-resume"]').textContent(), /7 murs seront créés/);
await page.locator('[data-couche="COTES"]').uncheck();
ok('cocher une couche met le décompte à jour');

// 3. import
await page.locator('[data-action="dxf-importer"]').click();
await page.waitForFunction(() => !document.querySelector('[data-zone="import-dxf"]'));
await page.waitForFunction(() => document.querySelectorAll('svg.plan .mur').length === 4);
await page.waitForFunction(() => document.querySelectorAll('[data-piece-nom]').length === 1);
ok('4 murs créés sur le plan, pièce détectée automatiquement');

// 4. échelle : 8 m x 6 m (le fichier est en cm)
const dims = await page.evaluate(() => {
  const l = [...document.querySelectorAll('svg.plan .mur')].map((e) => [+e.getAttribute('x1'), +e.getAttribute('y1'), +e.getAttribute('x2'), +e.getAttribute('y2')]);
  const xs = l.flatMap((q) => [q[0], q[2]]); const ys = l.flatMap((q) => [q[1], q[3]]);
  return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), Math.min(...xs), Math.min(...ys)];
});
assert.deepEqual(dims, [8000, 6000, 1000, 1000]);
ok('dimensions 8 000 × 6 000 mm, calé à 1 m du coin');

// 5. un seul « annuler »
await page.keyboard.press('Control+z');
await page.waitForFunction(() => document.querySelectorAll('svg.plan .mur').length === 0);
ok('annuler retire tout l\'import d\'un coup');

// 5b. double trait
const dbl = p(0, 'SECTION', 2, 'ENTITIES') + ligne('M', 0, 0, 800, 0) + ligne('M', 800, 0, 800, 600) + ligne('M', 800, 600, 0, 600) + ligne('M', 0, 600, 0, 0) +
  ligne('M', 20, 20, 780, 20) + ligne('M', 780, 20, 780, 580) + ligne('M', 780, 580, 20, 580) + ligne('M', 20, 580, 20, 20) + p(0, 'ENDSEC', 0, 'EOF');
await page.locator('[data-action="dxf-ouvrir"]').click();
await page.locator('[data-champ="dxf-fichier"]').setInputFiles({ name: 'd.dxf', mimeType: 'application/dxf', buffer: Buffer.from(dbl) });
await page.waitForSelector('[data-champ="dxf-double"]');
await page.locator('[data-champ="dxf-unite"]').selectOption('cm');
assert.match(await page.locator('[data-zone="dxf-resume"]').textContent(), /8 murs/);
await page.locator('[data-champ="dxf-double"]').check();
assert.match(await page.locator('[data-zone="dxf-resume"]').textContent(), /4 murs/);
await page.locator('[data-action="dxf-importer"]').click();
await page.waitForFunction(() => document.querySelectorAll('svg.plan .mur').length === 4);
await page.keyboard.press('Control+z');
await page.waitForFunction(() => document.querySelectorAll('svg.plan .mur').length === 0);
ok('murs à double trait : 8 traits fusionnés en 4 murs');

// 6. fichier invalide
await page.locator('[data-action="dxf-ouvrir"]').click();
await page.locator('[data-champ="dxf-fichier"]').setInputFiles({ name: 'plan.dwg', mimeType: 'application/octet-stream', buffer: Buffer.from('AC1032\0\0\0binaire') });
await page.waitForSelector('[data-zone="dxf-erreur"]');
assert.match(await page.locator('[data-zone="dxf-erreur"]').textContent(), /DXF/);
assert.equal(await page.locator('[data-action="dxf-importer"]').isDisabled(), true);
await page.locator('[data-action="dxf-fermer"]').click();
ok('un fichier DWG/binaire est refusé avec une explication');

assert.deepEqual(erreurs.filter((e) => !/accounts\.google|ERR_/.test(e)), []);
await navigateur.close();
console.log('OK');
