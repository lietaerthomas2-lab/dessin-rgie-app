import assert from 'node:assert/strict';
import { lancer } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.waitForFunction(() => navigator.serviceWorker.controller !== null || true);
await page.waitForTimeout(800);

await page.keyboard.press('?');
const build = await page.locator('[data-zone="version-build"]').textContent();
assert.ok(build && build !== 'développement', `version affichée : ${build}`);
ok(`l'aide affiche la version (${build})`);

const avant = await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length);
assert.ok(avant >= 1, 'service worker enregistré');
await Promise.all([page.waitForNavigation(), page.locator('[data-action="forcer-mise-a-jour"]').click()]);
await page.waitForSelector('svg.plan');
await page.waitForTimeout(800);
const caches = await page.evaluate(async () => (await window.caches.keys()).length);
assert.ok(caches >= 1, 'la page recharge et se remet en cache');
ok('« Forcer la mise à jour » : rechargement complet, l\'application repart et se remet en cache');

// hors ligne : la copie en cache sert toujours (réseau d'abord, cache en secours)
await page.context().setOffline(true);
await page.reload();
await page.waitForSelector('svg.plan');
ok('hors ligne : l\'application se recharge depuis le cache');

assert.deepEqual(erreurs.filter((e) => !/accounts\.google|ERR_|Failed to load resource/.test(e)), []);
await navigateur.close();
console.log('OK');
