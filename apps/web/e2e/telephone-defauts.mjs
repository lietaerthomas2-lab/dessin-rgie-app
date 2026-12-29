import assert from 'node:assert/strict';
import { lancer } from './aide.mjs';

// ---- 1. Téléphone : outils atteignables, étages et import en menus déroulants ----
const tel = await lancer({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
let { page } = tel;
await page.goto(tel.url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);
const premier = await page.evaluate(() => {
  const nav = document.querySelector('nav.outils'); const b = nav.querySelector('.outil-groupe button');
  const rn = nav.getBoundingClientRect(); const rb = b.getBoundingClientRect();
  return { gauche: rb.left - rn.left, scroll: nav.scrollLeft };
});
assert.ok(premier.gauche >= -1, `premier outil visible (${premier.gauche})`);
ok('le premier outil (Sélection) est visible et la barre défile');
assert.equal(await page.locator('.barre-etages-tel').count(), 1);
assert.equal(await page.locator('.barre-etages > .etage-btn').count(), 0, 'plus de boutons d\'étage en ligne');
await page.locator('[data-zone="etage-liste"] summary').click();
await page.locator('[data-action="etage-ajouter"]').click();
await page.waitForTimeout(200);
assert.ok((await page.locator('[data-zone="etage-liste"] summary').innerText()).includes('1'), await page.locator('[data-zone="etage-liste"] summary').innerText());
ok('étages et création dans un menu déroulant');
await page.locator('[data-zone="menu-importer"] summary').click();
assert.equal(await page.locator('[data-action="dxf-ouvrir"]').isVisible(), true);
assert.equal(await page.locator('[data-action="photo-ouvrir"]').isVisible(), true);
ok('import de plan et de photo dans un menu déroulant');
await tel.navigateur.close();

// ---- 2. Unifilaire : symboles en boutons, valeurs par défaut, « Circuit A » ----
const b = await lancer();
page = b.page;
await page.goto(b.url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);
await page.getByRole('tab', { name: 'Unifilaire' }).click();
await page.waitForSelector('svg.page-a4');
await page.locator('svg.page-a4 [data-cible="ajout-differentiel"]').first().click();
await page.keyboard.press('Escape');
await page.locator('svg.page-a4 [data-cible="ajout-circuit"]').first().click();
await page.waitForSelector('[data-action="barre-disjoncteur"]');
assert.equal(await page.locator('[data-action="barre-disjoncteur"] svg').count(), 1);
assert.equal(await page.locator('[data-action="barre-differentiel"] svg').count(), 1);
ok('le choix « Ajouter sur cette barre » affiche des symboles');
await page.locator('[data-action="barre-disjoncteur"]').click();
await page.waitForSelector('.menu-contexte');
const champ = (s) => page.locator(`.menu-contexte ${s}`);
assert.equal(await champ('[data-champ="nom-auto"]').isChecked(), true);
assert.equal(await page.locator('.menu-contexte input[type="text"]').first().inputValue(), 'Circuit A');
ok('nom automatique précoché, premier circuit « Circuit A »');
await page.waitForTimeout(2500);
const cables = await page.evaluate(async () => {
  const bd = await new Promise((r) => { const q = indexedDB.open('dessin-rgie'); q.onsuccess = () => r(q.result); });
  const tout = await new Promise((r) => { const q = bd.transaction('projets').objectStore('projets').getAll(); q.onsuccess = () => r(q.result); });
  return JSON.stringify(tout);
});
assert.match(cables, /VOB Eca 3G2,5/);
assert.match(cables, /"mode":"paroi","conduit":true/);
ok('câble VOB Eca 3G2,5, pose dans une paroi, dans un conduit');
await page.keyboard.press('Escape');
await page.locator('svg.page-a4 [data-cible="ajout-circuit"]').first().click();
await page.locator('[data-action="barre-disjoncteur"]').click();
await page.waitForSelector('.menu-contexte');
assert.equal(await page.locator('.menu-contexte input[type="text"]').first().inputValue(), 'Circuit B');
ok('le circuit suivant s\'appelle « Circuit B »');
await b.navigateur.close();
console.log(`\n${n} vérifications OK`);
