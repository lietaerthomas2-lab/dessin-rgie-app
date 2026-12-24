import assert from 'node:assert/strict';
import { lancer, clic } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);
const outil = (nom) => page.locator('.outils').getByRole('button', { name: nom, exact: true }).click();
const onglet = (nom) => page.getByRole('tab', { name: nom }).click();
const sel = '[data-bloc="Sélection"]';

// Pièce
for (const [x, y] of [[1000, 1000], [6000, 1000], [6000, 5000], [1000, 5000], [1000, 1000]]) await clic(page, x, y);
await page.keyboard.press('Escape');

// 1. Galerie : 12 symboles, « Poser » ramène sur le plan avec le symbole choisi
await onglet('Galerie des symboles');
assert.ok(await page.locator('.carte-symbole').count() >= 12);
assert.equal(await page.locator('.carte-symbole .badge-valider').count() > 0, true);
await page.locator('.carte-symbole[data-symbole-id="prise-simple-2p-t"]').getByRole('button', { name: 'Poser' }).click();
await page.waitForSelector('svg.plan');
assert.equal(await page.locator('.palette-symbole.actif').innerText(), 'Prise simple 2P+T');
ok('galerie : au moins 12 symboles dont certains « à valider » ; « Poser » sélectionne la prise sur le plan');

// 2. Poser 2 prises, 1 interrupteur, 1 point lumineux
await clic(page, 2500, 1100); await clic(page, 4000, 1100);
await page.getByRole('option', { name: /Interrupteur simple/ }).click(); await clic(page, 5200, 1100);
await page.getByRole('option', { name: /Point lumineux plafond/ }).click(); await clic(page, 3500, 3000);
await outil('Sélection');

// 3. Circuit : calibre => « 2P - C 16A » ; câble ; lettre automatique A
await page.locator('.ajout-circuit input').fill('Circuit prise salon');
await page.getByRole('button', { name: 'Ajouter', exact: true }).click();
const detail = page.locator('.circuit-detail');
await detail.locator('.champ', { hasText: 'Calibre (A)' }).locator('input').fill('16'); await page.keyboard.press('Enter');
await detail.locator('.champ', { hasText: /^Câble/ }).locator('input').fill('VOB E ca 3G2,5'); await page.keyboard.press('Enter');
assert.match(await page.locator('.circuit-ligne').first().innerText(), /^A\b/);
ok('circuit créé : lettre A automatique, disjoncteur 16 A et câble saisis');

// 4. Affecter les deux prises : numéros de ligne 1 et 2, étiquettes A1 / A2 sur le plan
for (const x of [2500, 4000]) { await clic(page, x, 1100); await page.locator(`${sel} select`).selectOption({ label: 'Circuit prise salon' }); }
const etiquettes = await page.locator('svg.plan text.etiquette-element').allTextContents();
assert.deepEqual(etiquettes.sort(), ['A1', 'A2']);
ok('les deux prises portent les étiquettes A1 et A2 sur le plan');

// 5. Arrivée : disjoncteur général 32 A + deux différentiels
const tab = page.locator('[data-bloc="Tableau et arrivée"]');
await tab.locator('fieldset', { hasText: 'Disjoncteur général' }).locator('.champ', { hasText: 'Calibre (A)' }).locator('input').fill('32'); await page.keyboard.press('Enter');
await tab.getByRole('button', { name: 'Ajouter un différentiel' }).click();
await tab.getByRole('button', { name: 'Ajouter un différentiel' }).click();
await tab.locator('.champ', { hasText: /^Câble avant compteur/ }).locator('input').fill('VOB E ca 2x10'); await page.keyboard.press('Enter');
assert.equal(await tab.locator('.differentiel').count(), 3); // le différentiel général 300 mA + les deux ajoutés
assert.equal(await tab.locator('[data-zone="differentiel-general"] .differentiel').count(), 1);
ok('chaîne d\'arrivée : disjoncteur général 32 A, deux différentiels, câble amont');

// 6. Infos du dossier
const infos = page.locator('[aria-label="Informations du dossier"]');
const champInfo = (legende, label) => infos.locator('details.groupe-deroulant', { has: page.locator('summary', { hasText: legende }) }).locator('.champ', { hasText: label }).locator('input');
await champInfo('Client', 'Nom').fill('Maison Dupont'); await page.keyboard.press('Enter');
await champInfo('Compteur', 'N° de compteur').fill('1234567'); await page.keyboard.press('Enter');
await page.waitForTimeout(150);

// 7. Unifilaire : page A4 avec cadre, barre, branche A
await onglet('Schéma unifilaire');
await page.waitForSelector('svg.page-a4');
assert.equal(await page.locator('svg.page-a4').count(), 1);
const br = page.locator('svg.page-a4 .uni-branche[data-lettre="A"]');
assert.equal(await br.count(), 1);
const txt = await br.textContent();
assert.match(txt, /2P - C 16A/); assert.match(txt, /VOB E ca 3G2,5/); assert.match(txt, /3000/);
assert.equal(await br.locator('.uni-ligne').count(), 2);
assert.equal(await br.locator('.uni-ligne[data-numero="1"] .glyphe-uni').count(), 1);
ok('branche A : 2P - C 16A, câble, pouvoir de coupure 3000, deux lignes numérotées avec leur glyphe de prise');

// 8. Arrivée dessinée
const arr = page.locator('svg.page-a4 .uni-arrivee');
assert.equal(await arr.locator('[data-arrivee="compteur"]').count(), 1);
const nbDiff = await page.locator('svg.page-a4 [data-cible="differentiel"]').count();
assert.ok(nbDiff >= 1, 'au moins un différentiel dessiné avec sa barre');
assert.equal(await page.locator('svg.page-a4 .uni-groupe').count() >= nbDiff, true);
const ta = await arr.textContent();
assert.match(ta, /2P - C 32A/); assert.match(ta, /VOB E ca 2x10/);
assert.match(await page.locator('svg.page-a4 [data-cible="differentiel"]').first().textContent(), /Type A - Δ30mA/);
assert.match(await page.locator('svg.page-a4 .uni-nom-tableau').textContent(), /TGBT/);
ok('arrivée : disjoncteur général, câble, compteur kWh, différentiel(s) sur leur barre, repère TGBT');

// 9. Cartouche + sans circuit
const cart = await page.locator('svg.page-a4 .cartouche').textContent();
for (const t of ['Maison Dupont', 'Schéma unifilaire', '1234567', 'p. 1/1']) assert.ok(cart.includes(t), t);
assert.match(await page.locator('svg.page-a4 .uni-sans-circuit').textContent(), /Interrupteur simple/);
ok('cartouche rempli ; interrupteur et point lumineux signalés « sans circuit »');

// 10. Regrouper deux symboles sur la même ligne : le second passe en ligne 1 => « x2 »
await onglet('Plan de position');
await clic(page, 4000, 1100);
await page.locator(`${sel} .champ`, { hasText: 'Ligne n°' }).locator('input').fill('1'); await page.keyboard.press('Enter');
await onglet('Schéma unifilaire');
const br2 = page.locator('svg.page-a4 .uni-branche[data-lettre="A"]');
assert.equal(await br2.locator('.uni-ligne').count(), 1);
assert.match(await br2.textContent(), /x2/);
ok('deux prises sur la même ligne : une seule ligne, « x2 »');

// 11. Liste des circuits
await onglet('Liste des circuits');
const l = await page.locator('svg.page-a4 .liste-ligne[data-lettre="A"]').textContent();
assert.match(l, /Circuit prise salon/); assert.match(l, /2P - C 16A/); assert.match(l, /VOB E ca 3G2,5/);
ok('page « Liste des circuits » : A – Circuit prise salon – 2P - C 16A – câble');

// 12. Persistance
await page.waitForTimeout(700);
await page.reload(); await page.waitForSelector('svg.plan');
await onglet('Schéma unifilaire');
assert.match(await page.locator('svg.page-a4 .uni-arrivee').textContent(), /2P - C 32A/);
assert.match(await page.locator('svg.page-a4 .cartouche').textContent(), /Maison Dupont/);
ok('rechargement : circuits, arrivée et dossier conservés');

// 13. Pose du câble : sur une paroi, dans un conduit => symboles de pose du schéma
await page.locator('.circuit-ligne').first().click();
await page.locator('[data-champ="pose-mode"]').first().selectOption('sur-paroi');
await page.locator('[data-champ="pose-conduit"]').first().check();
await onglet('Schéma unifilaire');
assert.equal(await page.locator('svg.page-a4 .uni-pose-groupe[data-pose="sur-paroi"][data-conduit="1"]').count() >= 1, true);
await page.locator('.circuit-ligne').first().click().catch(() => {});
ok('pose du câble modifiable : « sur une paroi » + conduit change les symboles du schéma');

// 13b. Type de câble : liste déroulante (VOB, XGB, XVB, EXVB, CTMB, H07V-U, H07V-R), via le clic droit sur le câble
await page.locator('svg.page-a4 [data-cible="cable"]').first().dispatchEvent('contextmenu', { clientX: 400, clientY: 300 });
await page.waitForSelector('.menu-contexte [data-champ="type-cable"]');
const optionsType = await page.locator('.menu-contexte [data-champ="type-cable"] option').allTextContents();
assert.deepEqual(optionsType.slice(1), ['VOB', 'XGB', 'XVB', 'EXVB', 'CTMB', 'H07V-U', 'H07V-R']);
await page.locator('.menu-contexte [data-champ="type-cable"]').selectOption('EXVB');
assert.match(await page.locator('svg.page-a4 [data-cible="cable"]').first().textContent(), /^EXVB/);
const optionsFeu = await page.locator('.menu-contexte [data-champ="classe-feu"] option').allTextContents();
assert.deepEqual(optionsFeu.slice(1), ['Eca', 'Cca', 'Aca', 'B1ca', 'B2ca', 'Dca', 'Fca']);
await page.locator('.menu-contexte [data-champ="classe-feu"]').selectOption('B2ca');
assert.match(await page.locator('svg.page-a4 [data-cible="cable"]').first().textContent(), /^EXVB B2ca/);
await page.locator('.menu-contexte [data-champ="type-cable"]').selectOption('XVB'); // le type change, la classe reste
assert.match(await page.locator('svg.page-a4 [data-cible="cable"]').first().textContent(), /^XVB B2ca 3G2,5/);
const optionsSection = await page.locator('.menu-contexte [data-champ="section-cable"] option').allTextContents();
assert.deepEqual(optionsSection.slice(1), ['1,5 mm²', '2,5 mm²', '4 mm²', '6 mm²', '10 mm²', '16 mm²']);
assert.equal(await page.locator('.menu-contexte [data-champ="section-cable"]').inputValue(), '2,5');
await page.locator('.menu-contexte [data-champ="section-cable"]').selectOption('10');
assert.match(await page.locator('svg.page-a4 [data-cible="cable"]').first().textContent(), /^XVB B2ca 3G10/);
assert.deepEqual(await page.locator('.menu-contexte [data-champ="nombre-conducteurs"] option').allTextContents(), ['— autre —', '1', '2', '3', '4', '5']);
await page.locator('.menu-contexte [data-champ="nombre-conducteurs"]').selectOption('5');
assert.match(await page.locator('svg.page-a4 [data-cible="cable"]').first().textContent(), /^XVB B2ca 5G10/);
await page.locator('.menu-contexte [data-champ="conducteur-terre"]').uncheck();
assert.match(await page.locator('svg.page-a4 [data-cible="cable"]').first().textContent(), /^XVB B2ca 5x10/);
await page.locator('.menu-contexte [data-champ="conducteur-terre"]').check();
assert.match(await page.locator('svg.page-a4 [data-cible="cable"]').first().textContent(), /^XVB B2ca 5G10/);
await page.keyboard.press('Escape');
ok('clic droit sur le câble : le type se choisit dans une liste (VOB, XGB, XVB, EXVB, CTMB, H07V-U, H07V-R)');

// 13c. Sélection multiple, copier / coller
await page.keyboard.press('Escape');
const centre = async (loc) => { await loc.scrollIntoViewIfNeeded(); const b = await loc.boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const n0 = await page.locator('svg.page-a4 .uni-branche').count();
const lignes0 = await page.locator('svg.page-a4 .uni-ligne').count();
await page.locator('[data-action="multi"]').click();
// un symbole, puis le circuit entier
let c = await centre(page.locator('svg.page-a4 .uni-symbole').first());
await page.mouse.click(c.x, c.y);
assert.equal(await page.locator('svg.page-a4 [data-selection="symbole"]').count() >= 1, true);
await page.locator('[data-action="copier"]').click();
await page.locator('[data-action="coller"]').click();
await page.waitForTimeout(150);
assert.ok((await page.locator('svg.page-a4 .uni-ligne').count()) > lignes0, 'le symbole copié arrive sur une nouvelle ligne');
c = await centre(page.locator('svg.page-a4 [data-cible="protection"]').first());
await page.mouse.click(c.x, c.y);
assert.equal(await page.locator('svg.page-a4 [data-selection="circuit"]').count(), 1);
await page.locator('[data-action="copier"]').click();
await page.locator('[data-action="coller"]').click();
await page.waitForTimeout(150);
assert.equal(await page.locator('svg.page-a4 .uni-branche').count(), n0 + 1, 'le circuit copié est un nouveau circuit');
// coller « à l'endroit sélectionné » : on copie un symbole du premier circuit, on désigne le dernier circuit, on colle
await page.locator('[data-action="deselectionner"]').click();
c = await centre(page.locator('svg.page-a4 .uni-branche').first().locator('.uni-symbole').first());
await page.mouse.click(c.x, c.y);
await page.locator('[data-action="copier"]').click();
await page.locator('[data-action="deselectionner"]').click();
const brancheCible = page.locator('svg.page-a4 .uni-branche').last();
const symbolesAvant = await brancheCible.locator('.uni-symbole').count();
c = await centre(brancheCible.locator('[data-cible="protection"]'));
await page.mouse.click(c.x, c.y);
await page.locator('[data-action="coller"]').click();
await page.waitForTimeout(150);
assert.equal(await page.locator('svg.page-a4 .uni-branche').last().locator('.uni-symbole').count(), symbolesAvant + 1, 'le symbole copié arrive dans le circuit désigné');
ok('copier puis désigner un circuit : le symbole est collé dans ce circuit');
await page.keyboard.press('Control+z');
await page.waitForTimeout(150);
c = await centre(page.locator('svg.page-a4 [data-cible="protection"]').first());
await page.mouse.click(c.x, c.y);
// rectangle de sélection sur toute la page
await page.locator('[data-action="deselectionner"]').click();
assert.equal(await page.locator('[data-action="deselectionner"]').isDisabled(), true);
const cp = await centre(page.locator('svg.page-a4 [data-cible="protection"]').first());
await page.mouse.move(cp.x - 160, cp.y - 90); await page.mouse.down(); await page.mouse.move(cp.x + 160, cp.y + 60, { steps: 5 }); await page.mouse.up();
assert.equal(await page.locator('[data-action="deselectionner"]').isDisabled(), false, 'le rectangle sélectionne');
await page.locator('[data-action="deselectionner"]').click();
// supprimer le circuit collé (le dernier)
c = await centre(page.locator('svg.page-a4 [data-cible="protection"]').last());
await page.mouse.click(c.x, c.y);
await page.locator('[data-action="supprimer-selection"]').click();
await page.waitForTimeout(150);
assert.equal(await page.locator('svg.page-a4 .uni-branche').count(), n0, 'le circuit collé est supprimé');
await page.locator('[data-action="multi"]').click();
// déplacer la sélection : glisser un circuit sélectionné sur un autre circuit
await page.locator('[data-action="multi"]').click();
c = await centre(page.locator('svg.page-a4 [data-cible="protection"]').first());
await page.mouse.click(c.x, c.y);
await page.locator('[data-action="copier"]').click();
await page.locator('[data-action="coller"]').click();
await page.waitForTimeout(150);
await page.locator('[data-action="deselectionner"]').click();
const prots = page.locator('svg.page-a4 [data-cible="protection"]');
const nbProt = await prots.count();
assert.ok(nbProt >= 2);
c = await centre(prots.last().locator('rect, text').first());
await page.mouse.click(c.x, c.y);
assert.equal(await page.locator('svg.page-a4 [data-selection="circuit"]').count(), 1);
const dest = await centre(prots.first());
await page.mouse.move(c.x, c.y); await page.mouse.down();
await page.mouse.move(c.x - 30, c.y - 30, { steps: 4 });
assert.ok((await page.locator('.uni-fantome').count()) === 1, 'fantôme pendant le glissement');
await page.mouse.move(dest.x, dest.y + 40, { steps: 6 }); await page.mouse.up();
await page.waitForTimeout(150);
assert.equal(await page.locator('svg.page-a4 .uni-branche').count(), nbProt);
// simple clic sur un élément déjà sélectionné : il est désélectionné
c = await centre(page.locator('svg.page-a4 [data-cible="protection"]').last());
await page.mouse.click(c.x, c.y);
assert.equal(await page.locator('svg.page-a4 [data-selection="circuit"]').count(), 0);
await page.locator('[data-action="multi"]').click();
await page.locator('[data-action="multi"]').click();
ok('sélection multiple : clic, rectangle, copier / coller de symboles et de circuits, supprimer');

// 14. Zoom
const l0 = (await page.locator('svg.page-a4').first().boundingBox()).width;
await page.locator('[data-action="zoom-plus"]').click();
const l1 = (await page.locator('svg.page-a4').first().boundingBox()).width;
assert.ok(l1 > l0 * 1.2, `${l0} -> ${l1}`);
await page.locator('[data-action="zoom-ajuster"]').click();
assert.ok(Math.abs((await page.locator('svg.page-a4').first().boundingBox()).width - l0) < 2);
ok('zoom de l\'unifilaire : agrandir puis revenir à la taille de la page');

// 15. « + » au bout de chaque circuit : choisir un symbole à ajouter
const avant = await page.evaluate(() => document.querySelectorAll('.uni-branche').length);
assert.ok((await page.locator('.uni-branche [data-cible="ajout-symbole"]').count()) >= 1);
await page.locator('.uni-branche [data-cible="ajout-symbole"]').first().dispatchEvent('pointerdown', { button: 0, clientX: 600, clientY: 300 });
await page.waitForSelector('.uni-choix-symbole .puce-symbole');
const nb = await page.locator('.uni-choix-symbole .puce-symbole').count();
await page.locator('.uni-choix-symbole .puce-symbole').first().click();
assert.equal(await page.locator('.uni-choix-symbole').count(), 0);
assert.ok(nb > 5 && avant >= 1);
ok('« + » au bout du circuit : choix et ajout d\'un symbole');

// 16. le « + » d'une barre propose un disjoncteur OU un différentiel
const nbGroupes = await page.locator('svg.page-a4 .uni-groupe').count();
await page.locator('svg.page-a4 .uni-groupe').first().locator('[data-cible="ajout-circuit"]').dispatchEvent('pointerdown', { button: 0, clientX: 500, clientY: 400 });
await page.waitForSelector('.uni-choix-barre');
assert.equal(await page.locator('.uni-choix-barre button').count(), 2);
await page.locator('[data-action="barre-differentiel"]').click();
await page.keyboard.press('Escape');
assert.equal(await page.locator('svg.page-a4 .uni-groupe').count(), nbGroupes + 1);
assert.equal(await page.locator('svg.page-a4 .uni-groupe-enfant').count(), 1, 'le différentiel est posé sur la barre, comme un disjoncteur');
ok('« + » d\'une barre : choix entre disjoncteur et différentiel, posé sur la barre');

assert.deepEqual(erreurs.filter((e) => !/accounts\.google|Failed to load resource/.test(e)), []);
ok('aucune erreur dans la console');
await navigateur.close();
console.log('\nTOUT EST OK');
