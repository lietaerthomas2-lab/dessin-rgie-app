import assert from 'node:assert/strict';
import { lancer, clic } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);
const outil = (nom) => page.locator('.outils').getByRole('button', { name: nom, exact: true }).click();
const onglet = (nom) => page.getByRole('tab', { name: nom }).click();
const mode = (nom) => page.getByRole('button', { name: nom, exact: true }).click();
const sel = '[data-bloc="Sélection"]';

for (const [x, y] of [[1000, 1000], [6000, 1000], [6000, 5000], [1000, 5000], [1000, 1000]]) await clic(page, x, y);
await page.keyboard.press('Escape');
await page.getByRole('option', { name: /Prise simple/ }).click().catch(() => {});

// un onglet « Schéma libre » n'existe plus : un seul onglet, deux vues
assert.equal(await page.getByRole('tab', { name: 'Schéma libre' }).count(), 0);
ok('un seul onglet « Schéma unifilaire » (plus d\'onglet « Schéma libre »)');

// circuit A + une prise
await outil('Symbole');
await page.getByRole('option', { name: /Prise simple 2P\+T/ }).click();
await clic(page, 2500, 1100);
await outil('Sélection');
const ajouterCircuit = async (nom) => {
  await page.locator('.ajout-circuit input').fill(nom);
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
};
await ajouterCircuit('Prises salon');
await clic(page, 2500, 1100);
await page.locator(`${sel} select`).selectOption({ label: 'Prises salon' });

// première ouverture de l'éditeur : le schéma est dessiné d'après le modèle
await onglet('Schéma unifilaire');
await mode('Éditeur libre');
await page.waitForSelector('svg.canevas-svg');
await page.waitForTimeout(200);
const disj = () => page.locator('svg.canevas-svg text').filter({ hasText: /^Q\d+$/ }).count();
assert.equal(await disj(), 1);
ok('première ouverture de l\'éditeur : le circuit A est déjà dessiné');

// retour au plan : deuxième circuit + deuxième prise, sans jamais « Disposer »
await onglet('Plan de position');
await outil('Symbole');
await page.getByRole('option', { name: /Prise simple 2P\+T/ }).click();
await clic(page, 4000, 1100);
await outil('Sélection');
await ajouterCircuit('Cuisine');
await clic(page, 4000, 1100);
await page.locator(`${sel} select`).selectOption({ label: 'Cuisine' });
await onglet('Schéma unifilaire');
await mode('Éditeur libre');
await page.waitForSelector('svg.canevas-svg');
assert.equal(await disj(), 2);
ok('le deuxième circuit et sa prise apparaissent dans l\'éditeur sans « Disposer automatiquement »');

// la page A4 montre le même schéma
await mode('Page A4');
await page.waitForSelector('svg.page-a4');
assert.equal(await page.locator('svg.page-a4 .uni-branche').count(), 2);
ok('la page A4 montre les mêmes deux circuits');

// annuler : « Annuler » défait l'affectation, puis la création du circuit AVEC son dessin (une seule étape chacun)
const annuler = page.locator('button[title*="Annuler"], button[aria-label*="Annuler"]').first();
await annuler.click(); await annuler.click();
await page.waitForTimeout(150);
await mode('Éditeur libre');
await page.waitForSelector('svg.canevas-svg');
assert.equal(await disj(), 1);
ok('deux « Annuler » retirent le circuit Cuisine et son dessin, sans rester bloqué');

assert.deepEqual(erreurs.filter((e) => !/accounts\.google|ERR_|403/.test(e)), []);
ok('aucune erreur dans la console');
await navigateur.close();
