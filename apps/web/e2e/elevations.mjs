import assert from 'node:assert/strict';
import { lancer, clic } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);
const outil = (nom) => page.locator('.outils').getByRole('button', { name: nom, exact: true }).click();
const onglet = (nom) => page.getByRole('tab', { name: nom }).click();

// une pièce de 5 m × 4 m, deux prises contre le mur du haut (y=1000), une fenêtre, un interrupteur contre le mur de droite
for (const [x, y] of [[1000, 1000], [6000, 1000], [6000, 5000], [1000, 5000], [1000, 1000]]) await clic(page, x, y);
await page.keyboard.press('Escape');
await outil('Symbole');
await page.getByRole('option', { name: /Prise simple/ }).click();
await clic(page, 2000, 1100); await clic(page, 4500, 1100);
await page.getByRole('option', { name: /Interrupteur simple/ }).click(); await clic(page, 5900, 3000);
await outil('Sélection');
const posPlan = async () => page.locator('svg.plan g.element[data-element-id]').evaluateAll((gs) => gs.map((g) => g.getAttribute('transform')));
const avantPlan = await posPlan();
assert.equal(avantPlan.length, 3);

await onglet('Élévations');
await page.locator('[data-action="generer-elevations"]').click();
await page.waitForSelector('[data-elevation-svg]');
const nbVues = await page.locator('[data-elevation-id]').count();
assert.equal(nbVues, 2, 'une vue par mur portant des symboles (haut et droite)');
ok('« Générer les vues » crée une élévation par face de mur portant des symboles');

// la vue affichée : choisir celle du mur du haut (2 prises)
let choisie = null;
for (const b of await page.locator('[data-elevation-id]').all()) {
  await b.click();
  if ((await page.locator('[data-elevation-svg] [data-element-id]').count()) === 2) { choisie = b; break; }
}
assert.ok(choisie !== null, 'la vue du mur du haut porte 2 prises');
ok('la vue du mur du haut montre les 2 prises, avec cotes');
assert.ok((await page.locator('[data-elevation-svg] .ev-cote-texte').count()) >= 3);

// glisser une prise vers la droite de ~1 m : le plan suit
const prise = page.locator('[data-elevation-svg] [data-element-id] .ev-cible').first();
const b = await prise.boundingBox();
const svg = await page.locator('[data-elevation-svg]').boundingBox();
const pxParMm = svg.width / (await page.locator('[data-elevation-svg]').evaluate((e) => e.viewBox.baseVal.width));
await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
await page.mouse.down();
await page.mouse.move(b.x + b.width / 2 + 600 * pxParMm, b.y + b.height / 2 - 400 * pxParMm, { steps: 8 });
await page.mouse.up();
await page.waitForTimeout(150);
await onglet('Plan de position');
const apresPlan = await posPlan();
assert.notDeepEqual(apresPlan, avantPlan);
ok('glisser un symbole dans la vue le déplace sur le plan (position et hauteur)');
await onglet('Élévations');
await choisie.click();

// fiche : hauteur de pose
await page.locator('[data-elevation-svg] [data-element-id] .ev-cible').first().click();
const champHauteur = page.locator('.ev-fiche input[type=number]').first();
await champHauteur.fill('150'); await champHauteur.blur();
await page.waitForTimeout(100);
assert.ok((await page.locator('[data-elevation-svg] .ev-cote-hauteur').allTextContents()).includes('150'));
ok('la fiche règle la hauteur de pose ; la cote se met à jour');

// hauteur sous plafond
const plafond = page.locator('.ev-barre input[type=number]');
await plafond.fill('270'); await plafond.blur();
await page.waitForTimeout(100);
assert.ok((await page.locator('[data-elevation-svg] .ev-cote-texte').allTextContents()).includes('270'));
ok('la hauteur sous plafond se règle par étage');

// ajout d'un symbole depuis la vue
const avant = await page.locator('[data-elevation-svg] [data-element-id]').count();
await page.locator('[data-champ="ajout-symbole"]').selectOption({ label: 'Interrupteur simple' }).catch(async () => { await page.locator('[data-champ="ajout-symbole"]').selectOption({ index: 1 }); });
const sb = await page.locator('[data-elevation-svg]').boundingBox();
await page.mouse.click(sb.x + sb.width * 0.5, sb.y + sb.height * 0.45);
await page.waitForTimeout(150);
assert.equal(await page.locator('[data-elevation-svg] [data-element-id]').count(), avant + 1);
await onglet('Plan de position');
assert.equal((await posPlan()).length, 4);
ok('poser un symbole dans la vue l’ajoute aussi au plan, collé au mur');
await onglet('Élévations');
await choisie.click();
await page.locator('[data-champ="ajout-symbole"]').selectOption('');

// suppression dans la vue
await page.locator('[data-elevation-svg] [data-element-id] .ev-cible').last().click();
await page.locator('[data-action="supprimer-objet"]').click();
await page.waitForTimeout(100);
assert.equal(await page.locator('[data-elevation-svg] [data-element-id]').count(), avant);
ok('supprimer dans la vue supprime sur le plan');

// rectangle de sélection : bouton Multiple, tout le contenu de la vue, suppression en une fois, annulation
{
  const nbAvant = await page.locator('[data-elevation-svg] [data-element-id]').count();
  await page.locator('[data-action="ev-multi"]').click();
  const z = await page.locator('[data-elevation-svg]').boundingBox();
  await page.mouse.move(z.x + 3, z.y + 3); await page.mouse.down(); await page.mouse.move(z.x + z.width - 3, z.y + z.height - 3, { steps: 6 }); await page.mouse.up();
  await page.waitForTimeout(150);
  assert.ok(Number(await page.locator('[data-zone="ev-nb-selection"] strong').textContent()) >= nbAvant, 'le rectangle sélectionne les symboles');
  await page.locator('[data-action="ev-supprimer-selection"]').click();
  await page.waitForTimeout(150);
  assert.equal(await page.locator('[data-elevation-svg] [data-element-id]').count(), 0);
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  assert.equal(await page.locator('[data-elevation-svg] [data-element-id]').count(), nbAvant);
  await page.locator('[data-action="ev-multi"]').click();
}
ok('Élévations : rectangle de sélection, suppression groupée, annulation');


// passage de câbles : tracé à angle droit, nature et câble précisés
await page.locator('[data-action="outil-cable"]').click();
await page.locator('[data-champ="nature-passe"]').selectOption('goulotte');
await page.locator('[data-champ="cable-passe"]').fill('XVB 3G2,5');
const zone = await page.locator('[data-elevation-svg]').boundingBox();
const pt = (fx, fy) => [zone.x + zone.width * fx, zone.y + zone.height * fy];
for (const [fx, fy] of [[0.3, 0.5], [0.3, 0.2], [0.6, 0.2], [0.6, 0.2]]) { await page.mouse.click(...pt(fx, fy)); await page.waitForTimeout(40); }
await page.waitForTimeout(120);
assert.equal(await page.locator('[data-elevation-svg] [data-passe-id]').count(), 1);
const nb = await page.locator('[data-elevation-svg] [data-passe-id] polyline').first().getAttribute('points');
const pts = nb.split(' ').map((q) => q.split(',').map(Number));
assert.ok(pts.length >= 3 && pts.slice(1).every((q, i) => q[0] === pts[i][0] || q[1] === pts[i][1]), 'segments à angle droit');
ok('l\u2019outil câble trace un passage à angle droit');
await page.locator('[data-action="outil-cable"]').click();
assert.equal(await page.locator('[data-elevation-svg] .ev-passe.goulotte').count(), 1);
assert.ok((await page.locator('[data-elevation-svg] .ev-passe-texte').first().textContent()).includes('XVB 3G2,5'));
assert.ok((await page.locator('[data-elevation-svg] .ev-legende').count()) === 1);
ok('nature (goulotte), type de câble et légende affichés');
await page.locator('[data-elevation-svg] [data-passe-id] .ev-passe-cible').first().evaluate((el) => el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, clientX: el.getBoundingClientRect().left + 2, clientY: el.getBoundingClientRect().top + 2 })));
await page.locator('[data-champ="nature-selection"]').selectOption('encastre');
await page.waitForTimeout(100);
assert.equal(await page.locator('[data-elevation-svg] .ev-passe.encastre').count(), 1);
ok('la fiche change la nature du passage');
await onglet('Dossier PDF');
assert.equal(await page.locator('[data-dossier-apercu] .ev-passe').count() >= 1, true);
ok('le passage figure dans le dossier PDF');
await onglet('Élévations');
await choisie.click();
await page.locator('[data-elevation-svg] [data-passe-id] .ev-passe-cible').first().evaluate((el) => el.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, clientX: el.getBoundingClientRect().left + 2, clientY: el.getBoundingClientRect().top + 2 })));
await page.locator('[data-action="supprimer-objet"]').click();
await page.waitForTimeout(100);
assert.equal(await page.locator('[data-elevation-svg] [data-passe-id]').count(), 0);
ok('un passage se supprime');

// autre face + exclusion du dossier
await page.locator('[data-action="autre-face"]').click();
await page.waitForTimeout(100);
assert.equal(await page.locator('[data-elevation-svg] [data-element-id]').count(), 0, 'l’autre face du mur ne porte aucun symbole');
ok('« Voir l’autre face » retourne la vue');
assert.deepEqual(erreurs.filter((e) => !/accounts\.google|Failed to load resource/.test(e)), []);
ok('aucune erreur dans la console');
console.log('TOUT EST OK');
await navigateur.close();
