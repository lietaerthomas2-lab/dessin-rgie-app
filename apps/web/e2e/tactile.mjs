import assert from 'node:assert/strict';
import { tmpdir } from 'node:os';
const tmp = tmpdir();
import { lancer, vue, ecran } from './aide.mjs';

const { url, navigateur, contexte, page, erreurs } = await lancer({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: false });
const cdp = await contexte.newCDPSession(page);
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);
await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => indexedDB.deleteDatabase('dessin-rgie')); await page.reload(); await page.waitForSelector('svg.plan');
await page.waitForTimeout(300);

const nbMurs = () => page.locator('svg.plan line.mur').count();
const tactile = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: i })) });
const tap = async (x, y) => { const p = await ecran(page, x, y); await page.touchscreen.tap(p.x, p.y); };

// 1. Tap-tap : deux touchers = un mur (outil Mur actif par défaut)
await tap(1000, 1000); await tap(6000, 1000);
assert.equal(await nbMurs(), 1);
await tap(6000, 4000);
assert.equal(await nbMurs(), 2);
await page.getByRole('button', { name: 'Terminer le mur' }).click();
ok('tactile : un toucher pose le départ, le suivant crée le mur et enchaîne ; « Terminer le mur »');

// 2. Pincement : écarter deux doigts zoome
const v0 = await vue(page);
const cx = v0.left + 400, cy = v0.top + 300;
await tactile('touchStart', [{ x: cx - 40, y: cy }, { x: cx + 40, y: cy }]);
for (let i = 1; i <= 6; i++) await tactile('touchMove', [{ x: cx - 40 - i * 20, y: cy }, { x: cx + 40 + i * 20, y: cy }]);
await tactile('touchEnd', []);
const v1 = await vue(page);
assert.ok(v1.k > v0.k * 2, `k ${v0.k} -> ${v1.k}`);
assert.equal(await nbMurs(), 2, 'le pincement ne doit rien dessiner');
ok(`pincement : zoom ×${(v1.k / v0.k).toFixed(2)} sans rien tracer`);

// 3. Deux doigts qui glissent ensemble : déplacement
await tactile('touchStart', [{ x: cx - 40, y: cy }, { x: cx + 40, y: cy }]);
for (let i = 1; i <= 5; i++) await tactile('touchMove', [{ x: cx - 40 + i * 20, y: cy + i * 10 }, { x: cx + 40 + i * 20, y: cy + i * 10 }]);
await tactile('touchEnd', []);
const v2 = await vue(page);
assert.ok(Math.abs(v2.k - v1.k) / v1.k < 0.02, 'zoom inchangé');
assert.ok(Math.abs(v2.tx - v1.tx - 100) < 3 && Math.abs(v2.ty - v1.ty - 50) < 3, `${v2.tx - v1.tx}, ${v2.ty - v1.ty}`);
ok('deux doigts qui glissent : déplacement de la vue (+100, +50 px) sans changer le zoom');

// 4. Pincement pendant un tracé : le départ créé par ce doigt est annulé, aucun mur parasite
await page.getByRole('button', { name: 'Tout voir' }).click();
const avant = await nbMurs();
await tactile('touchStart', [{ x: cx, y: cy }]);
await tactile('touchStart', [{ x: cx, y: cy }, { x: cx + 100, y: cy }]);
await tactile('touchEnd', []);
assert.equal(await nbMurs(), avant);
ok('un second doigt pendant un tracé n\'ajoute aucun mur');

// 5. Stylet : le stylet dessine, puis un doigt seul ne fait que déplacer la vue
await page.getByRole('button', { name: 'Tout voir' }).click();
const mursAvant = await nbMurs();
const pa = await ecran(page, 2000, 3000), pb = await ecran(page, 5000, 3000);
for (const [t, p] of [['mousePressed', pa], ['mouseReleased', pa], ['mousePressed', pb], ['mouseReleased', pb]]) {
  await cdp.send('Input.dispatchMouseEvent', { type: t, x: p.x, y: p.y, button: 'left', buttons: t === 'mousePressed' ? 1 : 0, clickCount: 1, pointerType: 'pen' });
}
assert.equal(await nbMurs(), mursAvant + 1, 'le stylet trace un mur');
await page.getByRole('button', { name: 'Terminer le mur' }).click();
const vp0 = await vue(page);
await tactile('touchStart', [{ x: cx, y: cy }]);
for (let i = 1; i <= 5; i++) await tactile('touchMove', [{ x: cx + i * 15, y: cy + i * 8 }]);
await tactile('touchEnd', []);
const vp1 = await vue(page);
assert.equal(await nbMurs(), mursAvant + 1, 'le doigt ne trace plus rien après usage du stylet');
assert.ok(Math.abs(vp1.tx - vp0.tx - 75) < 3, `déplacement ${vp1.tx - vp0.tx}`);
ok('stylet détecté : le stylet dessine, le doigt seul déplace la vue (rejet de la paume)');

// 6. Mise en page tablette : panneau en tiroir
await page.screenshot({ path: tmp + '/04-tablette.png' });
assert.equal(await page.locator('.panneau.ouvert').count(), 0);
await page.getByRole('button', { name: 'Légende' }).first().click();
await page.waitForTimeout(300);
assert.equal(await page.locator('.panneau.ouvert').count(), 1);
await page.screenshot({ path: tmp + '/05-tablette-panneau.png' });
ok('tablette : barre d\'outils en bas, légende dans un tiroir');

// 7. Téléphone
const tel = await navigateur.newContext({ viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
const pt = await tel.newPage();
await pt.goto(url); await pt.waitForSelector('svg.plan');
await pt.getByRole('button', { name: 'Symbole', exact: true }).click();
await pt.waitForTimeout(300);
await pt.screenshot({ path: tmp + '/06-telephone.png' });
const debordement = await pt.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
assert.equal(debordement, false, 'pas de défilement horizontal de la page');
ok('téléphone : aucune barre de défilement horizontale de la page');

assert.deepEqual(erreurs.filter((e) => !/accounts\.google|Failed to load resource/.test(e)), []);
ok('aucune erreur dans la console');
await navigateur.close();
console.log('\nTOUT EST OK');
