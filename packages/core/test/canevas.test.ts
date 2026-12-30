import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appliquerTout, projetVide } from './helpers.ts';
import { appliquer, ErreurCommande, genererCanevas, positionBorne, validerProjet } from '../src/index.ts';
import type { Differentiel, Projet } from '../src/index.ts';

const diff = (id: string): Differentiel => ({ id, type: 'A', sensibiliteMa: 30, calibreA: 40, poles: 2, pouvoirCoupureA: 3000 });

function base(): Projet {
  return appliquerTout(projetVide(), [
    { type: 'ajouterDifferentiel', differentiel: diff('d1') },
    { type: 'creerCircuit', circuit: { id: 'c1', nom: 'Prises' } },
    { type: 'creerCircuit', circuit: { id: 'c2', nom: 'Cave' } },
  ]);
}

test('on pose un différentiel, une barre et un disjoncteur : le circuit prend le différentiel', () => {
  let p = appliquerTout(base(), [
    { type: 'ajouterNoeud', noeud: { id: 'd', type: 'differentiel', position: { x: 100, y: 100 }, differentielId: 'd1' } },
    { type: 'ajouterNoeud', noeud: { id: 'b', type: 'barre', position: { x: 60, y: 300 }, largeur: 200 } },
    { type: 'ajouterNoeud', noeud: { id: 'j', type: 'disjoncteur', position: { x: 100, y: 340 }, circuitId: 'c1' } },
    { type: 'ajouterFil', fil: { id: 'f1', de: { noeudId: 'd', borne: 'aval' }, vers: { noeudId: 'b', borne: 0.2 } } },
  ]);
  assert.equal(p.circuits.c1?.differentielId, undefined);
  p = appliquer(p, { type: 'ajouterFil', fil: { id: 'f2', de: { noeudId: 'j', borne: 'amont' }, vers: { noeudId: 'b', borne: 0.2 } } });
  assert.equal(p.circuits.c1?.differentielId, 'd1');
  p = appliquer(p, { type: 'supprimerFil', id: 'f1' });
  assert.equal(p.circuits.c1?.differentielId, undefined);
});

test('refus : borne invalide, borne déjà prise, doublons, circuit déjà posé, déplacer inconnu', () => {
  const p = appliquerTout(base(), [
    { type: 'ajouterNoeud', noeud: { id: 'b', type: 'barre', position: { x: 0, y: 0 } } },
    { type: 'ajouterNoeud', noeud: { id: 'j', type: 'disjoncteur', position: { x: 0, y: 50 }, circuitId: 'c1' } },
    { type: 'ajouterNoeud', noeud: { id: 'k', type: 'disjoncteur', position: { x: 60, y: 50 }, circuitId: 'c2' } },
    { type: 'ajouterFil', fil: { id: 'f', de: { noeudId: 'j', borne: 'amont' }, vers: { noeudId: 'b', borne: 0.1 } } },
  ]);
  const nope = (c: Parameters<typeof appliquer>[1]) => assert.throws(() => appliquer(p, c), ErreurCommande);
  nope({ type: 'ajouterFil', fil: { id: 'g', de: { noeudId: 'j', borne: 'amont' }, vers: { noeudId: 'b', borne: 0.5 } } }); // borne déjà reliée
  nope({ type: 'ajouterFil', fil: { id: 'g', de: { noeudId: 'k', borne: 0.5 }, vers: { noeudId: 'b', borne: 0.5 } } }); // borne de disjoncteur invalide
  nope({ type: 'ajouterFil', fil: { id: 'g', de: { noeudId: 'k', borne: 'amont' }, vers: { noeudId: 'k', borne: 'aval' } } }); // même élément
  nope({ type: 'ajouterFil', fil: { id: 'g', de: { noeudId: 'k', borne: 'amont' }, vers: { noeudId: 'b', borne: 2 } } }); // hors barre
  nope({ type: 'ajouterNoeud', noeud: { id: 'z', type: 'disjoncteur', position: { x: 0, y: 0 }, circuitId: 'c1' } });
  nope({ type: 'ajouterNoeud', noeud: { id: 'z', type: 'disjoncteur', position: { x: 0, y: 0 }, circuitId: 'inconnu' } });
  nope({ type: 'ajouterNoeud', noeud: { id: 'z', type: 'differentiel', position: { x: 0, y: 0 }, differentielId: 'inconnu' } });
  nope({ type: 'deplacerNoeud', id: 'inconnu', position: { x: 0, y: 0 } });
  nope({ type: 'modifierNoeud', id: 'j', patch: { largeur: 100 } });
});

test('supprimer un élément retire ses fils mais pas le circuit ; déplacer ne change pas le lien', () => {
  let p = appliquerTout(base(), [
    { type: 'ajouterNoeud', noeud: { id: 'b', type: 'barre', position: { x: 0, y: 0 } } },
    { type: 'ajouterNoeud', noeud: { id: 'j', type: 'disjoncteur', position: { x: 0, y: 50 }, circuitId: 'c1' } },
    { type: 'ajouterFil', fil: { id: 'f', de: { noeudId: 'j', borne: 'amont' }, vers: { noeudId: 'b', borne: 0.1 } } },
    { type: 'deplacerNoeud', id: 'j', position: { x: 40, y: 80 } },
  ]);
  assert.deepEqual(p.canevas?.noeuds.j?.position, { x: 40, y: 80 });
  assert.deepEqual(positionBorne(p.canevas!.noeuds.j!, 'aval'), { x: 40, y: -20 });
  assert.deepEqual(positionBorne(p.canevas!.noeuds.b!, 0.5), { x: 100, y: 0 });
  p = appliquer(p, { type: 'supprimerNoeud', id: 'j' });
  assert.equal(Object.keys(p.canevas!.fils).length, 0);
  assert.ok('c1' in p.circuits);
});

test('disposition automatique : un différentiel, sa barre, ses disjoncteurs, circuits libres à part', () => {
  const p = appliquerTout(base(), [{ type: 'modifierCircuit', id: 'c1', patch: { differentielId: 'd1' } }]);
  const cv = genererCanevas(p);
  const types = Object.values(cv.noeuds).map((n) => n.type).sort();
  assert.deepEqual(types, ['barre', 'barre', 'barre', 'compteur', 'differentiel', 'differentiel', 'disjoncteur', 'disjoncteur', 'disjoncteur', 'tableau']);
  const q = appliquer(p, { type: 'remplacerCanevas', canevas: cv });
  assert.equal(q.circuits.c1?.differentielId, 'd1');
  assert.equal(q.circuits.c2?.differentielId, undefined);
  // toutes les bornes de fil existent
  for (const f of Object.values(cv.fils)) for (const b of [f.de, f.vers]) assert.ok(positionBorne(cv.noeuds[b.noeudId]!, b.borne) !== null);
  // idempotent : régénérer donne la même chose
  assert.deepEqual(genererCanevas(q), cv);
});

test('fichier : le schéma libre survit à l’aller-retour et les références cassées sont refusées', () => {
  const p = appliquer(base(), { type: 'remplacerCanevas', canevas: genererCanevas(base()) });
  const r = validerProjet(JSON.parse(JSON.stringify(p)));
  assert.ok(r.ok);
  const mauvais = JSON.parse(JSON.stringify(p));
  const dj = Object.values(mauvais.canevas.noeuds).find((n: any) => n.type === 'disjoncteur') as { circuitId: string };
  dj.circuitId = 'fantome';
  assert.equal(validerProjet(mauvais).ok, false);
});

test('supprimer le circuit ou le différentiel retire son élément du schéma', () => {
  let p = appliquer(base(), { type: 'remplacerCanevas', canevas: genererCanevas(appliquerTout(base(), [{ type: 'modifierCircuit', id: 'c1', patch: { differentielId: 'd1' } }])) });
  const n0 = Object.keys(p.canevas!.noeuds).length;
  p = appliquer(p, { type: 'supprimerCircuit', id: 'c1' });
  assert.equal(Object.keys(p.canevas!.noeuds).length, n0 - 1);
  p = appliquer(p, { type: 'supprimerDifferentiel', id: 'd1' });
  assert.equal(Object.keys(p.canevas!.noeuds).length, n0 - 2);
  assert.ok(Object.values(p.canevas!.fils).every((f) => f.de.noeudId in p.canevas!.noeuds && f.vers.noeudId in p.canevas!.noeuds));
});

// ---- symboles de bout de ligne ----
import { element } from './helpers.ts';
import { bib } from './helpers.ts';
import { disposerArrivee, genererUnifilaire, numerosPoints, TABLEAU_PAR_DEFAUT } from '../src/index.ts';

function avecSymboles(): Projet {
  return appliquerTout(base(), [
    { type: 'ajouterElement', element: element('e1', 'interrupteur-simple', 0, 0) },
    { type: 'ajouterElement', element: element('e2', 'point-lumineux-plafond', 100, 0) },
    { type: 'ajouterElement', element: element('e3', 'prise-simple-2p-t', 200, 0) },
    { type: 'ajouterNoeud', noeud: { id: 'j', type: 'disjoncteur', position: { x: 100, y: 100 }, circuitId: 'c1' } },
    { type: 'ajouterNoeud', noeud: { id: 's1', type: 'symbole', position: { x: 200, y: 300 }, elementId: 'e1' } },
    { type: 'ajouterNoeud', noeud: { id: 's2', type: 'symbole', position: { x: 200, y: 350 }, elementId: 'e2' } },
    { type: 'ajouterNoeud', noeud: { id: 's3', type: 'symbole', position: { x: 100, y: 400 }, elementId: 'e3' } },
  ]);
}

test('symbole relié au disjoncteur : il prend le circuit ; relié sous un autre, il garde sa ligne', () => {
  let p = avecSymboles();
  assert.equal(p.elements.e1?.circuitId, undefined); // pas encore relié : rien ne bouge
  p = appliquerTout(p, [
    { type: 'ajouterFil', fil: { id: 'a', de: { noeudId: 'j', borne: 'aval' }, vers: { noeudId: 's1', borne: 'amont' } } },
    { type: 'ajouterFil', fil: { id: 'b', de: { noeudId: 's1', borne: 'aval' }, vers: { noeudId: 's2', borne: 'amont' } } },
    { type: 'ajouterFil', fil: { id: 'c', de: { noeudId: 'j', borne: 'aval' }, vers: { noeudId: 's3', borne: 'amont' } } },
  ]);
  const pts = numerosPoints(p);
  assert.equal(p.elements.e1?.circuitId, 'c1');
  assert.equal(p.elements.e2?.circuitId, 'c1');
  assert.equal(pts.get('e1'), pts.get('e2'), 'interrupteur et lampe sur la même ligne');
  assert.notEqual(pts.get('e1'), pts.get('e3'));
  assert.equal(pts.get('e3'), 1, 'la prise est la plus basse : ligne 1');
  // l'unifilaire automatique en tient compte
  const u = genererUnifilaire(p, bib);
  assert.equal(u.branches.find((b) => b.circuitId === 'c1')?.lignes.length, 2);
});

test('symboles : refus (circuit double, borne prise, symbole inconnu) ; plusieurs fils sous un disjoncteur', () => {
  const p = avecSymboles();
  assert.throws(() => appliquer(p, { type: 'ajouterNoeud', noeud: { id: 'x', type: 'symbole', position: { x: 0, y: 0 }, elementId: 'e1' } }), ErreurCommande);
  assert.throws(() => appliquer(p, { type: 'ajouterNoeud', noeud: { id: 'x', type: 'symbole', position: { x: 0, y: 0 }, elementId: 'zz' } }), ErreurCommande);
  const q = appliquer(p, { type: 'ajouterFil', fil: { id: 'a', de: { noeudId: 'j', borne: 'aval' }, vers: { noeudId: 's1', borne: 'amont' } } });
  assert.throws(() => appliquer(q, { type: 'ajouterFil', fil: { id: 'z', de: { noeudId: 'j', borne: 'aval' }, vers: { noeudId: 's1', borne: 'amont' } } }), ErreurCommande);
  appliquer(q, { type: 'ajouterFil', fil: { id: 'y', de: { noeudId: 'j', borne: 'aval' }, vers: { noeudId: 's3', borne: 'amont' } } });
});

test('supprimer le symbole du plan le retire du schéma ; disposition automatique avec symboles', () => {
  let p = appliquerTout(base(), [
    { type: 'ajouterElement', element: element('e1', 'interrupteur-simple', 0, 0, { circuitId: 'c1', point: 1 }) },
    { type: 'ajouterElement', element: element('e2', 'point-lumineux-plafond', 100, 0, { circuitId: 'c1', point: 1 }) },
    { type: 'ajouterElement', element: element('e3', 'prise-simple-2p-t', 200, 0, { circuitId: 'c1', point: 2 }) },
  ]);
  const cv = genererCanevas(p, bib);
  const syms = Object.values(cv.noeuds).filter((n) => n.type === 'symbole');
  assert.equal(syms.length, 3);
  p = appliquer(p, { type: 'remplacerCanevas', canevas: cv });
  // régénérer ne change ni circuits ni lignes
  const pts = numerosPoints(p);
  assert.equal(pts.get('e1'), 1);
  assert.equal(pts.get('e2'), 1);
  assert.equal(pts.get('e3'), 2);
  // 
  const pos = (eid: string) => syms.find((n) => n.elementId === eid)!.position;
  assert.ok(pos('e1').x < pos('e2').x && pos('e1').y === pos('e2').y, 'la commande vient avant la lampe, sur la même branche horizontale');
  assert.ok(pos('e3').y < pos('e1').y, 'la ligne 2 est au-dessus de la ligne 1 (tronc vertical)');
  p = appliquer(p, { type: 'supprimerElement', id: 'e3' });
  assert.equal(Object.values(p.canevas!.noeuds).filter((n) => n.type === 'symbole').length, 2);
});

// ---- tête de l'installation, ordre libre, repères ----
import { chaineTete, repereSuivant, disposerUnifilaire } from '../src/index.ts';
import { migrerProjet } from '../src/model/migration.ts';

test('disjoncteur sans circuit, compteur et différentiel de tête câblés dans l’ordre voulu : l’arrivée de l’unifilaire suit', () => {
  const p = appliquerTout(base(), [
    { type: 'ajouterNoeud', noeud: { id: 'g', type: 'disjoncteur', position: { x: 0, y: 900 }, disjoncteur: { poles: 2, courbe: 'C', calibreA: 40, pouvoirCoupureA: 10000 } } },
    { type: 'ajouterNoeud', noeud: { id: 'k', type: 'compteur', position: { x: 0, y: 700 } } },
    { type: 'ajouterNoeud', noeud: { id: 'd', type: 'differentiel', position: { x: 0, y: 500 }, differentielId: 'd1' } },
    { type: 'ajouterNoeud', noeud: { id: 'b', type: 'barre', position: { x: -50, y: 300 } } },
    { type: 'ajouterNoeud', noeud: { id: 'j', type: 'disjoncteur', position: { x: 0, y: 250 }, circuitId: 'c1' } },
    { type: 'ajouterFil', fil: { id: 'f1', de: { noeudId: 'g', borne: 'aval' }, vers: { noeudId: 'k', borne: 'amont' }, cable: 'VOB 2x10' } },
    { type: 'ajouterFil', fil: { id: 'f2', de: { noeudId: 'k', borne: 'aval' }, vers: { noeudId: 'd', borne: 'amont' } } },
    { type: 'ajouterFil', fil: { id: 'f3', de: { noeudId: 'd', borne: 'aval' }, vers: { noeudId: 'b', borne: 0.5 } } },
    { type: 'ajouterFil', fil: { id: 'f4', de: { noeudId: 'b', borne: 0.5 }, vers: { noeudId: 'j', borne: 'amont' } } },
  ]);
  assert.deepEqual(chaineTete(p)?.map((i) => i.kind), ['disjoncteur', 'cable', 'compteur', 'differentiel']);
  // le différentiel de tête n'est pas un groupe : le circuit n'est pas « sous » lui
  assert.equal(p.circuits.c1?.differentielId, undefined);
  const u = genererUnifilaire(p, bib);
  assert.equal(u.groupes.some((g) => g.differentielId === 'd1'), false);
  const d = disposerUnifilaire(u, { largeurSymbole: () => 40 });
  assert.deepEqual(d.pages[0]?.arrivee.map((e) => e.kind), ['disjoncteur', 'cable', 'compteur', 'differentiel']);
  // on change l'ordre : compteur d'abord puis disjoncteur
  const q = appliquerTout(p, [
    { type: 'supprimerFil', id: 'f1' },
    { type: 'supprimerFil', id: 'f2' },
    { type: 'ajouterFil', fil: { id: 'g1', de: { noeudId: 'k', borne: 'aval' }, vers: { noeudId: 'g', borne: 'amont' } } },
    { type: 'ajouterFil', fil: { id: 'g2', de: { noeudId: 'g', borne: 'aval' }, vers: { noeudId: 'd', borne: 'amont' } } },
  ]);
  assert.deepEqual(chaineTete(q)?.map((i) => i.kind), ['compteur', 'disjoncteur', 'differentiel']);
});

test('« Disposer automatiquement » garde l’arrivée câblée (différentiel de tête, ordre, câbles) et dessine les symboles en tronc vertical', () => {
  let p = appliquerTout(base(), [
    { type: 'ajouterNoeud', noeud: { id: 'k', type: 'compteur', position: { x: 0, y: 700 } } },
    { type: 'ajouterNoeud', noeud: { id: 'g', type: 'disjoncteur', position: { x: 0, y: 900 }, disjoncteur: { poles: 2, courbe: 'C', calibreA: 40, pouvoirCoupureA: 10000 } } },
    { type: 'ajouterNoeud', noeud: { id: 'd', type: 'differentiel', position: { x: 0, y: 500 }, differentielId: 'd1' } },
    { type: 'ajouterNoeud', noeud: { id: 'b', type: 'barre', position: { x: -50, y: 300 } } },
    { type: 'ajouterNoeud', noeud: { id: 'j', type: 'disjoncteur', position: { x: 0, y: 250 }, circuitId: 'c1' } },
    { type: 'ajouterFil', fil: { id: 'f1', de: { noeudId: 'k', borne: 'aval' }, vers: { noeudId: 'g', borne: 'amont' }, cable: 'VOB 2x10' } },
    { type: 'ajouterFil', fil: { id: 'f2', de: { noeudId: 'g', borne: 'aval' }, vers: { noeudId: 'd', borne: 'amont' } } },
    { type: 'ajouterFil', fil: { id: 'f3', de: { noeudId: 'd', borne: 'aval' }, vers: { noeudId: 'b', borne: 0.5 } } },
    { type: 'ajouterFil', fil: { id: 'f4', de: { noeudId: 'b', borne: 0.5 }, vers: { noeudId: 'j', borne: 'amont' } } },
  ]);
  const avant = chaineTete(p)?.map((i) => i.kind);
  assert.deepEqual(avant, ['compteur', 'cable', 'disjoncteur', 'differentiel']);
  for (let i = 0; i < 2; i += 1) {
    p = appliquer(p, { type: 'remplacerCanevas', canevas: genererCanevas(p, bib) });
    assert.deepEqual(chaineTete(p)?.map((i) => i.kind), avant, 'régénérer ne change pas l’arrivée');
  }
  // le différentiel de tête n'a pas non plus été remis comme groupe
  assert.equal(Object.values(p.canevas!.noeuds).filter((n) => n.type === 'differentiel').length, 1);
});

test('différentiels en série : le circuit prend le plus proche ; un différentiel seul reste un groupe', () => {
  const p = appliquerTout(base(), [
    { type: 'ajouterDifferentiel', differentiel: diff('d2') },
    { type: 'ajouterNoeud', noeud: { id: 'k', type: 'compteur', position: { x: 0, y: 900 } } },
    { type: 'ajouterNoeud', noeud: { id: 'a', type: 'differentiel', position: { x: 0, y: 700 }, differentielId: 'd1' } },
    { type: 'ajouterNoeud', noeud: { id: 'b1', type: 'barre', position: { x: -50, y: 500 } } },
    { type: 'ajouterNoeud', noeud: { id: 'b', type: 'differentiel', position: { x: 0, y: 450 }, differentielId: 'd2' } },
    { type: 'ajouterNoeud', noeud: { id: 'b2', type: 'barre', position: { x: -50, y: 250 } } },
    { type: 'ajouterNoeud', noeud: { id: 'j', type: 'disjoncteur', position: { x: 0, y: 200 }, circuitId: 'c1' } },
    { type: 'ajouterFil', fil: { id: 'f1', de: { noeudId: 'k', borne: 'aval' }, vers: { noeudId: 'a', borne: 'amont' } } },
    { type: 'ajouterFil', fil: { id: 'f2', de: { noeudId: 'a', borne: 'aval' }, vers: { noeudId: 'b1', borne: 0.5 } } },
    { type: 'ajouterFil', fil: { id: 'f3', de: { noeudId: 'b1', borne: 0.5 }, vers: { noeudId: 'b', borne: 'amont' } } },
    { type: 'ajouterFil', fil: { id: 'f4', de: { noeudId: 'b', borne: 'aval' }, vers: { noeudId: 'b2', borne: 0.5 } } },
    { type: 'ajouterFil', fil: { id: 'f5', de: { noeudId: 'b2', borne: 0.5 }, vers: { noeudId: 'j', borne: 'amont' } } },
  ]);
  assert.equal(p.circuits.c1?.differentielId, 'd2');
  const g = genererUnifilaire(p, bib).groupes;
  assert.deepEqual(g.map((x) => x.differentielId), ['d2', undefined]); // d1 est en tête ; c2 (non posé) est sans différentiel
});

test('repères : prochain repère libre, unique, modifiable', () => {
  const p = appliquerTout(base(), [
    { type: 'ajouterNoeud', noeud: { id: 'a', type: 'disjoncteur', position: { x: 0, y: 0 }, repere: 'Q1' } },
    { type: 'ajouterNoeud', noeud: { id: 'b', type: 'differentiel', position: { x: 100, y: 0 }, differentielId: 'd1', repere: 'ID1' } },
  ]);
  assert.equal(repereSuivant(p.canevas, 'disjoncteur'), 'Q2');
  assert.equal(repereSuivant(p.canevas, 'differentiel'), 'ID2');
  assert.equal(repereSuivant(p.canevas, 'symbole'), undefined);
  assert.throws(() => appliquer(p, { type: 'ajouterNoeud', noeud: { id: 'c', type: 'disjoncteur', position: { x: 0, y: 0 }, repere: 'Q1' } }), ErreurCommande);
  assert.throws(() => appliquer(p, { type: 'modifierNoeud', id: 'b', patch: { repere: 'Q1' } }), ErreurCommande);
  const q = appliquer(p, { type: 'modifierNoeud', id: 'a', patch: { repere: 'QG' } });
  assert.equal(q.canevas?.noeuds.a?.repere, 'QG');
  const r = appliquer(q, { type: 'modifierNoeud', id: 'a', patch: { repere: '' } });
  assert.equal(r.canevas?.noeuds.a?.repere, undefined);
  // caractéristiques d'un disjoncteur libre
  const s = appliquer(r, { type: 'modifierNoeud', id: 'a', patch: { disjoncteur: { poles: 2, courbe: 'C', calibreA: 25, pouvoirCoupureA: 6000 } } });
  assert.equal(s.canevas?.noeuds.a?.disjoncteur?.calibreA, 25);
  assert.throws(() => appliquer(s, { type: 'modifierNoeud', id: 'b', patch: { disjoncteur: { poles: 2, courbe: 'C', calibreA: 25, pouvoirCoupureA: 6000 } } }), ErreurCommande);
});

test('ancien schéma libre (de haut en bas, bornes haut/bas) : converti en schéma montant', () => {
  const p = appliquer(base(), { type: 'ajouterDifferentiel', differentiel: diff('d9') });
  const ancien = JSON.parse(JSON.stringify({
    ...p,
    canevas: {
      noeuds: {
        d: { id: 'd', type: 'differentiel', position: { x: 100, y: 100 }, differentielId: 'd9' },
        b: { id: 'b', type: 'barre', position: { x: 60, y: 300 }, largeur: 200 },
      },
      fils: { f: { id: 'f', de: { noeudId: 'd', borne: 'bas' }, vers: { noeudId: 'b', borne: 0.2 } } },
    },
  }));
  const r = migrerProjet(ancien);
  assert.equal(r.canevas?.sens, 'montant');
  assert.equal(r.canevas?.fils.f?.de.borne, 'aval');
  assert.deepEqual(r.canevas?.noeuds.d?.position, { x: 100, y: -100 });
  // la borne aval est restée au bout du fil : le différentiel s'étend maintenant vers le haut, la barre est au-dessus
  assert.ok(positionBorne(r.canevas!.noeuds.d!, 'aval')!.y > -300);
  assert.deepEqual(migrerProjet(r), r);
});

test('différentiel général 300 mA : juste après le compteur, dans l\'arrivée de l\'unifilaire A4 comme dans le schéma libre', () => {
  const p = appliquerTout(base(), []);
  const arrivee = disposerArrivee(p.infos.tableau ?? TABLEAU_PAR_DEFAUT, 0);
  const kinds = arrivee.elements.map((e) => e.kind);
  // ordre : câble, disjoncteur général, compteur, câble après compteur, puis le différentiel 300 mA
  assert.deepEqual(kinds, ['cable', 'disjoncteur', 'compteur', 'cable', 'differentiel']);
  assert.match(arrivee.elements[kinds.indexOf('differentiel')]?.textes[0] ?? '', /Δ300mA/);
  // il ne devient jamais une barre de circuits
  const u = genererUnifilaire(p, bib);
  assert.ok(u.groupes.every((g) => g.differentiel?.sensibiliteMa !== 300));
  // il est modifiable, puis supprimable
  const q = appliquer(p, { type: 'modifierDifferentiel', id: 'diff-general', patch: { sensibiliteMa: 500 } });
  assert.equal(q.infos.tableau?.differentielGeneral?.sensibiliteMa, 500);
  const r = appliquer(q, { type: 'supprimerDifferentiel', id: 'diff-general' });
  assert.equal(r.infos.tableau?.differentielGeneral, undefined);
  assert.ok(!disposerArrivee(r.infos.tableau ?? TABLEAU_PAR_DEFAUT, 0).elements.some((e) => e.kind === 'differentiel'));
});

test('un différentiel posé sur une barre : sa barre est au-dessus, ses circuits partent d\'elle', () => {
  const base0 = appliquerTout(base(), []);
  const p = appliquerTout(base0, [
    { type: 'ajouterDifferentiel', differentiel: { id: 'dx', type: 'A', sensibiliteMa: 30, calibreA: 40, poles: 2, pouvoirCoupureA: 3000, surBarre: 'principal' } },
    { type: 'modifierCircuit', id: 'c1', patch: { differentielId: 'dx' } },
  ]);
  const u = genererUnifilaire(p, bib);
  const racine = u.groupes.find((g) => g.differentielId === undefined);
  assert.equal(racine?.enfants.length, 1);
  assert.equal(racine?.enfants[0]?.branches.length, 1);
  assert.equal(u.branches.length, Object.keys(p.circuits).length);
  const d = disposerUnifilaire(u, { largeurSymbole: () => 30 });
  const enfant = d.pages[0]?.groupes.find((g) => g.enfant);
  const br = d.pages[0]?.branches.find((b) => b.circuitId === 'c1');
  assert.ok(enfant !== undefined && br !== undefined);
  assert.ok(enfant.y < enfant.ySource, 'la barre du différentiel posé est au-dessus de la barre qui le porte');
  assert.equal(br.base, enfant.y);
  // une barre inconnue est refusée
  assert.throws(() => appliquer(base0, { type: 'ajouterDifferentiel', differentiel: { id: 'dy', type: 'A', sensibiliteMa: 30, calibreA: 40, poles: 2, pouvoirCoupureA: 3000, surBarre: 'nulle-part' } }), ErreurCommande);
});
