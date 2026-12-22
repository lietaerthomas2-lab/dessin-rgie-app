import assert from 'node:assert/strict';
import { lancer, clic } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);

const outil = (nom) => page.locator('.outils').getByRole('button', { name: nom, exact: true }).click();
for (const [x, y] of [[1000, 1000], [6000, 1000], [6000, 5000], [1000, 5000], [1000, 1000]]) await clic(page, x, y);
await page.keyboard.press('Escape');
await outil('Symbole');
await page.locator('.palette button').first().click();
await clic(page, 3000, 1100);
await clic(page, 4500, 1100);
await outil('Sélection');

// 1. Créer deux circuits
const champ = page.locator('.ajout-circuit input');
await champ.fill('Circuit prise salon'); await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
await champ.fill('Circuit cuisine'); await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
assert.equal(await page.locator('.circuit').count(), 2);
ok('deux circuits créés');

// 2. Avertissement : 2 symboles sans circuit
assert.match(await page.locator('.avertissement').innerText(), /2 symbole/);
ok('avertissement « 2 symbole(s) sans circuit »');

// 3. Affecter le premier symbole : anneau coloré + compteur
await clic(page, 3000, 1100);
await page.locator('[data-bloc="Sélection"] select').selectOption({ label: 'Circuit prise salon' });
assert.equal(await page.locator('.anneau-circuit').count(), 1);
assert.match(await page.locator('.avertissement').innerText(), /1 symbole/);
ok('symbole affecté : anneau de couleur sur le plan, 1 symbole restant sans circuit');

// 4. Même circuit pour le second : même couleur
await clic(page, 4500, 1100);
await page.locator('[data-bloc="Sélection"] select').selectOption({ label: 'Circuit prise salon' });
const couleurs = await page.locator('.anneau-circuit').evaluateAll((l) => l.map((e) => e.dataset.circuitCouleur));
assert.equal(couleurs.length, 2); assert.equal(couleurs[0], couleurs[1]);
assert.equal(await page.locator('.avertissement').count(), 0);
ok('second symbole sur le même circuit : même couleur, plus d\'avertissement');

// 5. Renommer
await page.locator('.circuit-nom', { hasText: 'Circuit prise salon' }).click();
await page.locator('.circuit-detail input').first().fill('Prises salon RDC'); await page.keyboard.press('Enter');
await page.waitForSelector('.circuit-nom:has-text("Prises salon RDC")');
assert.equal(await page.locator('.circuit-ligne', { hasText: 'Prises salon RDC' }).locator('.legende-qte').innerText(), '2');
ok('circuit renommé, compteur = 2 éléments');

// 6. Matériel
assert.match(await page.locator('.materiel').innerText(), /2 pc/);
ok('liste du matériel : 2 pièces');

// 7. Supprimer le circuit : symboles conservés, sans anneau ; annuler restitue
await page.locator('.circuit-detail').getByRole('button', { name: 'Supprimer' }).click();
assert.equal(await page.locator('.anneau-circuit').count(), 0);
assert.equal(await page.locator('svg.plan > g > g.element').count(), 2);
await page.keyboard.press('Control+z');
assert.equal(await page.locator('.anneau-circuit').count(), 2);
ok('supprimer un circuit détache les symboles (conservés) ; annuler restitue tout');

// 8. Persistance
await page.waitForTimeout(700);
await page.reload(); await page.waitForSelector('.circuit');
assert.equal(await page.locator('.anneau-circuit').count(), 2);
ok('rechargement : circuits et affectations conservés');

assert.deepEqual(erreurs.filter((e) => !/accounts\.google|Failed to load resource/.test(e)), []);
ok('aucune erreur dans la console');
await navigateur.close();
console.log('\nTOUT EST OK');
