import assert from 'node:assert/strict';
import { lancer } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);
await page.getByRole('tab', { name: 'Galerie des symboles' }).click();
const avant = await page.locator('.carte-symbole').count();

// 1. dessiner un symbole : cercle, ligne, rectangle, arc, texte
await page.locator('[data-action="creer-symbole"]').click();
await page.locator('[data-champ="nom"]').fill('Prise de cave');
const svg = page.locator('svg[data-studio-svg]');
await svg.waitFor();
const b = await svg.boundingBox();
const au = (fx, fy) => ({ x: b.x + b.width * fx, y: b.y + b.height * fy });
const glisser = async (de, vers) => { await page.mouse.move(de.x, de.y); await page.mouse.down(); await page.mouse.move(vers.x, vers.y, { steps: 6 }); await page.mouse.up(); };
const outil = (o) => page.locator(`[data-outil="${o}"]`).click();
const formes = () => page.locator('.studio-formes > *').count();
await outil('cercle'); await glisser(au(0.5, 0.45), au(0.65, 0.45));
await outil('ligne'); await glisser(au(0.5, 0.55), au(0.5, 0.85));
await outil('rect'); await glisser(au(0.3, 0.3), au(0.7, 0.35));
await outil('arc'); await glisser(au(0.3, 0.6), au(0.7, 0.6));
assert.equal(await formes(), 4);
await outil('demi'); await glisser(au(0.5, 0.2), au(0.5, 0.08)); // bombé vers le haut
assert.equal(await formes(), 5);
await outil('sel'); await page.mouse.click(au(0.5, 0.2).x, au(0.5, 0.2).y - 3);
await page.locator('[data-champ="ouvert"]').check();
await page.waitForTimeout(100);
assert.match(await page.locator('.studio-formes path').last().getAttribute('d'), /^M[^Z]*A[^Z]*$/, 'arc ouvert : pas de Z');
await page.locator('[data-action="supprimer-forme"]').click();
assert.equal(await formes(), 4);
ok('un cercle, une ligne, un rectangle, un arc et un demi-cercle (fermé ou ouvert) se dessinent à la souris');

// 2. sélectionner, déplacer, supprimer, annuler
await outil('sel');
const r = au(0.5, 0.82);
await page.mouse.click(r.x, r.y); // la ligne verticale
assert.equal(await page.locator('.studio-poignee').count(), 2);
await page.locator('[data-action="supprimer-forme"]').click();
assert.equal(await formes(), 3);
await page.keyboard.press('Control+z');
assert.equal(await formes(), 4);
ok('sélection avec poignées, suppression, annulation');

// 3. unifilaire : une ligne et un cercle, rôle charge
await page.locator('[data-vue="uni"]').click();
const bu = await svg.boundingBox();
const aux = (fx, fy) => ({ x: bu.x + bu.width * fx, y: bu.y + bu.height * fy });
await outil('ligne'); await glisser(aux(0.1, 0.5), aux(0.5, 0.5));
await outil('cercle'); await glisser(aux(0.6, 0.5), aux(0.75, 0.5));
assert.ok((await formes()) >= 2);
ok('le dessin de l’unifilaire se fait sur son propre cadre');

// 4. enregistrer : le symbole apparaît dans la galerie
await page.locator('[data-action="enregistrer-symbole"]').click();
await page.waitForSelector('[data-symbole-id="perso-prise-de-cave"]');
assert.equal(await page.locator('.carte-symbole').count(), avant + 1);
assert.equal(await page.locator('[data-symbole-id="perso-prise-de-cave"] .badge-perso').count(), 1);
ok('le symbole est enregistré dans le projet et visible dans la galerie');

// 5. il se pose sur le plan et survit au rechargement
await page.locator('[data-symbole-id="perso-prise-de-cave"] button', { hasText: 'Poser' }).click();
await page.waitForSelector('svg.plan');
const plan = page.locator('svg.plan');
const pb = await plan.boundingBox();
await page.mouse.click(pb.x + pb.width / 2, pb.y + pb.height / 2);
assert.ok((await page.locator('svg.plan g[data-element-id]').count()) >= 1);
await page.waitForTimeout(1200);
await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(500);
assert.ok((await page.locator('svg.plan g[data-element-id]').count()) >= 1, 'le symbole posé est toujours dessiné après rechargement');
ok('posé sur le plan ; après rechargement le symbole du projet est retrouvé');

// 6. fichiers SVG dangereux
await page.getByRole('tab', { name: 'Galerie des symboles' }).click();
await page.locator('[data-action="creer-symbole"]').click();
await page.locator('[data-import-svg]').setInputFiles({ name: 'mal.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg viewBox="0 0 10 10"><script>window.__pwn=1</script></svg>') });
await page.waitForSelector('.message');
assert.match(await page.locator('.message').first().textContent(), /refusé/);
await page.locator('[data-import-svg]').setInputFiles({ name: 'sale.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg viewBox="0 0 100 100" onload="window.__pwn=1"><line x1="0" y1="0" x2="50" y2="50" stroke="red" onclick="window.__pwn=1"/><image href="http://x/y.png"/></svg>') });
await page.waitForTimeout(200);
assert.equal(await formes(), 1);
const html = await page.locator('.studio').innerHTML();
assert.ok(!/onload|onclick|<image|<script/.test(html));
assert.equal(await page.evaluate(() => window.__pwn), undefined);
ok('un SVG avec script est refusé ; événements et images sont retirés à l’import');

// 7. copier un symbole intégré pour le modifier
await page.locator('.studio-entete button', { hasText: 'Retour' }).click();
await page.locator('[data-symbole-id="prise-simple-2p-t"] [data-action="copier-symbole"]').click();
await page.waitForSelector('svg[data-studio-svg]');
assert.ok((await formes()) >= 2, 'les traits du symbole d’origine sont modifiables');
await page.locator('[data-champ="nom"]').fill('Prise renforcée');
await page.locator('[data-action="enregistrer-symbole"]').click();
await page.waitForSelector('[data-symbole-id="perso-prise-renforcee"]');
ok('un symbole intégré se copie, se retouche et s’enregistre sous un autre nom');

assert.deepEqual(erreurs.filter((e) => !/accounts\.google|Failed to load resource/.test(e)), []);
ok('aucune erreur dans la console');
console.log('TOUT EST OK');
await navigateur.close();
