import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appliquer, commandesDeplacerMur, extremiteALongueur, validerProjet } from '../src/index.ts';
import type { Commande, Escalier, Ouverture } from '../src/index.ts';
import { appliquerTout, element, mur, projetVide } from './helpers.ts';

const porte = (id: string, distanceMm: number): Ouverture => ({
  id, etageId: 'rdc', murId: 'm1', type: 'porte', distanceMm, largeurMm: 900, hauteurMm: 2040, allegeMm: 0, cote: 1, charniere: 'gauche',
});

const base = () =>
  appliquerTout(projetVide(), [
    { type: 'ajouterMur', mur: mur('m1', 0, 0, 5000, 0) },
    { type: 'ajouterOuverture', ouverture: porte('o1', 1000) },
    { type: 'ajouterElement', element: { ...element('e1', 'prise-simple', 3000, -100), murId: 'm1' } },
  ]);

const jouer = (p: ReturnType<typeof base>, cmds: Commande[]) => appliquerTout(p, cmds);

test("déplacer le mur entier : porte et symbole le suivent", () => {
  const p = base();
  const q = jouer(p, commandesDeplacerMur(p, 'm1', { x: 0, y: 500 }, { x: 5000, y: 500 }));
  assert.deepEqual(q.murs['m1']?.a, { x: 0, y: 500 });
  assert.equal(q.ouvertures['o1']?.distanceMm, 1000);
  assert.deepEqual(q.elements['e1']?.position, { x: 3000, y: 400 });
});

test("allonger côté a : la porte garde sa distance à b, le mur grandit", () => {
  const p = base();
  const q = jouer(p, commandesDeplacerMur(p, 'm1', { x: -1000, y: 0 }, { x: 5000, y: 0 }));
  assert.equal(q.ouvertures['o1']?.distanceMm, 2000);
  assert.equal(q.elements['e1']?.position.x, 3000);
});

test("raccourcir côté a : refusé si la porte ne tient plus, accepté sinon", () => {
  const p = base();
  assert.throws(() => jouer(p, commandesDeplacerMur(p, 'm1', { x: 3000, y: 0 }, { x: 5000, y: 0 })));
  const q = jouer(p, commandesDeplacerMur(p, 'm1', { x: 500, y: 0 }, { x: 5000, y: 0 }));
  assert.equal(q.ouvertures['o1']?.distanceMm, 500);
});

test("pivoter le mur : le symbole tourne avec lui", () => {
  const p = base();
  const q = jouer(p, commandesDeplacerMur(p, 'm1', { x: 0, y: 0 }, { x: 0, y: 5000 }));
  assert.equal(Math.round(q.elements['e1']?.rotationDeg ?? -1), (Math.round((element('e1', 'x', 0, 0).rotationDeg + 90)) % 360));
});

test('aucun changement : aucune commande ; longueur demandée', () => {
  const p = base();
  assert.deepEqual(commandesDeplacerMur(p, 'm1', { x: 0, y: 0 }, { x: 5000, y: 0 }), []);
  assert.deepEqual(extremiteALongueur(p, 'm1', 3000), { x: 3000, y: 0 });
});

test('baie : une ouverture sans menuiserie, et une porte se transforme en baie', () => {
  const p = base();
  const q = appliquer(p, { type: 'modifierOuverture', id: 'o1', patch: { type: 'baie' } });
  assert.equal(q.ouvertures['o1']?.type, 'baie');
  assert.equal(validerProjet(q).ok, true);
  assert.throws(() => appliquer(p, { type: 'modifierOuverture', id: 'o1', patch: { type: 'X' as never } }));
});

test('escalier colimaçon : toujours un cercle', () => {
  const esc: Escalier = { id: 'c1', etageId: 'rdc', position: { x: 0, y: 0 }, rotationDeg: 0, largeurMm: 1600, longueurMm: 1600, nbMarches: 12, forme: 'colimacon', sens: 1 };
  let p = appliquer(projetVide(), { type: 'ajouterEscalier', escalier: esc });
  p = appliquer(p, { type: 'modifierEscalier', id: 'c1', patch: { largeurMm: 2000 } });
  assert.equal(p.escaliers['c1']?.longueurMm, 2000);
  p = appliquer(p, { type: 'modifierEscalier', id: 'c1', patch: { sens: -1 } });
  assert.equal(p.escaliers['c1']?.sens, -1);
  assert.equal(validerProjet(p).ok, true);
});

test('groupe : déplacer, pivoter de 90°, supprimer (la porte part avec son mur)', async () => {
  const { commandesTransformerGroupe, commandesSupprimerGroupe, rotationQuart, centreDuGroupe } = await import('../src/index.ts');
  const p = base();
  const cles = [{ type: 'mur' as const, id: 'm1' }, { type: 'element' as const, id: 'e1' }];
  const dep = jouer(p, commandesTransformerGroupe(p, cles, (q) => ({ x: q.x + 100, y: q.y }), 0));
  assert.equal(dep.murs['m1']?.a.x, 100);
  assert.equal(dep.elements['e1']?.position.x, 3100);   // déplacé une seule fois (avec son mur)
  const centre = centreDuGroupe(p, cles);
  const piv = jouer(p, commandesTransformerGroupe(p, cles, rotationQuart(centre, 1), 90));
  const m = piv.murs['m1'];
  assert.ok(m !== undefined && Math.abs(m.a.x - m.b.x) < 1e-6, 'mur devenu vertical');
  const sup = jouer(p, commandesSupprimerGroupe(p, [...cles, { type: 'ouverture', id: 'o1' }]));
  assert.equal(Object.keys(sup.murs).length + Object.keys(sup.ouvertures).length, 0);
});
