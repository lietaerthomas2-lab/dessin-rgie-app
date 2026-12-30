import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appliquerTout, bib, element, projetVide } from './helpers.ts';
import {
  appliquer,
  cibleUnifilaire,
  disposerUnifilaire,
  ErreurCommande,
  genererUnifilaire,
  liensCommande,
  numerosPoints,
  PAGE_A4,
} from '../src/index.ts';

function base() {
  return appliquerTout(projetVide(), [
    { type: 'creerCircuit', circuit: { id: 'c1', nom: 'Éclairage salon' } },
    { type: 'creerCircuit', circuit: { id: 'c2', nom: 'Prises' } },
    { type: 'ajouterElement', element: element('sw', 'interrupteur-simple', 0, 0) },
    { type: 'ajouterElement', element: element('sw2', 'interrupteur-va-et-vient', 400, 0) },
    { type: 'ajouterElement', element: element('l1', 'point-lumineux-plafond', 0, 900) },
    { type: 'ajouterElement', element: element('l2', 'point-lumineux-plafond', 600, 900) },
    { type: 'ajouterElement', element: element('p1', 'prise-simple-2p-t', 900, 0) },
  ]);
}

test('lier : la lampe rejoint le circuit et la ligne de l’interrupteur', () => {
  let p = appliquerTout(base(), [
    { type: 'affecterCircuit', elementId: 'sw', circuitId: 'c1', point: 3 },
    { type: 'lierElements', commandeId: 'sw', chargeId: 'l1' },
  ]);
  assert.equal(p.elements.l1?.circuitId, 'c1');
  assert.equal(p.elements.l1?.point, 1); // numéros compacts : la seule ligne du circuit est la 1
  assert.deepEqual(liensCommande(p, bib).map((l) => [l.commandeId, l.chargeId, l.numero]), [['sw', 'l1', 1]]);
  // sur l'unifilaire : une seule ligne avec l'interrupteur puis la lampe
  const b = genererUnifilaire(p, bib).branches.find((x) => x.circuitId === 'c1');
  assert.equal(b?.lignes.length, 1);
  assert.deepEqual(b?.lignes[0]?.symboles.map((s) => s.symboleId), ['interrupteur-simple', 'point-lumineux-plafond']);
  assert.deepEqual(b?.lignes[0]?.symboles[1]?.elementIds, ['l1']);
  // une seconde lampe sur le même interrupteur
  p = appliquer(p, { type: 'lierElements', commandeId: 'sw', chargeId: 'l2' });
  assert.equal(liensCommande(p, bib).length, 2);
});

test('lier : va-et-vient = deux interrupteurs liés à la même lampe', () => {
  const p = appliquerTout(base(), [
    { type: 'affecterCircuit', elementId: 'sw', circuitId: 'c1', point: 1 },
    { type: 'lierElements', commandeId: 'sw', chargeId: 'l1' },
    { type: 'lierElements', commandeId: 'sw2', chargeId: 'l1' },
  ]);
  const liens = liensCommande(p, bib);
  assert.equal(liens.length, 2);
  assert.ok(liens.every((l) => l.chargeId === 'l1' && l.numero === 1));
});

test('lier : sans circuit → erreur ; avec la lampe seule sur un circuit, l’interrupteur la rejoint', () => {
  assert.throws(() => appliquer(base(), { type: 'lierElements', commandeId: 'sw', chargeId: 'l1' }), ErreurCommande);
  const p = appliquerTout(base(), [
    { type: 'affecterCircuit', elementId: 'l1', circuitId: 'c2', point: 5 },
    { type: 'lierElements', commandeId: 'sw', chargeId: 'l1' },
  ]);
  assert.equal(p.elements.sw?.circuitId, 'c2');
  assert.equal(p.elements.sw?.point, 1);
  assert.throws(() => appliquer(p, { type: 'lierElements', commandeId: 'sw', chargeId: 'sw' }), ErreurCommande);
  assert.throws(() => appliquer(p, { type: 'lierElements', commandeId: 'nope', chargeId: 'l1' }), ErreurCommande);
});

test('délier : nouvelle ligne du même circuit ; déjà seul → erreur', () => {
  let p = appliquerTout(base(), [
    { type: 'affecterCircuit', elementId: 'sw', circuitId: 'c1', point: 1 },
    { type: 'lierElements', commandeId: 'sw', chargeId: 'l1' },
  ]);
  p = appliquer(p, { type: 'delierElement', id: 'l1' });
  assert.equal(p.elements.l1?.circuitId, 'c1');
  assert.equal(p.elements.l1?.point, 2);
  assert.equal(liensCommande(p, bib).length, 0);
  assert.throws(() => appliquer(p, { type: 'delierElement', id: 'l1' }), ErreurCommande);
  assert.throws(() => appliquer(p, { type: 'delierElement', id: 'p1' }), ErreurCommande);
});

test('changerSymbole : garde position, circuit et ligne ; lot = une seule étape d’annulation', () => {
  const p0 = appliquerTout(base(), [{ type: 'affecterCircuit', elementId: 'p1', circuitId: 'c2', point: 4 }]);
  const p = appliquer(p0, { type: 'changerSymbole', id: 'p1', symboleId: 'prise-double-2p-t', hauteurCm: 30 });
  assert.equal(p.elements.p1?.symboleId, 'prise-double-2p-t');
  assert.deepEqual(p.elements.p1?.position, { x: 900, y: 0 });
  assert.equal(p.elements.p1?.circuitId, 'c2');
  assert.equal(p.elements.p1?.point, 1);
  assert.throws(() => appliquer(p0, { type: 'changerSymbole', id: 'zz', symboleId: 'x' }), ErreurCommande);
  assert.throws(() => appliquer(p0, { type: 'changerSymbole', id: 'p1', symboleId: '' }), ErreurCommande);
  const lot = appliquer(p0, {
    type: 'lot',
    commandes: [
      { type: 'affecterCircuit', elementId: 'l1', circuitId: 'c1', point: 1 },
      { type: 'affecterCircuit', elementId: 'l2', circuitId: 'c1', point: 1 },
    ],
  });
  assert.equal(lot.elements.l2?.point, 1);
  // une commande invalide dans le lot ne laisse rien de moitié appliqué : le projet d'origine reste intact
  assert.throws(() => appliquer(p0, { type: 'lot', commandes: [{ type: 'affecterCircuit', elementId: 'l1', circuitId: 'c1' }, { type: 'supprimerElement', id: 'zz' }] }), ErreurCommande);
  assert.equal(p0.elements.l1?.circuitId, undefined);
});

test('à placer : le premier déplacement retire le drapeau', () => {
  const p = appliquerTout(base(), [
    { type: 'ajouterElement', element: element('n1', 'prise-simple-2p-t', 100, 100, { aPlacer: true }) },
  ]);
  assert.equal(p.elements.n1?.aPlacer, true);
  const q = appliquer(p, { type: 'deplacerElement', id: 'n1', position: { x: 5, y: 6 } });
  assert.equal(q.elements.n1?.aPlacer, undefined);
  assert.deepEqual(q.elements.n1?.position, { x: 5, y: 6 });
});

test('cibleUnifilaire : colonne, ligne la plus proche, sinon nouvelle ligne', () => {
  const p = appliquerTout(base(), [
    { type: 'affecterCircuit', elementId: 'sw', circuitId: 'c1', point: 1 },
    { type: 'affecterCircuit', elementId: 'l1', circuitId: 'c1', point: 2 },
    { type: 'affecterCircuit', elementId: 'p1', circuitId: 'c2', point: 1 },
  ]);
  const d = disposerUnifilaire(genererUnifilaire(p, bib), { largeurSymbole: () => 40 });
  const page = d.pages[0]!;
  const [b1, b2] = page.branches;
  assert.ok(b1 && b2);
  const y1 = b1.yLignes[0]!;
  const y2 = b1.yLignes[1]!;
  assert.deepEqual(cibleUnifilaire(page, b1.x + 5, y1 + 2, d.pasLigne), { circuitId: 'c1', numero: 1 });
  assert.deepEqual(cibleUnifilaire(page, b1.x + 5, y2, d.pasLigne), { circuitId: 'c1', numero: 2 });
  // au-dessus de la dernière ligne : nouvelle ligne
  assert.deepEqual(cibleUnifilaire(page, b1.x, y2 - 100, d.pasLigne), { circuitId: 'c1', numero: null });
  assert.equal(cibleUnifilaire(page, b2.x, b2.yLignes[0]!, d.pasLigne)?.circuitId, 'c2');
  // hors de toute colonne, ou sous le jeu de barres
  assert.equal(cibleUnifilaire(page, 5, 100, d.pasLigne), null);
  assert.equal(cibleUnifilaire(page, b1.x, PAGE_A4.yBarre + 60, d.pasLigne), null);
  assert.ok(numerosPoints(p).size > 0);
});
