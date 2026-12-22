import assert from 'node:assert/strict';
import { lancer, clic, ecran } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);

const outil = (nom) => page.locator('.outils').getByRole('button', { name: nom, exact: true }).click();
const murs = () => page.evaluate(() => [...document.querySelectorAll('svg.plan line.mur')].map((l) => ['x1', 'y1', 'x2', 'y2'].map((a) => Math.round(+l.getAttribute(a)))));
const glisser = async (x0, y0, x1, y1, bouton = 'left') => {
  const a = await ecran(page, x0, y0); const b = await ecran(page, x1, y1);
  await page.mouse.move(a.x, a.y); await page.mouse.down({ button: bouton });
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 }); await page.mouse.move(b.x, b.y, { steps: 4 });
  await page.mouse.up({ button: bouton });
};

// Pièce 5 m × 4 m (premier mur : (1000,1000) -> (6000,1000))
for (const [x, y] of [[1000, 1000], [6000, 1000], [6000, 5000], [1000, 5000], [1000, 1000]]) await clic(page, x, y);
await page.keyboard.press('Escape');
await outil('Porte'); await clic(page, 2000, 1150);          // porte sur le mur du haut
await outil('Sélection');

// 1. Un mur se sélectionne : deux poignées d'extrémité
await clic(page, 4500, 1000);
await page.waitForSelector('[data-mur-poignee]');
assert.equal(await page.locator('[data-mur-poignee]').count(), 2);
ok('mur sélectionné : poignées aux deux extrémités');

// 2. Allonger : on tire la poignée de droite (6000,1000) vers (7000,1000) ; seul ce mur bouge
const avant = await murs();
await glisser(6000, 1000, 7000, 1000);
const apres = await murs();
const mur1 = apres.find((m) => m.includes(7000));
assert.ok(mur1, `mur allongé introuvable : ${JSON.stringify(apres)}`);
assert.equal(apres.length, avant.length);
assert.equal(apres.filter((m) => m.includes(6000)).length >= 1, true, 'les autres murs ne bougent pas');
assert.equal(await page.locator('[data-ouverture-id]').count(), 1);
ok('extrémité d\'un mur tirée : le mur s\'allonge, les autres restent, la porte reste en place');

// 3. Longueur saisie au clavier (cm)
await page.locator('.champ', { hasText: 'Longueur' }).locator('input').fill('450'); await page.keyboard.press('Enter');
await page.waitForTimeout(100);
assert.ok((await murs()).some((m) => m.includes(5500)), 'longueur 450 cm : fin à x = 5500');
ok('longueur du mur modifiable dans le panneau (450 cm)');

// 4. Déplacer le mur entier : la porte suit
const porteAvant = await page.evaluate(() => { const l = document.querySelector('[data-ouverture-id]'); return +l.getAttribute('y1'); });
await glisser(3500, 1000, 3500, 1500);
const porteApres = await page.evaluate(() => { const l = document.querySelector('[data-ouverture-id]'); return +l.getAttribute('y1'); });
assert.equal(porteApres - porteAvant, 500, 'la porte suit son mur');
ok('mur déplacé au glisser : sa porte le suit');
await page.keyboard.press('Control+z');
assert.equal(Math.round(await page.evaluate(() => +document.querySelector('[data-ouverture-id]').getAttribute('y1'))), porteAvant);
ok('un seul pas d\'annulation pour le déplacement du mur');

// 5. Symbole : pose, rotation par poignée, touche R, angle libre
await page.getByRole('button', { name: 'Symbole' }).first().click();
await clic(page, 3000, 3000);
await outil('Sélection');
await clic(page, 3000, 3000);
await page.waitForSelector('[data-poignee-rotation]');
const rot = async () => page.evaluate(() => document.querySelectorAll('svg.plan g.element')[0].getAttribute('transform'));
await page.keyboard.press('r');
assert.match(await rot(), /rotate\(90\)/);
await page.keyboard.press('Shift+R');
assert.match(await rot(), /rotate\(0\)/);
const hp = await page.locator('[data-poignee-rotation]').boundingBox();
const c = await ecran(page, 3000, 3000);
await page.mouse.move(hp.x + hp.width / 2, hp.y + hp.height / 2); await page.mouse.down();
await page.mouse.move(c.x + 80, c.y, { steps: 5 });     // à droite du centre = 90°
await page.mouse.up();
assert.match(await rot(), /rotate\(90\)/);
await page.locator('.champ', { hasText: 'Angle' }).locator('input').fill('45'); await page.keyboard.press('Enter');
await page.waitForTimeout(100);
assert.match(await rot(), /rotate\(45\)/);
ok('rotation d\'un symbole : touche R, poignée (pas de 15°), angle libre');

// 6. Rectangle de sélection au clic droit
await page.keyboard.press('Escape');
await glisser(500, 500, 7500, 5800, 'right');
await page.waitForSelector('[data-zone="plan-multi"]');
const nb = Number(await page.locator('[data-zone="plan-multi"] strong').innerText());
assert.ok(nb >= 5, `sélection trop petite : ${nb}`);
assert.ok((await page.locator('svg.plan .mur.selectionne').count()) >= 4);
ok(`clic droit + glisser : rectangle de sélection (${nb} objets)`);

// 7. Déplacer la sélection, pivoter, supprimer
const avantGroupe = await murs();
await glisser(3000, 3000, 3500, 3000);
const apresGroupe = await murs();
assert.equal(apresGroupe[0][0] - avantGroupe[0][0], 500);
ok('glisser un objet de la sélection déplace tout le groupe');
await page.locator('[data-action="plan-multi-pivoter-droite"]').click();
const pivote = await murs();
assert.notDeepEqual(pivote, apresGroupe);
await page.keyboard.press('Control+z');
assert.deepEqual(await murs(), apresGroupe);
ok('pivoter la sélection de 90° (annulable)');
await page.locator('[data-action="plan-multi-supprimer"]').click();
assert.equal(await page.locator('svg.plan line.mur').count(), 0);
assert.equal(await page.locator('svg.plan g.element').count(), 0);
await page.keyboard.press('Control+z');
assert.equal(await page.locator('svg.plan line.mur').count(), 4);
ok('suppression de toute la sélection, annulée en un pas');

// 8. Rectangle sans bouton droit (tablette) : bouton de la barre de zoom
await page.locator('[data-action="plan-rectangle"]').click();
await glisser(500, 500, 2500, 6000);
await page.waitForSelector('[data-zone="plan-multi"]');
await page.locator('[data-action="plan-multi-vider"]').click();
await page.locator('[data-action="plan-rectangle"]').click();
ok('mode rectangle au doigt / stylet (bouton de la barre de zoom)');

// 9. Escalier colimaçon
await page.keyboard.press('Escape');
await outil('Colimaçon');
await clic(page, 5200, 3600);
await outil('Sélection');
assert.equal(await page.locator('svg.plan g.escalier.colimacon').count(), 1);
await clic(page, 5200, 3600);
await page.waitForSelector('[data-action="colimacon-sens"]');
const flecheAvant = await page.locator('g.escalier.colimacon path.escalier-fleche').first().getAttribute('d');
await page.locator('[data-action="colimacon-sens"]').click();
assert.notEqual(await page.locator('g.escalier.colimacon path.escalier-fleche').first().getAttribute('d'), flecheAvant);
await page.locator('.champ', { hasText: 'Diamètre' }).locator('input').fill('200'); await page.keyboard.press('Enter');
await page.waitForTimeout(100);
assert.equal(Math.round(await page.locator('g.escalier.colimacon circle.escalier-contour').evaluate((e) => +e.getAttribute('r'))), 1000);
ok('escalier colimaçon : posé, sens de montée inversable, diamètre réglable');

// 10. Porte -> baie (ouverture sans menuiserie) et retour
await clic(page, 2500, 1000);
await page.waitForSelector('[data-zone="transformer-ouverture"]');
await page.locator('[data-action="ouverture-en-baie"]').click();
assert.equal(await page.locator('svg.plan .ouv-baie').count(), 1);
assert.equal(await page.locator('svg.plan .ouv-battement').count(), 0);
assert.match(await page.locator('.fiche-titre').innerText(), /Baie/);
await page.locator('[data-action="ouverture-en-porte"]').click();
assert.equal(await page.locator('svg.plan .ouv-battement').count(), 1);
await outil('Baie'); await clic(page, 4000, 5000);
assert.equal(await page.locator('svg.plan [data-ouverture-id]').count(), 2);
await outil('Sélection');
assert.equal(await page.locator('svg.plan .ouv-baie').count(), 1);
ok('une porte se transforme en baie (et inversement) ; outil Baie pour en poser directement');

assert.deepEqual(erreurs.filter((e) => !/accounts\.google|ERR_/.test(e)), []);
await navigateur.close();
console.log('OK');
