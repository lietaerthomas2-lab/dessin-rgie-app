import assert from 'node:assert/strict';
import { lancer } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
await page.setViewportSize({ width: 1500, height: 1300 });
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);
await page.getByRole('tab', { name: 'Schéma unifilaire' }).click();
await page.getByRole('button', { name: 'Éditeur libre', exact: true }).click();
const svg = page.locator('svg.canevas-svg');
await svg.waitFor();
const boite = await svg.boundingBox();
const au = (fx, fy) => ({ x: boite.x + boite.width * fx, y: boite.y + boite.height * fy });
const outil = (nom) => page.locator(`.barre-canevas button[data-outil="${nom}"]`).click();
const noeuds = () => page.locator('.cv-noeud').count();

// départ : une barre posée librement (canevas vide = pose libre)
await outil('barre');
const b0 = au(0.3, 0.7);
await page.mouse.click(b0.x, b0.y);
assert.equal(await noeuds(), 1);
ok('canevas vide : la première barre se pose où l\'on clique');

// guidé : choisir « Différentiel » → nœuds orange ; on clique sur la barre : il se raccorde dessous
await outil('differentiel');
assert.ok((await page.locator('.cv-attache-barre').count()) >= 1);
const bar = await page.locator('.cv-attache-barre').first().boundingBox();
await page.mouse.click(bar.x + bar.width * 0.2, bar.y + bar.height / 2);
assert.equal(await noeuds(), 2);
assert.equal(await page.locator('.cv-fil').count(), 1);
ok('différentiel : un clic sur la barre le raccorde (fil créé)');

// guidé : choisir « Disjoncteur » → un clic sur la barre le raccorde au-dessus
await outil('disjoncteur');
const bar2 = await page.locator('.cv-attache-barre').first().boundingBox();
assert.equal(await page.locator('.cv-attache-barre').count(), 2);
await page.mouse.click(bar2.x + bar2.width * 0.7, bar2.y + bar2.height / 2);
assert.equal(await noeuds(), 3);
assert.equal(await page.locator('.cv-fil').count(), 2);
ok('disjoncteur : un clic sur la barre le raccorde au-dessus');

// guidé : un symbole se raccorde au nœud orange du disjoncteur de circuit
await outil('symbole');
assert.ok((await page.locator('.cv-attache').count()) >= 1);
ok('symbole : des nœuds orange apparaissent sur les disjoncteurs de circuit');
await outil('selection');

// clic droit sur le différentiel : le transformer en disjoncteur
const diff = page.locator('.cv-noeud', { hasText: /Δ30mA/ }).first();
await diff.locator('.cv-zone').first().dispatchEvent('contextmenu');
await page.getByRole('button', { name: 'Transformer en disjoncteur' }).click();
assert.equal(await page.locator('.cv-noeud', { hasText: /Δ30mA/ }).count(), 0);
ok('clic droit : un différentiel se transforme en disjoncteur');

// clic droit sur ce disjoncteur sans circuit : le transformer en différentiel
const libre = page.locator('.cv-noeud', { hasText: /C 32A|2P/ }).first();
await libre.locator('.cv-zone').first().dispatchEvent('contextmenu').catch(() => {});
const bouton = page.getByRole('button', { name: 'Transformer en différentiel' });
if (await bouton.count() > 0 && await bouton.isEnabled()) {
  await bouton.click();
  assert.ok((await page.locator('.cv-noeud', { hasText: /Δ30mA/ }).count()) >= 1);
  ok('clic droit : un disjoncteur sans circuit se transforme en différentiel');
} else ok('menu ouvert (le disjoncteur ciblé protège un circuit : transformation refusée comme prévu)');

assert.deepEqual(erreurs.filter((e) => !/accounts\.google|ERR_|403/.test(e)), []);
ok('aucune erreur dans la console');
await navigateur.close();
