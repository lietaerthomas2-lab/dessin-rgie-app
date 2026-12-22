import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appliquerTout, bib, element, projetVide } from './helpers.ts';
import { analyserTerre, appliquer, ErreurCommande, liaisonsTerre } from '../src/index.ts';
import type { Liaison } from '../src/index.ts';

const principal: Liaison = {
  id: 'l1',
  etageId: 'rdc',
  type: 'conducteur_principal',
  de: { type: 'symbole', elementId: 'pt', pointId: 'raccord' },
  vers: { type: 'symbole', elementId: 'bt', pointId: 'borne-g' },
  via: [{ x: 2000, y: 3000 }],
};

const base = () =>
  appliquerTout(projetVide(), [
    { type: 'ajouterElement', element: element('pt', 'prise-de-terre', 0, 3000) },
    { type: 'ajouterElement', element: element('bt', 'barrette-terre', 4000, 3000) },
  ]);

test('schéma de terre vide : on signale ce qui manque', () => {
  const a = analyserTerre(projetVide(), bib);
  assert.ok(a.avertissements.some((t) => t.includes('prise de terre')));
  assert.ok(a.avertissements.some((t) => t.includes('barrette')));
});

test('prise + barrette sans conducteur, puis avec : les avertissements suivent', () => {
  const sans = analyserTerre(base(), bib);
  assert.equal(sans.prises.length, 1);
  assert.equal(sans.barrettes.length, 1);
  assert.ok(sans.avertissements.some((t) => t.includes('conducteur principal')));
  const avec = appliquer(base(), { type: 'ajouterLiaison', liaison: principal });
  assert.ok(avec.liaisons.l1 !== undefined);
  const a = analyserTerre(avec, bib);
  assert.ok(!a.avertissements.some((t) => t.includes('reliée à aucun')));
  assert.ok(a.avertissements.some((t) => t.includes('section')));
});

test('modifier une liaison : section, masse reliée, tracé ; effacer la masse', () => {
  let p = appliquer(base(), { type: 'ajouterLiaison', liaison: principal });
  p = appliquer(p, { type: 'modifierLiaison', id: 'l1', patch: { sectionMm2: 16, cible: ' Terre ', via: [{ x: 1000, y: 1000 }] } });
  assert.equal(p.liaisons.l1?.sectionMm2, 16);
  assert.equal(p.liaisons.l1?.cible, 'Terre');
  assert.deepEqual(p.liaisons.l1?.via, [{ x: 1000, y: 1000 }]);
  p = appliquer(p, { type: 'modifierLiaison', id: 'l1', patch: { cible: null, sectionMm2: null } });
  assert.equal(p.liaisons.l1?.cible, undefined);
  assert.equal(p.liaisons.l1?.sectionMm2, undefined);
  assert.throws(() => appliquer(p, { type: 'modifierLiaison', id: 'l1', patch: { sectionMm2: -2 } }), ErreurCommande);
  assert.throws(() => appliquer(p, { type: 'modifierLiaison', id: 'zz', patch: {} }), ErreurCommande);
});

test('supprimer une liaison ; supprimer le symbole supprime ses liaisons', () => {
  let p = appliquer(base(), { type: 'ajouterLiaison', liaison: principal });
  const q = appliquer(p, { type: 'supprimerLiaison', id: 'l1' });
  assert.equal(Object.keys(q.liaisons).length, 0);
  assert.throws(() => appliquer(q, { type: 'supprimerLiaison', id: 'l1' }), ErreurCommande);
  p = appliquer(p, { type: 'supprimerElement', id: 'bt' });
  assert.equal(Object.keys(p.liaisons).length, 0);
});

test('liaisonsTerre : longueur du tracé, étiquette « section — masse », tri conducteur principal d’abord', () => {
  let p = appliquer(base(), { type: 'ajouterLiaison', liaison: { ...principal, sectionMm2: 16 } });
  p = appliquer(p, {
    type: 'ajouterLiaison',
    liaison: { id: 'l0', etageId: 'rdc', type: 'equipotentielle', de: { type: 'symbole', elementId: 'bt', pointId: 'borne-d' }, vers: { type: 'libre', x: 5000, y: 3000 }, via: [], cible: "Conduite d'eau", sectionMm2: 6 },
  });
  const l = liaisonsTerre(p, bib, 'rdc');
  assert.equal(l[0]?.liaison.id, 'l1');
  assert.equal(l[0]?.etiquette, '16 mm²');
  assert.equal(l[1]?.etiquette, "6 mm² — Conduite d'eau");
  assert.ok((l[0]?.longueurMm ?? 0) > 3800);
  assert.equal(liaisonsTerre(p, bib, 'autre').length, 0);
});
