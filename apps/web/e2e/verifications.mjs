import assert from 'node:assert/strict';
import { lancer } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);

// circuit automatique : câble par défaut mais aucune protection → une alerte
await page.locator('[data-action="circuit-auto"]').click();
await page.waitForSelector('.circuit');
const alerte = page.locator('.alerte-circuit');
assert.equal(await alerte.count(), 1);
assert.match((await alerte.getAttribute('data-alerte')) ?? '', /sans-disjoncteur/);
assert.doesNotMatch((await alerte.getAttribute('data-alerte')) ?? '', /sans-cable/);
ok('circuit sans protection : pastille ⚠ avec le message');
assert.ok((await page.locator('[data-zone="alertes-circuit"] li').count()) >= 1);
ok('le détail du circuit liste l\'alerte');

// on efface le câble : seconde alerte
await page.locator('.champ', { hasText: 'Câble' }).locator('input').first().fill('');
await page.keyboard.press('Enter');
await page.waitForTimeout(150);
assert.match((await alerte.getAttribute('data-alerte')) ?? '', /sans-cable/);
ok('câble effacé : alerte « aucun câble »');

assert.deepEqual(erreurs.filter((e) => !/accounts\.google|ERR_/.test(e)), []);
await navigateur.close();
console.log('OK');
