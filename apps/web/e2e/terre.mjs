import assert from 'node:assert/strict';
import { lancer, clic } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);
const onglet = (nom) => page.getByRole('tab', { name: nom }).click();

// une pièce de 5 m × 4 m
for (const [x, y] of [[1000, 1000], [6000, 1000], [6000, 5000], [1000, 5000], [1000, 1000]]) await clic(page, x, y);
await page.keyboard.press('Escape');

await onglet('Schéma de terre');
await page.waitForSelector('svg.terre-svg');
assert.ok((await page.locator('[data-zone="terre-verifications"] .terre-alertes li').count()) >= 2, 'on signale ce qui manque');
ok('schéma vide : la liste de vérification signale prise et barrette manquantes');

const k = async () => Number(await page.locator('svg.terre-svg').getAttribute('data-k'));
/** Position écran d'un point (mm) du symbole : centre du groupe + décalage */
const centreSymbole = async (index) => {
  const b = await page.locator('svg.terre-svg g[data-element-id]').nth(index).boundingBox();
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};
const cliquerSvg = async (px, py) => page.mouse.click(px, py);
const boite = await page.locator('svg.terre-svg').boundingBox();

// prise de terre en bas à gauche, hors des murs
await page.locator('[data-outil-terre="prise"]').click();
await cliquerSvg(boite.x + boite.width * 0.2, boite.y + boite.height * 0.85);
assert.equal(await page.locator('svg.terre-svg g[data-element-id]').count(), 1);
ok('outil « Prise de terre » : un clic pose le piquet');

// barrette contre le mur du haut
await page.locator('[data-outil-terre="barrette"]').click();
const murHaut = await page.locator('svg.terre-svg .mur-poly').first().boundingBox();
await cliquerSvg(murHaut.x + murHaut.width * 0.7, murHaut.y + murHaut.height / 2 + 10);
assert.equal(await page.locator('svg.terre-svg g[data-element-id]').count(), 2);
ok('outil « Barrette de terre » : posée contre le mur');

// conducteur principal : du raccord de la prise à la barrette
const kk = await k();
const prise = await centreSymbole(0);
const barrette = await centreSymbole(1);
await page.locator('[data-outil-terre="principal"]').click();
await cliquerSvg(prise.x, prise.y - 60 * kk);
await cliquerSvg(prise.x, boite.y + boite.height * 0.5);
await cliquerSvg(barrette.x, barrette.y);
await page.waitForTimeout(150);
assert.equal(await page.locator('svg.terre-svg [data-liaison-type="conducteur_principal"]').count(), 1, 'un conducteur principal est tracé');
assert.ok((await page.locator('svg.terre-svg [data-liaison-type="conducteur_principal"] .terre-etiquette').textContent()).includes('16 mm²'));
ok('conducteur principal : tracé avec points de passage, section 16 mm² par défaut');

// liaison équipotentielle : de la barrette vers un point libre, masse « Conduite d'eau »
await page.locator('[data-outil-terre="equipotentielle"]').click();
await cliquerSvg(barrette.x + 100 * kk, barrette.y);
await cliquerSvg(barrette.x + 100 * kk, barrette.y + 700 * kk);
await page.keyboard.press('Enter');
await page.waitForTimeout(150);
assert.equal(await page.locator('svg.terre-svg [data-liaison-type="equipotentielle"]').count(), 1);
assert.ok((await page.locator('svg.terre-svg [data-liaison-type="equipotentielle"] .terre-etiquette').textContent()).includes("Conduite d'eau"));
ok('liaison équipotentielle : terminée avec Entrée, masse reliée affichée');

// rotation d'un symbole : les conducteurs accrochés suivent
await page.locator('[data-outil-terre="selection"]').click();
const pointsAvant = await page.locator('svg.terre-svg [data-liaison-type="conducteur_principal"] polyline').first().getAttribute('points');
// zoom : deux crans agrandissent le dessin (k augmente), 100 % ramène à l'ajustement
const k0 = await k();
await page.locator('[data-action="terre-zoom-plus"]').click(); await page.locator('[data-action="terre-zoom-plus"]').click();
await page.waitForTimeout(150);
assert.ok((await k()) > k0 * 1.5, 'le zoom agrandit');
assert.match(await page.locator('[data-action="terre-zoom-ajuster"]').textContent(), /156/);
ok('zoom du schéma de terre : + agrandit, le pourcentage s’affiche');
// déplacer la vue : glisser sur le fond décale le dessin ; la molette zoome autour du pointeur
{
  const el0 = await page.locator('svg.terre-svg g[data-element-id]').first().boundingBox();
  const zone = await page.locator('svg.terre-svg').boundingBox();
  const fx = zone.x + 12, fy = zone.y + zone.height - 12;
  await page.mouse.move(fx, fy); await page.mouse.down(); await page.mouse.move(fx + 60, fy - 40, { steps: 5 }); await page.mouse.up();
  await page.waitForTimeout(100);
  const el1 = await page.locator('svg.terre-svg g[data-element-id]').first().boundingBox();
  assert.ok(Math.abs(el1.x - el0.x - 60) < 3 && Math.abs(el1.y - el0.y + 40) < 3, 'glisser sur le fond déplace la vue');
  const kAvant = await k();
  await page.mouse.move(zone.x + zone.width / 2, zone.y + zone.height / 2);
  await page.mouse.wheel(0, -300);
  await page.waitForTimeout(150);
  assert.ok((await k()) > kAvant, 'la molette zoome');
  ok('schéma de terre : déplacement de la vue au glisser, zoom à la molette');
}
await page.locator('[data-action="terre-zoom-ajuster"]').click();
await page.waitForTimeout(150);
const sb = await page.locator('svg.terre-svg g[data-element-id]').first().boundingBox();
await page.mouse.click(sb.x + sb.width / 2, sb.y + sb.height / 2);
await page.locator('[data-action="terre-pivoter"]').click();
await page.waitForTimeout(100);
assert.equal((await page.locator('[data-zone="terre-rotation"]').textContent()).trim(), '90°');
await page.keyboard.press('r');
await page.waitForTimeout(100);
assert.equal((await page.locator('[data-zone="terre-rotation"]').textContent()).trim(), '180°');
await page.locator('[data-action="terre-pivoter-gauche"]').click();
await page.waitForTimeout(100);
assert.equal((await page.locator('[data-zone="terre-rotation"]').textContent()).trim(), '90°');
assert.notEqual(await page.locator('svg.terre-svg [data-liaison-type="conducteur_principal"] polyline').first().getAttribute('points'), pointsAvant, 'le conducteur suit le point d\'accroche tourné');
await page.keyboard.press('Control+z'); await page.keyboard.press('Control+z'); await page.keyboard.press('Control+z');
await page.waitForTimeout(100);
ok('pivoter un symbole : boutons ±90° et touche R, le conducteur accroché suit');

// modifier : sélectionner dans la liste, passer à 25 mm²
await page.locator('[data-outil-terre="selection"]').click();
await page.locator('[data-liaison-liste]').first().click();
await page.locator('[data-champ="terre-section"]').selectOption('25');
await page.waitForTimeout(150);
assert.ok((await page.locator('svg.terre-svg [data-liaison-type="conducteur_principal"] .terre-etiquette').textContent()).includes('25 mm²'));
assert.equal(await page.locator('[data-zone="terre-longueur"]').count(), 1);
ok('modifier la section d\'un conducteur : l\'étiquette suit');

// glisser un point de passage
const poignee = page.locator('svg.terre-svg .terre-poignee').first();
const pb = await poignee.boundingBox();
const avant = await page.locator('svg.terre-svg [data-liaison-type="conducteur_principal"] polyline').first().getAttribute('points');
await page.mouse.move(pb.x + pb.width / 2, pb.y + pb.height / 2); await page.mouse.down();
await page.mouse.move(pb.x + pb.width / 2 + 60, pb.y + pb.height / 2 - 20, { steps: 5 }); await page.mouse.up();
await page.waitForTimeout(150);
const apres = await page.locator('svg.terre-svg [data-liaison-type="conducteur_principal"] polyline').first().getAttribute('points');
assert.notEqual(avant, apres, 'le tracé a bougé');
ok('glisser un point de passage modifie le tracé');

// annuler / rétablir
await page.keyboard.press('Control+z');
await page.waitForTimeout(100);
assert.equal(await page.locator('svg.terre-svg [data-liaison-type="conducteur_principal"] polyline').first().getAttribute('points'), avant);
ok('Ctrl+Z annule le déplacement du point');

// supprimer le conducteur sélectionné
await page.locator('[data-action="terre-supprimer"]').first().click();
await page.waitForTimeout(100);
assert.equal(await page.locator('svg.terre-svg [data-liaison-type="conducteur_principal"]').count(), 0);
await page.keyboard.press('Control+z');
await page.waitForTimeout(100);
assert.equal(await page.locator('svg.terre-svg [data-liaison-type="conducteur_principal"]').count(), 1);
ok('supprimer puis annuler restitue le conducteur');

// rectangle de sélection : bouton Multiple, glisser autour des symboles, supprimer la sélection
await page.locator('[data-outil-terre="selection"]').click();
await page.locator('[data-action="terre-multi"]').click();
{
  const z = await page.locator('svg.terre-svg').boundingBox();
  await page.mouse.move(z.x + 4, z.y + 4); await page.mouse.down(); await page.mouse.move(z.x + z.width - 4, z.y + z.height - 4, { steps: 6 }); await page.mouse.up();
  await page.waitForTimeout(150);
  const n = await page.locator('[data-zone="terre-nb-selection"]').textContent();
  assert.ok(Number(n) >= 1, 'le rectangle sélectionne des objets');
  await page.locator('[data-action="terre-supprimer-selection"]').click();
  await page.waitForTimeout(150);
  assert.equal(await page.locator('svg.terre-svg g[data-element-id]').count(), 0, 'la sélection multiple est supprimée');
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(150);
  assert.ok((await page.locator('svg.terre-svg g[data-element-id]').count()) > 0, 'annuler rétablit');
  ok('rectangle de sélection dans le schéma de terre');
}

// dossier : une page « Schéma de terre »
await onglet('Dossier');
await page.waitForSelector('[data-dossier-apercu]');
assert.equal(await page.locator('[data-dossier-apercu] [data-terre-page]').count(), 1, 'le dossier contient la page du schéma de terre');
assert.ok((await page.locator('[data-dossier-apercu] [data-terre-legende]').count()) === 1);
await page.locator('[data-section="terre"]').uncheck();
assert.equal(await page.locator('[data-dossier-apercu] [data-terre-page]').count(), 0);
await page.locator('[data-section="terre"]').check();
ok('le dossier PDF reprend le schéma de terre (case à cocher)');

// matériel : piquet, barrette et conducteurs en mètres
await onglet('Liste');
const texte = await page.locator('body').innerText();
assert.ok(/Piquet de terre/.test(texte) && /Barrette de terre/.test(texte) && /Conducteur de terre principal/.test(texte), 'matériel de terre listé');
ok('la liste de matériel reprend piquet, barrette et conducteurs');

assert.deepEqual(erreurs.filter((e) => !/accounts\.google|ERR_/.test(e)), [], 'aucune erreur console');
ok('aucune erreur dans la console');
await navigateur.close();

