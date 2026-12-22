import assert from 'node:assert/strict';
import { test } from 'node:test';
import { boiteForme, transformerChemin, transformerForme, validerSymbole } from '../src/index.ts';

const c = { x: 100, y: 100 };

test('pivoter de 90° : un trait horizontal devient vertical, quatre quarts de tour ramènent au départ', () => {
  const f = { t: 'ligne', x1: 100, y1: 100, x2: 160, y2: 100 } as const;
  const r = transformerForme(f, 'pivoter-droite', c);
  assert.deepEqual(r, { t: 'ligne', x1: 100, y1: 100, x2: 100, y2: 160 });
  let g = f as ReturnType<typeof transformerForme>;
  for (let i = 0; i < 4; i += 1) g = transformerForme(g, 'pivoter-droite', c);
  assert.deepEqual(g, f);
  assert.deepEqual(transformerForme(transformerForme(f, 'pivoter-droite', c), 'pivoter-gauche', c), f);
});

test('miroir : le demi-cercle change de côté, le rectangle reste un rectangle', () => {
  const d = transformerForme({ t: 'demi', cx: 120, cy: 100, r: 20, sens: 'droite' }, 'miroir-h', c);
  assert.deepEqual(d, { t: 'demi', cx: 80, cy: 100, r: 20, sens: 'gauche' });
  const h = transformerForme({ t: 'demi', cx: 100, cy: 120, r: 20, sens: 'haut' }, 'miroir-v', c);
  assert.deepEqual(h, { t: 'demi', cx: 100, cy: 80, r: 20, sens: 'bas' });
  const r = transformerForme({ t: 'rect', x: 120, y: 100, w: 40, h: 20 }, 'pivoter-droite', c);
  assert.deepEqual(r, { t: 'rect', x: 80, y: 120, w: 20, h: 40 });
});

test('tracés importés : H, V et relatifs sont ramenés en absolu puis tournés', () => {
  assert.equal(transformerChemin('M110 100 H130 v20 Z', 'pivoter-droite', c), 'M100 110L100 130L80 130Z');
  assert.equal(transformerChemin('m110 100 l20 0', 'miroir-h', c), 'M90 100L70 100');
  const arc = transformerChemin('M110 100 A10 10 0 0 1 130 100', 'miroir-v', c);
  assert.match(arc, /A10 10 0 0 0 130 100/);
});

test('boîte d\'une sélection', () => {
  assert.deepEqual(boiteForme({ t: 'cercle', cx: 50, cy: 60, r: 10 }), { x0: 40, y0: 50, x1: 60, y1: 70 });
  assert.deepEqual(boiteForme({ t: 'chemin', d: 'M0 0 L10 20' }), { x0: 0, y0: 0, x1: 10, y1: 20 });
});

test('nœuds unifilaires : validés avec le symbole', () => {
  const base = { id: 'x', nom: 'X', categorie: 'c', svg: 'x.svg', tailleMm: { w: 10, h: 10 }, ancre: { x: 5, y: 5 }, hauteurDefautCm: 30, pointsAccroche: [{ id: 'centre', x: 0, y: 0 }] };
  const bon = validerSymbole({ ...base, unifilaire: { svg: 'x.svg', role: 'commande', noeuds: [{ id: 'e1', x: 0, y: 0, genre: 'entree' }, { id: 's1', x: 40, y: 0, genre: 'sortie' }] } });
  assert.ok(bon.ok);
  const doublon = validerSymbole({ ...base, unifilaire: { svg: 'x.svg', role: 'commande', noeuds: [{ id: 'e1', x: 0, y: 0, genre: 'entree' }, { id: 'e1', x: 40, y: 0, genre: 'sortie' }] } });
  assert.ok(!doublon.ok);
  const mauvais = validerSymbole({ ...base, unifilaire: { svg: 'x.svg', role: 'charge', noeuds: [{ id: 'e1', x: 0, y: 0, genre: 'ailleurs' }] } });
  assert.ok(!mauvais.ok);
});
