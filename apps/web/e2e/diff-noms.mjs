import assert from 'node:assert/strict';
import { lancer } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);
const blocTableau = page.locator('[data-bloc="Tableau et arrivée"]');

// 1. Deux différentiels : noms automatiques
await blocTableau.getByRole('button', { name: /Ajouter un différentiel/ }).click();
await blocTableau.getByRole('button', { name: /Ajouter un différentiel/ }).click();
await page.waitForFunction(() => document.querySelectorAll('[data-differentiel-nom]').length >= 3);
let noms = await page.locator('[data-differentiel-nom]').allTextContents();
assert.deepEqual(noms, ['Diff300 général', 'Diff30 (vide)', 'Diff30 (vide) (2)']);
ok(`noms des différentiels : ${noms.join(' | ')}`);

// 2. Un circuit rattaché au premier différentiel : le nom suit
await page.locator('[data-action="circuit-auto"]').click();
await page.waitForSelector('.circuit-detail select');
const sel = page.locator('.circuit-detail select').filter({ has: page.locator('option', { hasText: 'Diff30' }) }).first();
await sel.selectOption({ index: 1 });
await page.waitForFunction(() => [...document.querySelectorAll('[data-differentiel-nom]')].some((e) => /^Diff30 A$/.test(e.textContent)));
noms = await page.locator('[data-differentiel-nom]').allTextContents();
ok(`après rattachement du circuit A : ${noms.join(' | ')}`);

// 3. La colonne de droite défile jusqu'au dernier bloc
const defile = await page.evaluate(() => {
  const a = document.querySelector('aside.panneau');
  const avant = a.scrollTop;
  a.scrollTop = a.scrollHeight;
  const dernier = a.lastElementChild.getBoundingClientRect();
  const r = a.getBoundingClientRect();
  return { avant, apres: a.scrollTop, plusHaut: a.scrollHeight > a.clientHeight, basVisible: dernier.bottom <= r.bottom + 2 };
});
assert.ok(defile.plusHaut && defile.apres > defile.avant && defile.basVisible, JSON.stringify(defile));
const hauteurs = await page.evaluate(() => [...document.querySelectorAll('aside.panneau > *')].map((e) => e.getBoundingClientRect().height));
assert.ok(hauteurs.filter((h) => h > 0).every((h) => h > 20), hauteurs.join(','));
ok('colonne de droite : les blocs ne sont plus écrasés, la colonne défile jusqu\'en bas');

assert.deepEqual(erreurs.filter((e) => !/accounts\.google|ERR_/.test(e)), []);
await navigateur.close();
console.log('OK');
