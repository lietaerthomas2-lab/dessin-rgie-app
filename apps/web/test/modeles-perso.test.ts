import test from 'node:test';
import assert from 'node:assert/strict';
import { appliquer, creerProjetVide } from '@dessin-rgie/core';
import { commandesModeleSauve, modeleDepuisSelection } from '../src/lib/modelesPerso.ts';

test('pièce type personnelle : enregistrer une sélection puis la réinsérer ailleurs', () => {
  let p = creerProjetVide();
  const etageId = Object.keys(p.etages)[0] as string;
  const base = { id: 'x', etageId, epaisseurMm: 200 };
  p = appliquer(p, { type: 'ajouterMur', mur: { ...base, id: 'm1', a: { x: 1000, y: 1000 }, b: { x: 3000, y: 1000 } } });
  p = appliquer(p, { type: 'ajouterMur', mur: { ...base, id: 'm2', a: { x: 3000, y: 1000 }, b: { x: 3000, y: 3000 } } });
  p = appliquer(p, { type: 'ajouterOuverture', ouverture: { id: 'o1', etageId, murId: 'm1', type: 'porte', distanceMm: 500, largeurMm: 900, hauteurMm: 2100, allegeMm: 0, cote: 1, charniere: 'gauche' } });
  p = appliquer(p, { type: 'ajouterElement', element: { id: 'e1', etageId, symboleId: 'x', position: { x: 2000, y: 2000 }, rotationDeg: 0, hauteurCm: 100, murId: 'm2' } });
  const cles = [{ type: 'mur', id: 'm1' }, { type: 'mur', id: 'm2' }, { type: 'ouverture', id: 'o1' }, { type: 'element', id: 'e1' }] as const;
  const m = modeleDepuisSelection(p, [...cles], 'Ma pièce', 'perso-1');
  assert.ok(m);
  assert.deepEqual([m.largeurMm, m.profondeurMm], [2000, 2000]);
  assert.deepEqual(m.elements[0]?.position, { x: 1000, y: 1000 });
  const r = commandesModeleSauve(etageId, m, { x: 5000, y: 0 });
  let q = p;
  for (const c of r.commandes) q = appliquer(q, c);
  assert.equal(Object.keys(q.murs).length, 4);
  const el = q.elements[r.elements[0] as string];
  assert.deepEqual(el?.position, { x: 6000, y: 1000 });
  assert.equal(el?.murId, r.murs[1]);
  assert.equal(q.ouvertures[r.ouvertures[0] as string]?.murId, r.murs[0]);
});
