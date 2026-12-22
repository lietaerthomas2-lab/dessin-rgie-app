import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appliquerTout, bib, element, projetVide } from './helpers.ts';
import {
  appliquer,
  disposerUnifilaire,
  etiquettesElements,
  genererUnifilaire,
  lettreDepuisIndex,
  lettresCircuits,
  numerosPoints,
  PAGE_A4,
  prochainPoint,
  texteDifferentiel,
  texteDisjoncteur,
} from '../src/index.ts';

const largeurSymbole = () => 40;

function projetAvecCircuits() {
  return appliquerTout(projetVide(), [
    { type: 'creerCircuit', circuit: { id: 'c2', nom: 'Éclairage', disjoncteur: { poles: 2, courbe: 'C', calibreA: 10, pouvoirCoupureA: 4500 }, cable: 'VOB E ca 3G2,5' } },
    { type: 'creerCircuit', circuit: { id: 'c1', nom: 'Prises salon', protection: '16 A' } },
    { type: 'creerCircuit', circuit: { id: 'c3', nom: 'Vide' } },
    { type: 'ajouterElement', element: element('e1', 'prise-double-2p-t', 0, 0) },
    { type: 'ajouterElement', element: element('e2', 'prise-double-2p-t', 500, 0) },
    { type: 'ajouterElement', element: element('e3', 'prise-simple-2p-t', 900, 0) },
    { type: 'ajouterElement', element: element('e4', 'point-lumineux-plafond', 0, 900) },
    { type: 'ajouterElement', element: element('e5', 'interrupteur-simple', 0, 1500) },
    { type: 'ajouterElement', element: element('e6', 'interrupteur-simple', 0, 1800) },
    { type: 'ajouterElement', element: element('t1', 'prise-de-terre', 0, 2000) },
    { type: 'affecterCircuit', elementId: 'e1', circuitId: 'c1' },
    { type: 'affecterCircuit', elementId: 'e2', circuitId: 'c1' },
    { type: 'affecterCircuit', elementId: 'e3', circuitId: 'c1' },
    { type: 'affecterCircuit', elementId: 'e4', circuitId: 'c2', point: 1 },
    { type: 'affecterCircuit', elementId: 'e5', circuitId: 'c2', point: 1 },
  ]);
}

test('lettres : A, B… Z, AA ; lettre enregistrée respectée, jamais deux fois la même', () => {
  assert.equal(lettreDepuisIndex(0), 'A');
  assert.equal(lettreDepuisIndex(25), 'Z');
  assert.equal(lettreDepuisIndex(26), 'AA');
  const p = appliquerTout(projetVide(), [
    { type: 'creerCircuit', circuit: { id: 'a', nom: 'un' } },
    { type: 'creerCircuit', circuit: { id: 'b', nom: 'deux', lettre: 'A' } },
    { type: 'creerCircuit', circuit: { id: 'c', nom: 'trois', lettre: 'A' } },
  ]);
  const l = lettresCircuits(p);
  assert.equal(l.get('b'), 'A');
  assert.equal(new Set(l.values()).size, 3);
});

test('numéros de points : enregistrés, sinon suivants libres ; prochain point', () => {
  const p = projetAvecCircuits();
  const n = numerosPoints(p);
  assert.equal(n.get('e4'), 1);
  assert.equal(n.get('e5'), 1);
  assert.deepEqual(['e1', 'e2', 'e3'].map((id) => n.get(id)), [1, 2, 3]);
  assert.equal(prochainPoint(p, 'c1'), 4);
  assert.equal(prochainPoint(p, 'c3'), 1);
});

test('étiquettes « lettre + numéro » pour les symboles sur un circuit', () => {
  const e = etiquettesElements(projetAvecCircuits());
  assert.equal(e.get('e4'), `${lettresCircuits(projetAvecCircuits()).get('c2')}1`);
  assert.equal(e.get('e6'), undefined);
  assert.equal(e.get('t1'), undefined);
});

test('affecter un symbole à un circuit remet à zéro puis fixe son point ; le retirer efface le point', () => {
  const p = projetAvecCircuits();
  const p2 = appliquer(p, { type: 'affecterCircuit', elementId: 'e6', circuitId: 'c2', point: 2 });
  assert.equal(p2.elements['e6']?.point, 2);
  const p3 = appliquer(p2, { type: 'affecterCircuit', elementId: 'e6', circuitId: null });
  assert.equal(p3.elements['e6']?.point, undefined);
  assert.equal(p3.elements['e6']?.circuitId, undefined);
});

test('unifilaire : branches par lettre, lignes numérotées, commandes avant charges', () => {
  const u = genererUnifilaire(projetAvecCircuits(), bib);
  const ordre = u.branches.map((b) => b.lettre);
  assert.deepEqual(ordre, [...ordre].sort());
  const eclairage = u.branches.find((b) => b.nom === 'Éclairage');
  assert.equal(eclairage?.protection, '2P - C 10A');
  assert.equal(eclairage?.pouvoirCoupureA, 4500);
  assert.equal(eclairage?.cable, 'VOB E ca 3G2,5');
  assert.equal(eclairage?.lignes.length, 1);
  assert.deepEqual(eclairage?.lignes[0]?.symboles.map((s) => s.role), ['commande', 'charge']);
  const prises = u.branches.find((b) => b.nom === 'Prises salon');
  assert.equal(prises?.protection, '16 A');          // ancien texte libre
  assert.deepEqual(prises?.lignes.map((l) => l.numero), [1, 2, 3]);
  assert.deepEqual(u.branches.find((b) => b.nom === 'Vide')?.lignes, []);
});

test('plusieurs exemplaires du même symbole sur une ligne sont regroupés (x6)', () => {
  const p = appliquerTout(projetVide(), [
    { type: 'creerCircuit', circuit: { id: 'c', nom: 'Spots' } },
    ...[1, 2, 3].flatMap((i) => [
      { type: 'ajouterElement' as const, element: element(`s${i}`, 'spot-encastre', i * 300, 0) },
      { type: 'affecterCircuit' as const, elementId: `s${i}`, circuitId: 'c', point: 1 },
    ]),
  ]);
  const ligne = genererUnifilaire(p, bib).branches[0]?.lignes[0];
  assert.equal(ligne?.symboles.length, 1);
  assert.equal(ligne?.symboles[0]?.quantite, 3);
});

test('symboles sans circuit signalés ; la terre est exclue', () => {
  const u = genererUnifilaire(projetAvecCircuits(), bib);
  assert.deepEqual(u.sansCircuit.map((c) => c.symboleId), ['interrupteur-simple']);
});

test('textes de protection', () => {
  assert.equal(texteDisjoncteur({ poles: 2, courbe: 'C', calibreA: 32, pouvoirCoupureA: 10000 }), '2P - C 32A');
  assert.deepEqual(texteDifferentiel({ id: 'd1', type: 'A', sensibiliteMa: 30, calibreA: 40, poles: 2, pouvoirCoupureA: 3000 }), {
    type: 'Type A - Δ30mA',
    coupure: '3000',
    calibre: '2P - 40A',
  });
});

test('mise en page : une seule page quand ça tient, arrivée sur la première page', () => {
  const d = disposerUnifilaire(genererUnifilaire(projetAvecCircuits(), bib), { largeurSymbole });
  assert.equal(d.pages.length, 1);
  const page = d.pages[0];
  assert.ok(page?.avecArrivee);
  assert.equal(page?.branches.length, 3);
  const xs = page?.branches.map((b) => b.x) ?? [];
  assert.deepEqual(xs, [...xs].sort((a, b) => a - b));
  for (const b of page?.branches ?? []) {
    assert.equal(b.yLignes.length, b.lignes.length);
    assert.ok(b.yLignes.every((y) => y < PAGE_A4.yBarre));
  }
});

test('mise en page : beaucoup de circuits => plusieurs pages, rien ne dépasse du cadre', () => {
  const commandes = Array.from({ length: 24 }, (_, i) => ({
    type: 'creerCircuit' as const,
    circuit: { id: `c${i}`, nom: `Circuit ${i}` },
  }));
  const p = appliquerTout(projetVide(), commandes);
  const d = disposerUnifilaire(genererUnifilaire(p, bib), { largeurSymbole });
  assert.ok(d.pages.length >= 2);
  assert.equal(d.pages.flatMap((pg) => pg.branches).length, 24);
  assert.ok(!d.pages[1]?.avecArrivee);
  for (const pg of d.pages) for (const b of pg.branches) assert.ok(b.x < PAGE_A4.xFin && b.x > PAGE_A4.cadre);
});

test('mise en page : les lignes se resserrent pour que les très longs circuits tiennent dans la page', () => {
  const cmd = Array.from({ length: 25 }, (_, i) => [
    { type: 'ajouterElement' as const, element: element(`e${i}`, 'prise-simple-2p-t', i * 300, 0) },
    { type: 'affecterCircuit' as const, elementId: `e${i}`, circuitId: 'c', point: i + 1 },
  ]).flat();
  const p = appliquerTout(projetVide(), [{ type: 'creerCircuit', circuit: { id: 'c', nom: 'Long' } }, ...cmd]);
  const d = disposerUnifilaire(genererUnifilaire(p, bib), { largeurSymbole });
  assert.ok(d.pasLigne < PAGE_A4.pasLigneMax);
  const ys = d.pages[0]?.branches[0]?.yLignes ?? [];
  assert.ok(Math.min(...ys) >= PAGE_A4.margeHaut - 1);
});

test('chaîne d\'arrivée : disjoncteur général, compteur, différentiels, dans l\'ordre et sans chevauchement', () => {
  const p = appliquer(projetVide(), {
    type: 'modifierInfos',
    patch: {
      tableau: {
        nom: 'TGBT',
        disjoncteurGeneral: { poles: 2, courbe: 'C', calibreA: 32, pouvoirCoupureA: 10000 },
        cableAmont: 'VOB E ca 2x10',
        cableCompteur: 'XVB E ca 4x10',
        differentiels: [
          { id: 'd1', type: 'A', sensibiliteMa: 300, calibreA: 40, poles: 2, pouvoirCoupureA: 10000 },
          { id: 'd2', type: 'A', sensibiliteMa: 30, calibreA: 40, poles: 2, pouvoirCoupureA: 3000 },
        ],
      },
    },
  });
  const arr = disposerUnifilaire(genererUnifilaire(p, bib), { largeurSymbole }).pages[0]?.arrivee ?? [];
  assert.deepEqual(arr.map((e) => e.kind), ['disjoncteur', 'cable', 'compteur', 'cable']);
  for (let i = 1; i < arr.length; i += 1) assert.ok((arr[i]?.x ?? 0) >= (arr[i - 1]?.x ?? 0) + (arr[i - 1]?.largeur ?? 0));
});

test('projet sans circuit : mise en page valide', () => {
  const d = disposerUnifilaire(genererUnifilaire(projetVide(), bib), { largeurSymbole });
  assert.equal(d.pages.length, 1);
  assert.equal(d.pages[0]?.branches.length, 0);
});

test('pose du câble : dans une paroi par défaut, libellé selon le mode', async () => {
  const { libellePose } = await import('../src/index.ts');
  assert.equal(libellePose({ mode: 'sur-paroi', conduit: true }), 'Sur une paroi dans un conduit');
  assert.equal(libellePose({ mode: 'aerien' }), 'Aérien');
});
