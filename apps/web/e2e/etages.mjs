import assert from 'node:assert/strict';
import { lancer, clic } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan'); await page.waitForTimeout(300);
const outil = (nom) => page.locator('.outils').getByRole('button', { name: nom, exact: true }).click();
const onglet = (nom) => page.getByRole('tab', { name: nom }).click();
const nbMurs = () => page.locator('svg.plan .mur').count();

// 1. rez : un carré de murs et une prise
for (const [x, y] of [[1000, 1000], [6000, 1000], [6000, 5000], [1000, 5000], [1000, 1000]]) await clic(page, x, y);
await page.keyboard.press('Escape');
await outil('Symbole'); await page.getByRole('option', { name: /Prise simple/ }).click();
await clic(page, 2000, 1100); await outil('Sélection');
assert.equal(await nbMurs(), 4);
assert.equal(await page.locator('[data-etage]').count(), 1);
ok('un seul étage au départ : le rez-de-chaussée');

// 2. ajout d'un étage : plan vide, fond fantôme absent du rez seul
await page.locator('[data-action="etage-ajouter"]').click();
await page.waitForFunction(() => document.querySelectorAll('[data-etage]').length === 2);
assert.equal(await page.locator('[data-etage][aria-pressed=true]').textContent(), 'Étage 1');
assert.equal(await nbMurs(), 0);
assert.equal(await page.locator('svg.plan [data-fantome]').count(), 4);
ok('« Étage 1 » créé et affiché, vide ; les murs du rez apparaissent en filigrane');

// 3. copie de la structure
await page.locator('[data-zone="etage-gerer"] summary').click();
await page.locator('[data-action="etage-copier"]').click();
await page.waitForFunction(() => document.querySelectorAll('svg.plan .mur').length === 4);
assert.equal(await page.locator('svg.plan g.element').count(), 0);
ok('structure copiée (4 murs), sans les symboles électriques');

// 4. nom unique des pièces entre étages
await page.waitForFunction(() => document.querySelectorAll('[data-piece-nom]').length >= 1);
const noms = await page.locator('[data-piece-nom]').evaluateAll((l) => l.map((e) => e.value));
assert.equal(noms.length, 1);
await page.locator('[data-etage]').first().click();
const nomsRez = await page.locator('[data-piece-nom]').evaluateAll((l) => l.map((e) => e.value));
assert.notEqual(nomsRez[0], noms[0], `${nomsRez} / ${noms}`);
ok(`noms de pièces distincts entre étages : « ${nomsRez[0]} » / « ${noms[0]} »`);

// 5. renommer, sous-sol, ordre
await page.locator('[data-etage]').nth(1).click();
await page.locator('[data-champ="etage-nom"]').fill('Combles'); await page.keyboard.press('Enter');
await page.waitForFunction(() => [...document.querySelectorAll('[data-etage]')].some((b) => b.textContent === 'Combles'));
await page.locator('[data-action="etage-sous-sol"]').click();
await page.waitForFunction(() => document.querySelectorAll('[data-etage]').length === 3);
const ordre = await page.locator('[data-etage]').allTextContents();
assert.deepEqual(ordre, ['Sous-sol', 'Rez-de-chaussée', 'Combles']);
ok(`ordre des étages : ${ordre.join(' < ')}`);

// 6. dossier : un plan par étage, nom dans le titre
await onglet('Dossier PDF');
await page.waitForSelector('[data-dossier-apercu] svg.page-a4');
const titres = await page.locator('[data-dossier-apercu] svg[data-couverture] .ds-couv-sommaire').allTextContents();
assert.ok(titres.some((t) => /Plan de position — Sous-sol/.test(t)) && titres.some((t) => /Plan de position — Combles/.test(t)) , titres.join('|'));
ok('dossier PDF : un plan de position par étage, nom d\'étage au sommaire');
await onglet('Plan de position');

// 7. la prise du rez reste attachée au rez ; supprimer « Combles »
await page.locator('[data-etage]', { hasText: 'Combles' }).click();
await page.locator('[data-zone="etage-gerer"] summary').click();
page.once('dialog', (d) => d.accept());
await page.locator('[data-action="etage-supprimer"]').click();
await page.waitForFunction(() => document.querySelectorAll('[data-etage]').length === 2);
await page.locator('[data-etage]', { hasText: 'Rez' }).click();
assert.equal(await nbMurs(), 4);
assert.equal(await page.locator('svg.plan g.element').count(), 1);
ok('suppression d\'un étage : le rez est intact');

// 8. annuler restitue l'étage supprimé
await page.keyboard.press('Control+z');
await page.waitForFunction(() => document.querySelectorAll('[data-etage]').length === 3);
ok('annuler restitue l\'étage et son contenu');

// 9. rechargement : les étages sont conservés
await page.waitForTimeout(1200);
await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForFunction(() => document.querySelectorAll('[data-etage]').length === 3);
ok('étages conservés après rechargement');

assert.deepEqual(erreurs.filter((e) => !/accounts\.google|ERR_/.test(e)), []);
await navigateur.close();
console.log('OK');
