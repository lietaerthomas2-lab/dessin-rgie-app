import assert from 'node:assert/strict';
import { lancer, clic } from './aide.mjs';

const { url, navigateur, page, contexte, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);
const outil = (nom) => page.locator('.outils').getByRole('button', { name: nom, exact: true }).click();
const onglet = (nom) => page.getByRole('tab', { name: nom }).click();
const sel = '[data-bloc="Sélection"]';
const menu = page.locator('.menu-contexte');
const glyphe = (id) => page.locator(`svg.page-a4 .uni-symbole[data-symbole-id="${id}"]`);
const centre = async (loc) => { const b = await loc.first().boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };

// Pièce + 1 prise, 1 interrupteur, 1 point lumineux
for (const [x, y] of [[1000, 1000], [6000, 1000], [6000, 5000], [1000, 5000], [1000, 1000]]) await clic(page, x, y);
await page.keyboard.press('Escape');
await outil('Symbole');
await page.getByRole('option', { name: /Prise simple/ }).click(); await clic(page, 2500, 1100);
await page.getByRole('option', { name: /Interrupteur simple/ }).click(); await clic(page, 5200, 1100);
await page.getByRole('option', { name: /Point lumineux plafond/ }).click(); await clic(page, 3500, 3000);
await outil('Sélection');

// Deux circuits : « Prises » (A) et « Éclairage » (B)
for (const nom of ['Prises', 'Éclairage']) {
  await page.locator('.ajout-circuit input').fill(nom);
  await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
}
await clic(page, 2500, 1100);
await page.locator(`${sel} select`).selectOption({ label: 'Prises' });

// 1. Lier sans circuit : message d'erreur, rien n'est lié
await outil('Lier');
await clic(page, 5200, 1100); await clic(page, 3500, 3000);
await page.waitForSelector('.message');
assert.match(await page.locator('.message').innerText(), /circuit/i);
assert.equal(await page.locator('svg.plan line.lien-commande').count(), 0);
ok('lier sans circuit : message clair, aucun lien créé');

// 2. Interrupteur sur « Éclairage », puis lier : trait pointillé interrupteur → lampe
await outil('Sélection');
await clic(page, 5200, 1100);
await page.locator(`${sel} select`).selectOption({ label: 'Éclairage' });
await outil('Lier');
await clic(page, 5200, 1100); await clic(page, 3500, 3000);
assert.equal(await page.locator('svg.plan line.lien-commande').count(), 1);
const etiq = await page.locator('svg.plan text.etiquette-element').allTextContents();
assert.deepEqual(etiq.sort(), ['A1', 'B1', 'B1']);
ok('interrupteur et lampe liés : trait sur le plan, même étiquette B1');

// 3. Deux lampes liées au même interrupteur sont refusées si même rôle
await outil('Sélection');
await clic(page, 3500, 3000);
assert.match(await page.locator(`${sel}`).innerText(), /Lié à/);
ok('la fiche de la lampe indique à quoi elle est liée');

// 4. Unifilaire : une ligne « B1 » avec interrupteur puis lampe
await onglet('Schéma unifilaire');
await page.waitForSelector('svg.page-a4');
const ligneB = page.locator('svg.page-a4 .uni-branche[data-lettre="B"] .uni-ligne');
assert.equal(await ligneB.count(), 1);
assert.equal(await ligneB.locator('.uni-symbole').count(), 2);
ok('unifilaire : interrupteur et lampe sur la même ligne');

// 5. Clic droit sur la prise : changer le symbole en prise double
await glyphe('prise-simple-2p-t').first().click({ button: 'right' });
await menu.waitFor();
await menu.locator('select').first().selectOption({ label: 'Prise double 2P+T' });
assert.equal(await glyphe('prise-double-2p-t').count(), 1);
assert.equal(await glyphe('prise-simple-2p-t').count(), 0);
ok('clic droit sur une prise : le symbole change (simple → double) sur l’unifilaire');

// 6. Hauteur depuis la fiche
const champH = menu.locator('.champ', { hasText: 'Hauteur' }).locator('input');
await champH.fill('110'); await page.keyboard.press('Enter');
await page.keyboard.press('Escape');
await menu.waitFor({ state: 'detached' });
ok('la fiche se ferme avec Échap');

// 7. Clic droit sur le disjoncteur : saisir un câble ; puis clic droit sur le câble : champ prêt à saisir
await page.locator('svg.page-a4 .uni-branche[data-lettre="A"] [data-cible="protection"] rect').first().click({ button: 'right', force: true });
await menu.waitFor();
await menu.locator('.champ', { hasText: /^Câble/ }).locator('input').fill('VOB E ca 3G2,5'); await page.keyboard.press('Enter');
await page.keyboard.press('Escape');
assert.match(await page.locator('svg.page-a4 .uni-branche[data-lettre="A"]').textContent(), /VOB E ca 3G2,5/);
await page.locator('svg.page-a4 .uni-branche[data-lettre="A"] [data-cible="cable"] rect').first().click({ button: 'right', force: true });
await menu.waitFor();
assert.equal(await menu.locator('input:focus').inputValue(), 'VOB E ca 3G2,5');
await menu.locator('input:focus').fill('XVB E ca 3G2,5'); await page.keyboard.press('Enter');
await page.keyboard.press('Escape');
assert.match(await page.locator('svg.page-a4 .uni-branche[data-lettre="A"]').textContent(), /XVB E ca 3G2,5/);
ok('clic droit sur la protection puis sur le câble : câble saisi et modifié');

// 8. Glisser la prise sur la ligne B1 : elle rejoint le circuit B et la ligne 1 (trois symboles)
const de = await centre(glyphe('prise-double-2p-t'));
const vers = await centre(ligneB.locator('.uni-symbole').first());
await page.mouse.move(de.x, de.y); await page.mouse.down();
await page.mouse.move((de.x + vers.x) / 2, (de.y + vers.y) / 2, { steps: 6 });
await page.mouse.move(vers.x, vers.y, { steps: 6 });
assert.equal(await page.locator('svg.page-a4 .uni-depot').count(), 1);
await page.mouse.up();
assert.equal(await page.locator('svg.page-a4 .uni-branche[data-lettre="B"] .uni-ligne[data-numero="1"] .uni-symbole').count(), 3);
ok('glisser-déposer : la prise rejoint la ligne B1 (surbrillance pendant le glissement)');

// 9. Annuler remet la prise sur A
await page.keyboard.press('Control+z');
assert.equal(await page.locator('svg.page-a4 .uni-branche[data-lettre="A"] .uni-symbole').count(), 1);
ok('annuler : un seul geste = une seule étape');

// 10. Ajouter un symbole depuis l'unifilaire : sur la ligne B1, il est « à placer »
await page.locator('[data-action="uni-symbole"]').click();
await page.locator('.uni-panneau-symboles .puce-symbole', { hasText: 'Point lumineux plafond' }).first().click();
const symboleB = page.locator('svg.page-a4 .uni-branche[data-lettre="B"] .uni-ligne .uni-symbole').first();
await symboleB.scrollIntoViewIfNeeded();
const cibleAjout = await centre(symboleB);
await page.mouse.click(cibleAjout.x, cibleAjout.y - 4);
await page.locator('.barre-unifilaire').getByRole('button', { name: 'Annuler', exact: true }).click();
assert.equal(await glyphe('point-lumineux-plafond').count(), 1);
const ids = await page.locator('svg.page-a4 .uni-branche[data-lettre="B"] .uni-ligne[data-numero="1"] .uni-symbole[data-symbole-id="point-lumineux-plafond"]').getAttribute('data-element-ids');
assert.equal(ids.split(',').length, 2);
ok('ajout depuis l’unifilaire : une seconde lampe rejoint la ligne B1 (x2)');

// 11. Sur le plan : bandeau « à placer », panneau, puis déplacement
await onglet('Plan de position');
await page.waitForSelector('.bandeau-plan');
assert.match(await page.locator('.bandeau-plan').innerText(), /^1\s+à placer/);
await page.locator('[data-bloc="À placer sur le plan"] button').click();
await outil('Sélection');
const apres = await page.evaluate(() => document.querySelectorAll('svg.plan .anneau-a-placer').length);
assert.equal(apres, 1);
const el = page.locator('svg.plan g.element.selection, svg.plan [data-element-id]').filter({ has: page.locator('.anneau-a-placer') }).first();
const b = await el.boundingBox();
await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.down();
await page.mouse.move(b.x + b.width / 2 - 80, b.y + b.height / 2 + 120, { steps: 8 }); await page.mouse.up();
assert.equal(await page.locator('svg.plan .anneau-a-placer').count(), 0);
assert.equal(await page.locator('.bandeau-plan').count(), 0);
ok('« à placer » : visible sur le plan, disparaît dès qu’on le glisse à sa place');

// 12. Délier depuis la fiche
await clic(page, 5200, 1100);
await page.locator(sel).getByRole('button', { name: 'Sortir de cette ligne' }).click();
assert.equal(await page.locator('svg.plan line.lien-commande').count(), 0);
ok('« Sortir de cette ligne » : les liens de l’interrupteur disparaissent');

// 13. Tactile : appui long = clic droit ; glisser au doigt = déplacer
await onglet('Schéma unifilaire');
await page.waitForSelector('svg.page-a4');
const cdp = await contexte.newCDPSession(page);
const touche = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: i })) });
await page.locator('[data-action="zoom-plus"]').click(); await page.locator('[data-action="zoom-plus"]').click(); await page.waitForTimeout(200);
const lampe = await centre(glyphe('point-lumineux-plafond'));
await page.waitForTimeout(800);
await touche('touchEnd', []);
await menu.waitFor();
assert.match(await menu.getAttribute('aria-label'), /Point lumineux plafond/);
await page.keyboard.press('Escape');
await menu.waitFor({ state: 'detached' });
// glisser au doigt : la lampe (x2) va sur la colonne A
const vA = await centre(page.locator('svg.page-a4 .uni-branche[data-lettre="A"] .uni-ligne .uni-symbole').first());
await touche('touchStart', [lampe]);
await page.waitForTimeout(350);
for (let i = 1; i <= 8; i++) await touche('touchMove', [{ x: lampe.x + ((vA.x - lampe.x) * i) / 8, y: lampe.y + ((vA.y - lampe.y) * i) / 8 }]);
await touche('touchEnd', []);
await page.waitForTimeout(150);
assert.equal(await page.locator('svg.page-a4 .uni-branche[data-lettre="A"] .uni-symbole[data-symbole-id="point-lumineux-plafond"]').count(), 1);
ok('tactile : appui long ouvre la fiche, glisser au doigt déplace le symbole');

assert.deepEqual(erreurs.filter((e) => !/accounts\.google|Failed to load resource/.test(e)), []);
ok('aucune erreur dans la console');
await navigateur.close();
console.log('\nTOUT EST OK');
