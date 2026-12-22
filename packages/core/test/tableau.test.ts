import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appliquerTout, bib, element, projetVide } from './helpers.ts';
import {
  appliquer,
  cibleUnifilaire,
  disposerUnifilaire,
  ErreurCommande,
  genererUnifilaire,
  lettresCircuits,
  PAGE_A4,
  validerProjet,
} from '../src/index.ts';
import type { Differentiel } from '../src/index.ts';

const diff = (id: string, ma = 30): Differentiel => ({ id, type: 'A', sensibiliteMa: ma, calibreA: 40, poles: 2, pouvoirCoupureA: 3000 });
const largeurSymbole = () => 40;

function tableau() {
  return appliquerTout(projetVide(), [
    { type: 'ajouterDifferentiel', differentiel: diff('d1', 300) },
    { type: 'ajouterDifferentiel', differentiel: diff('d2') },
    { type: 'creerCircuit', circuit: { id: 'c1', nom: 'Prises', differentielId: 'd2' } },
    { type: 'creerCircuit', circuit: { id: 'c2', nom: 'Éclairage', differentielId: 'd1' } },
    { type: 'creerCircuit', circuit: { id: 'c3', nom: 'Cave' } },
  ]);
}

test('différentiels : ajouter, modifier, déplacer, supprimer', () => {
  let p = tableau();
  assert.deepEqual(p.infos.tableau?.differentiels.map((d) => d.id), ['d1', 'd2']);
  p = appliquer(p, { type: 'modifierDifferentiel', id: 'd1', patch: { sensibiliteMa: 100 } });
  assert.equal(p.infos.tableau?.differentiels[0]?.sensibiliteMa, 100);
  p = appliquer(p, { type: 'deplacerDifferentiel', id: 'd2', sens: -1 });
  assert.deepEqual(p.infos.tableau?.differentiels.map((d) => d.id), ['d2', 'd1']);
  assert.throws(() => appliquer(p, { type: 'deplacerDifferentiel', id: 'd2', sens: -1 }), ErreurCommande);
  assert.throws(() => appliquer(p, { type: 'ajouterDifferentiel', differentiel: diff('d1') }), ErreurCommande);
  assert.throws(() => appliquer(p, { type: 'ajouterDifferentiel', differentiel: { ...diff('d9'), calibreA: 0 } }), ErreurCommande);
  assert.throws(() => appliquer(p, { type: 'modifierDifferentiel', id: 'zz', patch: {} }), ErreurCommande);
  p = appliquer(p, { type: 'supprimerDifferentiel', id: 'd2' });
  assert.equal(p.circuits.c1?.differentielId, undefined);
  assert.equal(p.circuits.c2?.differentielId, 'd1');
});

test('circuit : affecter / retirer un différentiel, différentiel inconnu refusé', () => {
  let p = tableau();
  p = appliquer(p, { type: 'modifierCircuit', id: 'c3', patch: { differentielId: 'd1' } });
  assert.equal(p.circuits.c3?.differentielId, 'd1');
  p = appliquer(p, { type: 'modifierCircuit', id: 'c3', patch: { differentielId: null } });
  assert.equal('differentielId' in (p.circuits.c3 ?? {}), false);
  p = appliquer(p, { type: 'modifierCircuit', id: 'c3', patch: { nom: 'Cave 2' } });
  assert.equal(p.circuits.c3?.nom, 'Cave 2');
  assert.throws(() => appliquer(p, { type: 'modifierCircuit', id: 'c3', patch: { differentielId: 'zz' } }), ErreurCommande);
  assert.throws(() => appliquer(p, { type: 'creerCircuit', circuit: { id: 'c9', nom: 'X', differentielId: 'zz' } }), ErreurCommande);
});

test('unifilaire : un groupe par différentiel, même vide, puis les circuits sans différentiel', () => {
  const u = genererUnifilaire(tableau(), bib);
  assert.deepEqual(u.groupes.map((g) => [g.differentielId, g.branches.map((b) => b.circuitId)]), [
    ['d1', ['c2']],
    ['d2', ['c1']],
    [undefined, ['c3']],
  ]);
  // les lettres suivent l'ordre dessiné : gauche → droite
  const l = lettresCircuits(tableau());
  assert.deepEqual([l.get('c2'), l.get('c1'), l.get('c3')], ['A', 'B', 'C']);
  // un différentiel sans circuit existe quand même (on dessine le tableau avant de poser des prises)
  const seul = appliquer(projetVide(), { type: 'ajouterDifferentiel', differentiel: diff('d1') });
  const g = genererUnifilaire(seul, bib).groupes;
  assert.equal(g.length, 1);
  assert.equal(g[0]?.branches.length, 0);
});

test('mise en page : tige de chaque différentiel, barres séparées, bouton + dans l’espace entre groupes', () => {
  const d = disposerUnifilaire(genererUnifilaire(tableau(), bib), { largeurSymbole });
  const pg = d.pages[0]!;
  assert.equal(pg.groupes.length, 3);
  for (let i = 1; i < pg.groupes.length; i += 1) {
    const a = pg.groupes[i - 1]!;
    const b = pg.groupes[i]!;
    assert.ok(a.xBarre1 < b.xBarre0, 'les barres ne se touchent pas');
    assert.ok(a.xPlus > a.xBarre1 && a.xPlus < b.xBarre0, 'le + est entre deux barres');
    assert.ok(a.xDiff < b.xDiff);
  }
  assert.ok(pg.alim.x1 > Math.max(...pg.groupes.map((g) => g.xDiff)));
  assert.ok((pg.xPlusDifferentiel ?? 0) > pg.alim.x0);
  // chaque circuit est dans la bande de son groupe
  for (const g of pg.groupes) for (const b of pg.branches.filter((x) => g.circuitIds.includes(x.circuitId))) assert.ok(b.xMin >= g.xMin && b.xMax <= g.xMax);
});

test('mise en page : un différentiel vide a une largeur minimale ; un groupe trop large continue sur la page suivante', () => {
  const vide = appliquer(projetVide(), { type: 'ajouterDifferentiel', differentiel: diff('d1') });
  const g = disposerUnifilaire(genererUnifilaire(vide, bib), { largeurSymbole }).pages[0]!.groupes[0]!;
  assert.ok(g.xMax - g.xMin >= 110);
  let p = appliquer(projetVide(), { type: 'ajouterDifferentiel', differentiel: diff('d1') });
  for (let i = 0; i < 30; i += 1) p = appliquer(p, { type: 'creerCircuit', circuit: { id: `c${i}`, nom: `C${i}`, differentielId: 'd1' } });
  const d = disposerUnifilaire(genererUnifilaire(p, bib), { largeurSymbole });
  assert.ok(d.pages.length >= 2);
  assert.equal(d.pages[0]?.groupes[0]?.suite, false);
  assert.equal(d.pages[1]?.groupes[0]?.suite, true);
  assert.equal(d.pages.flatMap((pg) => pg.branches).length, 30);
  assert.ok(d.pages.every((pg) => pg.branches.every((b) => b.xMax <= PAGE_A4.xFin)));
  assert.equal(d.pages[0]?.xPlusDifferentiel, undefined);
  assert.ok(d.pages.at(-1)?.xPlusDifferentiel !== undefined);
});

test('cibleUnifilaire marche avec les groupes', () => {
  const p = appliquerTout(tableau(), [
    { type: 'ajouterElement', element: element('e1', 'prise-simple-2p-t', 0, 0, { circuitId: 'c1', point: 1 }) },
  ]);
  const d = disposerUnifilaire(genererUnifilaire(p, bib), { largeurSymbole });
  const pg = d.pages[0]!;
  const b = pg.branches.find((x) => x.circuitId === 'c1')!;
  assert.deepEqual(cibleUnifilaire(pg, b.x, b.yLignes[0]!, d.pasLigne), { circuitId: 'c1', numero: 1 });
});

test('ancien fichier : différentiels sans identifiant → identifiants, circuits sous le dernier', () => {
  const ancien = JSON.parse(JSON.stringify(appliquerTout(projetVide(), [{ type: 'creerCircuit', circuit: { id: 'c1', nom: 'A' } }])));
  ancien.infos.tableau = {
    nom: 'TGBT',
    differentiels: [
      { type: 'A', sensibiliteMa: 300, calibreA: 40, poles: 2, pouvoirCoupureA: 10000 },
      { type: 'A', sensibiliteMa: 30, calibreA: 40, poles: 2, pouvoirCoupureA: 3000 },
    ],
  };
  const r = validerProjet(ancien);
  assert.ok(r.ok);
  if (!r.ok) return;
  const ids = r.projet.infos.tableau?.differentiels.map((x) => x.id) ?? [];
  assert.equal(new Set(ids).size, 2);
  assert.equal(r.projet.circuits.c1?.differentielId, ids[1]);
  // un projet déjà au nouveau format n'est pas modifié (circuit volontairement sans différentiel)
  const neuf = validerProjet(JSON.parse(JSON.stringify(tableau())));
  assert.ok(neuf.ok);
  if (neuf.ok) assert.equal(neuf.projet.circuits.c3?.differentielId, undefined);
});

test('page 1 : la ligne d\'alimentation atteint la jonction de l\'arrivée même avec peu de circuits', () => {
  const p = appliquerTout(projetVide(), [{ type: 'creerCircuit', circuit: { id: 'c1', nom: 'Prises' } }]);
  const d = disposerUnifilaire(genererUnifilaire(p, bib), { largeurSymbole });
  const pg = d.pages[0];
  assert.ok(pg !== undefined);
  assert.ok(pg.alim.x1 >= pg.xJonction, `${pg.alim.x1} < ${pg.xJonction}`);
  assert.ok((pg.xPlusDifferentiel ?? 0) > pg.xJonction);
});
