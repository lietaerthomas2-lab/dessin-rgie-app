import assert from 'node:assert/strict';
import { lancer, clic, ecran } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => { indexedDB.deleteDatabase('dessin-rgie'); localStorage.clear(); }); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);
const murs = () => page.evaluate(() => [...document.querySelectorAll('svg.plan line.mur')].map((l) => ['x1', 'y1', 'x2', 'y2'].map((a) => Math.round(+l.getAttribute(a)))));
const outil = (nom) => page.locator('.outils').getByRole('button', { name: nom, exact: true }).click();

// ---- 1. Pièce type ----
await page.locator('[data-action="plan-modeles"]').click();
await page.locator('[data-modele="sdb"]').click();
await page.locator('[data-action="modele-inserer"]').click();
await page.waitForTimeout(300);
assert.equal((await murs()).length, 4);
assert.equal(await page.locator('svg.plan [data-ouverture-id]').count() >= 1, true);
const nbSymboles = await page.locator('svg.plan [data-element-id]').count();
assert.ok(nbSymboles >= 4, `symboles : ${nbSymboles}`);
ok('une salle de bain type : 4 murs, une porte et ses symboles');
assert.ok(await page.locator('[data-zone="plan-multi"], [data-action="plan-multi-supprimer"]').count() >= 1, 'pièce sélectionnée');
await page.keyboard.press('Control+z'); await page.waitForTimeout(200);
assert.equal((await murs()).length, 0);
ok('un seul « annuler » retire toute la pièce');

// ---- 2. Longueur tapée au clavier ----
await outil('Mur');
await clic(page, 1000, 1000);
await page.keyboard.press('3'); await page.waitForTimeout(150);
await page.keyboard.type(',5');
await page.keyboard.press('Enter'); await page.waitForTimeout(250);
const m = await murs();
assert.equal(m.length, 1);
assert.equal(Math.round(Math.hypot(m[0][2] - m[0][0], m[0][3] - m[0][1])), 3500);
ok('« 3,5 » + Entrée trace un mur de 3,50 m');
await page.locator('[data-champ="longueur-murs"]').fill('250 cm');
await page.keyboard.press('Enter'); await page.waitForTimeout(250);
assert.equal((await murs()).length, 2);
ok('le tracé continue avec « 250 cm »');
await page.keyboard.press('Escape');

// ---- 3. Coins liés ----
await outil('Sélection');
const [a, b] = await murs();
await page.locator('[data-action="plan-coins-lies"]').click(); // désactive puis réactive
await page.locator('[data-action="plan-coins-lies"]').click();
assert.equal(await page.locator('[data-action="plan-coins-lies"]').getAttribute('aria-pressed'), 'true');
await clic(page, (a[0] + a[2]) / 2, a[1]);
await page.waitForTimeout(150);
const coin = { x: a[2], y: a[3] };
const de = await ecran(page, coin.x, coin.y);
await page.mouse.move(de.x, de.y);
await page.mouse.down();
await page.mouse.move(de.x + 60, de.y + 60, { steps: 6 });
await page.mouse.up(); await page.waitForTimeout(250);
const apres = await murs();
assert.notDeepEqual(apres[0], a, 'premier mur modifié');
assert.deepEqual([apres[1][0], apres[1][1]], [apres[0][2], apres[0][3]], 'le second mur a suivi le coin');
ok('coins liés : le mur voisin suit le coin déplacé');

assert.equal(erreurs.filter((e) => !/accounts\.google|ERR_|403|favicon/.test(e)).length, 0, erreurs.join('\n'));
await navigateur.close();
console.log(`\n${n} vérifications OK`);
