import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  annuler,
  appliquer,
  creerHistorique,
  ErreurCommande,
  executer,
  peutAnnuler,
  peutRefaire,
  refaire,
} from '../src/index.ts';
import { appliquerTout, element, mur, projetVide } from './helpers.ts';

test('ajouter un mur ne modifie pas le projet d\'origine (immuabilité)', () => {
  const p = projetVide();
  const p2 = appliquer(p, { type: 'ajouterMur', mur: mur('m1', 0, 0, 4000, 0) });
  assert.equal(Object.keys(p.murs).length, 0);
  assert.equal(Object.keys(p2.murs).length, 1);
});

test('refuse un mur sur un étage inconnu et les doublons', () => {
  const p = projetVide();
  assert.throws(
    () => appliquer(p, { type: 'ajouterMur', mur: { ...mur('m1', 0, 0, 1, 1), etageId: 'x' } }),
    ErreurCommande,
  );
  const p2 = appliquer(p, { type: 'ajouterMur', mur: mur('m1', 0, 0, 1, 1) });
  assert.throws(() => appliquer(p2, { type: 'ajouterMur', mur: mur('m1', 0, 0, 1, 1) }), ErreurCommande);
});

test('refuse un élément rattaché à un mur ou un circuit inexistant', () => {
  const p = projetVide();
  assert.throws(
    () => appliquer(p, { type: 'ajouterElement', element: element('e1', 'prise-double-2p-t', 0, 0, { murId: 'nope' }) }),
    ErreurCommande,
  );
  assert.throws(
    () => appliquer(p, { type: 'ajouterElement', element: element('e1', 'prise-double-2p-t', 0, 0, { circuitId: 'nope' }) }),
    ErreurCommande,
  );
});

test('affecter puis retirer un circuit', () => {
  const p = appliquerTout(projetVide(), [
    { type: 'creerCircuit', circuit: { id: 'c1', nom: 'Prises salon' } },
    { type: 'ajouterElement', element: element('e1', 'prise-double-2p-t', 0, 0) },
    { type: 'affecterCircuit', elementId: 'e1', circuitId: 'c1' },
  ]);
  assert.equal(p.elements['e1']?.circuitId, 'c1');
  const p2 = appliquer(p, { type: 'affecterCircuit', elementId: 'e1', circuitId: null });
  assert.equal(p2.elements['e1']?.circuitId, undefined);
});

test('un circuit doit avoir un nom', () => {
  assert.throws(
    () => appliquer(projetVide(), { type: 'creerCircuit', circuit: { id: 'c1', nom: '  ' } }),
    ErreurCommande,
  );
});

test('supprimer un élément supprime aussi les liaisons qui y sont attachées', () => {
  const p = appliquerTout(projetVide(), [
    { type: 'ajouterElement', element: element('b1', 'barrette-terre', 1000, 1000) },
    {
      type: 'ajouterLiaison',
      liaison: {
        id: 'l1',
        etageId: 'rdc',
        type: 'equipotentielle',
        de: { type: 'symbole', elementId: 'b1', pointId: 'borne-d' },
        vers: { type: 'libre', x: 3000, y: 1000 },
        via: [],
      },
    },
  ]);
  assert.equal(Object.keys(p.liaisons).length, 1);
  const p2 = appliquer(p, { type: 'supprimerElement', id: 'b1' });
  assert.equal(Object.keys(p2.liaisons).length, 0);
});

test('refuse une liaison vers un élément inexistant', () => {
  assert.throws(
    () =>
      appliquer(projetVide(), {
        type: 'ajouterLiaison',
        liaison: {
          id: 'l1',
          etageId: 'rdc',
          type: 'protection',
          de: { type: 'symbole', elementId: 'fantome', pointId: 'centre' },
          vers: { type: 'libre', x: 0, y: 0 },
          via: [],
        },
      }),
    ErreurCommande,
  );
});

test('annuler / refaire', () => {
  let h = creerHistorique(projetVide());
  assert.equal(peutAnnuler(h), false);
  h = executer(h, { type: 'ajouterMur', mur: mur('m1', 0, 0, 1000, 0) });
  h = executer(h, { type: 'ajouterMur', mur: mur('m2', 1000, 0, 1000, 1000) });
  assert.equal(Object.keys(h.present.murs).length, 2);
  h = annuler(h);
  assert.equal(Object.keys(h.present.murs).length, 1);
  assert.equal(peutRefaire(h), true);
  h = refaire(h);
  assert.equal(Object.keys(h.present.murs).length, 2);
  // une nouvelle commande vide le « futur »
  h = annuler(h);
  h = executer(h, { type: 'ajouterMur', mur: mur('m3', 0, 0, 5, 5) });
  assert.equal(peutRefaire(h), false);
});

test('commandes sérialisables : le résultat est identique après un aller-retour JSON', () => {
  const commandes = [
    { type: 'ajouterMur', mur: mur('m1', 0, 0, 4000, 0) },
    { type: 'nouvelleRevision' },
  ] as const;
  const direct = appliquerTout(projetVide(), [...commandes]);
  const viaJson = appliquerTout(projetVide(), JSON.parse(JSON.stringify(commandes)));
  assert.deepEqual(viaJson, direct);
});

test('supprimer un mur détache les éléments et garde les liaisons à leur place', () => {
  const p = appliquerTout(projetVide(), [
    { type: 'ajouterMur', mur: mur('m1', 0, 0, 4000, 0) },
    { type: 'ajouterElement', element: element('e1', 'prise-double-2p-t', 1000, 0, { murId: 'm1' }) },
    {
      type: 'ajouterLiaison',
      liaison: {
        id: 'l1',
        etageId: 'rdc',
        type: 'equipotentielle',
        de: { type: 'mur', murId: 'm1', t: 0.5 },
        vers: { type: 'libre', x: 2000, y: 1000 },
        via: [],
      },
    },
  ]);
  const p2 = appliquer(p, { type: 'supprimerMur', id: 'm1' });
  assert.equal(Object.keys(p2.murs).length, 0);
  assert.ok(p2.elements['e1'], "l'élément reste sur le plan");
  assert.equal(p2.elements['e1']?.murId, undefined);
  assert.deepEqual(p2.liaisons['l1']?.de, { type: 'libre', x: 2000, y: 0 });
  assert.throws(() => appliquer(p2, { type: 'supprimerMur', id: 'm1' }), ErreurCommande);
});

test('déplacer un élément : rattacher, détacher ou laisser le mur, et normaliser la rotation', () => {
  let p = appliquerTout(projetVide(), [
    { type: 'ajouterMur', mur: mur('m1', 0, 0, 4000, 0) },
    { type: 'ajouterElement', element: element('e1', 'prise-double-2p-t', 1000, 0, { murId: 'm1' }) },
  ]);
  p = appliquer(p, { type: 'deplacerElement', id: 'e1', position: { x: 1500, y: 0 } });
  assert.equal(p.elements['e1']?.murId, 'm1');
  p = appliquer(p, { type: 'deplacerElement', id: 'e1', position: { x: 1500, y: 900 }, murId: null, rotationDeg: -90 });
  assert.equal(p.elements['e1']?.murId, undefined);
  assert.equal(p.elements['e1']?.rotationDeg, 270);
  assert.throws(
    () => appliquer(p, { type: 'deplacerElement', id: 'e1', position: { x: 0, y: 0 }, murId: 'nope' }),
    ErreurCommande,
  );
});

test('modifier la hauteur et la rotation d\'un élément, avec contrôle des valeurs', () => {
  let p = appliquerTout(projetVide(), [
    { type: 'ajouterElement', element: element('e1', 'prise-double-2p-t', 0, 0) },
  ]);
  p = appliquer(p, { type: 'modifierElement', id: 'e1', patch: { hauteurCm: 105, rotationDeg: 450 } });
  assert.equal(p.elements['e1']?.hauteurCm, 105);
  assert.equal(p.elements['e1']?.rotationDeg, 90);
  assert.throws(() => appliquer(p, { type: 'modifierElement', id: 'e1', patch: { hauteurCm: -5 } }), ErreurCommande);
  assert.throws(() => appliquer(p, { type: 'modifierElement', id: 'e1', patch: { hauteurCm: NaN } }), ErreurCommande);
  assert.throws(() => appliquer(p, { type: 'modifierElement', id: 'nope', patch: {} }), ErreurCommande);
});

test('renommer un circuit ; un nom vide est refusé', () => {
  const p = appliquerTout(projetVide(), [{ type: 'creerCircuit', circuit: { id: 'c1', nom: 'Prises salon' } }]);
  const p2 = appliquer(p, { type: 'modifierCircuit', id: 'c1', patch: { nom: 'Circuit prise salon', protection: '16 A' } });
  assert.equal(p2.circuits['c1']?.nom, 'Circuit prise salon');
  assert.equal(p2.circuits['c1']?.protection, '16 A');
  assert.throws(() => appliquer(p, { type: 'modifierCircuit', id: 'c1', patch: { nom: ' ' } }), ErreurCommande);
  assert.throws(() => appliquer(p, { type: 'modifierCircuit', id: 'zzz', patch: { nom: 'x' } }), ErreurCommande);
});

test('supprimer un circuit détache ses éléments sans les supprimer', () => {
  const p = appliquerTout(projetVide(), [
    { type: 'creerCircuit', circuit: { id: 'c1', nom: 'Prises salon' } },
    { type: 'ajouterElement', element: element('e1', 'prise-double-2p-t', 0, 0) },
    { type: 'affecterCircuit', elementId: 'e1', circuitId: 'c1' },
    { type: 'supprimerCircuit', id: 'c1' },
  ]);
  assert.equal(Object.keys(p.circuits).length, 0);
  assert.ok(p.elements['e1']);
  assert.equal(p.elements['e1']?.circuitId, undefined);
  assert.throws(() => appliquer(p, { type: 'supprimerCircuit', id: 'c1' }), ErreurCommande);
});
