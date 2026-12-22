import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { lancer, clic } from './aide.mjs';

const fx = (n) => join(dirname(fileURLToPath(import.meta.url)), 'fixtures', n);
const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);
const outil = (nom) => page.locator('.outils').getByRole('button', { name: nom, exact: true }).click();

for (const [x, y] of [[1000, 1000], [6000, 1000], [6000, 5000], [1000, 5000], [1000, 1000]]) await clic(page, x, y);
await page.keyboard.press('Escape');
await outil('Symbole'); await page.getByRole('option', { name: /Prise simple/ }).click();
await clic(page, 2000, 1100); await outil('Sélection');

// 1. Noms des pièces déplaçables au glisser
const nom = page.locator('svg.plan .piece-nom');
const repere = page.locator('svg.plan line.mur').first();
const rel = async () => { const a = await nom.boundingBox(); const r = await repere.boundingBox(); return { x: a.x - r.x, y: a.y - r.y }; };
const avant = await nom.boundingBox();
const relAvant = await rel();
await page.mouse.move(avant.x + avant.width / 2, avant.y + avant.height / 2);
await page.mouse.down(); await page.mouse.move(avant.x + avant.width / 2 + 150, avant.y + avant.height / 2 + 90, { steps: 6 }); await page.mouse.up();
await page.waitForTimeout(150);
const relApres = await rel();
assert.ok(Math.abs(relApres.x - relAvant.x - 150) < 6 && Math.abs(relApres.y - relAvant.y - 90) < 6, `${JSON.stringify([relAvant, relApres])}`);
assert.equal(await page.locator('svg.plan .piece-surface').count(), 0);
await page.locator('[data-action="piece-recentrer"]').click();
await page.waitForTimeout(150);
const relRetour = await rel();
assert.ok(Math.abs(relRetour.x - relAvant.x) < 3 && Math.abs(relRetour.y - relAvant.y) < 3);
ok('nom de pièce déplaçable au glisser, remis au centre au bouton ; plus de surface affichée');

// 2. Dossier : plus d'anneaux de couleur
await page.locator('[data-action="circuit-auto"]').click();
await clic(page, 2000, 1100);
await page.locator('[data-bloc="Sélection"] select').selectOption({ index: 1 });
assert.ok((await page.locator('svg.plan .anneau-circuit').count()) >= 1);
await page.getByRole('tab', { name: 'Dossier PDF' }).click();
await page.waitForSelector('[data-dossier-apercu] svg.page-a4');
assert.equal(await page.locator('[data-dossier-apercu] .anneau-circuit').count(), 0);
ok('plan du dossier PDF sans anneaux de couleur (ils restent à l\'écran dans le plan)');

// 3. Annexes : photo, PNG, PDF de 2 pages
const base = Number(await page.locator('[data-nb-pages]').getAttribute('data-nb-pages'));
await page.locator('[data-champ="annexe-fichier"]').setInputFiles([fx('photo.jpg'), fx('logo.png'), fx('test.pdf')]);
await page.waitForFunction(() => document.querySelectorAll('[data-annexe]').length === 3, null, { timeout: 60000 });
assert.equal(await page.locator('[data-zone="annexe-erreur"]').count(), 0);
assert.equal(Number(await page.locator('[data-nb-pages]').getAttribute('data-nb-pages')), base + 4);
ok('photo + PNG + PDF (2 pages) ajoutés : 4 pages de plus');

// 4. Photos dans le cadre avec cartouche ; PDF en pleine page (portrait puis paysage)
assert.equal(await page.locator('[data-dossier-apercu] svg.page-a4 image[data-annexe-page]').count(), 2);
assert.equal(await page.locator('[data-dossier-apercu] .page-annexe.portrait').count(), 1);
assert.equal(await page.locator('[data-dossier-apercu] .page-annexe.paysage').count(), 1);
ok('photos avec cartouche ; PDF : page portrait + page paysage, sans cartouche');

// 5. Renommer, ordre, page entière, suppression
const noms = () => page.locator('[data-champ="annexe-nom"]').evaluateAll((l) => l.map((e) => e.value));
await page.locator('[data-champ="annexe-nom"]').first().fill('Coffret existant'); await page.keyboard.press('Enter');
await page.waitForFunction(() => document.querySelector('[data-champ="annexe-nom"]').value === 'Coffret existant');
await page.locator('[data-annexe]').nth(1).getByRole('button', { name: 'Monter' }).click();
assert.equal((await noms())[1], 'Coffret existant');
await page.locator('[data-annexe]').nth(0).locator('[data-champ="annexe-pleine-page"]').check();
assert.equal(await page.locator('[data-dossier-apercu] svg.page-a4 image[data-annexe-page]').count(), 1);
await page.locator('[data-annexe]').nth(2).locator('[data-action="annexe-supprimer"]').click();
assert.equal(await page.locator('[data-annexe]').count(), 2);
ok('annexes renommables, ordonnables, page entière au choix, supprimables');

// 6. Sommaire de la couverture : une ligne par annexe
const sommaire = await page.locator('[data-dossier-apercu] svg.page-a4').first().textContent();
assert.match(sommaire, /Annexe 1/); assert.match(sommaire, /Annexe 2/);
ok('sommaire de la couverture : « Annexe 1 », « Annexe 2 »');

await page.locator('[data-annexe]').nth(1).locator('[data-champ="annexe-pleine-page"]').check();
// 7. Impression réelle : une feuille par page, portrait pour le PDF portrait
await page.evaluate(() => document.querySelector('[data-action="imprimer-dossier"]').click());
await page.waitForSelector('#zone-impression', { state: 'attached' });
await page.evaluate(() => document.body.classList.add('impression'));
await page.emulateMedia({ media: 'print' });
const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
const texte = pdf.toString('latin1');
const tailles = [...texte.matchAll(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/g)].map((m) => [Math.round(+m[1]), Math.round(+m[2])]);
const portraits = tailles.filter(([w, h]) => h > w).length;
assert.ok(portraits >= 1, `aucune page portrait dans le PDF imprimé : ${JSON.stringify(tailles)}`);
assert.equal(tailles.length, Number(await page.locator('[data-nb-pages]').getAttribute('data-nb-pages')));
ok(`PDF imprimé : ${tailles.length} feuilles dont ${portraits} en portrait`);

assert.deepEqual(erreurs.filter((e) => !/accounts\.google|ERR_/.test(e)), []);
await navigateur.close();
console.log('OK');
