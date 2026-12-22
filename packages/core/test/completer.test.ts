import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appliquerTout, bib, element, projetVide } from './helpers.ts';
import { appliquer, completerCanevas, genererCanevas } from '../src/index.ts';
import type { NoeudCanevas, Projet } from '../src/index.ts';

function avecSchema(): Projet {
  let p = appliquerTout(projetVide(), [
    { type: 'creerCircuit', circuit: { id: 'ca', nom: 'Prises salon' } },
    { type: 'creerCircuit', circuit: { id: 'cb', nom: 'Éclairage' } },
    { type: 'ajouterElement', element: element('e1', 'prise-simple-2p-t', 100, 100, { circuitId: 'ca' }) },
  ]);
  p = appliquer(p, { type: 'remplacerCanevas', canevas: genererCanevas(p, bib) });
  return p;
}

test('un nouveau circuit et son symbole rejoignent le schéma libre sans rien déplacer', () => {
  let p = avecSchema();
  const avant = p.canevas!;
  assert.equal(completerCanevas(p, bib), undefined);
  const projetAvant = p;
  p = appliquerTout(p, [
    { type: 'creerCircuit', circuit: { id: 'cc', nom: 'Four' } },
    { type: 'ajouterElement', element: element('e2', 'prise-simple-2p-t', 300, 100, { circuitId: 'cc' }) },
    { type: 'ajouterElement', element: element('e3', 'prise-simple-2p-t', 400, 100, { circuitId: 'ca' }) },
  ]);
  const apres = completerCanevas(p, bib, projetAvant);
  assert.ok(apres !== undefined);
  // rien n'a bougé parmi les éléments existants (les circuits d'un même groupe sont à gauche du nouveau)
  for (const n of Object.values(avant.noeuds)) {
    const m: NoeudCanevas | undefined = apres.noeuds[n.id];
    assert.ok(m !== undefined, `${n.id} conservé`);
    if (n.type === 'tableau') continue; // le cadre s'agrandit pour contenir la nouvelle ligne
    assert.deepEqual(m.position, n.position, `${n.id} n'a pas bougé`);
  }
  assert.ok(Object.values(apres.noeuds).some((n) => n.type === 'disjoncteur' && n.circuitId === 'cc'));
  assert.ok(Object.values(apres.noeuds).some((n) => n.elementId === 'e2'));
  assert.ok(Object.values(apres.noeuds).some((n) => n.elementId === 'e3'));
  const q = appliquer(p, { type: 'remplacerCanevas', canevas: apres });
  assert.equal(q.elements.e2?.circuitId, 'cc');
  assert.equal(q.elements.e3?.circuitId, 'ca');
  // tout est dessiné : plus rien à compléter
  assert.equal(completerCanevas(q, bib), undefined);
});

test('un nouveau différentiel avec ses circuits crée sa barre à droite', () => {
  let p = avecSchema();
  p = appliquerTout(p, [
    { type: 'ajouterDifferentiel', differentiel: { id: 'd1', type: 'A', sensibiliteMa: 30, calibreA: 40, poles: 2, pouvoirCoupureA: 6000 } },
    { type: 'creerCircuit', circuit: { id: 'cd', nom: 'Salle de bain', differentielId: 'd1' } },
  ]);
  const apres = completerCanevas(p, bib, avecSchema());
  assert.ok(apres !== undefined);
  const q = appliquer(p, { type: 'remplacerCanevas', canevas: apres });
  assert.equal(q.circuits.cd?.differentielId, 'd1');
  assert.ok(Object.values(apres.noeuds).some((n) => n.type === 'differentiel' && n.differentielId === 'd1'));
  assert.equal(completerCanevas(q, bib), undefined);
});

test('un disjoncteur supprimé à la main ne revient pas', () => {
  let p = avecSchema();
  const d = Object.values(p.canevas!.noeuds).find((n) => n.type === 'disjoncteur' && n.circuitId === 'cb')!;
  p = appliquer(p, { type: 'supprimerNoeud', id: d.id });
  const avant = p;
  p = appliquerTout(p, [{ type: 'creerCircuit', circuit: { id: 'cx', nom: 'Autre' } }]);
  const apres = completerCanevas(p, bib, avant)!;
  assert.ok(!Object.values(apres.noeuds).some((n) => n.type === 'disjoncteur' && n.circuitId === 'cb'));
  assert.ok(Object.values(apres.noeuds).some((n) => n.type === 'disjoncteur' && n.circuitId === 'cx'));
});

test('transformer un disjoncteur sans circuit en différentiel, et inversement', () => {
  let p = avecSchema();
  p = appliquer(p, { type: 'ajouterNoeud', noeud: { id: 'nl', type: 'disjoncteur', position: { x: 0, y: 900 } } });
  p = appliquer(p, { type: 'transformerNoeud', id: 'nl', vers: 'differentiel' });
  const nd = p.canevas!.noeuds.nl!;
  assert.equal(nd.type, 'differentiel');
  assert.deepEqual(nd.position, { x: 0, y: 900 });
  const did = nd.differentielId!;
  assert.ok(p.infos.tableau?.differentiels.some((d) => d.id === did));
  p = appliquer(p, { type: 'transformerNoeud', id: 'nl', vers: 'disjoncteur' });
  assert.equal(p.canevas!.noeuds.nl!.type, 'disjoncteur');
  assert.equal(p.canevas!.noeuds.nl!.differentielId, undefined);
  assert.ok(!(p.infos.tableau?.differentiels ?? []).some((d) => d.id === did));
  // un disjoncteur de circuit ne peut pas devenir un différentiel
  const dc = Object.values(p.canevas!.noeuds).find((n) => n.type === 'disjoncteur' && n.circuitId === 'ca')!;
  assert.throws(() => appliquer(p, { type: 'transformerNoeud', id: dc.id, vers: 'differentiel' }));
});

test('un élément retiré à la main du schéma ne revient pas avec « Disposer automatiquement »', () => {
  let p = appliquerTout(projetVide(), [
    { type: 'creerCircuit', circuit: { id: 'c1', nom: 'Salon' } },
    { type: 'creerCircuit', circuit: { id: 'c2', nom: 'Cuisine' } },
  ]);
  p = appliquer(p, { type: 'remplacerCanevas', canevas: genererCanevas(p) });
  const dj = Object.values(p.canevas?.noeuds ?? {}).find((n) => n.circuitId === 'c2');
  assert.ok(dj !== undefined);
  p = appliquer(p, { type: 'supprimerNoeud', id: dj.id });
  assert.deepEqual(p.canevas?.masques, ['c2']);
  const cv = genererCanevas(p);
  assert.equal(Object.values(cv.noeuds).filter((n) => n.type === 'disjoncteur' && n.circuitId === 'c2').length, 0);
  assert.equal(Object.values(cv.noeuds).filter((n) => n.type === 'disjoncteur' && n.circuitId === 'c1').length, 1);
  p = appliquer(p, { type: 'remplacerCanevas', canevas: cv });
  assert.deepEqual(p.canevas?.masques, ['c2']);
  // le circuit existe toujours dans le projet, et le reposer à la main le fait redevenir normal
  assert.ok('c2' in p.circuits);
  p = appliquer(p, { type: 'ajouterNoeud', noeud: { id: 'nj', type: 'disjoncteur', position: { x: 300, y: 300 }, circuitId: 'c2' } });
  assert.equal(p.canevas?.masques, undefined);
});
