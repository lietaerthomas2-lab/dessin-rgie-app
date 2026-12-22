import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { join, dirname } from 'node:path';
import { lancer, clic } from './aide.mjs';

const fx = (n) => join(dirname(fileURLToPath(import.meta.url)), 'fixtures', n);
const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => { indexedDB.deleteDatabase('dessin-rgie'); for (const g of ['Client', 'Contrôleur', 'Dessinateur', 'Compteur']) localStorage.removeItem('dessin-rgie:groupe:' + g); });
await page.reload(); await page.waitForSelector('svg.plan'); await page.waitForTimeout(300);
const infos = page.locator('[aria-label="Informations du dossier"]');

// 1. Menus déroulants : fermés au départ, un par rôle + compteur
for (const g of ['Client', 'Contrôleur', 'Dessinateur', 'Compteur']) {
  const d = infos.locator(`details.groupe-deroulant[data-groupe="${g}"]`);
  assert.equal(await d.count(), 1, g);
  await d.locator('summary').click(); await d.locator('summary').click(); // se replie et se rouvre
}
ok('Client, Contrôleur, Dessinateur et Compteur sont des menus déroulants');

const groupe = (g) => infos.locator(`details.groupe-deroulant[data-groupe="${g}"]`);
const champ = async (g, label, val) => {
  const d = groupe(g);
  if (!(await d.evaluate((e) => e.open))) await d.locator('summary').click();
  await d.locator('.champ', { hasText: label }).locator('input').fill(val);
  await page.keyboard.press('Enter');
  await page.waitForTimeout(80);
};
await champ('Client', 'Nom', 'Maison Test');
await champ('Client', 'Téléphone', '0470 00 00 00');
await champ('Client', 'E-mail', 'client@exemple.be');
await champ('Contrôleur', 'Nom', 'Contrôle SA');
await champ('Contrôleur', 'N° de TVA', 'BE 0999.999.999');
await champ('Contrôleur', 'E-mail', 'ctrl@exemple.be');
await champ('Dessinateur', 'Nom', 'Dessin SRL');
await champ('Dessinateur', 'Adresse', 'Rue Test 1, 1000 Bruxelles');
await champ('Dessinateur', 'N° de TVA', 'BE 0123.456.789');
await champ('Dessinateur', 'Téléphone', '02 000 00 00');
await champ('Compteur', 'N° de compteur', '1234567');
await champ('Compteur', 'Code EAN', '541448900000000000');
ok('téléphone, e-mail, TVA, adresse et code EAN saisissables');

// 2. Logo
await groupe('Dessinateur').locator('[data-champ="logo-fichier"]').setInputFiles(fx('logo.png'));
await page.waitForSelector('[data-zone="logo"] img.logo-apercu');
ok('logo importé et prévisualisé');
await groupe('Dessinateur').locator('[data-champ="signature-fichier"]').setInputFiles(fx('photo.jpg'));
await page.waitForSelector('[data-zone="signature"] img.logo-apercu');
ok('signature (scan) importée et prévisualisée');

// 3. Dossier : couverture non numérotée, cartouche complet
await page.getByRole('tab', { name: 'Dossier PDF' }).click();
await page.waitForSelector('[data-dossier-apercu] svg.page-a4');
const pages = await page.locator('[data-dossier-apercu] svg.page-a4').evaluateAll((s) => s.map((x) => ({ p: x.getAttribute('data-page'), t: x.textContent, logos: x.querySelectorAll('image[data-logo]').length })));
assert.equal(pages[0].p, 'couverture');
assert.ok(pages[1].p.startsWith('1/'), pages[1].p);
assert.equal(pages[1].p, `1/${pages.length - 1}`);
assert.ok(!/ p\. \d/.test(pages[0].t));
ok(`couverture hors numérotation ; première page suivante « ${pages[1].p} »`);
const couv = pages[0].t;
for (const t of ['0470 00 00 00', 'client@exemple.be', 'BE 0999.999.999', 'BE 0123.456.789', 'Rue Test 1', '541448900000000000']) assert.ok(couv.includes(t), `couverture : ${t}`);
assert.equal(pages[0].logos, 1);
ok('couverture : contacts, TVA, EAN et logo du dessinateur');
const cart = pages[1].t;
for (const t of ['EAN 541448900000000000', 'TVA BE 0123.456.789', 'ctrl@exemple.be', '02 000 00 00']) assert.ok(cart.replace(/\s/g, '').includes(t.replace(/\s/g, '')), `cartouche : ${t}`);
assert.equal(pages[1].logos, 1);
ok('cartouche : EAN, TVA, téléphone, e-mail et logo du dessinateur');

const pos = await page.locator('[data-dossier-apercu] svg.page-a4').nth(1).evaluate((s) => ({ logo: +s.querySelector('image[data-logo]').getAttribute('y'), signature: +s.querySelector('image[data-signature]').getAttribute('y') }));
assert.ok(pos.signature > pos.logo + 30, JSON.stringify(pos));
ok('cartouche : signature placée sous le logo du dessinateur');
// 4. Sommaire : numéros alignés sur la numérotation
const sommaire = await page.locator('[data-dossier-apercu] svg[data-couverture] .ds-couv-sommaire').allTextContents();
assert.equal(sommaire.at(1), '1');
ok('le sommaire commence à la page 1');

await page.locator('[data-action="signature-retirer"]').click();
await page.waitForFunction(() => document.querySelectorAll('[data-dossier-apercu] image[data-signature]').length === 0);
ok('signature retirable');
// 5. Retrait du logo
await page.locator('[data-action="logo-retirer"]').click();
await page.waitForFunction(() => document.querySelectorAll('[data-dossier-apercu] image[data-logo]').length === 0);
ok('logo retirable');
assert.deepEqual(erreurs.filter((e) => !/accounts\.google|ERR_/.test(e)), []);
await navigateur.close();
console.log('OK');
