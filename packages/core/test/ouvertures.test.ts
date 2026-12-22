import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  appliquer,
  ErreurCommande,
  geometrieOuverture,
  poserOuverture,
  validerProjet,
} from '../src/index.ts';
import type { Escalier, Ouverture } from '../src/index.ts';
import { appliquerTout, element, mur, projetVide } from './helpers.ts';

const porte = (id: string, murId: string, distanceMm: number, extra: Partial<Ouverture> = {}): Ouverture => ({
  id, etageId: 'rdc', murId, type: 'porte', distanceMm, largeurMm: 900, hauteurMm: 2040, allegeMm: 0,
  cote: 1, charniere: 'gauche', ...extra,
});
const fenetre = (id: string, murId: string, distanceMm: number, extra: Partial<Ouverture> = {}): Ouverture =>
  porte(id, murId, distanceMm, { type: 'fenetre', largeurMm: 1200, hauteurMm: 1200, allegeMm: 900, ...extra });

const avecMur = () => appliquerTout(projetVide(), [{ type: 'ajouterMur', mur: mur('m1', 0, 0, 5000, 0) }]);

test('ajouter une porte et une fenêtre sur un mur', () => {
  const p = appliquerTout(avecMur(), [
    { type: 'ajouterOuverture', ouverture: porte('p1', 'm1', 1000) },
    { type: 'ajouterOuverture', ouverture: fenetre('f1', 'm1', 3500) },
  ]);
  assert.equal(Object.keys(p.ouvertures).length, 2);
  assert.equal(p.ouvertures['f1']?.allegeMm, 900);
});

test('refuse : mur inconnu, doublon, dépassement, chevauchement, dimensions absurdes', () => {
  const p = appliquerTout(avecMur(), [{ type: 'ajouterOuverture', ouverture: porte('p1', 'm1', 1000) }]);
  const refus = (o: Ouverture) => assert.throws(() => appliquer(p, { type: 'ajouterOuverture', ouverture: o }), ErreurCommande);
  refus(porte('x', 'fantome', 1000));
  refus(porte('p1', 'm1', 3000));                       // identifiant déjà pris
  refus(porte('x', 'm1', 300));                         // dépasse au début (900/2 = 450 > 300)
  refus(porte('x', 'm1', 4700));                        // dépasse à la fin
  refus(porte('x', 'm1', 1500));                        // chevauche p1 (1000 ± 450)
  refus(porte('x', 'm1', 3000, { largeurMm: 0 }));
  refus(porte('x', 'm1', 3000, { hauteurMm: -1 }));
  refus(porte('x', 'm1', 3000, { allegeMm: -10 }));
  refus(porte('x', 'm1', Number.NaN));
  refus(porte('x', 'm1', 3000, { etageId: 'inconnu' }));
});

test('deux ouvertures peuvent se toucher sans se chevaucher', () => {
  assert.doesNotThrow(() =>
    appliquerTout(avecMur(), [
      { type: 'ajouterOuverture', ouverture: porte('p1', 'm1', 1000) },
      { type: 'ajouterOuverture', ouverture: porte('p2', 'm1', 1900) }, // 1000+450 = 1900-450
    ]),
  );
});

test('déplacer, changer de côté, changer de mur', () => {
  let p = appliquerTout(avecMur(), [
    { type: 'ajouterMur', mur: mur('m2', 0, 0, 0, 4000) },
    { type: 'ajouterOuverture', ouverture: porte('p1', 'm1', 1000) },
  ]);
  p = appliquer(p, { type: 'deplacerOuverture', id: 'p1', distanceMm: 2500, cote: -1 });
  assert.equal(p.ouvertures['p1']?.distanceMm, 2500);
  assert.equal(p.ouvertures['p1']?.cote, -1);
  p = appliquer(p, { type: 'deplacerOuverture', id: 'p1', distanceMm: 2000, murId: 'm2' });
  assert.equal(p.ouvertures['p1']?.murId, 'm2');
  assert.throws(() => appliquer(p, { type: 'deplacerOuverture', id: 'p1', distanceMm: 100 }), ErreurCommande);
  assert.throws(() => appliquer(p, { type: 'deplacerOuverture', id: 'nope', distanceMm: 100 }), ErreurCommande);
});

test('une ouverture ne se heurte pas à elle-même quand on la déplace un peu', () => {
  const p = appliquerTout(avecMur(), [{ type: 'ajouterOuverture', ouverture: porte('p1', 'm1', 1000) }]);
  assert.doesNotThrow(() => appliquer(p, { type: 'deplacerOuverture', id: 'p1', distanceMm: 1100 }));
});

test('modifier une ouverture : dimensions et sens, avec contrôle', () => {
  let p = appliquerTout(avecMur(), [{ type: 'ajouterOuverture', ouverture: porte('p1', 'm1', 1000) }]);
  p = appliquer(p, { type: 'modifierOuverture', id: 'p1', patch: { largeurMm: 830, hauteurMm: 2115, charniere: 'droite', cote: -1 } });
  assert.deepEqual(
    [p.ouvertures['p1']?.largeurMm, p.ouvertures['p1']?.hauteurMm, p.ouvertures['p1']?.charniere, p.ouvertures['p1']?.cote],
    [830, 2115, 'droite', -1],
  );
  assert.throws(() => appliquer(p, { type: 'modifierOuverture', id: 'p1', patch: { largeurMm: 3000 } }), ErreurCommande); // dépasse du mur
  assert.throws(() => appliquer(p, { type: 'modifierOuverture', id: 'p1', patch: { allegeMm: -5 } }), ErreurCommande);
});

test('supprimer un mur supprime ses portes et fenêtres, pas celles des autres murs', () => {
  let p = appliquerTout(avecMur(), [
    { type: 'ajouterMur', mur: mur('m2', 0, 0, 0, 4000) },
    { type: 'ajouterOuverture', ouverture: porte('p1', 'm1', 1000) },
    { type: 'ajouterOuverture', ouverture: fenetre('f1', 'm2', 2000) },
  ]);
  p = appliquer(p, { type: 'supprimerMur', id: 'm1' });
  assert.deepEqual(Object.keys(p.ouvertures), ['f1']);
});

test('raccourcir un mur est refusé s\'il ne laisse plus la place d\'une ouverture', () => {
  const p = appliquerTout(avecMur(), [{ type: 'ajouterOuverture', ouverture: fenetre('f1', 'm1', 4000) }]);
  assert.throws(() => appliquer(p, { type: 'deplacerMur', id: 'm1', a: { x: 0, y: 0 }, b: { x: 3000, y: 0 } }), ErreurCommande);
  assert.doesNotThrow(() => appliquer(p, { type: 'deplacerMur', id: 'm1', a: { x: 0, y: 0 }, b: { x: 4800, y: 0 } }));
});

test('supprimer une ouverture', () => {
  const p = appliquerTout(avecMur(), [
    { type: 'ajouterOuverture', ouverture: porte('p1', 'm1', 1000) },
    { type: 'supprimerOuverture', id: 'p1' },
  ]);
  assert.equal(Object.keys(p.ouvertures).length, 0);
  assert.throws(() => appliquer(p, { type: 'supprimerOuverture', id: 'p1' }), ErreurCommande);
});

test('géométrie : début, fin, centre et côté d\'ouverture', () => {
  const m = mur('m', 0, 0, 5000, 0);
  const g = geometrieOuverture(m, porte('p', 'm', 1000));
  assert.deepEqual([g.debut, g.centre, g.fin], [{ x: 550, y: 0 }, { x: 1000, y: 0 }, { x: 1450, y: 0 }]);
  assert.ok(Math.abs(g.normale.x) < 1e-9 && g.normale.y === 1);       // cote 1 : vers +y
  const inverse = geometrieOuverture(m, porte('p', 'm', 1000, { cote: -1 }));
  assert.equal(inverse.normale.y, -1);
  const vertical = geometrieOuverture(mur('v', 0, 0, 0, 4000), porte('p', 'v', 1000));
  assert.deepEqual(vertical.centre, { x: 0, y: 1000 });
  assert.equal(vertical.normale.x, -1);                                // normale (-uy, ux) avec u = (0,1)
});

test('poser une ouverture : mur proche, côté du curseur, recadrée dans le mur', () => {
  const p = avecMur();
  const a = poserOuverture(p, 'rdc', { x: 2500, y: 150 }, 300, 900);
  assert.deepEqual(a, { murId: 'm1', distanceMm: 2500, cote: 1 });
  const b = poserOuverture(p, 'rdc', { x: 2500, y: -150 }, 300, 900);
  assert.equal(b?.cote, -1);
  const prèsDuBout = poserOuverture(p, 'rdc', { x: 50, y: 120 }, 300, 900);
  assert.equal(prèsDuBout?.distanceMm, 450);                            // ramenée pour tenir entièrement
  assert.equal(poserOuverture(p, 'rdc', { x: 2500, y: 2000 }, 300, 900), null);
  assert.equal(poserOuverture(p, 'autre', { x: 2500, y: 150 }, 300, 900), null);
  assert.equal(poserOuverture(p, 'rdc', { x: 2500, y: 150 }, 300, 6000), null); // mur trop court
});

// ---------- escaliers ----------
const escalier = (id: string, extra: Partial<Escalier> = {}): Escalier => ({
  id, etageId: 'rdc', position: { x: 2000, y: 2000 }, rotationDeg: 0, largeurMm: 900, longueurMm: 3000, nbMarches: 14, ...extra,
});

test('escalier : ajouter, déplacer, modifier, supprimer', () => {
  let p = appliquerTout(projetVide(), [{ type: 'ajouterEscalier', escalier: escalier('s1') }]);
  p = appliquer(p, { type: 'deplacerEscalier', id: 's1', position: { x: 3000, y: 2500 }, rotationDeg: -90 });
  assert.deepEqual(p.escaliers['s1']?.position, { x: 3000, y: 2500 });
  assert.equal(p.escaliers['s1']?.rotationDeg, 270);
  p = appliquer(p, { type: 'modifierEscalier', id: 's1', patch: { nbMarches: 16, largeurMm: 1000, rotationDeg: 450 } });
  assert.equal(p.escaliers['s1']?.nbMarches, 16);
  assert.equal(p.escaliers['s1']?.rotationDeg, 90);
  p = appliquer(p, { type: 'supprimerEscalier', id: 's1' });
  assert.equal(Object.keys(p.escaliers).length, 0);
});

test('escalier : valeurs refusées', () => {
  const p = projetVide();
  for (const e of [
    escalier('a', { etageId: 'x' }), escalier('a', { largeurMm: 100 }), escalier('a', { longueurMm: 0 }),
    escalier('a', { nbMarches: 1 }), escalier('a', { nbMarches: 14.5 }), escalier('a', { nbMarches: 99 }),
    escalier('a', { position: { x: Number.NaN, y: 0 } }),
  ]) assert.throws(() => appliquer(p, { type: 'ajouterEscalier', escalier: e }), ErreurCommande);
  const avec = appliquer(p, { type: 'ajouterEscalier', escalier: escalier('s1') });
  assert.throws(() => appliquer(avec, { type: 'ajouterEscalier', escalier: escalier('s1') }), ErreurCommande);
  assert.throws(() => appliquer(avec, { type: 'modifierEscalier', id: 's1', patch: { nbMarches: 0 } }), ErreurCommande);
  assert.throws(() => appliquer(avec, { type: 'deplacerEscalier', id: 'nope', position: { x: 0, y: 0 } }), ErreurCommande);
});

// ---------- fichiers ----------
test('un projet avec ouvertures et escalier survit à un aller-retour JSON', () => {
  const p = appliquerTout(avecMur(), [
    { type: 'ajouterOuverture', ouverture: porte('p1', 'm1', 1000) },
    { type: 'ajouterEscalier', escalier: escalier('s1') },
    { type: 'ajouterElement', element: element('e1', 'prise-double-2p-t', 100, 100) },
  ]);
  const r = validerProjet(JSON.parse(JSON.stringify(p)));
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.projet, p);
});

test('un ancien fichier (sans ouvertures ni escaliers) reste lisible', () => {
  const ancien = JSON.parse(JSON.stringify(avecMur()));
  delete ancien.ouvertures;
  delete ancien.escaliers;
  const r = validerProjet(ancien);
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual([r.projet.ouvertures, r.projet.escaliers], [{}, {}]);
});

test('fichier : ouverture orpheline ou escalier invalide refusés', () => {
  const base = JSON.parse(JSON.stringify(appliquerTout(avecMur(), [{ type: 'ajouterOuverture', ouverture: porte('p1', 'm1', 1000) }])));
  const sansMur = structuredClone(base);
  delete sansMur.murs.m1;
  assert.equal(validerProjet(sansMur).ok, false);
  const mauvaisType = structuredClone(base);
  mauvaisType.ouvertures.p1.type = 'trappe';
  assert.equal(validerProjet(mauvaisType).ok, false);
  const mauvaisEscalier = structuredClone(base);
  mauvaisEscalier.escaliers = { s: { id: 's', etageId: 'rdc', position: { x: 0, y: 0 }, rotationDeg: 0, largeurMm: 'x', longueurMm: 1, nbMarches: 3 } };
  assert.equal(validerProjet(mauvaisEscalier).ok, false);
});
