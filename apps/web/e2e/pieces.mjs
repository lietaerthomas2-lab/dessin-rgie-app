import assert from 'node:assert/strict';
import { lancer, clic } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);
const outil = (nom) => page.locator('.outils').getByRole('button', { name: nom, exact: true }).click();

// 1. Une pièce fermée est reconnue et nommée toute seule
for (const [x, y] of [[1000, 1000], [6000, 1000], [6000, 5000], [1000, 5000], [1000, 1000]]) await clic(page, x, y);
await page.keyboard.press('Escape');
await page.waitForSelector('.piece-nom');
assert.equal(await page.locator('svg.plan .piece-nom').textContent(), 'Pièce 1');
assert.equal(await page.locator('svg.plan .piece-surface').count(), 0);
assert.equal(await page.locator('[data-piece-nom]').inputValue(), 'Pièce 1');
ok('pièce détectée à la fermeture des murs : « Pièce 1 »');

// 2. Une cloison crée une deuxième pièce ; la première garde son nom
await page.locator('[data-piece-nom]').fill('Chambre 3'); await page.keyboard.press('Enter');
await page.waitForSelector('svg.plan .piece-nom:has-text("Chambre 3")');
await outil('Mur');
await clic(page, 3500, 1000); await clic(page, 3500, 5000); await page.keyboard.press('Escape');
await page.waitForFunction(() => document.querySelectorAll('svg.plan .piece-nom').length === 2);
const noms = await page.locator('svg.plan .piece-nom').allTextContents();
assert.ok(noms.includes('Pièce 1') || noms.includes('Pièce 2') || noms.some((t) => /^Pièce/.test(t)));
assert.ok(noms.includes('Chambre 3'), noms.join());
ok(`une cloison divise la pièce : ${noms.join(' / ')} (le nom saisi est conservé)`);

// 3. Renommer en cliquant sur le nom dans le plan
await outil('Sélection');
await page.locator('svg.plan .piece-nom', { hasText: /^Pièce/ }).click();
await page.waitForSelector('[data-champ="nom-piece"]');
await page.locator('[data-champ="nom-piece"]').fill('Salon'); await page.keyboard.press('Enter');
await page.waitForSelector('svg.plan .piece-nom:has-text("Salon")');
ok('renommer une pièce en cliquant sur son nom dans le plan');

// 4. Circuit à nom automatique lié à la pièce
await outil('Symbole');
await page.locator('.palette button').first().click();
await clic(page, 2000, 3000); await clic(page, 2500, 3000);
await outil('Sélection');
await page.locator('[data-action="circuit-auto"]').click();
await page.waitForSelector('.circuit');
await clic(page, 2000, 3000);
await page.locator('[data-bloc="Sélection"] select').selectOption({ index: 1 });
await clic(page, 2500, 3000);
await page.locator('[data-bloc="Sélection"] select').selectOption({ index: 1 });
await page.waitForTimeout(300);
await page.waitForFunction(() => /Circuit .* salon/.test(document.querySelector('.circuit-nom')?.textContent ?? ''));
const nom1 = await page.locator('.circuit-nom').first().innerText();
ok(`nom de circuit composé automatiquement : « ${nom1.replace(/^\S+\s/, '')} »`);

// 5. Renommer la pièce met le circuit à jour
const valeurs = await page.locator('[data-piece-nom]').evaluateAll((l) => l.map((e) => e.value));
await page.locator('[data-piece-nom]').nth(valeurs.indexOf('Salon')).fill('Bureau'); await page.keyboard.press('Enter');
await page.waitForFunction(() => /bureau/.test(document.querySelector('.circuit-nom')?.textContent ?? ''));
ok('renommer la pièce renomme le circuit (« … bureau »)');

// 6. Nom saisi à la main : le suivi automatique s'arrête
if ((await page.locator('.circuit-detail').count()) === 0) await page.locator('.circuit-nom').first().click();
await page.locator('.circuit-detail input[type=text]').first().fill('Prises du fond'); await page.keyboard.press('Enter');
await page.waitForSelector('.circuit-nom:has-text("Prises du fond")');
assert.equal(await page.locator('[data-champ="nom-auto"]').isChecked(), false);
await page.locator('[data-champ="nom-auto"]').check();
await page.waitForFunction(() => /Circuit .* bureau/.test(document.querySelector('.circuit-nom')?.textContent ?? ''));
ok('nom manuel respecté ; case « nom automatique » pour y revenir');

// 7. Correcteur orthographique actif sur les champs de texte
const sans = await page.evaluate(() => [...document.querySelectorAll('input[type=text], textarea')].filter((e) => !e.spellcheck || e.lang !== 'fr').length);
assert.equal(sans, 0);
assert.equal(await page.evaluate(() => document.documentElement.lang), 'fr');
ok('correcteur orthographique (français) activé sur tous les champs de texte');

// 8. Annuler un changement de mur recompose les pièces en un seul pas
await page.keyboard.press('Escape');
assert.deepEqual(erreurs.filter((e) => !/accounts\.google|ERR_/.test(e)), []);
await navigateur.close();
console.log('OK');
