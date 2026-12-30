import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appliquerTout, bib, element, projetVide } from './helpers.ts';
import {
  appliquer,
  coffretAlimente,
  ErreurCommande,
  genererCanevas,
  genererUnifilaire,
  listeCircuitsDetaillee,
  listeTableaux,
  validerProjet,
} from '../src/index.ts';
import type { Projet } from '../src/index.ts';

/** Circuit A (prises) ; circuit E alimente le coffret « Cuisine » où partent F et G. */
function base(): Projet {
  return appliquerTout(projetVide(), [
    { type: 'creerCircuit', circuit: { id: 'ca', nom: 'Prises salon' } },
    { type: 'creerCircuit', circuit: { id: 'ce', nom: 'Départ cuisine' } },
    { type: 'ajouterSousTableau', sousTableau: { id: 'st1', nom: 'Coffret cuisine', circuitAmontId: 'ce' } },
    { type: 'creerCircuit', circuit: { id: 'cf', nom: 'Plan de travail', tableauId: 'st1' } },
    { type: 'creerCircuit', circuit: { id: 'cg', nom: 'Four', tableauId: 'st1' } },
  ]);
}

test('un coffret a ses propres circuits ; le tableau principal ne montre pas ceux du coffret', () => {
  const p = base();
  const principal = genererUnifilaire(p, bib);
  assert.deepEqual(principal.branches.map((b) => b.circuitId).sort(), ['ca', 'ce']);
  assert.equal(principal.branches.find((b) => b.circuitId === 'ce')?.coffret?.nom, 'Coffret cuisine');
  const coffret = genererUnifilaire(p, bib, 'st1');
  assert.deepEqual(coffret.branches.map((b) => b.circuitId).sort(), ['cf', 'cg']);
  assert.equal(coffret.tableau.nom, 'Coffret cuisine');
  assert.equal(coffret.alimentation?.circuitId, 'ce');
  assert.equal(coffret.chaine?.length, 1);
  assert.equal(validerProjet(p).ok, true);
});

test('les lettres restent uniques sur tout le projet, et la liste des circuits reprend tous les coffrets', () => {
  const p = base();
  const lettres = [...genererUnifilaire(p, bib).branches, ...genererUnifilaire(p, bib, 'st1').branches].map((b) => b.lettre);
  assert.equal(new Set(lettres).size, 4);
  const liste = listeCircuitsDetaillee(p, bib);
  assert.equal(liste.length, 4);
  assert.deepEqual(liste.filter((l) => l.coffret !== undefined).map((l) => l.circuitId).sort(), ['cf', 'cg']);
  assert.deepEqual(listeTableaux(p, 'TGBT').map((t) => t.nom), ['TGBT', 'Coffret cuisine']);
});

test('commandes : un circuit n\'alimente qu\'un coffret, pas de boucle, suppression propre', () => {
  const p = base();
  assert.throws(() => appliquer(p, { type: 'ajouterSousTableau', sousTableau: { id: 'st2', nom: 'Autre', circuitAmontId: 'ce' } }), ErreurCommande);
  assert.throws(() => appliquer(p, { type: 'ajouterSousTableau', sousTableau: { id: 'st3', nom: 'x', circuitAmontId: 'inconnu' } }), ErreurCommande);
  assert.throws(() => appliquer(p, { type: 'modifierCircuit', id: 'ce', patch: { tableauId: 'st1' } }), ErreurCommande);
  const sans = appliquer(p, { type: 'supprimerSousTableau', id: 'st1' });
  assert.equal(sans.circuits.cf?.tableauId, undefined);
  assert.equal(genererUnifilaire(sans, bib).branches.length, 4);
  const sansCircuit = appliquer(p, { type: 'supprimerCircuit', id: 'ce' });
  assert.equal(sansCircuit.sousTableaux?.st1, undefined);
  assert.equal(sansCircuit.circuits.cf?.tableauId, undefined);
  assert.equal(coffretAlimente(p, 'ce')?.id, 'st1');
});

test('schéma libre : le coffret se crée uniquement à la main, à partir d\'une sélection', () => {
  let p = appliquerTout(projetVide(), [
    { type: 'creerCircuit', circuit: { id: 'ce', nom: 'Départ cuisine' } },
    { type: 'creerCircuit', circuit: { id: 'cf', nom: 'Plan de travail' } },
    { type: 'ajouterNoeud', noeud: { id: 'b1', type: 'barre', position: { x: 60, y: 600 }, largeur: 200 } },
    { type: 'ajouterNoeud', noeud: { id: 'je', type: 'disjoncteur', position: { x: 100, y: 570 }, circuitId: 'ce' } },
    { type: 'ajouterNoeud', noeud: { id: 'b2', type: 'barre', position: { x: 60, y: 300 }, largeur: 200 } },
    { type: 'ajouterNoeud', noeud: { id: 'jf', type: 'disjoncteur', position: { x: 100, y: 270 }, circuitId: 'cf' } },
    { type: 'ajouterFil', fil: { id: 'f1', de: { noeudId: 'b1', borne: 0.2 }, vers: { noeudId: 'je', borne: 'amont' } } },
    { type: 'ajouterFil', fil: { id: 'f2', de: { noeudId: 'jf', borne: 'amont' }, vers: { noeudId: 'b2', borne: 0.2 } } },
  ]);
  // câbler un circuit sous un autre ne crée plus rien tout seul
  p = appliquer(p, { type: 'ajouterFil', fil: { id: 'f3', de: { noeudId: 'je', borne: 'aval' }, vers: { noeudId: 'b2', borne: 0 } } });
  assert.equal(p.sousTableaux, undefined);
  assert.equal(p.circuits.cf?.tableauId, undefined);
  // sans le câblage sous un disjoncteur de circuit, la création est refusée
  assert.throws(() => appliquer(projetVide(), { type: 'creerCoffretDepuisNoeuds', id: 'st-x', nom: 'X', noeudIds: ['b2'] }));
  p = appliquer(p, { type: 'creerCoffretDepuisNoeuds', id: 'st-a', nom: 'Cuisine', noeudIds: ['b2', 'jf'] });
  assert.equal(coffretAlimente(p, 'ce')?.id, 'st-a');
  assert.equal(p.circuits.cf?.tableauId, 'st-a');
  assert.equal(Object.values(p.canevas?.noeuds ?? {}).filter((n) => n.type === 'tableau').length, 1);
  // le nom et l'appartenance restent quand on déplace ou qu'on décâble
  p = appliquer(p, { type: 'deplacerNoeud', id: 'jf', position: { x: 120, y: 270 } });
  p = appliquer(p, { type: 'supprimerFil', id: 'f3' });
  assert.equal(p.sousTableaux?.['st-a']?.nom, 'Cuisine');
  assert.equal(p.circuits.cf?.tableauId, 'st-a');
  // sortir un circuit du coffret, à la main
  p = appliquer(p, { type: 'affecterCoffret', circuitIds: ['cf'], coffretId: null });
  assert.equal(p.circuits.cf?.tableauId, undefined);
  p = appliquer(p, { type: 'affecterCoffret', circuitIds: ['cf'], coffretId: 'st-a' });
  assert.equal(p.circuits.cf?.tableauId, 'st-a');
});

test('« Disposer automatiquement » redessine aussi les coffrets, et le résultat redonne la même arborescence', () => {
  const p = appliquerTout(base(), [
    { type: 'ajouterElement', element: element('e1', 'prise-simple', 1000, 1000, { circuitId: 'cf', point: 1 }) },
  ]);
  const cv = genererCanevas(p, bib);
  const q = appliquer(p, { type: 'remplacerCanevas', canevas: cv });
  assert.equal(q.circuits.cf?.tableauId, 'st1');
  assert.equal(q.circuits.cg?.tableauId, 'st1');
  assert.equal(q.circuits.ce?.tableauId, undefined);
  assert.equal(q.sousTableaux?.st1?.nom, 'Coffret cuisine');
  assert.equal(Object.keys(q.sousTableaux ?? {}).length, 1);
  // un cadre de tableau par tableau
  assert.equal(Object.values(cv.noeuds).filter((n) => n.type === 'tableau').length, 2);
  // le coffret est au-dessus du tableau principal
  const cadres = Object.values(cv.noeuds).filter((n) => n.type === 'tableau');
  const [haut, bas] = [...cadres].sort((a, b) => a.position.y - b.position.y);
  assert.equal(haut?.texte, 'Coffret cuisine');
  assert.ok((haut?.position.y ?? 0) + (haut?.hauteur ?? 0) <= (bas?.position.y ?? 0));
  assert.deepEqual(genererCanevas(p, bib), cv);
});

test('tête de coffret : disjoncteur et différentiel en amont, dans l\'arrivée du coffret et pas dans le tableau principal', () => {
  const p = appliquerTout(base(), [
    { type: 'modifierSousTableau', id: 'st1', patch: { disjoncteurGeneral: { calibreA: 25, courbe: 'C', poles: 2, pouvoirCoupureA: 4500 } as never } },
    { type: 'ajouterDifferentiel', differentiel: { id: 'dt', type: 'A', sensibiliteMa: 30, calibreA: 40, poles: 2, pouvoirCoupureA: 6000, coffretId: 'st1' } },
  ]);
  const cof = genererUnifilaire(p, bib, 'st1');
  assert.deepEqual(cof.chaine?.map((i) => i.kind), ['cable', 'disjoncteur', 'differentiel']);
  const principal = genererUnifilaire(p, bib);
  assert.equal(principal.groupes.some((g) => g.differentielId === 'dt'), false);
  assert.throws(() => appliquer(p, { type: 'ajouterDifferentiel', differentiel: { id: 'dt2', type: 'A', sensibiliteMa: 30, calibreA: 40, poles: 2, pouvoirCoupureA: 6000, coffretId: 'st1' } }), ErreurCommande);
  assert.throws(() => appliquer(p, { type: 'ajouterDifferentiel', differentiel: { id: 'dt3', type: 'A', sensibiliteMa: 30, calibreA: 40, poles: 2, pouvoirCoupureA: 6000, coffretId: 'zz' } }), ErreurCommande);
  // supprimer le coffret emporte son différentiel de tête
  const sans = appliquer(p, { type: 'supprimerSousTableau', id: 'st1' });
  assert.equal(sans.infos.tableau?.differentiels.some((d) => d.id === 'dt') ?? false, false);
});

test('tête de coffret dans le schéma libre : dessinée par « Disposer », relue ensuite', () => {
  const p = appliquerTout(base(), [
    { type: 'modifierSousTableau', id: 'st1', patch: { disjoncteurGeneral: { calibreA: 25, courbe: 'C', poles: 2, pouvoirCoupureA: 4500 } as never } },
    { type: 'ajouterDifferentiel', differentiel: { id: 'dt', type: 'A', sensibiliteMa: 30, calibreA: 40, poles: 2, pouvoirCoupureA: 6000, coffretId: 'st1' } },
  ]);
  const cv = genererCanevas(p, bib);
  const noeuds = Object.values(cv.noeuds);
  assert.equal(noeuds.filter((n) => n.type === 'disjoncteur' && n.circuitId === undefined).length, 2); // général du tableau principal + tête du coffret
  assert.equal(noeuds.filter((n) => n.type === 'differentiel' && n.differentielId === 'dt').length, 1);
  const q = appliquer(p, { type: 'remplacerCanevas', canevas: cv });
  assert.equal(q.circuits.cf?.tableauId, 'st1');
  assert.equal(q.infos.tableau?.differentiels.find((d) => d.id === 'dt')?.coffretId, 'st1');
  assert.equal(q.sousTableaux?.st1?.disjoncteurGeneral?.calibreA, 25);
  assert.equal(q.circuits.cf?.differentielId, undefined);
  // la chaîne d'arrivée du tableau principal n'est pas polluée par la tête du coffret
  assert.deepEqual(genererUnifilaire(q, bib, 'st1').chaine?.map((i) => i.kind), ['cable', 'disjoncteur', 'differentiel']);
  assert.deepEqual(genererCanevas(p, bib), cv);
});
