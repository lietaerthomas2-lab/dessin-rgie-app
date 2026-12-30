import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alertesCircuit, sectionDuCable } from '../src/index.ts';

test('section lue dans la désignation du câble', () => {
  assert.equal(sectionDuCable('VOB Eca 3G2,5'), 2.5);
  assert.equal(sectionDuCable('XVB 4x10'), 10);
  assert.equal(sectionDuCable('EXVB 4X16'), 16);
  assert.equal(sectionDuCable('texte libre'), null);
  assert.equal(sectionDuCable(undefined), null);
});

test('alertes : calibre trop fort pour la section, protection ou câble absents', () => {
  const ok = { id: 'c', nom: 'x', cable: 'VOB Eca 3G2,5', disjoncteur: { poles: 2 as const, courbe: 'C' as const, calibreA: 20, pouvoirCoupureA: 3000 } };
  assert.deepEqual(alertesCircuit(ok), []);
  assert.deepEqual(alertesCircuit({ ...ok, disjoncteur: { ...ok.disjoncteur, calibreA: 25 } }).map((a) => a.code), ['calibre-trop-fort']);
  assert.deepEqual(alertesCircuit({ ...ok, cable: 'VOB 3G1,5' }).map((a) => a.code), ['calibre-trop-fort']);
  assert.deepEqual(alertesCircuit({ id: 'd', nom: 'y' }).map((a) => a.code), ['sans-disjoncteur', 'sans-cable']);
});
