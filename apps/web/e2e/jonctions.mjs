import assert from 'node:assert/strict';
import { lancer, clic } from './aide.mjs';
const { url, navigateur, page, erreurs } = await lancer();
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => { indexedDB.deleteDatabase('dessin-rgie'); localStorage.clear(); }); await page.reload(); await page.waitForSelector('svg.plan');
await page.locator('.outils').getByRole('button', { name: 'Mur', exact: true }).click();
await clic(page, 1000, 1000); await clic(page, 4000, 1000); await clic(page, 6000, 3000);
await page.keyboard.press('Escape'); await page.waitForTimeout(250);
const polys = await page.locator('svg.plan polygon.mur-poly').count();
assert.equal(polys, 2);
const pts = await page.evaluate(() => [...document.querySelectorAll('svg.plan polygon.mur-poly')].map((p) => p.getAttribute('points').split(' ').map((s) => s.split(',').map(Number))));
// les deux murs partagent les mêmes 2 points d'onglet
const commun = pts[0].filter((p) => pts[1].some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.5));
assert.equal(commun.length, 2, 'onglet partagé');
console.log('  ✓ 1. jonction à 45° : deux murs coupés en onglet, sans trou ni pointe');
// jonction en T : un mur part du milieu d'une extrémité commune (3 murs au même nœud)
await page.locator('.outils').getByRole('button', { name: 'Mur', exact: true }).click();
await clic(page, 4000, 1000); await clic(page, 4000, 3500); await page.keyboard.press('Escape'); await page.waitForTimeout(250);
const polys3 = await page.locator('svg.plan polygon.mur-poly').count();
assert.equal(polys3, 3);
const pts3 = await page.evaluate(() => [...document.querySelectorAll('svg.plan polygon.mur-poly')].map((p) => p.getAttribute('points').split(' ').map((s) => s.split(',').map(Number))));
// aucun sommet ne s'éloigne de plus d'une épaisseur du nœud (pas de pointe)
for (const poly of pts3) for (const q of poly) {
  const dNoeud = Math.hypot(q[0] - 4000, q[1] - 1000);
  const dAutre = Math.min(...[[1000, 1000], [6000, 3000], [4000, 3500]].map((e) => Math.hypot(q[0] - e[0], q[1] - e[1])));
  assert.ok(dNoeud < 500 || dAutre < 400, `sommet parasite ${q}`);
}
console.log('  ✓ 2. jonction à 3 murs : sommets propres, sans pointe');
assert.equal(erreurs.filter((e) => !/accounts\.google|ERR_|403|favicon/.test(e)).length, 0);
await navigateur.close();
