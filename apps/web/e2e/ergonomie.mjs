import assert from 'node:assert/strict';
import { lancer, clic } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => { indexedDB.deleteDatabase('dessin-rgie'); localStorage.clear(); }); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);

// 1. Annuler / Rétablir visibles avec compteur
const annuler = page.locator('[data-action="historique-annuler"]').first();
await page.locator('.outils').getByRole('button', { name: 'Mur', exact: true }).click();
await clic(page, 1000, 1000); await clic(page, 3000, 1000); await page.keyboard.press('Escape');
await page.waitForTimeout(200);
const badge = await annuler.locator('.outil-badge').innerText();
assert.ok(Number(badge) >= 1, `compteur ${badge}`);
await annuler.click(); await page.waitForTimeout(200);
assert.equal(await page.locator('svg.plan line.mur').count(), 0);
await page.locator('[data-action="historique-refaire"]').first().click(); await page.waitForTimeout(200);
assert.equal(await page.locator('svg.plan line.mur').count(), 1);
ok('boutons Annuler/Rétablir de la colonne avec compteur');

// 2. Favoris et récents de la palette
await page.getByRole('button', { name: 'Symbole', exact: true }).click();
await page.waitForSelector('.palette');
const premier = page.locator('.palette-item').first();
await premier.hover();
await premier.locator('[data-action="palette-favori"]').click();
assert.equal(await page.locator('[data-zone="palette-favoris"] .palette-symbole').count(), 1);
await page.reload(); await page.waitForSelector('svg.plan');
await page.getByRole('button', { name: 'Symbole', exact: true }).click();
await page.waitForSelector('.palette');
assert.equal(await page.locator('[data-zone="palette-favoris"] .palette-symbole').count(), 1, 'favori conservé');
ok('favori ajouté et conservé après rechargement');
await page.locator('.palette-item .palette-symbole').nth(3).click();
assert.ok(await page.locator('[data-zone="palette-recents"] .palette-symbole').count() >= 1);
ok('symbole choisi ajouté aux récents');

// 3. Recherche sans accent
const champ = page.locator('.palette input[type="search"], .palette input[type="text"]').first();
await champ.fill('eclairage');
await page.waitForTimeout(150);
assert.ok(await page.locator('.palette-item .palette-symbole').count() > 0);
ok('recherche « eclairage » trouve les symboles sans accent');

// 4. Colonnes d'outils des autres onglets
for (const [onglet, action] of [['Dossier', 'imprimer-dossier'], ['Influences', 'influence-ajouter']]) {
  await page.getByRole('tab', { name: new RegExp(onglet, 'i') }).click();
  await page.waitForSelector(`[data-action="${action}"]`);
}
ok('colonnes d\'outils Dossier et Influences');
await page.getByRole('tab', { name: /Liste/i }).click();
await page.waitForSelector('[data-action="liste-csv"]');
ok('export CSV de la liste des circuits');

assert.equal(erreurs.filter((e) => !/accounts\.google|ERR_|403|favicon/.test(e)).length, 0, erreurs.join('\n'));
await navigateur.close();
console.log(`\n${n} vérifications OK`);
