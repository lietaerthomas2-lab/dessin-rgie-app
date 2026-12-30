import assert from 'node:assert/strict';
import { test } from 'node:test';
import { analyserLongueur } from '../src/lib/longueur.ts';

test('longueur tapée : unités et formats', () => {
  assert.equal(analyserLongueur('3500'), 3500);
  assert.equal(analyserLongueur('350 cm'), 3500);
  assert.equal(analyserLongueur('3,5 m'), 3500);
  assert.equal(analyserLongueur('3,5'), 3500);
  assert.equal(analyserLongueur('3.45'), 3450);
  assert.equal(analyserLongueur('3500mm'), 3500);
  assert.equal(analyserLongueur('0'), null);
  assert.equal(analyserLongueur('abc'), null);
  assert.equal(analyserLongueur(''), null);
  assert.equal(analyserLongueur('-4'), null);
});
