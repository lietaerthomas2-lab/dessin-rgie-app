import assert from 'node:assert/strict';
import { lancer, clic } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);
const onglet = (nom) => page.getByRole('tab', { name: nom }).click();
const lignes = () => page.locator('[data-influence-ligne]');

// 1. Une pièce dessinée = une ligne créée toute seule
for (const [x, y] of [[1000, 1000], [6000, 1000], [6000, 5000], [1000, 5000], [1000, 1000]]) await clic(page, x, y);
await page.keyboard.press('Escape');
await onglet('Influences externes');
await page.waitForSelector('[data-tableau-influences]');
await page.waitForFunction(() => document.querySelectorAll('[data-influence-ligne]').length === 1);
assert.equal(await lignes().first().locator('input[aria-label="Espace / zone / local"]').inputValue(), 'Pièce 1');
ok('la pièce du plan crée sa ligne « Pièce 1 » dans le tableau');

// 2. Renommer depuis le tableau renomme la pièce du plan
const champ = lignes().first().locator('input[aria-label="Espace / zone / local"]');
await champ.fill('Cave'); await champ.press('Enter');
await onglet('Plan de position');
await page.waitForFunction(() => [...document.querySelectorAll('[data-piece-nom]')].some((e) => e.value === 'Cave'));
await onglet('Influences externes');
assert.equal(await champ.inputValue(), 'Cave');
ok('renommer le local renomme la pièce (et inversement)');

// 3. Remplir un écart, supprimer la ligne : elle ne revient pas ; « Recréer » la remet
await lignes().first().locator('select[data-code="AD"]').selectOption('4');
assert.equal(await lignes().first().locator('select[data-code="AD"]').getAttribute('title'), '4 — Projections');
await lignes().first().locator('[data-action="influence-supprimer"]').click();
await page.waitForTimeout(200);
assert.equal(await lignes().count(), 0);
await onglet('Plan de position'); await onglet('Influences externes');
assert.equal(await lignes().count(), 0);
await page.locator('[data-action="influences-retablir"]').click();
await page.waitForFunction(() => document.querySelectorAll('[data-influence-ligne]').length === 1);
assert.equal(await lignes().first().locator('.inf-ecart').count(), 0);
ok('ligne supprimée non recréée ; « Recréer les lignes » la rétablit (vierge)');

// 4. Aide : étapes + glossaire complet
assert.ok(await page.locator('[data-zone="aide-influences"] ol li').count() >= 5);
await page.locator('[data-zone="glossaire-influences"] summary').click();
assert.equal(await page.locator('[data-aide-code]').count(), 26);
const ad = await page.locator('[data-aide-code="AD"]').textContent();
for (const t of ['Aspersion', 'Submersion', 'Salle de bain']) assert.ok(ad.includes(t), t);
const bb = await page.locator('[data-aide-code="BB"]').textContent();
assert.ok(bb.includes('Très faible'));
ok('aide : mode d\'emploi en 5 étapes + glossaire des 26 colonnes avec la signification des chiffres');

// 5. Info-bulle d'en-tête
const titre = await page.locator('th.inf-libelle').first().getAttribute('title');
assert.match(titre, /Température ambiante — Plage de température/);
ok('survol d\'un en-tête : nom complet et explication');

assert.deepEqual(erreurs.filter((e) => !/accounts\.google|ERR_/.test(e)), []);
await navigateur.close();
console.log('OK');
