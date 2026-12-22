import assert from 'node:assert/strict';
import { lancer } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);
const onglet = (nom) => page.getByRole('tab', { name: nom }).click();

await onglet('Influences externes');
await page.waitForSelector('[data-tableau-influences]');
assert.equal(await page.locator('[data-influence-ligne]').count(), 0);
assert.equal(await page.locator('[data-ligne-normale] .inf-case').count(), 26);
assert.equal((await page.locator('[data-ligne-normale] .inf-case').first().textContent()).trim(), '4/5/8');
ok('tableau vide : rappel des valeurs non spécifiques (AA : 4/5/8…)');

await page.locator('[data-action="influence-ajouter"]').click();
await page.locator('[data-action="influence-ajouter"]').click();
assert.equal(await page.locator('[data-influence-ligne]').count(), 2);
const l1 = page.locator('[data-influence-ligne]').nth(0);
await l1.locator('input[aria-label="Espace / zone / local"]').fill('Cave compteur');
await l1.locator('input[aria-label="Espace / zone / local"]').press('Enter');
await l1.locator('input[aria-label="Bâtiment"]').fill('Bâtiment A');
await l1.locator('input[aria-label="Bâtiment"]').press('Enter');
await l1.locator('select[data-code="AD"]').selectOption('4');
await l1.locator('select[data-code="BC"]').selectOption('4');
await l1.locator('select[data-code="GAZ"]').selectOption('2');
await page.waitForTimeout(150);
assert.equal(await page.locator('[data-influence-ligne]').nth(0).locator('.inf-ecart').count(), 3);
ok('ajouter deux locaux ; saisir nom, bâtiment et trois écarts (AD 4, BC 4, zone Ex 2)');

await page.locator('[data-influence-ligne]').nth(0).locator('input[aria-label="Remarques"]').fill('Local humide');
await page.locator('[data-influence-ligne]').nth(0).locator('input[aria-label="Remarques"]').press('Enter');
await page.locator('[data-influence-ligne]').nth(1).locator('[data-action="influence-supprimer"]').click();
await page.waitForTimeout(100);
assert.equal(await page.locator('[data-influence-ligne]').count(), 1);
ok('remarque saisie ; suppression d\'une ligne');

await page.locator('[data-influence-ligne] select[data-code="AD"]').selectOption('');
await page.waitForTimeout(100);
assert.equal(await page.locator('[data-influence-ligne] .inf-ecart').count(), 2);
await page.keyboard.press('Control+z');
await page.waitForTimeout(100);
assert.equal(await page.locator('[data-influence-ligne] .inf-ecart').count(), 3);
ok('retirer un écart puis annuler');

// dossier : option désactivée par défaut
await onglet('Dossier');
await page.waitForSelector('[data-dossier-apercu]');
assert.equal(await page.locator('[data-dossier-apercu] [data-liste="influences"]').count(), 0, 'le document est facultatif');
await page.locator('[data-section="influences"]').check();
await page.waitForSelector('[data-dossier-apercu] [data-liste="influences"]');
assert.equal(await page.locator('[data-dossier-apercu] [data-influence-page-ligne]').count(), 1);
assert.equal(await page.locator('[data-dossier-apercu] [data-ecart]').count(), 3);
assert.ok((await page.locator('[data-dossier-apercu] [data-liste="influences"]').textContent()).includes('Cave compteur'));
ok('dossier : page des influences externes sur demande, avec les écarts');

assert.deepEqual(erreurs.filter((e) => !/accounts\.google|ERR_/.test(e)), [], 'aucune erreur console');
ok('aucune erreur dans la console');
await navigateur.close();
