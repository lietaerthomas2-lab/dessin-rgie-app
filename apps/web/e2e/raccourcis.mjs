import assert from 'node:assert/strict';
import { lancer } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);

const presse = (nom) => page.locator('.outils button[aria-pressed="true"]', { hasText: nom }).count();
for (const [touche, nom] of [['v', 'Sélection'], ['p', 'Porte'], ['f', 'Fenêtre'], ['b', 'Baie'], ['e', 'Escalier'], ['c', 'Colimaçon'], ['a', 'Arc'], ['m', 'Mur'], ['l', 'Lier']]) {
  await page.keyboard.press(touche);
  assert.ok((await presse(nom)) >= 1, `touche ${touche} → outil ${nom}`);
}
ok('une lettre active chaque outil du plan');

const titre = await page.locator('.outils button', { hasText: 'Mur' }).first().getAttribute('title');
assert.match(titre ?? '', /\(M\)$/);
ok('les boutons affichent leur raccourci dans l\'infobulle');

const grilleAvant = await page.locator('.outils button[aria-keyshortcuts="G"]').getAttribute('aria-pressed');
await page.keyboard.press('g');
assert.notEqual(await page.locator('.outils button[aria-keyshortcuts="G"]').getAttribute('aria-pressed'), grilleAvant);
ok('G bascule la grille');

await page.keyboard.press('?');
await page.waitForSelector('[data-zone="aide-raccourcis"]');
assert.ok((await page.locator('.aide-raccourcis kbd').count()) > 20);
await page.keyboard.press('Escape');
await page.waitForSelector('[data-zone="aide-raccourcis"]', { state: 'detached' });
ok('« ? » ouvre la liste des raccourcis, Échap la ferme');

assert.deepEqual(erreurs.filter((e) => !/accounts\.google|ERR_/.test(e)), []);
await navigateur.close();
console.log('OK');
