import assert from 'node:assert/strict';
import { lancer } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
await page.setViewportSize({ width: 1500, height: 2000 });
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);
await page.getByRole('tab', { name: 'Schéma unifilaire' }).click();
await page.getByRole('button', { name: 'Éditeur libre', exact: true }).click();
const svg = page.locator('svg.canevas-svg');
await svg.waitFor();
await page.locator('[data-action="dessiner-librement"]').check();
const boite = await svg.boundingBox();
const au = (fx, fy) => ({ x: boite.x + boite.width * fx, y: boite.y + boite.height * fy });
const outil = (nom) => page.locator(`.barre-canevas button[data-outil="${nom}"]`).click();
const poser = async (nom, fx, fy) => { await outil(nom); const bx = await svg.boundingBox(); const p = { x: bx.x + bx.width * fx, y: bx.y + bx.height * fy }; await page.mouse.click(p.x, p.y); };
const clique = async (sel, i = 0, fx = 0.5) => { const b = await page.locator(sel).nth(i).boundingBox(); await page.mouse.click(b.x + b.width * fx, b.y + b.height / 2); };

await poser('barre', 0.3, 0.9);
await poser('disjoncteur', 0.3, 0.78);
await poser('barre', 0.3, 0.55);
await poser('disjoncteur', 0.3, 0.42);
await outil('fil');
await clique('rect[data-borne="barre"]', 0, 0.2); // pas de départ sur barre : on part du disjoncteur
await page.keyboard.press('Escape');
await outil('fil');
await clique('circle[data-type="disjoncteur"][data-borne="amont"]', 0);
await clique('rect[data-borne="barre"]', 0, 0.2);
await outil('fil');
await clique('circle[data-type="disjoncteur"][data-borne="aval"]', 0);
await clique('rect[data-borne="barre"]', 1, 0.2);
await outil('fil');
await clique('circle[data-type="disjoncteur"][data-borne="amont"]', 1);
await clique('rect[data-borne="barre"]', 1, 0.8);
assert.equal(await page.locator('.cv-fil').count(), 3);
ok('deux barres et deux disjoncteurs câblés : le second circuit part sous le premier');

// rien ne crée de coffret tout seul
assert.equal(await page.locator('.cv-cadre').count(), 0);
ok('le câblage seul ne crée aucun coffret');

// rectangle de sélection à la souris
await outil('zone');
const boite2 = await svg.boundingBox();
const bb2 = await page.locator('.cv-noeud', { hasText: /^B2/ }).first().boundingBox();
const a = { x: boite2.x + 10, y: boite2.y + 4 }; const b = { x: boite2.x + boite2.width - 10, y: bb2.y + bb2.height + 10 };
await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 6 }); await page.mouse.up();

assert.equal(await page.locator('.cv-noeud.multi').count(), 2);
assert.match(await page.locator('[data-zone="selection-multiple"]').textContent(), /2 éléments/);
ok('un rectangle à la souris sélectionne la barre et le disjoncteur du haut');

await page.locator('[data-champ="nom-coffret"]').fill('Coffret cuisine');
await page.locator('[data-action="creer-coffret"]').click();
await page.waitForSelector('.cv-cadre');
assert.equal(await page.locator('.cv-cadre').count(), 1);
assert.match(await svg.textContent(), /Coffret cuisine/);
ok('« Créer un coffret » trace le cadre et range le circuit dedans');

// sélection refusée : la barre du bas n'est alimentée par aucun circuit
await outil('zone');
const c = { x: boite2.x + 10, y: bb2.y + bb2.height + 20 }; const d = { x: boite2.x + boite2.width - 10, y: boite2.y + boite2.height - 4 };
await page.mouse.move(c.x, c.y); await page.mouse.down(); await page.mouse.move(d.x, d.y, { steps: 6 }); await page.mouse.up();
await page.locator('[data-action="creer-coffret"]').click();
await page.waitForSelector('.message');
ok('une sélection non alimentée par un circuit est refusée avec un message');

assert.deepEqual(erreurs.filter((e) => !/accounts\.google|ERR_|403/.test(e)), []);
ok('aucune erreur dans la console');
await navigateur.close();
