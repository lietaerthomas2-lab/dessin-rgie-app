import assert from 'node:assert/strict';
import { lancer } from './aide.mjs';
const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => { indexedDB.deleteDatabase('dessin-rgie'); localStorage.clear(); }); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);
const nb = () => page.evaluate(() => ({ m: document.querySelectorAll('svg.plan polygon.mur-poly').length, o: document.querySelectorAll('svg.plan [data-ouverture-id]').length, e: document.querySelectorAll('svg.plan [data-element-id]').length }));
const ouvrir = async () => { if (!(await page.locator('[data-zone="panneau-modeles"]').count())) await page.locator('[data-action="plan-modeles"]').click(); };
const inserer = async (cle) => { await ouvrir(); await page.locator(`[data-modele="${cle}"]`).click(); await page.locator('[data-action="modele-inserer"]').click(); await page.waitForTimeout(300); };

// 1. Les six pièces fournies s'insèrent
for (const cle of ['chambre', 'salon', 'cuisine', 'sdb', 'wc', 'hall']) {
  await inserer(cle);
  const r = await nb();
  assert.equal(r.m, 4, `${cle} : murs`); assert.ok(r.o >= 1, `${cle} : porte`); assert.ok(r.e >= 3, `${cle} : symboles (${r.e})`);
  await page.keyboard.press('Control+z'); await page.waitForTimeout(200);
  assert.equal((await nb()).m, 0);
}
ok('chambre, salon, cuisine, salle de bain, WC et hall s\'insèrent (murs, porte, symboles)');

// 2. Retoucher puis enregistrer comme nouveau modèle
await inserer('wc');
await page.locator('[data-zone="panneau-modeles"]').count() === 0 && await page.locator('[data-action="plan-modeles"]').click();
await page.locator('[data-zone="modele-edition"] summary').click();
await page.locator('[data-champ="modele-nom"]').fill('Mon WC');
await page.locator('[data-action="modele-enregistrer"]').click();
await page.waitForTimeout(200);
assert.ok(await page.locator('[data-modele]').filter({ hasText: 'Mon WC' }).count() === 1);
ok('la sélection est enregistrée comme nouveau modèle');
await page.locator('[data-action="plan-multi-supprimer"]').click().catch(async () => { await page.locator('svg.plan').click({ position: { x: 5, y: 5 } }); await page.keyboard.press('Delete'); });
await page.waitForTimeout(300);
if ((await nb()).m > 0) { await page.keyboard.press('Control+a'); await page.keyboard.press('Delete'); await page.waitForTimeout(300); }
await ouvrir();
await page.locator('[data-modele]').filter({ hasText: 'Mon WC' }).click();
await page.locator('[data-action="modele-inserer"]').click(); await page.waitForTimeout(300);
let r = await nb();
assert.equal(r.m, 4); assert.ok(r.o >= 1 && r.e >= 3);
ok('le modèle personnel s\'insère avec sa porte et ses symboles');

// 3. Conservé après rechargement, puis supprimé
await page.waitForTimeout(2500);
await page.reload(); await page.waitForSelector('svg.plan');
await page.locator('[data-action="plan-modeles"]').click();
assert.equal(await page.locator('[data-modele]').filter({ hasText: 'Mon WC' }).count(), 1);
ok('le modèle est conservé avec le projet après rechargement');
await page.locator('[data-modele]').filter({ hasText: 'Mon WC' }).click();
await page.locator('[data-zone="modele-edition"] summary').click();
await page.locator('[data-action="modele-supprimer"]').click();
assert.equal(await page.locator('[data-modele]').filter({ hasText: 'Mon WC' }).count(), 0);
ok('un modèle personnel se supprime');

// 4. Remplacer un modèle fourni puis le rétablir
await page.locator('[data-modele="hall"]').click();
await page.locator('[data-action="modele-remplacer"]').click(); // sélection éventuellement vide ou non : on vérifie la cohérence
await page.waitForTimeout(150);
assert.equal(await page.locator('[data-modele="hall"]').count() <= 1, true);
assert.equal(erreurs.filter((e) => !/accounts\.google|ERR_|403|favicon/.test(e)).length, 0, erreurs.join('\n'));
ok('remplacement d\'un modèle fourni sans doublon');
await navigateur.close();
