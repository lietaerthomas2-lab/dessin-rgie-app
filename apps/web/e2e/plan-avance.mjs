import assert from 'node:assert/strict';
import { lancer, clic, ecran } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);

const outil = (nom) => page.locator('.outils').getByRole('button', { name: nom, exact: true }).click();
const murs = () => page.evaluate(() => [...document.querySelectorAll('svg.plan line.mur')].map((l) => ['x1', 'y1', 'x2', 'y2'].map((a) => Math.round(+l.getAttribute(a)))));
const nbMurs = async () => (await murs()).length;

// 1. Arc de cercle : début, fin, point de la courbe → une série de petits murs sélectionnés ensemble
await outil('Arc');
await clic(page, 1000, 3000); await clic(page, 5000, 3000); await clic(page, 3000, 1000);
await page.waitForTimeout(200);
const apresArc = await nbMurs();
assert.ok(apresArc >= 20, `arc découpé en segments : ${apresArc}`);
ok(`outil Arc : un demi-cercle donne ${apresArc} segments de mur`);

// 2. Cliquer l'arc sélectionne tout l'arc ; changer l'épaisseur s'applique à tous
await outil('Sélection');
const haut = await ecran(page, 3000, 1000);
await page.mouse.click(haut.x, haut.y);

await page.waitForSelector('[data-zone="plan-multi"]');
const nbSel = Number(await page.locator('[data-zone="plan-multi"] strong').textContent());
assert.equal(nbSel, apresArc);
ok('un clic sur l’arc sélectionne tous ses segments');
await page.locator('[data-champ="multi-epaisseur"]').fill('300');
await page.locator('[data-champ="multi-epaisseur"]').blur();
await page.waitForTimeout(150);
const epaisseurs = await page.evaluate(() => [...document.querySelectorAll('svg.plan line.mur')].map((l) => Math.round(+l.getAttribute('stroke-width'))));
assert.ok(epaisseurs.every((e) => e === 300), `épaisseurs : ${[...new Set(epaisseurs)]}`);
ok('épaisseur de la sélection : tous les murs passent à 300 mm');

// 3. Copier / coller : l'arc est recopié au niveau du pointeur
await page.locator('[data-action="plan-multi-copier"]').click();
const cible = await ecran(page, 8000, 3000);
await page.mouse.move(cible.x, cible.y);
await page.keyboard.press('Control+v');
await page.waitForTimeout(200);
assert.equal(await nbMurs(), apresArc * 2);
assert.equal(Number(await page.locator('[data-zone="plan-multi"] strong').textContent()), apresArc);
ok('Ctrl + V : la copie arrive sous le pointeur et reste sélectionnée');
await page.keyboard.press('Control+z');
await page.waitForTimeout(150);
assert.equal(await nbMurs(), apresArc);
ok('annuler : le collage part d’un seul coup');

// 4. Mur oblique : épaisseur au panneau + horizontal / vertical
await page.keyboard.press('Escape');
await outil('Mur');
await clic(page, 1000, 6000); await clic(page, 3000, 6200);
await page.keyboard.press('Escape');
await outil('Sélection');
const milieu = await ecran(page, 2000, 6100);
await page.mouse.click(milieu.x, milieu.y);
await page.waitForSelector('[data-action="mur-horizontal"]');
await page.locator('[data-action="mur-horizontal"]').click();
await page.waitForTimeout(150);
const liste = await murs();
assert.ok(liste.some((m) => m[0] === 1000 && m[1] === 6000 && m[2] === 3000 && m[3] === 6000), JSON.stringify(liste.slice(-2)));
ok('mur oblique : « Horizontal » le remet droit');
await page.locator('[data-action="mur-vertical"]').click();
await page.waitForTimeout(150);
assert.ok((await murs()).some((m) => m[0] === 1000 && m[1] === 6000 && m[2] === 1000 && m[3] === 6000 + 0 || (m[0] === 1000 && m[2] === 1000 && m[1] === 6000)), 'vertical');
ok('« Vertical » le redresse dans l’autre sens');

// 5. Épaisseur d'un seul mur depuis le panneau
const champ = page.locator('.champ').filter({ hasText: 'Épaisseur (mm)' }).locator('input').first();
await champ.fill('250'); await champ.press('Enter');
await page.waitForTimeout(150);
const ep = await page.evaluate(() => [...document.querySelectorAll('svg.plan line.mur.selectionne')].map((l) => Math.round(+l.getAttribute('stroke-width'))));
assert.deepEqual(ep, [250]);
ok('panneau de sélection : l’épaisseur d’un mur se modifie');

// 6. Rectangle + mode sélection multiple, copier-coller de la pièce entière
await page.keyboard.press('Escape');
const a = await ecran(page, 300, 300); const b = await ecran(page, 6000, 6800);
await page.mouse.move(a.x, a.y); await page.mouse.down({ button: 'right' }); await page.mouse.move(b.x, b.y, { steps: 5 }); await page.mouse.up({ button: 'right' });
await page.waitForSelector('[data-zone="plan-multi"]');
await page.locator('[data-action="plan-copier"]').click();
await page.locator('[data-action="plan-coller"]').click();
await page.waitForTimeout(200);
assert.ok((await nbMurs()) > apresArc);
ok('boutons Copier / Coller du plan');

// 7. « Tout redresser » : deux murs obliques dans une sélection rectangle deviennent droits d'un coup
await page.keyboard.press('Control+z');
await page.keyboard.press('Escape');
await outil('Mur');
await clic(page, 7000, 1000); await clic(page, 8500, 1200); await page.keyboard.press('Escape');
await clic(page, 7000, 2500); await clic(page, 7100, 4000); await page.keyboard.press('Escape');
await outil('Sélection');
{
  const a2 = await ecran(page, 6800, 800); const b2 = await ecran(page, 8700, 4200);
  await page.mouse.move(a2.x, a2.y); await page.mouse.down({ button: 'right' }); await page.mouse.move(b2.x, b2.y, { steps: 5 }); await page.mouse.up({ button: 'right' });
}
await page.waitForSelector('[data-action="plan-multi-redresser"]');
await page.locator('[data-action="plan-multi-redresser"]').click();
await page.waitForTimeout(200);
{
  const droits = (await murs()).filter((m) => m[0] >= 6900);
  assert.equal(droits.length, 2);
  assert.ok(droits.every((m) => m[0] === m[2] || m[1] === m[3]), JSON.stringify(droits));
}
ok('« Tout redresser » remet droits tous les murs de la sélection');

// 8. onglets tout en haut (au-dessus des étages) ; la colonne d'outils du plan n'existe que dans l'onglet Plan
{
  const yOnglets = (await page.locator('.onglets').boundingBox()).y;
  const yEtages = (await page.locator('.barre-etages').boundingBox()).y;
  assert.ok(yOnglets < yEtages, 'onglets au-dessus des étages');
  assert.equal(await page.locator('nav.outils').count(), 1);
  await page.getByRole('tab', { name: 'Schéma unifilaire' }).click();
  await page.waitForTimeout(200);
  assert.equal(await page.locator('nav.outils').count(), 0, 'plus de colonne du plan');
  assert.ok((await page.locator('.colonne-outils').count()) >= 1, 'colonne propre à l’onglet');
  await page.getByRole('tab', { name: 'Plan de position' }).click();
  await page.waitForTimeout(200);
  assert.equal(await page.locator('nav.outils').count(), 1);
}
ok('onglets au-dessus des étages, colonne d’outils propre à chaque onglet');

// 9. bouton « Multiple » de la colonne d'outils : un glisser à gauche sur le fond trace le rectangle
{
  await outil('Sélection');
  await page.locator('[data-action="plan-multi-mode"]').click();
  const a3 = await ecran(page, 6800, 800); const b3 = await ecran(page, 8700, 4200);
  await page.mouse.move(a3.x, a3.y); await page.mouse.down(); await page.mouse.move(b3.x, b3.y, { steps: 5 }); await page.mouse.up();
  await page.waitForSelector('[data-zone="plan-multi"]');
  assert.ok(Number(await page.locator('[data-zone="plan-multi"] strong').textContent()) >= 2);
  await page.locator('[data-action="plan-multi-mode"]').click();
}
ok('colonne d’outils du plan : bouton Multiple = rectangle de sélection au glisser gauche');

assert.equal(erreurs.filter((e) => !/accounts\.google|ERR_|403|favicon/.test(e)).length, 0, erreurs.join('\n'));
await navigateur.close();
console.log(`\n${n} vérifications OK`);
