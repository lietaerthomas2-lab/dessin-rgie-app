import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
const tmp = tmpdir();
import { readFileSync } from 'node:fs';
import { lancer, vue, ecran, clic } from './aide.mjs';

const { url, navigateur, contexte, page, erreurs } = await lancer();
let etape = 0;
const ok = (msg) => console.log(`  ✓ ${++etape}. ${msg}`);

await page.goto(url);
await page.waitForSelector('svg.plan');
await page.waitForTimeout(400);
const nbMurs = () => page.locator('svg.plan line.mur').count();
const nbElements = () => page.locator('svg.plan g.element').count();
const legende = () => page.locator('ul.legende:not(.materiel) li').allInnerTexts();

// 1. Tracer une pièce (clic-clic) : 5 m × 4 m
for (const [x, y] of [[1000, 1000], [6000, 1000], [6000, 5000], [1000, 5000], [1000, 1000]]) await clic(page, x, y);
await page.keyboard.press('Escape');
assert.equal(await nbMurs(), 4);
ok('4 murs tracés en clic-clic (accrochage sur le point de départ, mur de fermeture)');

// 2. Le magnétisme orthogonal verrouille un tracé presque droit
await clic(page, 7000, 1000);
const p2 = await ecran(page, 9000, 1100);   // 100 mm de dérive en y : doit être redressé
await page.mouse.move(p2.x, p2.y);
await page.mouse.click(p2.x, p2.y);
await page.keyboard.press('Escape');
const murs = await page.evaluate(() => [...document.querySelectorAll('svg.plan line.mur')].map((l) => [l.getAttribute('x1'), l.getAttribute('y1'), l.getAttribute('x2'), l.getAttribute('y2')].map(Number)));
const dernier = murs.at(-1);
assert.equal(dernier[1], dernier[3], 'mur horizontal : y identique aux deux extrémités');
ok(`orthogonal : mur redressé (${dernier.join(', ')})`);

// 3. Annuler / rétablir
await page.keyboard.press('Control+z');
assert.equal(await nbMurs(), 4);
await page.keyboard.press('Control+y');
assert.equal(await nbMurs(), 5);
ok('annuler / rétablir (Ctrl+Z / Ctrl+Y)');

// 4. Sélectionner un mur et lire sa longueur
await page.getByRole('button', { name: 'Sélection' }).first().click();
await clic(page, 3500, 1000);
await page.waitForSelector('.fiche, [data-action="mur-horizontal"]');
assert.equal(await page.locator('.champ', { hasText: 'Longueur' }).locator('input').inputValue(), '500');
ok('mur sélectionné : longueur 5,00 m');

// 5. Poser des symboles : sur un mur (aimantés) et en pleine pièce
await page.getByRole('button', { name: 'Symbole', exact: true }).click();
await page.waitForSelector('.palette');
await page.getByRole('option', { name: /Prise double/ }).click();
await clic(page, 3000, 1120);      // près du mur du haut -> aimanté
await clic(page, 5880, 3000);      // près du mur de droite -> aimanté, tourné de 90°
await page.getByRole('option', { name: /Point lumineux plafond/ }).click();
await clic(page, 3500, 3000);      // en pleine pièce -> libre
await page.getByRole('option', { name: /Prise double/ }).click();
await clic(page, 2000, 4880);
assert.equal(await nbElements(), 4);
const poses = await page.evaluate(() => [...document.querySelectorAll('svg.plan g.element')].map((g) => g.getAttribute('transform')));
// Murs de 200 mm : la surface est à 100 mm de l'axe, et le symbole (boîte 200 mm) se pose contre cette surface.
assert.ok(poses[0].includes('translate(3000 1200)') && poses[0].includes('rotate(180)'), poses[0]);   // mur du haut, côté pièce
assert.ok(poses[1].includes('translate(5800 3000)') && poses[1].includes('rotate(270)'), poses[1]);   // mur de droite, côté pièce
assert.ok(poses[2].includes('translate(3500 3000)') && poses[2].includes('rotate(0)'), poses[2]);     // plafonnier : libre
ok('symboles posés CONTRE les murs, côté pièce, face au mur ; plafonnier posé librement');

// 6. Légende dynamique
let leg = await legende();
assert.equal(leg.length, 2);
assert.ok(leg.some((t) => /Prise double/.test(t) && /3/.test(t)));
assert.ok(leg.some((t) => /Point lumineux/.test(t) && /1/.test(t)));
ok(`légende dynamique : ${leg.map((t) => t.replace(/\s+/g, ' ')).join(' | ')}`);

// 7. Sélection d'un symbole, hauteur, rotation
await page.getByRole('button', { name: 'Sélection' }).first().click();
await clic(page, 3500, 3000);
await page.waitForSelector('input[type=number]');
await page.fill('input[type=number]', '255');
await page.keyboard.press('Enter');
await page.getByRole('button', { name: 'Pivoter +90°' }).click();
const t7 = await page.evaluate(() => document.querySelectorAll('svg.plan g.element')[2].getAttribute('transform'));
assert.ok(t7.includes('rotate(90)'), t7);
await page.waitForTimeout(100);
assert.equal(await page.inputValue('input[type=number]'), '255');
ok('hauteur 255 cm et rotation 90° appliquées');

// 8. Déplacer un symbole par glisser-déposer
const a = await ecran(page, 3500, 3000), b = await ecran(page, 4500, 3500);
await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 }); await page.mouse.move(b.x, b.y, { steps: 4 }); await page.mouse.up();
const t8 = await page.evaluate(() => document.querySelectorAll('svg.plan g.element')[2].getAttribute('transform'));
assert.ok(t8.includes('translate(4500 3500)'), t8);
ok('symbole déplacé au glisser-déposer (grille 50 mm)');

// 9. Un seul pas d'annulation pour tout le déplacement
await page.keyboard.press('Control+z');
const t9 = await page.evaluate(() => document.querySelectorAll('svg.plan g.element')[2].getAttribute('transform'));
assert.ok(t9.includes('translate(3500 3000)'), t9);
await page.keyboard.press('Control+y');
ok('annuler un déplacement = un seul pas');

// 10. Supprimer au clavier
await clic(page, 2000, 4880);
await page.keyboard.press('Delete');
assert.equal(await nbElements(), 3);
leg = await legende();
assert.ok(leg.some((t) => /Prise double/.test(t) && /2/.test(t)));
ok('suppression au clavier, légende mise à jour');

// 11. Persistance hors ligne : rechargement de la page
await page.waitForTimeout(700);
assert.match(await page.locator('.statut').innerText(), /Enregistré/);
await page.reload();
await page.waitForSelector('svg.plan g.element');
await page.waitForTimeout(300);
assert.equal(await nbMurs(), 5);
assert.equal(await nbElements(), 3);
ok('projet restauré après rechargement (IndexedDB)');

// 12. Export puis import
await page.locator('.titre-projet').fill('Maison Dupont');
await page.keyboard.press('Enter');
const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Exporter' }).click()]);
const chemin = tmp + '/export.json';
await dl.saveAs(chemin);
const exporte = JSON.parse(readFileSync(chemin, 'utf8'));
assert.equal(exporte.schemaVersion, 1);
assert.equal(exporte.infos.titre, 'Maison Dupont');
assert.equal(Object.keys(exporte.murs).length, 5);
assert.equal(dl.suggestedFilename(), 'Maison Dupont.dessin-rgie.json');
ok(`export : ${dl.suggestedFilename()} (${Object.keys(exporte.elements).length} éléments)`);

page.once('dialog', (d) => d.accept());
await page.getByRole('button', { name: 'Nouveau' }).click();
assert.equal(await nbMurs(), 0);
await page.locator('input[type=file][accept=".json,application/json"]:not([data-import-symbole])').setInputFiles(chemin);
await page.waitForSelector('svg.plan g.element');
assert.equal(await nbMurs(), 5);
assert.equal(await page.inputValue('.titre-projet'), 'Maison Dupont');
ok('nouveau projet puis réimport du fichier exporté');

// 13. Fichier invalide
await page.locator('input[type=file][accept=".json,application/json"]:not([data-import-symbole])').setInputFiles({ name: 'mauvais.json', mimeType: 'application/json', buffer: Buffer.from('{"x":1}') });
await page.waitForSelector('.message');
assert.match(await page.locator('.message').innerText(), /pas un projet valide/);
assert.equal(await nbMurs(), 5);
ok('fichier invalide refusé sans casser le projet ouvert');

// 14. Zoom molette autour du curseur
const v0 = await vue(page);
const c = await ecran(page, 3000, 3000);
await page.mouse.move(c.x, c.y);
await page.mouse.wheel(0, -300);
await page.waitForTimeout(100);
const v1 = await vue(page);
assert.ok(v1.k > v0.k * 1.3);
const c2 = await ecran(page, 3000, 3000);
assert.ok(Math.abs(c2.x - c.x) < 1 && Math.abs(c2.y - c.y) < 1);
ok(`zoom molette : ×${(v1.k / v0.k).toFixed(2)}, point sous le curseur fixe`);

await page.screenshot({ path: tmp + '/02-plan.png' });
assert.deepEqual(erreurs.filter((e) => !/accounts\.google|Failed to load resource/.test(e)), []);
ok('aucune erreur dans la console');
await navigateur.close();
console.log('\nTOUT EST OK');
