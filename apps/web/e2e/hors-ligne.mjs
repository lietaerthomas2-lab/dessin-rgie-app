import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
const tmp = tmpdir();
import { lancer, clic } from './aide.mjs';
const { url, navigateur, contexte, page } = await lancer();
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
// attendre que le service worker contrôle la page
await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForFunction(() => !!navigator.serviceWorker.controller);
await page.waitForTimeout(500);
await clic(page, 1000, 1000); await clic(page, 4000, 1000); await page.keyboard.press('Escape');
await page.waitForTimeout(700);

await contexte.setOffline(true);           // plus de réseau, comme en cave
await page.reload();
await page.waitForSelector('svg.plan');
await page.waitForTimeout(400);
assert.equal(await page.locator('svg.plan line.mur').count(), 1, 'le projet est restauré hors ligne');
await clic(page, 4000, 1000); await clic(page, 4000, 2000); await page.keyboard.press('Escape');
assert.equal(await page.locator('svg.plan line.mur').count(), 2, 'on peut continuer à dessiner hors ligne');
console.log('  ✓ hors ligne : l\'application se recharge et le dessin continue, projet conservé');
await navigateur.close();
