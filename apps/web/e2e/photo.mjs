import assert from 'node:assert/strict';
import { lancer } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);

await page.locator('[data-action="photo-ouvrir"]').click();
await page.locator('[data-champ="photo-fichier"]').setInputFiles(new URL('./fixtures/plan-photo.png', import.meta.url).pathname);
await page.waitForSelector('[data-zone="photo-apercu"]');
await page.waitForFunction(() => document.querySelectorAll('[data-mur-detecte]').length === 4);
assert.equal(await page.locator('[data-action="photo-importer"]').isDisabled(), true);
ok('4 murs détectés (la cote fine est ignorée), import bloqué tant que l\'échelle manque');

const box = await page.locator('[data-zone="photo-apercu"]').boundingBox();
const px = (x, y) => [box.x + (x / 480) * box.width, box.y + (y / 360) * box.height];
await page.mouse.click(...px(40, 100));
await page.mouse.click(...px(440, 100));
await page.locator('[data-champ="photo-distance"]').fill('8');
await page.waitForFunction(() => !document.querySelector('[data-action="photo-importer"]').disabled);
await page.locator('[data-action="photo-importer"]').click();
await page.waitForFunction(() => !document.querySelector('[data-zone="import-photo"]'));
await page.waitForFunction(() => document.querySelectorAll('svg.plan .mur').length === 4);
await page.waitForFunction(() => document.querySelectorAll('[data-piece-nom]').length === 1);
ok('échelle 8 m par deux clics, 4 murs créés, pièce détectée');

const dims = await page.evaluate(() => {
  const l = [...document.querySelectorAll('svg.plan .mur')].map((e) => [+e.getAttribute('x1'), +e.getAttribute('y1'), +e.getAttribute('x2'), +e.getAttribute('y2')]);
  const xs = l.flatMap((q) => [q[0], q[2]]); const ys = l.flatMap((q) => [q[1], q[3]]);
  return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
});
assert.ok(Math.abs(dims[0] - 7800) <= 60 && Math.abs(dims[1] - 5400) <= 60, JSON.stringify(dims));
ok('dimensions d\'axe à axe ≈ 7,8 m × 5,4 m');

await page.keyboard.press('Control+z');
await page.waitForFunction(() => document.querySelectorAll('svg.plan .mur').length === 0);
ok('annuler retire tout l\'import');

assert.deepEqual(erreurs.filter((e) => !/accounts\.google|ERR_/.test(e)), []);
await navigateur.close();
console.log('OK');
