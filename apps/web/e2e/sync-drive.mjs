import assert from 'node:assert/strict';
import { lancer, clic } from './aide.mjs';

const { url, navigateur, page, erreurs } = await lancer();
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);

// Faux Google : connexion (GIS) et API Drive simulées dans le test
const drive = { dossiers: {}, fichiers: {}, requetes: [], suite: 1 };
const id = () => `id${drive.suite++}`;
await page.addInitScript(() => {
  window.__jetons = 0;
  window.google = { accounts: { oauth2: { initTokenClient: (cfg) => ({ requestAccessToken: (o) => { window.__jetons++; window.__dernierPrompt = o?.prompt; setTimeout(() => cfg.callback({ access_token: 'jeton-test', expires_in: window.__expires ?? 3600 }), 20); } }), revoke: () => {} } } };
});
await page.route('https://www.googleapis.com/**', async (route) => {
  const req = route.request(); const u = new URL(req.url()); const m = req.method();
  drive.requetes.push(`${m} ${u.pathname}`);
  assert.equal(req.headers().authorization, 'Bearer jeton-test');
  const json = (o) => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(o) });
  if (m === 'OPTIONS') return route.fulfill({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } });
  if (u.pathname === '/drive/v3/files' && m === 'GET') {
    const q = u.searchParams.get('q');
    const nom = /name='([^']*)'/.exec(q)[1]; const parent = /'([^']+)' in parents/.exec(q)[1];
    const trouve = Object.entries(drive.fichiers).find(([, f]) => f.nom === nom && (f.parent === parent || (parent === 'root' && f.parent === 'root')));
    return json({ files: trouve ? [{ id: trouve[0] }] : [] });
  }
  if (u.pathname === '/drive/v3/files' && m === 'POST') {
    const b = JSON.parse(req.postData()); const i = id();
    drive.fichiers[i] = { nom: b.name, parent: b.parents?.[0] ?? 'root', dossier: true };
    return json({ id: i });
  }
  if (u.pathname === '/upload/drive/v3/files' && m === 'POST') {
    const corps = req.postData(); assert.match(req.headers()['content-type'], /^multipart\/related; boundary=/);
    const meta = JSON.parse(/\r\n\r\n(\{.*?\})\r\n--/s.exec(corps)[1]);
    const contenu = /Content-Type: [^\r\n]+\r\n\r\n([\s\S]*)\r\n--[^\r\n]+--$/.exec(corps.split('\r\n\r\n').slice(2).join('\r\n\r\n') ? corps : corps)?.[1];
    const i = id(); drive.fichiers[i] = { nom: meta.name, parent: meta.parents[0], texte: corps };
    return json({ id: i });
  }
  if (u.pathname.startsWith('/upload/drive/v3/files/') && m === 'PATCH') {
    const i = u.pathname.split('/').pop(); drive.fichiers[i].texte = req.postData(); return json({ id: i });
  }
  return route.fulfill({ status: 404, body: '' });
});

await page.goto(url); await page.waitForSelector('svg.plan');
await page.evaluate(() => { localStorage.clear(); indexedDB.deleteDatabase('dessin-rgie'); }); await page.reload(); await page.waitForSelector('svg.plan');

// 1. se connecter avec un identifiant client
await page.locator('[data-action="sync-ouvrir"]').click();
await page.locator('[data-champ="drive-client-id"]').fill('123-abc.apps.googleusercontent.com');
await page.locator('[data-action="drive-connecter"]').click();
await page.waitForSelector('[data-zone="sync-drive"] .sync-ok');
await page.locator('.sync-panneau').getByRole('button', { name: 'Fermer' }).click();
ok('connexion à Google avec l’identifiant client');

// 2. un dessin est envoyé dans Dessin RGIE
await clic(page, 1000, 1000); await clic(page, 4000, 1000); await page.keyboard.press('Escape');
await page.waitForTimeout(2800);
const racine = Object.entries(drive.fichiers).find(([, f]) => f.nom === 'Dessin RGIE' && f.dossier);
assert.ok(racine, 'dossier Dessin RGIE créé');
const proj = Object.values(drive.fichiers).filter((f) => f.nom.endsWith('.dessin-rgie.json') && f.parent === racine[0]);
assert.equal(proj.length, 1);
assert.match(proj[0].texte, /"murs"/);
ok('le projet est envoyé dans le dossier « Dessin RGIE » du Drive');

// 3. nouvelle modification : même fichier mis à jour (PATCH), pas de doublon
await clic(page, 4000, 1000); await clic(page, 4000, 3000); await page.keyboard.press('Escape');
await page.waitForTimeout(2800);
const proj2 = Object.values(drive.fichiers).filter((f) => f.nom.endsWith('.dessin-rgie.json'));
assert.equal(proj2.length, 1);
assert.ok(Object.keys(JSON.parse(proj2[0].texte).murs).length >= 2, 'contenu mis à jour');
assert.ok(drive.requetes.some((r) => r.startsWith('PATCH ')));
ok('le fichier est mis à jour sans doublon');

// 4. export daté dans Exports
await page.getByRole('button', { name: 'Exporter', exact: true }).first().click();
await page.waitForTimeout(1200);
const exports = Object.entries(drive.fichiers).find(([, f]) => f.nom === 'Exports' && f.dossier);
assert.ok(exports && exports[1].parent === racine[0], 'sous-dossier Exports');
assert.equal(Object.values(drive.fichiers).filter((f) => f.parent === exports[0]).length, 1);
ok('l’export est rangé dans Dessin RGIE/Exports');

// 5. rechargement : l’identifiant est retenu, l’app se reconnecte discrètement
await page.reload(); await page.waitForSelector('svg.plan'); await page.waitForTimeout(800);
assert.equal(await page.evaluate(() => window.__dernierPrompt), 'none');
await page.locator('[data-action="sync-ouvrir"]').click();
assert.equal(await page.locator('[data-champ="drive-client-id"]').inputValue(), '123-abc.apps.googleusercontent.com');
await page.waitForSelector('[data-zone="sync-drive"] .sync-ok');
ok('après rechargement : identifiant retenu et reconnexion discrète');

// 6. se déconnecter
await page.locator('[data-action="drive-deconnecter"]').click();
assert.equal(await page.locator('[data-zone="sync-drive"] .sync-ok').count(), 0);
ok('déconnexion');

assert.equal(erreurs.filter((e) => !/accounts\.google|ERR_|403|favicon|googleapis/.test(e)).length, 0, erreurs.join('\n'));
await navigateur.close();
console.log(`\n${n} vérifications OK`);
