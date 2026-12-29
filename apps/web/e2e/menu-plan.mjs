import assert from 'node:assert/strict';
import { lancer, clic, ecran } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);
const outil = (nom) => page.locator('.outils').getByRole('button', { name: nom, exact: true }).click();
const murs = () => page.evaluate(() => [...document.querySelectorAll('svg.plan line.mur')].map((l) => ['x1', 'y1', 'x2', 'y2'].map((a) => Math.round(+l.getAttribute(a)))));
const droit = async (x, y) => { const p = await ecran(page, x, y); await page.mouse.click(p.x, p.y, { button: 'right' }); await page.waitForTimeout(150); };

// un mur oblique
await clic(page, 1000, 1000); await clic(page, 4000, 1600); await page.keyboard.press('Escape');
await outil('Sélection');

// 1. clic droit sur le mur : menu avec les actions du mur
await droit(2500, 1300);
await page.waitForSelector('[data-zone="menu-plan"]');
assert.ok(await page.locator('[data-action="menu-horizontal"]').count() === 1);
ok('clic droit sur un mur : menu contextuel');

// 2. « Horizontal » redresse le mur
await page.locator('[data-action="menu-horizontal"]').click();
await page.waitForTimeout(200);
const [m] = await murs();
assert.equal(m[1], m[3], JSON.stringify(m));
assert.equal(await page.locator('[data-zone="menu-plan"]').count(), 0, 'menu refermé');
ok('« Horizontal » depuis le menu remet le mur droit et ferme le menu');

// 3. Dupliquer
await droit((m[0] + m[2]) / 2, m[1]);
await page.locator('[data-action="menu-dupliquer"]').click();
await page.waitForTimeout(200);
assert.equal((await murs()).length, 2);
ok('« Dupliquer » ajoute une copie');

// 4. fond : « Coller ici » grisé tant que rien n'est copié, puis actif
await page.keyboard.press('Escape');
await droit(6000, 5000);
assert.equal(await page.locator('[data-action="menu-coller"]').isDisabled(), true);
await page.keyboard.press('Escape');
await page.waitForTimeout(100);
await droit(m[0] + 200, m[1]);
await page.locator('[data-action="menu-copier"]').click();
await droit(6000, 5000);
assert.equal(await page.locator('[data-action="menu-coller"]').isDisabled(), false);
await page.locator('[data-action="menu-coller"]').click();
await page.waitForTimeout(200);
assert.equal((await murs()).length, 3);
ok('copier puis « Coller ici » dans le fond du plan');

// 5. Supprimer depuis le menu
const nb = (await murs()).length;
await page.keyboard.press('Escape');
await droit(m[0] + 200, m[1]);
await page.locator('[data-action="menu-supprimer"]').click();
await page.waitForTimeout(200);
assert.ok((await murs()).length < nb);
ok('« Supprimer » depuis le menu');

assert.equal(erreurs.filter((e) => !/accounts\.google|ERR_|403|favicon/.test(e)).length, 0, erreurs.join('\n'));
await navigateur.close();
console.log(`\n${n} vérifications OK`);
