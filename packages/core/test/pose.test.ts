import { test } from 'node:test';
import assert from 'node:assert/strict';
import { poserContreMur, validerSymbole } from '../src/index.ts';
import type { Symbole } from '../src/index.ts';
import { appliquerTout, bib, mur, projetVide } from './helpers.ts';

const prise = bib.get('prise-double-2p-t') as Symbole;   // faceMur « bas », boîte 200×200, ancre au centre
const lampe = bib.get('point-lumineux-plafond') as Symbole; // pas de faceMur : pose libre

// pièce 5 m × 4 m, murs de 200 mm d'épaisseur ; l'intérieur est à l'intérieur du rectangle
const piece = () =>
  appliquerTout(projetVide(), [
    { type: 'ajouterMur', mur: mur('haut', 1000, 1000, 6000, 1000) },
    { type: 'ajouterMur', mur: mur('droite', 6000, 1000, 6000, 5000) },
    { type: 'ajouterMur', mur: mur('bas', 6000, 5000, 1000, 5000) },
    { type: 'ajouterMur', mur: mur('gauche', 1000, 5000, 1000, 1000) },
  ]);

test('mur du haut : le symbole se place sous le mur, dos au mur', () => {
  const r = poserContreMur(piece(), 'rdc', { x: 3000, y: 1150 }, 300, prise);
  assert.ok(r);
  assert.equal(r.murId, 'haut');
  // surface du mur = 1000 + 100 ; ancre = surface + 100 (moitié de la boîte) = 1200
  assert.deepEqual(r.point, { x: 3000, y: 1200 });
  assert.equal(r.rotationDeg, 180); // le pied du symbole (en bas) doit viser le haut
});

test('mur du bas : symbole au-dessus du mur', () => {
  const r = poserContreMur(piece(), 'rdc', { x: 2000, y: 4850 }, 300, prise);
  assert.ok(r);
  assert.equal(r.murId, 'bas');
  assert.deepEqual(r.point, { x: 2000, y: 4800 });
  assert.equal(r.rotationDeg, 0);
});

test('murs de droite et de gauche', () => {
  const droite = poserContreMur(piece(), 'rdc', { x: 5850, y: 3000 }, 300, prise);
  assert.ok(droite);
  assert.deepEqual(droite.point, { x: 5800, y: 3000 });
  assert.equal(droite.rotationDeg, 270);
  const gauche = poserContreMur(piece(), 'rdc', { x: 1150, y: 3000 }, 300, prise);
  assert.ok(gauche);
  assert.deepEqual(gauche.point, { x: 1200, y: 3000 });
  assert.equal(gauche.rotationDeg, 90);
});

test('le côté du curseur décide : de l\'autre côté du mur, le symbole passe dehors', () => {
  const dehors = poserContreMur(piece(), 'rdc', { x: 3000, y: 850 }, 300, prise);
  assert.ok(dehors);
  assert.deepEqual(dehors.point, { x: 3000, y: 800 });
  assert.equal(dehors.rotationDeg, 0);
});

test('face différente : « haut » colle le haut du dessin au mur', () => {
  const sym: Symbole = { ...prise, faceMur: 'haut' };
  const r = poserContreMur(piece(), 'rdc', { x: 3000, y: 1150 }, 300, sym);
  assert.ok(r);
  assert.equal(r.rotationDeg, 0);
  assert.deepEqual(r.point, { x: 3000, y: 1200 });
});

test('boîte non centrée : le retrait suit la taille du symbole', () => {
  const sym: Symbole = { ...prise, tailleMm: { w: 200, h: 100 }, ancre: { x: 100, y: 30 } };
  const r = poserContreMur(piece(), 'rdc', { x: 3000, y: 1150 }, 300, sym);
  assert.ok(r);
  assert.deepEqual(r.point, { x: 3000, y: 1100 + (100 - 30) });
});

test('mur oblique : la pose reste perpendiculaire au mur', () => {
  const p = appliquerTout(projetVide(), [{ type: 'ajouterMur', mur: mur('o', 0, 0, 4000, 4000) }]);
  const r = poserContreMur(p, 'rdc', { x: 2200, y: 1800 }, 400, prise); // au-dessus de la diagonale (y vers le bas)
  assert.ok(r);
  const distance = Math.abs(r.point.x - r.point.y) / Math.SQRT2; // distance à la droite y = x
  assert.ok(Math.abs(distance - 200) < 2, `distance à l'axe ${distance}`);
  // le pied du symbole (axe local +y) doit viser vers le bas-gauche, donc vers le mur : rotation de 45°
  assert.equal(r.rotationDeg, 45);
});

test('rien : trop loin, autre étage, ou symbole sans faceMur (pose libre)', () => {
  assert.equal(poserContreMur(piece(), 'rdc', { x: 3000, y: 3000 }, 300, prise), null);
  assert.equal(poserContreMur(piece(), 'autre', { x: 3000, y: 1150 }, 300, prise), null);
  assert.equal(poserContreMur(piece(), 'rdc', { x: 3000, y: 1150 }, 300, lampe), null);
});

test('le mur le plus proche est choisi dans un angle', () => {
  const r = poserContreMur(piece(), 'rdc', { x: 5700, y: 1250 }, 400, prise);
  assert.ok(r);
  assert.equal(r.murId, 'haut'); // 250 mm du mur du haut, 300 mm du mur de droite
});

test('validation de faceMur dans un fichier de symbole', () => {
  const base = JSON.parse(JSON.stringify(prise));
  assert.ok(validerSymbole(base).ok);
  assert.equal(validerSymbole({ ...base, faceMur: 'dessus' }).ok, false);
  const { faceMur: _f, ...libre } = base;
  assert.ok(validerSymbole(libre).ok);
});
