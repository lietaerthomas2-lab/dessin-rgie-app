import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
import { readFileSync } from 'node:fs';
import { lancer, clic, ecran } from './aide.mjs';
const tmp = tmpdir();

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);

const outil = (nom) => page.locator('.outils').getByRole('button', { name: nom, exact: true }).click();
const compte = (sel) => page.locator(`svg.plan ${sel}`).count();
const segment = (id) => page.evaluate((i) => { const l = document.querySelector(`[data-ouverture-id="${i}"]`); return ['x1', 'y1', 'x2', 'y2'].map((a) => Math.round(+l.getAttribute(a))); }, id);
const premiereOuverture = () => page.locator('[data-ouverture-id]').first().getAttribute('data-ouverture-id');
const champ = (label) => page.locator('.champ', { hasText: label }).locator('input');

// Pièce 5 m × 4 m
for (const [x, y] of [[1000, 1000], [6000, 1000], [6000, 5000], [1000, 5000], [1000, 1000]]) await clic(page, x, y);
await page.keyboard.press('Escape');

// 1. Porte sur le mur du bas (côté pièce), fenêtre sur le mur du haut
await outil('Porte');
await clic(page, 2000, 4850);
assert.equal(await compte('> g > g.ouverture'), 1);
const idPorte = await premiereOuverture();
assert.deepEqual(await segment(idPorte), [2450, 5000, 1550, 5000]);   // 900 mm centrés sur x = 2000 (mur orienté de droite à gauche)
await outil('Fenêtre');
await clic(page, 4000, 1150);
assert.equal(await compte('> g > g.ouverture'), 2);
ok('porte (90 cm) et fenêtre (120 cm) posées sur les murs, centrées sous le curseur');

// 2. Chevauchement refusé avec un message clair
await outil('Porte');
await clic(page, 2100, 4850);
await page.waitForSelector('.message');
assert.match(await page.locator('.message').innerText(), /chevauche/);
assert.equal(await compte('> g > g.ouverture'), 2);
ok('une porte qui chevauche une autre est refusée avec un message');

// 3. Une ouverture trop près du bout est ramenée pour tenir dans le mur
await clic(page, 1050, 4850);
assert.equal(await compte('> g > g.ouverture'), 3);
const ids = await page.locator('[data-ouverture-id]').evaluateAll((l) => l.map((e) => e.getAttribute('data-ouverture-id')));
const dernier = await segment(ids.at(-1));
assert.ok(Math.min(dernier[0], dernier[2]) >= 999, `déborde du mur : ${dernier}`);
ok(`ouverture posée au bout d'un mur recadrée dans le mur (${dernier.join(', ')})`);

// 4. Escalier
await outil('Escalier');
await clic(page, 3500, 3000);
assert.equal(await compte('> g > g.escalier'), 1);
assert.equal(await compte('> g > g.escalier line.escalier-marche'), 13);   // 14 marches -> 13 traits
ok('escalier de 14 marches posé (13 traits de marche + flèche de montée)');

// 5. Sélection d'une porte : réglage de la largeur et du sens
await outil('Sélection');
await clic(page, 2000, 5000);
await page.waitForSelector('.fiche-titre');
assert.match(await page.locator('.fiche-titre').innerText(), /Porte/);
const arc0 = await page.locator('.ouverture.selectionne .ouv-battement').getAttribute('d');
await champ('Largeur').fill('83'); await page.keyboard.press('Enter');
await page.waitForTimeout(100);
assert.deepEqual(await segment(idPorte), [2415, 5000, 1585, 5000]);
await page.getByRole('button', { name: /Inverser le sens/ }).click();
const arc1 = await page.locator('.ouverture.selectionne .ouv-battement').getAttribute('d');
assert.notEqual(arc0, arc1);
await page.getByRole('button', { name: /Charnière/ }).click();
const arc2 = await page.locator('.ouverture.selectionne .ouv-battement').getAttribute('d');
assert.notEqual(arc1, arc2);
ok('porte : largeur 83 cm, sens d\'ouverture et charnière inversés (arc de battement modifié)');

// 6. Largeur impossible : refusée, le champ revient à la valeur précédente
await champ('Largeur').fill('900'); await page.keyboard.press('Enter');   // 9 m > mur de 5 m
await page.waitForSelector('.message');
assert.equal(await champ('Largeur').inputValue(), '83');
ok('largeur impossible refusée, champ remis à 83');

// 7. Fenêtre : allège
await clic(page, 4000, 1000);
assert.match(await page.locator('.fiche-titre').innerText(), /Fenêtre/);
assert.equal(await champ('Allège').inputValue(), '90');
await champ('Allège').fill('100'); await page.keyboard.press('Enter');
await page.waitForTimeout(100);
assert.equal(await champ('Allège').inputValue(), '100');
ok('fenêtre : allège réglée à 100 cm');

// 8. Déplacer la porte le long de son mur (glisser) : un seul pas d'annulation
const a = await ecran(page, 2000, 5000), b = await ecran(page, 4000, 5000);
await clic(page, 2000, 5000);
await page.mouse.move(a.x, a.y); await page.mouse.down();
await page.mouse.move((a.x + b.x) / 2, b.y, { steps: 4 }); await page.mouse.move(b.x, b.y, { steps: 4 }); await page.mouse.up();
const apres = await segment(idPorte);
assert.ok(Math.abs((apres[0] + apres[2]) / 2 - 4000) < 2 && apres[1] === 5000, `porte à ${apres}`);
await page.keyboard.press('Control+z');
assert.deepEqual(await segment(idPorte), [2415, 5000, 1585, 5000]);
await page.keyboard.press('Control+y');
ok('porte glissée le long du mur (x = 4000) ; annuler la remet en place en un seul pas');

// 9. Escalier : déplacer, pivoter, nombre de marches
const e1 = await ecran(page, 3500, 3000), e2 = await ecran(page, 4000, 2500);
await page.mouse.move(e1.x, e1.y); await page.mouse.down(); await page.mouse.move(e2.x, e2.y, { steps: 6 }); await page.mouse.up();
assert.match(await page.locator('svg.plan > g > g.escalier').first().getAttribute('transform'), /translate\(4000 2500\)/);
await page.getByRole('button', { name: 'Pivoter +90°' }).click();
assert.match(await page.locator('svg.plan > g > g.escalier').first().getAttribute('transform'), /rotate\(90\)/);
await champ('Nombre de marches').fill('10'); await page.keyboard.press('Enter');
await page.waitForTimeout(100);
assert.equal(await compte('> g > g.escalier line.escalier-marche'), 9);
ok('escalier déplacé, pivoté de 90°, réglé à 10 marches');

// 10. Supprimer un mur supprime ses portes ; annuler les ramène
await clic(page, 5500, 5000);
await page.keyboard.press('Delete');
assert.equal(await compte('> g > g.ouverture'), 2, 'la porte du mur du bas est partie avec lui');
await page.keyboard.press('Control+z');
assert.equal(await compte('> g > g.ouverture'), 3);
ok('supprimer un mur emporte sa porte (2 restantes) ; annuler restitue tout (3)');

// 11. Sauvegarde, rechargement, export
await page.waitForTimeout(700);
await page.reload(); await page.waitForSelector('svg.plan > g > g.escalier');
assert.equal(await compte('> g > g.ouverture'), 3);
assert.equal(await compte('> g > g.escalier'), 1);
const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exporter' }).click()]);
await dl.saveAs(tmp + '/ouvrages.json');
const f = JSON.parse(readFileSync(tmp + '/ouvrages.json', 'utf8'));
assert.equal(Object.keys(f.ouvertures).length, 3);
assert.equal(Object.keys(f.escaliers).length, 1);
assert.deepEqual(Object.values(f.ouvertures).map((o) => o.type).sort(), ['fenetre', 'porte', 'porte']);
ok('rechargement : tout est conservé ; le fichier exporté contient ouvertures et escalier');

await page.getByRole('button', { name: 'Tout voir' }).click();
await page.mouse.move(5, 5);
await page.waitForTimeout(300);
await page.screenshot({ path: tmp + '/07-ouvrages.png' });
assert.deepEqual(erreurs.filter((e) => !/accounts\.google|Failed to load resource/.test(e)), []);
ok('aucune erreur dans la console');
await navigateur.close();
console.log('\nTOUT EST OK');
