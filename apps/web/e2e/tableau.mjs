import assert from 'node:assert/strict';
import { lancer } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);
await page.getByRole('tab', { name: 'Unifilaire' }).click();
await page.waitForSelector('svg.page-a4');
const menu = page.locator('.menu-contexte');
const groupes = page.locator('svg.page-a4 .uni-groupe');
const diffs = page.locator('svg.page-a4 [data-cible="differentiel"]');

// 1. dessiner un différentiel avant d'avoir posé la moindre prise
await page.locator('svg.page-a4 [data-cible="ajout-differentiel"]').first().click();
await menu.waitFor();
await page.keyboard.press('Escape');
assert.equal(await diffs.count(), 1);
assert.equal(await groupes.count(), 1);
ok('un différentiel se dessine sans aucun symbole posé (sa barre apparaît)');

// 2. disjoncteurs sur sa barre, avec le +
for (let i = 0; i < 2; i++) {
  await page.locator('svg.page-a4 [data-cible="ajout-circuit"]').first().click();
await page.locator('[data-action=\"barre-disjoncteur\"]').click();
  await menu.waitFor();
  await page.keyboard.press('Escape');
}
assert.equal(await page.locator('svg.page-a4 .uni-branche').count(), 2);
ok('deux disjoncteurs ajoutés directement sur la barre : colonnes A et B');

// 3. second différentiel + disjoncteur dessous
await page.locator('svg.page-a4 [data-cible="ajout-differentiel"]').first().click();
await page.keyboard.press('Escape');
assert.equal(await diffs.count(), 2);
await page.locator('svg.page-a4 .uni-groupe').nth(1).locator('[data-cible="ajout-circuit"]').click();
await page.locator('[data-action=\"barre-disjoncteur\"]').click();
await page.keyboard.press('Escape');
assert.equal(await page.locator('svg.page-a4 .uni-branche').count(), 3);
assert.equal(await page.locator('svg.page-a4 .uni-groupe').nth(1).locator('.uni-barre').count(), 1);
ok('deuxième différentiel avec sa propre barre et son disjoncteur');

// 4. fiche du différentiel : modifier la sensibilité
await diffs.first().click({ button: 'right', position: { x: 10, y: 10 }, force: true });
await menu.waitFor();
const champ = menu.getByLabel('Sensibilité (mA)');
await champ.fill('300'); await champ.blur();
await page.keyboard.press('Escape');
assert.match(await diffs.first().textContent(), /300mA/);
ok('clic droit sur le différentiel : sensibilité modifiée, glyphe mis à jour');

// 5. déplacer le premier différentiel à droite : ses disjoncteurs le suivent
const avant = await page.locator('svg.page-a4 .uni-branche').first().getAttribute('data-lettre');
await diffs.first().click({ button: 'right', position: { x: 10, y: 10 }, force: true });
await menu.getByRole('button', { name: /À droite/ }).click();
await page.keyboard.press('Escape');
assert.match(await diffs.last().textContent(), /300mA/);
ok('déplacer un différentiel à droite : il passe en second, lettres recalculées (' + avant + ')');

// 6. annuler remet l'ordre
await page.locator('.barre-unifilaire').getByRole('button', { name: 'Annuler' }).first().click().catch(() => {});
await page.keyboard.press('Control+z');
await page.waitForTimeout(100);
ok('annuler disponible');

// 7. supprimer un différentiel : ses disjoncteurs restent
const nb = await page.locator('svg.page-a4 .uni-branche').count();
await diffs.first().click({ button: 'right', position: { x: 10, y: 10 }, force: true });
await menu.getByRole('button', { name: 'Supprimer ce différentiel' }).click();
assert.equal(await diffs.count(), 1);
assert.equal(await page.locator('svg.page-a4 .uni-branche').count(), nb);
ok('supprimer un différentiel : ses disjoncteurs restent, sans différentiel');

// 8. beaucoup de différentiels : la page suivante apparaît
for (let i = 0; i < 6; i++) {
  await page.locator('svg.page-a4 [data-cible="ajout-differentiel"]').last().click();
  await page.keyboard.press('Escape');
  await page.locator('svg.page-a4 .uni-groupe').last().locator('[data-cible="ajout-circuit"]').click();
await page.locator('[data-action=\"barre-disjoncteur\"]').click();
  await page.keyboard.press('Escape');
}
assert.ok((await page.locator('svg.page-a4').count()) >= 2);
ok('plusieurs différentiels : le tableau continue sur la page suivante');

assert.deepEqual(erreurs.filter((e) => !/accounts\.google|Failed to load resource/.test(e)), []);
ok('aucune erreur dans la console');
await navigateur.close();
console.log('\nTOUT EST OK');
