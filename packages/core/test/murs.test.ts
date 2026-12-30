import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appliquer, commandesDeplacerMur, commandesDeplacerMurLie, extremiteALongueur, validerProjet } from '../src/index.ts';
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

test('coins liés : déplacer l’extrémité d’un mur emmène les murs qui partageaient ce coin', () => {
  const p = appliquerTout(projetVide(), [
    { type: 'ajouterMur', mur: mur('h', 0, 0, 4000, 0) },
    { type: 'ajouterMur', mur: mur('v', 4000, 0, 4000, 3000) },
    { type: 'ajouterMur', mur: mur('loin', 9000, 9000, 9000, 9500) },
  ]);
  const q = appliquerTout(p, commandesDeplacerMurLie(p, 'h', { x: 0, y: 0 }, { x: 4500, y: 200 }));
  assert.deepEqual(q.murs['h']?.b, { x: 4500, y: 200 });
  assert.deepEqual(q.murs['v']?.a, { x: 4500, y: 200 }, 'le voisin suit le coin');
  assert.deepEqual(q.murs['v']?.b, { x: 4000, y: 3000 });
  assert.deepEqual(q.murs['loin']?.a, { x: 9000, y: 9000 });
  // sans lien : le voisin ne bouge pas
  const r = appliquerTout(p, commandesDeplacerMur(p, 'h', { x: 0, y: 0 }, { x: 4500, y: 200 }));
  assert.deepEqual(r.murs['v']?.a, { x: 4000, y: 0 });
});

test('coins liés : déplacer le mur entier emmène les deux coins ; un voisin qui deviendrait trop court reste', () => {
  const p = appliquerTout(projetVide(), [
    { type: 'ajouterMur', mur: mur('h', 0, 0, 4000, 0) },
    { type: 'ajouterMur', mur: mur('g', 0, 3000, 0, 0) },
    { type: 'ajouterMur', mur: mur('d', 4000, 0, 4000, 3000) },
  ]);
  const q = appliquerTout(p, commandesDeplacerMurLie(p, 'h', { x: 0, y: 1000 }, { x: 4000, y: 1000 }));
  assert.deepEqual(q.murs['g']?.b, { x: 0, y: 1000 });
  assert.deepEqual(q.murs['d']?.a, { x: 4000, y: 1000 });
  const court = appliquerTout(p, commandesDeplacerMurLie(p, 'h', { x: 0, y: 3000 }, { x: 4000, y: 3000 }));
  assert.deepEqual(court.murs['g']?.b, { x: 0, y: 0 }, 'mur de longueur nulle évité');
});

test('contourMur : onglet net à 45° et bout carré à l’extrémité libre', async () => {
  const { contourMur } = await import('../src/index.ts');
  const m1 = { id: 'm1', etageId: 'e', a: { x: 0, y: 0 }, b: { x: 1000, y: 0 }, epaisseurMm: 200 };
  const m2 = { id: 'm2', etageId: 'e', a: { x: 1000, y: 0 }, b: { x: 2000, y: 1000 }, epaisseurMm: 200 };
  const c1 = contourMur([m1, m2] as never, m1 as never);
  // extrémité libre : prolongée de 100 mm
  assert.equal(Math.round(c1[0]!.x), -100);
  // côté extérieur et intérieur de l'onglet : les deux coins sont sur la bissectrice
  const ext = c1[1]!, int = c1[2]!;
  assert.ok(Math.abs(ext.x - 1000) > 1 || Math.abs(ext.y) > 1);
  // les deux murs partagent exactement les mêmes points d'onglet
  const c2 = contourMur([m1, m2] as never, m2 as never);
  const memes = (p: { x: number; y: number }) => c2.some((q) => Math.abs(q.x - p.x) < 1e-6 && Math.abs(q.y - p.y) < 1e-6);
  assert.ok(memes(ext) && memes(int));
  // à angle droit : coin identique à l'ancien rendu (bout carré)
  const m3 = { id: 'm3', etageId: 'e', a: { x: 1000, y: 0 }, b: { x: 1000, y: 1000 }, epaisseurMm: 200 };
  const c = contourMur([m1, m3] as never, m1 as never);
  assert.deepEqual([Math.round(c[1]!.x), Math.round(c[1]!.y)], [900, 100]);
  assert.deepEqual([Math.round(c[2]!.x), Math.round(c[2]!.y)], [1100, -100]);
});

test('contourMur : jonction en T et en croix, sans débordement', async () => {
  const { contourMur } = await import('../src/index.ts');
  const mk = (id: string, a: [number, number], b: [number, number]) => ({ id, etageId: 'e', a: { x: a[0], y: a[1] }, b: { x: b[0], y: b[1] }, epaisseurMm: 200 });
  // T : deux murs alignés + un mur qui part vers le bas depuis le nœud (1000,0)
  const A = mk('A', [0, 0], [1000, 0]);
  const B = mk('B', [1000, 0], [2000, 0]);
  const C = mk('C', [1000, 0], [1000, 1000]);
  const arrondi = (l: { x: number; y: number }[]) => l.map((p) => [Math.round(p.x), Math.round(p.y)]);
  const cA = arrondi(contourMur([A, B, C] as never, A as never));
  // A finit au nœud : côté haut (y=-100) jusqu'à x=1000 (coupe franche), côté bas (y=100) jusqu'à x=900 (bord de C)
  assert.deepEqual(cA[1], [900, 100]);
  assert.deepEqual(cA[2], [1000, -100]);
  const cC = arrondi(contourMur([A, B, C] as never, C as never));
  // C commence au nœud : ses deux coins sont sur le bord bas des murs alignés (y=100)
  assert.deepEqual(cC[0], [900, 100]);
  assert.deepEqual(cC[3], [1100, 100]);
  // croix : 4 murs au nœud, chaque mur s'arrête sur les bords des voisins
  const N = mk('N', [1000, 0], [1000, -1000]);
  const cA2 = arrondi(contourMur([A, B, C, N] as never, A as never));
  assert.deepEqual(cA2[1], [900, 100]);
  assert.deepEqual(cA2[2], [900, -100]);
});

test('contourMur : mur oblique posé au milieu d’un autre, sans triangle vide', async () => {
  const { contourMur } = await import('../src/index.ts');
  const mk = (id: string, a: [number, number], b: [number, number]) => ({ id, etageId: 'e', a: { x: a[0], y: a[1] }, b: { x: b[0], y: b[1] }, epaisseurMm: 200 });
  const traversant = mk('T', [0, 0], [4000, 0]);
  const oblique = mk('O', [2000, 0], [3500, 1500]); // 45°, part de l'axe du mur traversant
  const c = contourMur([traversant, oblique] as never, oblique as never);
  // Les deux coins de départ sont sur l'axe y = 0 du mur traversant (donc recouverts par lui)
  assert.ok(Math.abs(c[0]!.y) < 1e-6 && Math.abs(c[3]!.y) < 1e-6, JSON.stringify(c));
  assert.ok(Math.abs(c[0]!.x - c[3]!.x) > 100);
});
