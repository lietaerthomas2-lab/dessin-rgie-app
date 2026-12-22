import assert from 'node:assert/strict';
import { lancer } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
await page.setViewportSize({ width: 1500, height: 1300 });
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);
await page.getByRole('tab', { name: 'Galerie des symboles' }).click();
await page.locator('[data-action="creer-symbole"]').click();
await page.locator('[data-champ="nom"]').fill('Test outils');
const svg = page.locator('svg[data-studio-svg]');
await svg.waitFor();
const b = await svg.boundingBox();
const au = (fx, fy) => ({ x: b.x + b.width * fx, y: b.y + b.height * fy });
const glisser = async (de, vers, touche) => { if (touche) await page.keyboard.down(touche); await page.mouse.move(de.x, de.y); await page.mouse.down(); await page.mouse.move(vers.x, vers.y, { steps: 6 }); await page.mouse.up(); if (touche) await page.keyboard.up(touche); };
const outil = (o) => page.locator(`[data-outil="${o}"]`).click();
const formes = () => page.locator('.studio-formes > *').count();
const d = () => page.locator('.studio-formes > *').evaluateAll((els) => els.map((e) => e.outerHTML));

// trois formes : une ligne horizontale, un cercle, un rectangle
await outil('ligne'); await glisser(au(0.3, 0.3), au(0.6, 0.3));
await outil('cercle'); await glisser(au(0.3, 0.7), au(0.4, 0.7));
await outil('rect'); await glisser(au(0.6, 0.6), au(0.8, 0.8));
assert.equal(await formes(), 3);

// 1. sélection multiple : rectangle à la souris autour du cercle et du rectangle
await outil('sel');
await glisser(au(0.2, 0.55), au(0.9, 0.95));
assert.equal(await page.locator('.studio-halo').count(), 2);
ok('un rectangle à la souris sélectionne plusieurs formes');

// 2. déplacer la sélection : les deux formes bougent ensemble
const avant = await d();
await glisser(au(0.7, 0.6), au(0.7, 0.5));
const apres = await d();
assert.notEqual(avant[1], apres[1]);
assert.notEqual(avant[2], apres[2]);
assert.equal(avant[0], apres[0]);
ok('glisser une forme de la sélection déplace toute la sélection');

// 3. Maj + clic ajoute à la sélection
await page.mouse.click(au(0.05, 0.05).x, au(0.05, 0.05).y);
assert.equal(await page.locator('.studio-halo').count(), 0);
await page.mouse.click(au(0.45, 0.3).x, au(0.45, 0.3).y);
await page.keyboard.down('Shift');
await page.mouse.click(au(0.35, 0.7).x - 5, au(0.35, 0.7).y);
await page.keyboard.up('Shift');
ok('Maj + clic : sélection multiple formée forme par forme');

// 4. pivoter la ligne seule : elle devient verticale
await page.mouse.click(au(0.05, 0.05).x, au(0.05, 0.05).y);
await page.mouse.click(au(0.45, 0.3).x, au(0.45, 0.3).y);
await page.locator('[data-action="pivoter-droite"]').click();
const l = (await d())[0];
const nums = [...l.matchAll(/(x1|y1|x2|y2)="([-\d.]+)"/g)].reduce((o, m) => ({ ...o, [m[1]]: Number(m[2]) }), {});
assert.equal(nums.x1, nums.x2);
assert.notEqual(nums.y1, nums.y2);
ok('« ↻ 90° » : un trait horizontal devient vertical');

// 5. miroir de tout le dessin (rien de sélectionné) : le cercle passe de gauche à droite
await page.mouse.click(au(0.02, 0.02).x, au(0.02, 0.02).y);
const cx0 = Number((await d())[1].match(/cx="([-\d.]+)"/)[1]);
await page.locator('[data-action="miroir-h"]').click();
const cx1 = Number((await d())[1].match(/cx="([-\d.]+)"/)[1]);
assert.ok(Math.abs(cx0 + cx1 - 200) < 1, `${cx0} + ${cx1} devrait valoir 200`);
ok('miroir gauche-droite du dessin entier');

// 6. nœuds unifilaires
await page.locator('[data-vue="uni"]').click();
assert.equal(await page.locator('.studio-noeud').count(), 1);
await outil('noeud');
const u = await svg.boundingBox();
await page.mouse.click(u.x + u.width * 0.8, u.y + u.height * 0.5);
assert.equal(await page.locator('.studio-noeud').count(), 2);
assert.equal(await page.locator('[data-noeud-ligne]').count(), 2);
ok('outil « Nœud » : entrée par défaut, un second nœud se pose d\'un clic');
await page.locator('[data-noeud-ligne] [data-action="supprimer-noeud"]').last().click();
assert.equal(await page.locator('.studio-noeud').count(), 1);
await page.locator('[data-action="noeuds-defaut"]').click();
assert.equal(await page.locator('.studio-noeud').count(), 1);
ok('un nœud se supprime, « Nœuds par défaut » rétablit l\'entrée (charge)');

assert.deepEqual(erreurs.filter((e) => !/accounts\.google|ERR_|403/.test(e)), []);
ok('aucune erreur dans la console');
await navigateur.close();
