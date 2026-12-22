import { test } from 'node:test';
import assert from 'node:assert/strict';
import { genererId, validerProjet } from '../src/index.ts';
import { appliquerTout, element, mur, projetVide } from './helpers.ts';

const projetComplet = () =>
  appliquerTout(projetVide(), [
    { type: 'creerCircuit', circuit: { id: 'c1', nom: 'Prises salon' } },
    { type: 'ajouterMur', mur: mur('m1', 0, 0, 4000, 0) },
    { type: 'ajouterElement', element: element('e1', 'prise-double-2p-t', 500, 0, { murId: 'm1', circuitId: 'c1' }) },
    {
      type: 'ajouterLiaison',
      liaison: {
        id: 'l1', etageId: 'rdc', type: 'protection',
        de: { type: 'symbole', elementId: 'e1', pointId: 'centre' },
        vers: { type: 'mur', murId: 'm1', t: 0.5 }, via: [],
      },
    },
  ]);

test('un projet valide survit à un aller-retour JSON', () => {
  const p = projetComplet();
  const r = validerProjet(JSON.parse(JSON.stringify(p)));
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.projet, p);
});

test('un projet vide est valide', () => {
  assert.ok(validerProjet(JSON.parse(JSON.stringify(projetVide()))).ok);
});

test('rejette ce qui n\'est pas un projet', () => {
  for (const mauvais of [null, 42, 'x', [], {}, { schemaVersion: 2 }]) {
    assert.equal(validerProjet(mauvais).ok, false);
  }
});

test('rejette les références orphelines', () => {
  const base = JSON.parse(JSON.stringify(projetComplet()));
  const sansMur = structuredClone(base);
  delete sansMur.murs.m1;
  const r = validerProjet(sansMur);
  assert.equal(r.ok, false);
  if (!r.ok) assert.ok(r.erreurs.some((e) => e.includes('mur inconnu')));

  const mauvaisCircuit = structuredClone(base);
  mauvaisCircuit.elements.e1.circuitId = 'fantome';
  assert.equal(validerProjet(mauvaisCircuit).ok, false);

  const mauvaiseTension = structuredClone(base);
  mauvaiseTension.infos.installation.tension = '12V';
  assert.equal(validerProjet(mauvaiseTension).ok, false);
});

test('genererId fonctionne même sans crypto (http hors localhost)', () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'crypto');
  Object.defineProperty(globalThis, 'crypto', { value: undefined, configurable: true });
  try {
    const a = genererId('mur');
    const b = genererId('mur');
    assert.match(a, /^mur-[0-9a-f]{8}$/);
    assert.notEqual(a, b);
  } finally {
    if (original) Object.defineProperty(globalThis, 'crypto', original);
  }
});

test('ancien projet : symboles renommés, symbole supprimé retiré', () => {
  const p = appliquerTout(projetVide(), [
    { type: 'ajouterElement', element: element('a', 'hublot', 0, 0) },
    { type: 'ajouterElement', element: element('b', 'luminaire-caisson', 100, 0) },
    { type: 'ajouterElement', element: element('c', 'point-lumineux-detecteur', 200, 0) },
  ]);
  const r = validerProjet(JSON.parse(JSON.stringify(p)));
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.projet.elements.a?.symboleId, 'bouton-poussoir');
  assert.equal(r.projet.elements.b?.symboleId, 'extracteur-air');
  assert.equal(r.projet.elements.c, undefined);
});
