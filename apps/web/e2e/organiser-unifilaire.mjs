import assert from 'node:assert/strict';
import { lancer } from './aide.mjs';
const { url, navigateur, page, erreurs } = await lancer();
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => { indexedDB.deleteDatabase('dessin-rgie'); localStorage.clear(); }); await page.reload(); await page.waitForSelector('svg.plan');
await page.getByRole('tab', { name: /Galerie/ }).click(); await page.waitForSelector('.galerie-groupe');
await page.locator('[data-action="palette-organiser"]').click();
const cat = 'commandes';
for (let i = 0; i < 12; i += 1) {
  const b = page.locator(`[data-action="categorie-monter"][data-cat="${cat}"]`);
  if (await b.isDisabled()) break;
  await b.click(); await page.waitForTimeout(80);
}
await page.getByRole('tab', { name: /unifilaire/i }).click();
await page.locator('[data-action="uni-symbole"]').click();
const opts = await page.locator('.ajout-symbole select option').evaluateAll((l) => l.map((o) => o.textContent));
assert.equal(opts[1], cat, `ordre dans l'unifilaire : ${opts.slice(0, 4)}`);
console.log('  ✓ 1. l\'ordre choisi dans la Galerie s\'applique au choix de symboles de l\'unifilaire');
assert.equal(erreurs.filter((e) => !/accounts\.google|ERR_|403|favicon/.test(e)).length, 0);
await navigateur.close();
