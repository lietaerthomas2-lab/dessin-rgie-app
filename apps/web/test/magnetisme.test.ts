import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Accroche } from '@dessin-rgie/core';
import { formaterLongueur, pointMagnetique } from '../src/lib/magnetisme.ts';

const opts = { grilleMm: 50, orthoActif: true, orthoToleranceDeg: 6 };

test('grille : arrondi au pas', () => {
  const r = pointMagnetique({ x: 1234, y: 777 }, null, null, opts);
  assert.deepEqual(r.point, { x: 1250, y: 800 });
  assert.equal(r.ortho, false);
});

test('sans grille ni orthogonal : point inchangé', () => {
  const r = pointMagnetique({ x: 1234, y: 777 }, { x: 0, y: 0 }, null, { grilleMm: null, orthoActif: false, orthoToleranceDeg: 6 });
  assert.deepEqual(r.point, { x: 1234, y: 777 });
});

test('orthogonal : un tracé presque horizontal est verrouillé', () => {
  const r = pointMagnetique({ x: 3000, y: 130 }, { x: 0, y: 100 }, null, opts);
  assert.equal(r.ortho, true);
  assert.deepEqual(r.point, { x: 3000, y: 100 });
});

test('orthogonal : un tracé presque vertical est verrouillé', () => {
  const r = pointMagnetique({ x: 1980, y: 2400 }, { x: 2000, y: 0 }, null, opts);
  assert.equal(r.ortho, true);
  assert.deepEqual(r.point, { x: 2000, y: 2400 });
});

test('orthogonal : un tracé en diagonale n\'est pas verrouillé', () => {
  const r = pointMagnetique({ x: 2000, y: 2000 }, { x: 0, y: 0 }, null, opts);
  assert.equal(r.ortho, false);
  assert.deepEqual(r.point, { x: 2000, y: 2000 });
});

test('l\'accrochage a priorité sur tout le reste', () => {
  const accroche: Accroche = {
    point: { x: 1111, y: 2222 },
    distance: 5,
    cible: { type: 'extremite_mur', murId: 'm1', extremite: 'a' },
  };
  const r = pointMagnetique({ x: 1100, y: 2200 }, { x: 0, y: 0 }, accroche, opts);
  assert.deepEqual(r.point, { x: 1111, y: 2222 });
  assert.equal(r.accroche, accroche);
});

test('formatage des longueurs en mètres', () => {
  assert.match(formaterLongueur(3450), /^3,45\s?m$/);
  assert.match(formaterLongueur(0), /^0,00\s?m$/);
});
