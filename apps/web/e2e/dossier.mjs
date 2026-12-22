import require_fs from 'node:fs';
import assert from 'node:assert/strict';
import { lancer, clic } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);
const outil = (nom) => page.locator('.outils').getByRole('button', { name: nom, exact: true }).click();
const onglet = (nom) => page.getByRole('tab', { name: nom }).click();

for (const [x, y] of [[1000, 1000], [6000, 1000], [6000, 5000], [1000, 5000], [1000, 1000]]) await clic(page, x, y);
await page.keyboard.press('Escape');
await outil('Symbole');
await page.getByRole('option', { name: /Prise simple/ }).click();
await clic(page, 2000, 1100); await clic(page, 4500, 1100);
await page.getByRole('option', { name: /Interrupteur simple/ }).click(); await clic(page, 5900, 3000);
await outil('Sélection');
await onglet('Élévations');
await page.locator('[data-action="generer-elevations"]').click();
await page.waitForSelector('[data-elevation-svg]');

await onglet('Dossier PDF');
await page.waitForSelector('[data-dossier-apercu] svg.page-a4');
const nbPages = async () => page.locator('[data-dossier-apercu] svg.page-a4').count();
const attendu = await page.locator('[data-nb-pages]').getAttribute('data-nb-pages');
assert.equal(String(await nbPages()), attendu);
const avec = await nbPages();
assert.ok(avec >= 5, `couverture + unifilaire + plan + 2 élévations (+ listes) : ${avec}`);
assert.equal(await page.locator('[data-dossier-apercu] svg[data-couverture]').count(), 1);
ok(`l'aperçu montre ${avec} pages, couverture comprise`);

// numérotation globale : chaque page non couverture porte « n/N » dans son cartouche
const pages = await page.locator('[data-dossier-apercu] svg.page-a4').evaluateAll((svgs) => svgs.map((s) => ({ p: s.getAttribute('data-page'), t: s.textContent })));
assert.deepEqual(pages.map((x) => x.p), ['couverture', ...pages.slice(1).map((_, i) => `${i + 1}/${pages.length - 1}`)]);
ok('numérotation continue sur tout le dossier');

// échelle normalisée sur le plan et les élévations
const echelles = await page.locator('[data-dossier-apercu] .ds-echelle').allTextContents();
assert.ok(echelles.length >= 3 && echelles.every((e) => /^Échelle 1:\d+$/.test(e)), echelles.join(','));
ok(`échelles normalisées : ${echelles.join(' · ')}`);

// décocher les élévations retire 1 page (2 vues sur 1 page)
await page.locator('[data-section="elevations"]').uncheck();
await page.waitForTimeout(100);
assert.equal(await nbPages(), avec - 1);
await page.locator('[data-section="elevations"]').check();
await page.waitForTimeout(100);
assert.equal(await nbPages(), avec);
ok('les sections se cochent / décochent');

// une vue exclue du dossier disparaît du dossier
await onglet('Élévations');
await page.locator('[data-elevation-id]').first().click();
await page.getByLabel('Dans le dossier PDF').uncheck();
await onglet('Dossier PDF');
assert.equal(await page.locator('[data-elevation-page]').count(), 1);
ok('une élévation « hors dossier » n\'est pas imprimée');
await onglet('Élévations');
await page.locator('[data-elevation-id]').first().click();
await page.getByLabel('Dans le dossier PDF').check();
await onglet('Dossier PDF');

// capture de contrôle
await page.locator('[data-dossier-apercu] svg.page-a4').nth(0).screenshot({ path: '/tmp/dossier-couverture.png' });
for (const [i, nom] of [[2, 'plan'], [3, 'elev']]) await page.locator('[data-dossier-apercu] svg.page-a4').nth(i).screenshot({ path: `/tmp/dossier-${nom}.png` });

// impression : le dossier seul, une page A4 paysage par feuille
await page.evaluate(() => { window.print = () => {}; });
await page.locator('[data-action="imprimer-dossier"]').click();
await page.waitForSelector('#zone-impression svg.page-a4', { state: 'attached' });
await page.waitForTimeout(300);
const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
require_fs.writeFileSync('/tmp/dossier.pdf', pdf);
const nbPdf = (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;
assert.equal(nbPdf, avec);
ok(`le PDF contient ${nbPdf} pages A4`);
await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
await page.waitForTimeout(150);
assert.equal(await page.locator('#zone-impression').count(), 0);
assert.equal(await page.evaluate(() => document.body.classList.contains('impression')), false);
ok("l'écran d'impression disparaît après l'impression");
assert.deepEqual(erreurs.filter((e) => !/accounts\.google|Failed to load resource/.test(e)), []);
ok('aucune erreur dans la console');
console.log('TOUT EST OK');
await navigateur.close();
