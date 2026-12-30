import assert from 'node:assert/strict';
import { lancer } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => { indexedDB.deleteDatabase('dessin-rgie'); localStorage.clear(); }); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);
const versGalerie = async () => { await page.getByRole('tab', { name: /Galerie/ }).click(); await page.waitForSelector('.galerie-groupe'); };
await versGalerie();
const familles = () => page.locator('.galerie-groupe').evaluateAll((l) => l.map((e) => e.getAttribute('data-famille')));
const avant = await familles();
assert.ok(avant.length >= 3);

// 1. Organiser : monter la 2e catégorie
assert.equal(await page.locator('[data-action="categorie-monter"]').count(), 0);
await page.locator('[data-action="palette-organiser"]').click();
await page.locator(`[data-action="categorie-monter"][data-cat="${avant[1]}"]`).click();
await page.waitForTimeout(200);
const apres = await familles();
assert.equal(apres[0], avant[1]); assert.equal(apres[1], avant[0]);
ok('une catégorie remonte d\'un cran');

// 2. Descendre le premier symbole de la première catégorie
const symboles = (cat) => page.locator(`[data-famille="${cat}"] .carte-symbole header strong`).evaluateAll((l) => l.map((e) => e.textContent));
const s0 = await symboles(apres[0]);
await page.locator(`[data-famille="${apres[0]}"] [data-action="symbole-descendre"]`).first().click();
await page.waitForTimeout(200);
const s1 = await symboles(apres[0]);
assert.equal(s1[1], s0[0]); assert.equal(s1[0], s0[1]);
ok('un symbole descend d\'un cran');

// 3. Changer un symbole de catégorie
const nom = s1[0];
await page.locator(`[data-famille="${apres[0]}"] [data-action="symbole-categorie"]`).first().selectOption(apres[2]);
await page.waitForTimeout(200);
assert.ok((await symboles(apres[2])).includes(nom));
assert.ok(!(await symboles(apres[0])).includes(nom));
ok('un symbole change de catégorie');

// 4. Conservé après rechargement (enregistré dans le projet)
await page.waitForTimeout(2500);
await page.reload(); await page.waitForSelector('svg.plan');
await versGalerie();
const rechargees = await familles();
assert.equal(rechargees[0], avant[1]);
assert.ok((await symboles(apres[2])).includes(nom));
ok('l\'organisation est conservée avec le projet');
await page.getByRole('tab', { name: /Plan/ }).first().click();
await page.getByRole('button', { name: 'Symbole', exact: true }).click();
await page.waitForSelector('.palette');
assert.equal((await page.locator('.palette-famille').first().getAttribute('data-famille')), avant[1]);
assert.equal(await page.locator('[data-action="palette-organiser"]').count(), 0);
ok('la palette du plan suit le nouvel ordre, sans réglage');
await versGalerie();

// 5. Ordre d'origine
await page.locator('[data-action="palette-organiser"]').click();
await page.locator('[data-action="palette-ordre-origine"]').click();
await page.waitForTimeout(200);
assert.deepEqual(await familles(), avant);
ok('« Ordre d\'origine » rétablit tout');

assert.equal(erreurs.filter((e) => !/accounts\.google|ERR_|403|favicon/.test(e)).length, 0, erreurs.join('\n'));
await navigateur.close();
console.log(`\n${n} vérifications OK`);
