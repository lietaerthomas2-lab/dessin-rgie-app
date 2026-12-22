import assert from 'node:assert/strict';
import { test } from 'node:test';
import { abscisseDepuisX, appliquer, calculerElevation, coteDuPoint, deplacerLeLongDuMur, echelleQuiTient, elevationsAGenerer, ErreurCommande, poseDepuisElevation, validerProjet } from '../src/index.ts';
import { appliquerTout, bib, element, mur, projetVide } from './helpers.ts';

// mur horizontal de (0,0) à (4000,0) ; normale (0,1) = côté « sud » (y > 0)
function base() {
  return appliquerTout(projetVide(), [
    { type: 'ajouterMur', mur: mur('m1', 0, 0, 4000, 0) },
    { type: 'ajouterElement', element: { ...element('s', 'prise-simple-2p-t', 1000, 120), murId: 'm1', hauteurCm: 30 } },
    { type: 'ajouterElement', element: { ...element('n', 'prise-simple-2p-t', 3000, -120), murId: 'm1', hauteurCm: 110 } },
    { type: 'ajouterOuverture', ouverture: { id: 'f1', etageId: 'rdc', murId: 'm1', type: 'fenetre', distanceMm: 2000, largeurMm: 1000, hauteurMm: 1200, allegeMm: 900, cote: 1, charniere: 'gauche' } },
  ]);
}

test('côté d’un point et abscisse : vue depuis le sud, de gauche à droite dans le sens a→b', () => {
  const p = base();
  assert.equal(coteDuPoint(p.murs.m1!, { x: 10, y: 50 }), 1);
  assert.equal(coteDuPoint(p.murs.m1!, { x: 10, y: -50 }), -1);
  assert.equal(abscisseDepuisX(1000, 4000, 1), 1000);
  assert.equal(abscisseDepuisX(1000, 4000, -1), 3000);
});

test('élévation : seuls les symboles du bon côté, miroir de l’autre côté, ouverture visible des deux', () => {
  const p = appliquerTout(base(), [{ type: 'ajouterElevation', elevation: { id: 'v1', etageId: 'rdc', murId: 'm1', cote: 1, nom: 'Sud' } }, { type: 'ajouterElevation', elevation: { id: 'v2', etageId: 'rdc', murId: 'm1', cote: -1, nom: 'Nord' } }]);
  const sud = calculerElevation(p, p.elevations!.v1!)!;
  assert.deepEqual(sud.elements.map((e) => [e.elementId, e.x, e.y]), [['s', 1000, 300]]);
  assert.deepEqual(sud.ouvertures.map((o) => [o.x, o.largeurMm]), [[1500, 1000]]);
  const nord = calculerElevation(p, p.elevations!.v2!)!;
  assert.deepEqual(nord.elements.map((e) => [e.elementId, e.x, e.y]), [['n', 1000, 1100]]);
  assert.equal(nord.hauteurMm, 2500);
  assert.deepEqual(sud.cotes.map((c) => c.mm), [1000, 500, 1000, 1500]);
});

test('génération automatique : une vue par face portant un symbole, sans doublon', () => {
  const p = base();
  const gen = elevationsAGenerer(p);
  assert.equal(gen.length, 2);
  const avec = appliquerTout(p, gen.map((elevation) => ({ type: 'ajouterElevation' as const, elevation })));
  assert.equal(elevationsAGenerer(avec).length, 0);
});

test('déplacer dans la vue = déplacer sur le plan, en gardant la distance au mur', () => {
  const p = appliquerTout(base(), [{ type: 'ajouterElevation', elevation: { id: 'v1', etageId: 'rdc', murId: 'm1', cote: 1, nom: 'Sud' } }]);
  assert.deepEqual(deplacerLeLongDuMur(p, p.elevations!.v1!, 's', 2500), { x: 2500, y: 120 });
  const pose = poseDepuisElevation(p, p.elevations!.v1!, bib, 'prise-simple-2p-t', 500);
  assert.ok(pose !== null && pose.murId === 'm1' && Math.abs(pose.position.x - 500) <= 1 && pose.position.y > 0);
});

test('commandes d’élévation et d’étage : validations', () => {
  let p = base();
  p = appliquer(p, { type: 'modifierEtage', id: 'rdc', patch: { hauteurPlafondMm: 2700 } });
  assert.equal(p.etages.rdc!.hauteurPlafondMm, 2700);
  assert.throws(() => appliquer(p, { type: 'modifierEtage', id: 'rdc', patch: { hauteurPlafondMm: 100 } }), ErreurCommande);
  assert.throws(() => appliquer(p, { type: 'ajouterElevation', elevation: { id: 'x', etageId: 'rdc', murId: 'inconnu', cote: 1, nom: '' } }), ErreurCommande);
  p = appliquer(p, { type: 'ajouterElevation', elevation: { id: 'v1', etageId: 'rdc', murId: 'm1', cote: 1, nom: 'Sud' } });
  p = appliquer(p, { type: 'modifierElevation', id: 'v1', patch: { nom: 'Séjour', dansDossier: false } });
  assert.equal(p.elevations!.v1!.nom, 'Séjour');
  assert.equal(calculerElevation(p, p.elevations!.v1!)!.hauteurMm, 2700);
  assert.ok(validerProjet(JSON.parse(JSON.stringify(p))).ok);
  p = appliquer(p, { type: 'supprimerMur', id: 'm1' });
  assert.equal(Object.keys(p.elevations ?? {}).length, 0, 'supprimer le mur supprime ses vues');
});

test('échelle normalisée', () => {
  assert.equal(echelleQuiTient(4000, 2500, 250, 150), 20);
  assert.equal(echelleQuiTient(10000, 2500, 280, 160), 50);
});

test('passages de câbles : ajout, nature, circuit, modification, suppression, retournement avec la face', () => {
  let p = appliquerTout(base(), [
    { type: 'ajouterElevation', elevation: { id: 'v1', etageId: 'rdc', murId: 'm1', cote: 1, nom: 'Sud' } },
    { type: 'creerCircuit', circuit: { id: 'c1', nom: 'Prises salon' } },
  ]);
  const passe = { id: 'p1', nature: 'encastre' as const, cable: 'XVB 3G2,5', circuitId: 'c1', points: [{ x: 1000, y: 300 }, { x: 1000, y: 2500 }, { x: 3000, y: 2500 }] };
  p = appliquer(p, { type: 'ajouterPasse', elevationId: 'v1', passe });
  const vue = calculerElevation(p, p.elevations!.v1!)!;
  assert.equal(vue.passes.length, 1);
  assert.equal(vue.passes[0]!.lettre, 'A');
  assert.equal(validerProjet(p).ok, true);

  assert.throws(() => appliquer(p, { type: 'ajouterPasse', elevationId: 'v1', passe: { ...passe, id: 'p2', points: [{ x: 0, y: 0 }] } }), ErreurCommande);
  assert.throws(() => appliquer(p, { type: 'ajouterPasse', elevationId: 'v1', passe: { ...passe, id: 'p1' } }), ErreurCommande);
  assert.throws(() => appliquer(p, { type: 'ajouterPasse', elevationId: 'v1', passe: { ...passe, id: 'p3', circuitId: 'zz' } }), ErreurCommande);
  assert.throws(() => appliquer(p, { type: 'modifierPasse', elevationId: 'v1', id: 'p1', patch: { nature: 'inconnue' as never } }), ErreurCommande);

  p = appliquer(p, { type: 'modifierPasse', elevationId: 'v1', id: 'p1', patch: { nature: 'goulotte', cable: null, circuitId: null } });
  const ps = p.elevations!.v1!.passes![0]!;
  assert.equal(ps.nature, 'goulotte');
  assert.equal(ps.cable, undefined);
  assert.equal(ps.circuitId, undefined);

  // l'autre face : le tracé est retourné (mur de 4000 mm)
  p = appliquer(p, { type: 'modifierElevation', id: 'v1', patch: { cote: -1 } });
  assert.deepEqual(p.elevations!.v1!.passes![0]!.points.map((q) => q.x), [3000, 3000, 1000]);

  p = appliquer(p, { type: 'supprimerPasse', elevationId: 'v1', id: 'p1' });
  assert.equal(p.elevations!.v1!.passes!.length, 0);
});
