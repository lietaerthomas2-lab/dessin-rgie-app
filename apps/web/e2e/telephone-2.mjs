import assert from 'node:assert/strict';
import { lancer } from './aide.mjs';

const tel = await lancer({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true });
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
const p = tel.page;
await p.goto(tel.url); await p.waitForSelector('svg.plan');
await p.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await p.reload(); await p.waitForSelector('svg.plan');
await p.waitForTimeout(300);

// 1. trois menus de même taille, un seul ouvert à la fois, dans l'écran
const largeurs = await p.evaluate(() => [...document.querySelectorAll('.barre-etages-tel > details > summary')].map((s) => Math.round(s.getBoundingClientRect().width)));
assert.equal(largeurs.length, 3);
assert.ok(Math.max(...largeurs) - Math.min(...largeurs) <= 2, largeurs.join(','));
ok('Étage, Importer et Gérer ont la même largeur');
await p.locator('[data-zone="menu-importer"] summary').click();
await p.locator('[data-zone="etage-gerer"] summary').click();
await p.waitForTimeout(150);
assert.equal(await p.locator('.barre-etages-tel details[open]').count(), 1);
const boite = await p.locator('[data-zone="etage-gerer"] .menu-etage').boundingBox();
assert.ok(boite.x >= 0 && boite.x + boite.width <= 390 && boite.y + boite.height <= 780, JSON.stringify(boite));
ok('un seul menu ouvert, entièrement dans l\'écran');
await p.locator('[data-zone="menu-importer"] summary').click();
await p.waitForTimeout(150);
const b2 = await p.locator('[data-zone="menu-importer"] .menu-etage').boundingBox();
assert.ok(b2.x >= 0 && b2.x + b2.width <= 390, JSON.stringify(b2));
ok('menu Importer dans l\'écran');
await p.locator('[data-zone="menu-importer"] summary').click();

// 2. Unifilaire : pas de textes d'aide
await p.getByRole('tab', { name: 'Unifilaire' }).click(); await p.waitForTimeout(300);
assert.equal(await p.locator('.uni-aide-barre').isVisible(), false);
assert.equal(await p.locator('.uni-mode .aide').isVisible(), false);
const h = await p.locator('.uni-mode [data-mode="editeur"]').evaluate((e) => e.getBoundingClientRect().height);
assert.ok(h < 50, `bouton sur une ligne (${h})`);
ok('unifilaire : textes d\'aide masqués, boutons sur une ligne');

// 3. Élévations : outils dans un menu dépliant
await p.getByRole('tab', { name: /Élévations/ }).click(); await p.waitForTimeout(300);
assert.equal(await p.locator('[data-zone="outils-repliables"]').count(), 1);
assert.equal(await p.locator('[data-action="generer-elevations"]').isVisible(), false);
await p.locator('[data-zone="outils-repliables"] summary').click();
assert.equal(await p.locator('[data-action="generer-elevations"]').isVisible(), true);
ok('élévations : outils dans un menu dépliant');

// 4. Terre : aide masquée, Conducteurs et Vérifications repliés
await p.getByRole('tab', { name: /Schéma de terre/ }).click(); await p.waitForTimeout(300);
assert.equal(await p.locator('.terre-aide-barre').isVisible(), false);
assert.equal(await p.locator('[data-zone="terre-liste"]').getAttribute('open'), null);
assert.equal(await p.locator('[data-zone="terre-verifications"]').getAttribute('open'), null);
await p.locator('[data-zone="terre-verifications"] summary').click();
assert.equal(await p.locator('[data-terre-ok], .terre-alertes').first().isVisible(), true);
ok('terre : aide masquée, rubriques repliées puis dépliables');

// 5. Zoom du dossier et de la liste
for (const [onglet, pre, zone] of [[/Dossier PDF/, 'dossier', '[data-dossier-apercu]'], [/Liste des circuits/, 'liste', '[data-vue="liste-circuits"]']]) {
  await p.getByRole('tab', { name: onglet }).click(); await p.waitForTimeout(300);
  const larg = () => p.locator(`${zone} .page-a4`).first().evaluate((e) => e.getBoundingClientRect().width);
  const avant = await larg();
  await p.locator(`[data-action="${pre}-zoom-plus"]`).click(); await p.waitForTimeout(150);
  const apres = await larg();
  assert.ok(apres > avant * 1.2, `${pre}: ${avant} -> ${apres}`);
  await p.locator(`[data-action="${pre}-zoom-ajuster"]`).click(); await p.waitForTimeout(150);
  assert.ok(Math.abs((await larg()) - avant) < 2);
  ok(`zoom : ${pre}`);
}
await tel.navigateur.close();
console.log(`\n${n} vérifications OK`);
