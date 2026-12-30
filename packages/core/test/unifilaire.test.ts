import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appliquerTout, bib, element, projetVide } from './helpers.ts';
import {
  appliquer,
  disposerArrivee,
  TABLEAU_PAR_DEFAUT,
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

test('chaîne d\'arrivée : câble, disjoncteur général, compteur, câble, dans l\'ordre et sans chevauchement', () => {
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
  assert.deepEqual(arr.map((e) => e.kind), ['cable', 'disjoncteur', 'compteur', 'cable']);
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

test('double allumage : les lampes sont empilées dans une colonne après la fourche', async () => {
  const { indexFourche, positionsLigne, LARGEUR_FOURCHE } = await import('../src/index.ts');
  const mk = (symboleId: string, role: 'commande' | 'charge', quantite = 1) => ({ symboleId, nom: symboleId, quantite, role, sansDessin: false, elementIds: [] });
  const ligne = { numero: 1, symboles: [mk('commutateur-double-allumage', 'commande'), mk('point-lumineux-plafond', 'charge', 2)] };
  assert.equal(indexFourche(ligne), 1);
  const { xs, fin } = positionsLigne(ligne, 100, () => 40);
  assert.deepEqual(xs, [100, 140 + LARGEUR_FOURCHE]);
  assert.equal(fin, 140 + LARGEUR_FOURCHE + 40);
  // une seule lampe : pas de fourche
  assert.equal(indexFourche({ numero: 1, symboles: [mk('commutateur-double-allumage', 'commande'), mk('point-lumineux-plafond', 'charge')] }), -1);
  // un interrupteur simple n'en fait pas une
  assert.equal(indexFourche({ numero: 1, symboles: [mk('interrupteur-simple', 'commande'), mk('point-lumineux-plafond', 'charge', 2)] }), -1);
});

test('numérotation des lignes : toujours 1, 2, 3… sans trou, dans l’ordre', async () => {
  const { appliquer, creerProjetVide, numerosPoints } = await import('../src/index.ts');
  let p = creerProjetVide();
  const etageId = Object.keys(p.etages)[0] as string;
  p = appliquer(p, { type: 'creerCircuit', circuit: { id: 'c1', nom: 'Prises' } });
  for (const id of ['a', 'b', 'c', 'd']) p = appliquer(p, { type: 'ajouterElement', element: { id, etageId, symboleId: 'prise-simple-2p-t', position: { x: 0, y: 0 }, rotationDeg: 0, hauteurCm: 30 } });
  // on affecte avec des numéros « troués »
  for (const [id, point] of [['a', 4], ['b', 7], ['c', 9]] as const) p = appliquer(p, { type: 'affecterCircuit', elementId: id, circuitId: 'c1', point } as never);
  const n = (id: string) => numerosPoints(p).get(id);
  assert.deepEqual([n('a'), n('b'), n('c')], [1, 2, 3]);
  assert.deepEqual([p.elements['a']?.point, p.elements['b']?.point, p.elements['c']?.point], [1, 2, 3]);
  // suppression de la ligne 2 : les suivantes remontent
  p = appliquer(p, { type: 'supprimerElement', id: 'b' } as never);
  assert.deepEqual([n('a'), n('c')], [1, 2]);
  // nouvel élément : prend la ligne suivante
  p = appliquer(p, { type: 'affecterCircuit', elementId: 'd', circuitId: 'c1' } as never);
  assert.equal(n('d'), 3);
});

test('double allumage l’un après l’autre : les lignes sont espacées pour que les lampes ne se chevauchent pas', async () => {
  const { decalagesLignes, ecartFourche } = await import('../src/index.ts');
  const mk = (symboleId: string, role: 'commande' | 'charge', quantite = 1) => ({ symboleId, nom: symboleId, quantite, role, sansDessin: false, elementIds: [] });
  const fourche = (n: number) => ({ numero: n, symboles: [mk('commutateur-double-allumage', 'commande'), mk('point-lumineux-plafond', 'charge', 2)] });
  const simple = (n: number) => ({ numero: n, symboles: [mk('prise-simple-2p-t', 'charge')] });
  const pas = 34;
  const d = decalagesLignes([fourche(1), fourche(2)], pas);
  // les lampes de la ligne 1 (axe + écart + 9) et de la ligne 2 (axe - écart - 9) ne se touchent pas
  assert.ok(d[1]! - d[0]! >= 2 * (ecartFourche(pas) + 9), `${d}`);
  // sans fourche : pas inchangé
  assert.deepEqual(decalagesLignes([simple(1), simple(2), simple(3)], pas), [0, pas, 2 * pas]);
});

test('chaîne d\'arrivée : le différentiel général (300 mA) vient après le câble qui suit le compteur', () => {
  const p = appliquer(projetVide(), {
    type: 'modifierInfos',
    patch: {
      tableau: {
        nom: 'TGBT',
        disjoncteurGeneral: { poles: 2, courbe: 'C', calibreA: 32, pouvoirCoupureA: 10000 },
        cableAmont: 'VOB E ca 2x10',
        cableCompteur: 'XVB E ca 4x10',
        differentielGeneral: { id: 'dg', type: 'A', sensibiliteMa: 300, calibreA: 40, poles: 2, pouvoirCoupureA: 10000 },
        differentiels: [],
      },
    },
  });
  const arr = disposerUnifilaire(genererUnifilaire(p, bib), { largeurSymbole }).pages[0]?.arrivee ?? [];
  assert.deepEqual(arr.map((e) => e.kind), ['cable', 'disjoncteur', 'compteur', 'cable', 'differentiel']);
});

test('arrivée préremplie : TGBT, câbles EXVB/XVB, câble avant compteur enterré, après compteur sur une paroi', () => {
  const t = TABLEAU_PAR_DEFAUT;
  assert.equal(t.nom, 'TGBT');
  assert.deepEqual(t.disjoncteurGeneral, { poles: 2, courbe: 'C', calibreA: 40, pouvoirCoupureA: 10000 });
  assert.equal(t.cableAmont, 'EXVB 4X16');
  assert.equal(t.cableCompteur, 'XVB 4X10');
  assert.equal(t.differentielGeneral?.sensibiliteMa, 300);
  assert.equal(t.differentielGeneral?.calibreA, 40);
  const cables = disposerArrivee(t, 0).elements.filter((e) => e.kind === 'cable');
  assert.deepEqual(cables.map((c) => c.pose?.mode), ['souterrain', 'sur-paroi']);
});
