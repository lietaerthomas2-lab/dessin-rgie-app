import assert from 'node:assert/strict';
import { lancer } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);
const onglet = (nom) => page.getByRole('tab', { name: nom, exact: true }).click();
const menu = page.locator('.menu-contexte');
const ajouterDisjoncteur = async () => { await page.locator('.barre-unifilaire').getByRole('button', { name: 'Ajouter un disjoncteur' }).click(); await page.waitForSelector('.menu-contexte'); };

await onglet('Schéma unifilaire');
await page.waitForSelector('svg.page-a4');
await ajouterDisjoncteur();
// le premier circuit alimente un coffret
await menu.locator('[data-action="creer-coffret"]').click();
await page.waitForTimeout(150);
assert.equal(await page.locator('[data-tableau-id]').count(), 2);
assert.equal(await page.locator('[data-tableau-id][aria-selected="true"]').getAttribute('data-tableau-id') !== '', true);
ok('« Créer un coffret » ajoute un onglet de tableau et l\'affiche');

// dans le coffret : deux disjoncteurs
await page.keyboard.press('Escape');
await ajouterDisjoncteur(); await page.keyboard.press('Escape');
await ajouterDisjoncteur(); await page.keyboard.press('Escape');
assert.equal(await page.locator('svg.page-a4 .uni-branche').count(), 2);
assert.equal(await page.locator('.barre-unifilaire').getByRole('button', { name: 'Ajouter un différentiel' }).count(), 0);
assert.equal(await page.locator('svg.page-a4 [data-cible="ajout-differentiel"]').count(), 0);
ok('les disjoncteurs ajoutés dans le coffret y restent (pas de différentiel dans un coffret)');

// renommer
const nom = page.locator('.uni-coffret-barre input').first();
await nom.fill('Cuisine'); await nom.press('Enter');
await page.waitForTimeout(100);
assert.equal(await page.locator('[data-tableau-id]:not([data-tableau-id=""])').first().textContent(), 'Cuisine');
ok('le coffret se renomme');

// tableau principal : un seul circuit, qui affiche le coffret au-dessus de sa tige
await page.locator('[data-tableau-id=""]').click();
await page.waitForTimeout(100);
assert.equal(await page.locator('svg.page-a4 .uni-branche').count(), 1);
assert.equal(await page.locator('svg.page-a4 [data-cible="coffret"]').count(), 1);
ok('le tableau principal montre le circuit et le nom du coffret qu\'il alimente');
await page.locator('svg.page-a4 [data-cible="coffret"]').click();
await page.waitForTimeout(100);
assert.equal(await page.locator('svg.page-a4 .uni-branche').count(), 2);
ok('un clic sur le nom du coffret ouvre son unifilaire');

// schéma libre : « Disposer automatiquement » dessine les deux tableaux et garde l'arborescence
await onglet('Schéma unifilaire'); await page.getByRole('button', { name: 'Éditeur libre', exact: true }).click();
await page.waitForSelector('svg.canevas-svg');
await page.locator('button[data-action="disposer"]').click();
await page.waitForTimeout(200);
assert.equal(await page.locator('.cv-cadre').count(), 2);
ok('« Disposer automatiquement » dessine le tableau et son coffret');
await onglet('Schéma unifilaire');
await page.waitForSelector('svg.page-a4');
assert.equal(await page.locator('[data-tableau-id]').count(), 2);
await page.locator('[data-tableau-id]:not([data-tableau-id=""])').click();
await page.waitForTimeout(100);
assert.equal(await page.locator('svg.page-a4 .uni-branche').count(), 2);
ok('après « Disposer automatiquement », le coffret et ses circuits sont toujours là');


// protection en amont du coffret : disjoncteur + différentiel de tête
await page.locator('[data-tableau-id]:not([data-tableau-id=""])').click();
await page.waitForTimeout(100);
await page.locator('.uni-coffret-tete summary').click();
await page.locator('[data-champ="disjoncteur-tete"]').check();
await page.locator('[data-action="ajouter-differentiel-tete"]').click();
await page.waitForTimeout(150);
assert.equal(await page.locator('svg.page-a4 [data-arrivee="disjoncteur"]').count(), 1);
assert.equal(await page.locator('svg.page-a4 [data-arrivee="differentiel"]').count(), 1);
ok('un disjoncteur et un différentiel de tête apparaissent en amont du coffret');
await page.locator('[data-tableau-id=""]').click();
await page.waitForTimeout(100);
// seul le différentiel général 300 mA (après le compteur) reste dans l'arrivée du tableau principal
assert.equal(await page.locator('svg.page-a4 [data-arrivee="differentiel"]').count(), 1);
assert.equal(await page.locator('svg.page-a4 .uni-branche').count(), 1);
ok('la tête du coffret n\'apparaît pas comme un groupe du tableau principal');
await onglet('Schéma unifilaire'); await page.getByRole('button', { name: 'Éditeur libre', exact: true }).click();
await page.waitForSelector('svg.canevas-svg');
await page.locator('button[data-action="disposer"]').click();
await page.waitForTimeout(200);
assert.equal(await page.locator('.cv-cadre').count(), 2);
await onglet('Schéma unifilaire');
await page.waitForSelector('svg.page-a4');
await page.locator('[data-tableau-id]:not([data-tableau-id=""])').click();
await page.waitForTimeout(100);
assert.equal(await page.locator('svg.page-a4 [data-arrivee="disjoncteur"]').count(), 1);
assert.equal(await page.locator('svg.page-a4 [data-arrivee="differentiel"]').count(), 1);
ok('« Disposer automatiquement » garde la tête du coffret');

// dossier : une série de pages par tableau
await onglet('Dossier PDF');
await page.waitForSelector('[data-dossier-apercu] svg.page-a4');
const unifilaires = await page.locator('[data-dossier-apercu] svg.page-a4[aria-label="Schéma unifilaire"]').count();
assert.equal(unifilaires, 2);
ok('le dossier PDF contient les pages du tableau principal puis celles du coffret');

// suppression du coffret : ses circuits retournent au tableau principal
await onglet('Schéma unifilaire');
await page.locator('[data-tableau-id]:not([data-tableau-id=""])').click();
await page.locator('[data-action="supprimer-coffret"]').click();
await page.waitForTimeout(150);
assert.equal(await page.locator('[data-tableau-id]').count(), 0);
assert.equal(await page.locator('svg.page-a4 .uni-branche').count(), 3);
ok('supprimer le coffret remet ses circuits dans le tableau principal');
assert.deepEqual(erreurs.filter((e) => !/accounts\.google|Failed to load resource/.test(e)), []);
ok('aucune erreur dans la console');
console.log('TOUT EST OK');
await navigateur.close();
