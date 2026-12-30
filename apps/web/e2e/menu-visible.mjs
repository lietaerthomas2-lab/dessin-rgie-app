import assert from 'node:assert/strict';
import { lancer } from './aide.mjs';
const { url, navigateur, page, erreurs } = await lancer({ viewport: { width: 1000, height: 600 } });
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => { indexedDB.deleteDatabase('dessin-rgie'); localStorage.clear(); }); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);
// Ouvre un menu contextuel en bas de l'écran puis agrandit son contenu
await page.evaluate(() => {
  const d = document.createElement('div'); d.className = 'menu-contexte'; document.body.appendChild(d);
  d.remove();
});
await page.locator('.outils').getByRole('button', { name: 'Sélection', exact: true }).click();
const bb = await page.locator('svg.plan').boundingBox();
await page.mouse.click(bb.x + bb.width / 2, bb.y + bb.height - 20, { button: 'right' });
await page.waitForSelector('.menu-contexte');
await page.evaluate(() => { const c = document.querySelector('.menu-corps'); const b = document.createElement('div'); b.style.height = '300px'; c.appendChild(b); });
await page.waitForTimeout(200);
const r = await page.locator('.menu-contexte').boundingBox();
assert.ok(r.y >= 0 && r.y + r.height <= 600, `menu hors écran : ${JSON.stringify(r)}`);
console.log('  ✓ 1. le menu se recadre quand son contenu grandit');
await navigateur.close();
