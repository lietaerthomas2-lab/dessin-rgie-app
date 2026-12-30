import assert from 'node:assert/strict';
import { lancer, clic } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer({ viewport: { width: 390, height: 780 } });
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => { localStorage.clear(); return indexedDB.deleteDatabase('dessin-rgie'); }); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);

assert.equal(await page.locator('[data-zone="barre-chantier"]').count(), 0);
await page.locator('[data-action="mode-chantier"]').click();
await page.waitForSelector('[data-zone="barre-chantier"]');
const h = await page.locator('.chantier-bouton').first().evaluate((b) => b.getBoundingClientRect().height);
assert.ok(h >= 56, `grands boutons (${h}px)`);
ok('mode chantier : barre de grands boutons en bas');

await page.locator('[data-action="chantier-symbole"]').click();
await page.waitForSelector('[data-zone="chantier-rapides"] .chantier-symbole');
assert.ok((await page.locator('.chantier-symbole').count()) >= 4);
const premier = await page.locator('.chantier-symbole').nth(1).getAttribute('data-symbole');
await page.locator('.chantier-symbole').nth(1).click();
assert.equal(await page.locator('.chantier-symbole.actif').getAttribute('data-symbole'), premier);
ok('pose rapide : une rangée de symboles, un toucher choisit le symbole');

// poser deux symboles sur le plan par un toucher
await clic(page, 2000, 2000);
await clic(page, 3000, 2000);
await page.locator('[data-action="chantier-selection"]').click();
await clic(page, 2000, 2000);
await page.locator('[data-action="chantier-note"]').click();
await page.waitForSelector('[data-champ="chantier-note"]');
await page.locator('[data-champ="chantier-note"]').fill('mur en brique, saignée impossible');
await page.locator('[data-action="chantier-note-enregistrer"]').click();
await page.waitForTimeout(150);
const stocke = await page.evaluate(async () => {
  const bases = await indexedDB.databases();
  return bases.map((b) => b.name);
});
assert.ok(stocke.includes('dessin-rgie'));
await page.locator('[data-action="chantier-note"]').click();
assert.equal(await page.locator('[data-champ="chantier-note"]').inputValue(), 'mur en brique, saignée impossible');
ok('note enregistrée sur le symbole puis relue');
await page.locator('[data-action="chantier-note-annuler"]').click();

await page.locator('[data-action="chantier-annuler"]').click();
await page.locator('[data-action="chantier-quitter"]').click();
await page.waitForSelector('[data-zone="barre-chantier"]', { state: 'detached' });
ok('« Quitter » revient à l\'écran complet');

assert.deepEqual(erreurs.filter((e) => !/accounts\.google|ERR_/.test(e)), []);
await navigateur.close();
console.log('OK');
