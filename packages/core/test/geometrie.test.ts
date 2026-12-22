import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  appliquer,
  cheminLiaison,
  extremiteDepuisAccroche,
  longueurLiaisonMm,
  pivoter,
  positionPointAccroche,
  projeterSurSegment,
  resoudreExtremite,
  trouverAccroche,
} from '../src/index.ts';
import type { Liaison } from '../src/index.ts';
import { appliquerTout, bib, element, mur, projetVide, proche } from './helpers.ts';

test('projection sur un segment', () => {
  const r = projeterSurSegment({ x: 500, y: 300 }, { x: 0, y: 0 }, { x: 1000, y: 0 });
  assert.ok(proche(r.t, 0.5));
  assert.ok(proche(r.distance, 300));
  const hors = projeterSurSegment({ x: -50, y: 0 }, { x: 0, y: 0 }, { x: 1000, y: 0 });
  assert.equal(hors.t, 0);
});

test('rotation de 90° d\'un point', () => {
  const r = pivoter({ x: 100, y: 0 }, 90);
  assert.ok(proche(r.x, 0) && proche(r.y, 100));
});

test('position d\'un point d\'accroche tient compte de la rotation', () => {
  const sym = bib.get('barrette-terre');
  assert.ok(sym);
  const el = element('b1', 'barrette-terre', 1000, 1000, { rotationDeg: 90 });
  const p = positionPointAccroche(el, sym, 'borne-d');
  assert.ok(proche(p.x, 1000) && proche(p.y, 1100));
  assert.throws(() => positionPointAccroche(el, sym, 'inconnu'));
});

const projetPlan = () =>
  appliquerTout(projetVide(), [
    { type: 'ajouterMur', mur: mur('m1', 0, 0, 4000, 0) },
    { type: 'ajouterElement', element: element('b1', 'barrette-terre', 2000, 0) },
  ]);

test('accrochage : le point d\'un symbole a priorité sur le mur', () => {
  const a = trouverAccroche(projetPlan(), bib, 'rdc', { x: 2090, y: 20 }, 150);
  assert.ok(a);
  assert.equal(a.cible.type, 'symbole');
  assert.ok(proche(a.point.x, 2100) && proche(a.point.y, 0));
});

test('accrochage : extrémité de mur puis milieu de mur', () => {
  const p = projetPlan();
  const ext = trouverAccroche(p, bib, 'rdc', { x: 30, y: 40 }, 150);
  assert.equal(ext?.cible.type, 'extremite_mur');
  const sur = trouverAccroche(p, bib, 'rdc', { x: 700, y: 60 }, 150);
  assert.equal(sur?.cible.type, 'mur');
  assert.ok(sur && proche(sur.point.x, 700) && proche(sur.point.y, 0));
});

test('accrochage : rien en dehors du rayon, et exclusion possible', () => {
  const p = projetPlan();
  assert.equal(trouverAccroche(p, bib, 'rdc', { x: 700, y: 500 }, 150), null);
  const sansBarrette = trouverAccroche(p, bib, 'rdc', { x: 2090, y: 20 }, 150, ['b1']);
  assert.equal(sansBarrette?.cible.type, 'mur');
});

test('une liaison accrochée suit le symbole et le mur quand ils bougent', () => {
  let p = projetPlan();
  const accrocheMur = trouverAccroche(p, bib, 'rdc', { x: 3500, y: 30 }, 150);
  const accrocheBarrette = trouverAccroche(p, bib, 'rdc', { x: 2110, y: 10 }, 150);
  assert.ok(accrocheMur && accrocheBarrette);
  const liaison: Liaison = {
    id: 'l1',
    etageId: 'rdc',
    type: 'equipotentielle',
    de: extremiteDepuisAccroche(accrocheBarrette),
    vers: extremiteDepuisAccroche(accrocheMur),
    via: [],
    sectionMm2: 6,
  };
  p = appliquer(p, { type: 'ajouterLiaison', liaison });
  assert.ok(proche(longueurLiaisonMm(p, bib, liaison), 1400));

  p = appliquer(p, { type: 'deplacerElement', id: 'b1', position: { x: 2000, y: 1000 } });
  const debut = resoudreExtremite(p, bib, liaison.de);
  assert.ok(proche(debut.x, 2100) && proche(debut.y, 1000));

  p = appliquer(p, { type: 'deplacerMur', id: 'm1', a: { x: 0, y: 500 }, b: { x: 4000, y: 500 } });
  const fin = resoudreExtremite(p, bib, liaison.vers);
  assert.ok(proche(fin.x, 3500) && proche(fin.y, 500));
  assert.equal(cheminLiaison(p, bib, liaison).length, 2);
});

test('la longueur d\'une liaison inclut les points intermédiaires', () => {
  const p = projetVide();
  const l: Liaison = {
    id: 'l1',
    etageId: 'rdc',
    type: 'conducteur_principal',
    de: { type: 'libre', x: 0, y: 0 },
    vers: { type: 'libre', x: 3000, y: 4000 },
    via: [{ x: 3000, y: 0 }],
  };
  assert.ok(proche(longueurLiaisonMm(p, bib, l), 7000));
});
