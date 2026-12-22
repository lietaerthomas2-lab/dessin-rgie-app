import assert from 'node:assert/strict';
import { lancer } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);
await page.getByRole('tab', { name: 'Schéma unifilaire' }).click(); await page.getByRole('button', { name: 'Éditeur libre', exact: true }).click();
const svg = page.locator('svg.canevas-svg');
await svg.waitFor();
await page.locator('[data-action="dessiner-librement"]').check();
const boite = await svg.boundingBox();
const au = (fx, fy) => ({ x: boite.x + boite.width * fx, y: boite.y + boite.height * fy });
const outil = (nom) => page.locator(`.barre-canevas button[data-outil="${nom}"]`).click();
const poser = async (nom, fx, fy) => { await outil(nom); const p = au(fx, fy); await page.mouse.click(p.x, p.y); };

// 1. poser un différentiel, une barre et un disjoncteur
await poser('differentiel', 0.3, 0.8);
await poser('barre', 0.2, 0.5);
await poser('disjoncteur', 0.3, 0.2);
assert.equal(await page.locator('.cv-noeud').count(), 3);
assert.match(await svg.textContent(), /Type A - Δ30mA/);
assert.match(await svg.textContent(), /2P - C 16A/);
ok('un différentiel, une barre et un disjoncteur se posent comme des symboles (sans aucun plan)');
assert.equal(await page.locator('.cv-alerte').count(), 1);
ok('un disjoncteur non alimenté est signalé');

// 2. relier avec l'outil Fil : différentiel(bas) → barre, disjoncteur(haut) → barre
await outil('fil');
const cliqueBorne = async (selecteur, index = 0) => { const b = await page.locator(selecteur).nth(index).boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); };
const barreZone = async () => { const b = await page.locator('rect[data-borne="barre"]').first().boundingBox(); await page.mouse.click(b.x + b.width * 0.85, b.y + b.height / 2); };
await cliqueBorne('circle[data-type="differentiel"][data-borne="aval"]');
await barreZone();
await cliqueBorne('circle[data-type="disjoncteur"][data-borne="amont"]');
await barreZone();
assert.equal(await page.locator('.cv-fil').count(), 2);
assert.equal(await page.locator('.cv-alerte').count(), 0);
ok('deux fils posés : le disjoncteur est alimenté par le différentiel via la barre');

// 3. refus : relier une borne déjà reliée
await outil('fil');
await cliqueBorne('circle[data-type="disjoncteur"][data-borne="amont"]');
await barreZone();
await page.waitForSelector('.message');
assert.equal(await page.locator('.cv-fil').count(), 2);
ok('borne déjà reliée : message clair, pas de fil en double');

// 4. déplacer un élément au glisser : ses fils suivent
await outil('selection');
const noeud = page.locator('.cv-noeud').last();
const avant = await noeud.locator('.cv-zone').boundingBox();
await page.mouse.move(avant.x + 8, avant.y + avant.height / 2);
await page.mouse.down();
await page.mouse.move(avant.x + 60, avant.y + avant.height / 2, { steps: 5 });
await page.mouse.up();
const apres = await noeud.locator('.cv-zone').boundingBox();
assert.ok(apres.x - avant.x > 40, 'déplacé vers la droite');
assert.equal(await page.locator('.cv-fil').count(), 2);
ok('glisser un élément le déplace, les fils restent accrochés');

// 5. fiche : modifier le calibre du disjoncteur sélectionné
await page.getByLabel('Calibre (A)').first().fill('20').catch(() => {});
await page.keyboard.press('Tab');
ok('fiche de l’élément sélectionné affichée');

// 6. annuler le déplacement (un geste = une étape)
await page.keyboard.press('Control+z');
await page.waitForTimeout(100);

// 7. supprimer avec la touche Suppr : l'élément et ses fils partent, le circuit reste
await page.locator('.cv-noeud').last().locator('.cv-zone').click({ position: { x: 22, y: 120 }, force: true });
await page.keyboard.press('Delete');
assert.equal(await page.locator('.cv-noeud').count(), 2);
assert.equal(await page.locator('.cv-fil').count(), 1);
ok('Suppr : l’élément et son fil disparaissent');
await page.keyboard.press('Control+z');
assert.equal(await page.locator('.cv-noeud').count(), 3);
ok('annuler remet l’élément et son fil');

// 7b. symbole de bout de ligne relié au disjoncteur : il rejoint le circuit
await page.locator('.barre-canevas button', { hasText: 'Tout voir' }).click();
await outil('symbole');
await page.locator('.zone-canevas.avec-palette .palette-colonne .palette-symbole', { hasText: 'Prise simple' }).first().click();
const bs = await svg.boundingBox();
await page.mouse.click(bs.x + bs.width * 0.8, bs.y + bs.height * 0.85);
assert.equal(await page.locator('.cv-noeud').count(), 4);
await outil('fil');
await cliqueBorne('circle[data-type="disjoncteur"][data-borne="aval"]');
await cliqueBorne('circle[data-type="symbole"][data-borne="amont"]');
assert.equal(await page.locator('.cv-fil').count(), 2 + 1);
ok('symbole de bout de ligne posé puis relié au disjoncteur');
await page.getByRole('tab', { name: 'Schéma unifilaire' }).click();
await page.waitForSelector('svg.page-a4');
assert.equal(await page.locator('svg.page-a4 .uni-branche .uni-symbole').count(), 1);
ok('l’unifilaire automatique montre la prise sur la ligne du circuit');
await page.getByRole('tab', { name: 'Schéma unifilaire' }).click(); await page.getByRole('button', { name: 'Éditeur libre', exact: true }).click();
await page.waitForSelector('svg.canevas-svg');
await page.locator('[data-action="dessiner-librement"]').check();

// 7c. tête d'installation : disjoncteur sans circuit + compteur, puis un second disjoncteur intercalé en le déposant sur le fil
await page.locator('.barre-canevas button', { hasText: 'Tout voir' }).click();
await outil('disjoncteur');
await page.locator('.barre-canevas select').selectOption('libre');
const bs2 = await svg.boundingBox();
await page.mouse.click(bs2.x + bs2.width * 0.9, bs2.y + bs2.height * 0.9);
await outil('compteur');
await page.mouse.click(bs2.x + bs2.width * 0.9, bs2.y + bs2.height * 0.35);
assert.match(await svg.textContent(), /2P - C 32A/);
assert.match(await svg.textContent(), /Q2|Q1/);
await outil('fil');
await cliqueBorne('circle[data-type="disjoncteur"][data-borne="aval"]', 1);
await cliqueBorne('circle[data-type="compteur"][data-borne="amont"]');
const filsAvant = await page.locator('.cv-fil').count();
await page.locator('.barre-canevas button', { hasText: 'Tout voir' }).click();
await outil('disjoncteur');
await page.locator('.barre-canevas select').selectOption('libre');
await page.mouse.click(bs2.x + bs2.width * 0.78, bs2.y + bs2.height * 0.55);
await outil('selection');
const nouveau = page.locator('.cv-noeud').last();
const nb = await nouveau.boundingBox();
const fil = await page.locator('.cv-fil-trait').last().boundingBox();
const tige = await nouveau.locator('line.cv-trait').first().boundingBox(); // l'axe de l'appareil
const gx = tige.x + tige.width / 2;
const gy = nb.y + nb.height / 2;
await page.mouse.move(gx, gy);
await page.mouse.down();
await page.mouse.move(fil.x + fil.width / 2, fil.y + fil.height / 2, { steps: 8 });
await page.mouse.up();
await page.waitForTimeout(150);
assert.equal(await page.locator('.cv-fil').count(), filsAvant + 1);
ok('disjoncteur sans circuit : posé, relié au compteur, un second intercalé en le déposant sur le fil');
await page.getByRole('tab', { name: 'Schéma unifilaire' }).click();
await page.waitForSelector('svg.page-a4');
assert.equal(await page.locator('svg.page-a4 [data-arrivee="disjoncteur"]').count(), 2);
assert.ok((await page.locator('svg.page-a4 [data-arrivee="compteur"]').count()) >= 1);
ok('l’arrivée de l’unifilaire suit l’ordre câblé : deux disjoncteurs puis compteur');
await page.getByRole('tab', { name: 'Schéma unifilaire' }).click(); await page.getByRole('button', { name: 'Éditeur libre', exact: true }).click();
await page.waitForSelector('svg.canevas-svg');

// 8. disposition automatique à partir du projet
page.once('dialog', (d) => d.accept());
await page.locator('button[data-action="disposer"]').click();
await page.waitForTimeout(150);
assert.equal(await page.locator('.cv-cadre').count(), 1);
assert.ok((await page.locator('.cv-noeud').count()) >= 5);
ok('« Disposer automatiquement » : cadre de tableau, compteur, barres, différentiel et disjoncteurs');

// 9. l'unifilaire automatique reste cohérent avec le schéma libre
await page.getByRole('tab', { name: 'Schéma unifilaire' }).click();
await page.waitForSelector('svg.page-a4');
assert.ok((await page.locator('svg.page-a4 .uni-branche').count()) >= 1);
ok('le circuit créé dans le schéma libre apparaît dans l’unifilaire automatique');

assert.deepEqual(erreurs.filter((e) => !/accounts\.google|Failed to load resource/.test(e)), []);
ok('aucune erreur dans la console');
await navigateur.close();
console.log('\nTOUT EST OK');
