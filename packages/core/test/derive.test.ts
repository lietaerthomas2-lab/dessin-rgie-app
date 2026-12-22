import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  construireBibliotheque,
  construireCartouche,
  elementsSansCircuit,
  genererLegende,
  genererMateriel,
  listeCircuits,
} from '../src/index.ts';
import { appliquerTout, bib, element, mur, projetVide } from './helpers.ts';

const projetExemple = () =>
  appliquerTout(projetVide(), [
    { type: 'creerCircuit', circuit: { id: 'c1', nom: 'Prises salon', protection: '16 A', sectionMm2: 2.5 } },
    { type: 'creerCircuit', circuit: { id: 'c2', nom: 'Éclairage cuisine' } },
    { type: 'ajouterMur', mur: mur('m1', 0, 0, 4000, 0) },
    { type: 'ajouterElement', element: element('e1', 'prise-double-2p-t', 500, 0, { circuitId: 'c1' }) },
    { type: 'ajouterElement', element: element('e2', 'prise-double-2p-t', 1500, 0, { circuitId: 'c1' }) },
    { type: 'ajouterElement', element: element('e3', 'point-lumineux-plafond', 2500, 1000, { circuitId: 'c2', hauteurCm: 250 }) },
    { type: 'ajouterElement', element: element('e4', 'interrupteur-simple', 3000, 0) },
    { type: 'ajouterElement', element: element('b1', 'barrette-terre', 3500, 0) },
    {
      type: 'ajouterLiaison',
      liaison: {
        id: 'l1',
        etageId: 'rdc',
        type: 'equipotentielle',
        de: { type: 'symbole', elementId: 'b1', pointId: 'borne-g' },
        vers: { type: 'libre', x: 3400, y: 2000 },
        via: [],
        sectionMm2: 6,
      },
    },
  ]);

test('la légende ne contient que les symboles présents, avec leur quantité', () => {
  const leg = genererLegende(projetExemple(), bib);
  const ids = leg.map((l) => l.symboleId).sort();
  assert.deepEqual(ids, ['barrette-terre', 'interrupteur-simple', 'point-lumineux-plafond', 'prise-double-2p-t']);
  assert.equal(leg.find((l) => l.symboleId === 'prise-double-2p-t')?.quantite, 2);
  assert.equal(leg.some((l) => l.symboleId === 'prise-de-terre'), false);
});

test('la légende signale un symbole absent de la bibliothèque au lieu de l\'omettre', () => {
  const leg = genererLegende(projetExemple(), construireBibliotheque([]));
  assert.ok(leg.length > 0 && leg.every((l) => l.inconnu));
});

test('liste des circuits avec le nombre d\'éléments, triée par nom', () => {
  const l = listeCircuits(projetExemple());
  assert.deepEqual(l.map((x) => x.nom), ['Éclairage cuisine', 'Prises salon']);
  assert.equal(l.find((x) => x.nom === 'Prises salon')?.nbElements, 2);
  assert.equal(l.find((x) => x.nom === 'Prises salon')?.protection, '16 A');
});

test('éléments sans circuit détectés', () => {
  const ids = elementsSansCircuit(projetExemple()).map((e) => e.id).sort();
  assert.deepEqual(ids, ['b1', 'e4']);
});

test('liste du matériel : pièces comptées et conducteurs en mètres', () => {
  const m = genererMateriel(projetExemple(), bib);
  const prises = m.find((x) => x.designation === 'Prise double 2P+T');
  assert.equal(prises?.quantite, 2);
  assert.equal(prises?.unite, 'pc');
  const liaison = m.find((x) => x.designation.startsWith('Liaison équipotentielle'));
  assert.equal(liaison?.unite, 'm');
  assert.equal(liaison?.designation, 'Liaison équipotentielle 6 mm²');
  // borne-g de la barrette en (3400, 0) -> (3400, 2000) = 2,0 m
  assert.equal(liaison?.quantite, 2);
});

test('cartouche : champs automatiques et infos projet', () => {
  let p = projetExemple();
  p = appliquerTout(p, [
    {
      type: 'modifierInfos',
      patch: {
        client: { nom: 'M. Dupont', adresse: 'Gent' },
        dessinateur: { nom: 'Mon entreprise' },
        controleur: { nom: 'Contrôleur', organisme: 'Organisme agréé' },
        installation: { numeroCompteur: '12345', amperageA: 40, tension: 'tri_3x400_n' },
      },
    },
  ]);
  const c = construireCartouche(p, { page: 2, total: 7, date: new Date(2026, 11, 19) });
  assert.equal(c.page, '2/7');
  assert.equal(c.date, '19/12/2026');
  assert.equal(c.version, 'v1');
  assert.equal(c.numeroCompteur, '12345');
  assert.equal(c.amperage, '40 A');
  assert.equal(c.tension, 'Triphasé 3×400 V + N');
  assert.equal(c.client.nom, 'M. Dupont');

  const p2 = appliquerTout(p, [{ type: 'nouvelleRevision' }]);
  assert.equal(construireCartouche(p2, { page: 1, total: 1, date: new Date() }).version, 'v2');
});
