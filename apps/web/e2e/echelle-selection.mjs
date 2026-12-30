import assert from 'node:assert/strict';
import { lancer, clic, ecran } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);

const outil = (nom) => page.locator('.outils').getByRole('button', { name: nom, exact: true }).click();
const murs = () => page.evaluate(() => [...document.querySelectorAll('svg.plan line.mur')].map((l) => ['x1', 'y1', 'x2', 'y2'].map((a) => Math.round(+l.getAttribute(a)))));
const glisser = async (x0, y0, x1, y1, bouton = 'left') => {
  const a = await ecran(page, x0, y0); const b = await ecran(page, x1, y1);
  await page.mouse.move(a.x, a.y); await page.mouse.down({ button: bouton });
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 }); await page.mouse.move(b.x, b.y, { steps: 4 });
  await page.mouse.up({ button: bouton });
};
const etendue = async () => { const m = await murs(); const xs = m.flatMap((l) => [l[0], l[2]]); const ys = m.flatMap((l) => [l[1], l[3]]); return [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]; };

// pièce 4 m × 3 m
for (const [x, y] of [[1000, 1000], [5000, 1000], [5000, 4000], [1000, 4000], [1000, 1000]]) await clic(page, x, y);
await page.keyboard.press('Escape');
await outil('Sélection');
assert.deepEqual(await etendue(), [4000, 3000]);

// sélection de tout par rectangle (clic droit + glisser)
await glisser(500, 500, 5500, 4500, 'right');
await page.waitForSelector('[data-zone="plan-multi"]');
assert.equal(await page.locator('[data-poignee-echelle]').count(), 4);
ok('sélection multiple : cadre avec quatre poignées de coin');

// pourcentage : 150 %
await page.locator('[data-champ="multi-echelle"]').fill('150');
await page.locator('[data-action="plan-multi-echelle"]').click();
await page.waitForTimeout(150);
assert.deepEqual(await etendue(), [6000, 4500]);
ok('150 % saisi : la pièce passe de 4 × 3 m à 6 × 4,5 m');

await page.keyboard.press('Control+z');
assert.deepEqual(await etendue(), [4000, 3000]);
ok('un seul pas d\'annulation');

// tirer un coin : le coin bas-droit (5000,4000) vers (9000,7000) → ×2 autour du coin haut-gauche
await glisser(5000, 4000, 9000, 7000);
await page.waitForTimeout(150);
assert.deepEqual(await etendue(), [8000, 6000]);
ok('coin tiré : la sélection est doublée, le coin opposé reste fixe');

assert.deepEqual(erreurs.filter((e) => !/accounts\.google|ERR_/.test(e)), []);
await navigateur.close();
console.log('OK');
