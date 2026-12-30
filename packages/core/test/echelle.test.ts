import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appliquer, boiteDuGroupe, commandesTransformerGroupe, homothetie } from '../src/index.ts';
import { appliquerTout, element, mur, projetVide } from './helpers.ts';

test('mise à l\'échelle d\'une sélection : murs et positions ×2 autour d\'un coin, escalier agrandi', () => {
  const base = projetVide();
  const etageId = Object.keys(base.etages)[0] ?? '';
  const p = appliquerTout(base, [
    { type: 'ajouterMur', mur: mur('m1', 1000, 1000, 3000, 1000) },
    { type: 'ajouterElement', element: element('e1', 'prise-simple', 2000, 1500) },
    { type: 'ajouterEscalier', escalier: { id: 's1', etageId, position: { x: 1500, y: 2000 }, rotationDeg: 0, largeurMm: 900, longueurMm: 2000, nbMarches: 10 } },
  ]);
  const cles = [{ type: 'mur' as const, id: 'm1' }, { type: 'element' as const, id: 'e1' }, { type: 'escalier' as const, id: 's1' }];
  const boite = boiteDuGroupe(p, cles);
  assert.deepEqual(boite, { min: { x: 1000, y: 1000 }, max: { x: 3000, y: 2000 } });
  const cmds = commandesTransformerGroupe(p, cles, homothetie(boite!.min, 2), 0, 2);
  const q = cmds.reduce(appliquer, p);
  assert.deepEqual(q.murs.m1?.b, { x: 5000, y: 1000 });
  assert.deepEqual(q.elements.e1?.position, { x: 3000, y: 2000 });
  assert.deepEqual(q.escaliers.s1?.position, { x: 2000, y: 3000 });
  assert.equal(q.escaliers.s1?.largeurMm, 1800);
  assert.equal(q.escaliers.s1?.longueurMm, 4000);
});
