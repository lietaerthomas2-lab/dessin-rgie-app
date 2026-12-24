import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appliquer, commandesCollerPlan, commandesMursArc, commandesRedresserMurs, copierPlan, pointsArc } from '../src/index.ts';
import type { Commande, Mur, Projet } from '../src/index.ts';
import { projetVide } from './helpers.ts';

const base = (): Projet => projetVide();
const etageDe = (p: Projet): string => Object.keys(p.etages)[0] as string;
const murs = (p: Projet): Mur[] => Object.values(p.murs);

test('arc : demi-cercle de rayon 1000 mm découpé en segments qui restent sur le cercle', () => {
  const pts = pointsArc({ x: 0, y: 0 }, { x: 1000, y: -1000 }, { x: 2000, y: 0 });
  assert.ok(pts.length >= 24 && pts.length <= 27, `nombre de points : ${pts.length}`);
  assert.deepEqual(pts[0], { x: 0, y: 0 });
  assert.deepEqual(pts[pts.length - 1], { x: 2000, y: 0 });
  for (const q of pts) assert.ok(Math.abs(Math.hypot(q.x - 1000, q.y) - 1000) < 1.5);
  // il passe du bon côté (y négatif : au-dessus)
  assert.ok(pts.every((q) => q.y <= 0));
});

test('arc : trois points alignés donnent un seul segment', () => {
  assert.equal(pointsArc({ x: 0, y: 0 }, { x: 500, y: 0 }, { x: 1000, y: 0 }).length, 2);
});

test('arc : les murs créés partagent un arcId et se suivent', () => {
  const p0 = base();
  const e = etageDe(p0);
  const p = commandesMursArc(e, { x: 0, y: 0 }, { x: 1000, y: 800 }, { x: 2000, y: 0 }, 200).reduce(appliquer, p0);
  const liste = murs(p);
  assert.ok(liste.length > 3);
  assert.equal(new Set(liste.map((m) => m.arcId)).size, 1);
  assert.ok(liste[0]?.arcId !== undefined);
  for (let i = 1; i < liste.length; i++) assert.deepEqual((liste[i - 1] as Mur).b, (liste[i] as Mur).a);
});

test('épaisseur : modifierMur change l’épaisseur et refuse les valeurs absurdes', () => {
  const p0 = base();
  const e = etageDe(p0);
  const p = appliquer(p0, { type: 'ajouterMur', mur: { id: 'm1', etageId: e, a: { x: 0, y: 0 }, b: { x: 1000, y: 0 }, epaisseurMm: 200 } });
  assert.equal(appliquer(p, { type: 'modifierMur', id: 'm1', patch: { epaisseurMm: 300 } }).murs.m1?.epaisseurMm, 300);
  assert.throws(() => appliquer(p, { type: 'modifierMur', id: 'm1', patch: { epaisseurMm: 5 } }));
  assert.throws(() => appliquer(p, { type: 'modifierMur', id: 'inconnu', patch: { epaisseurMm: 100 } }));
});

test('redresser : un mur presque horizontal le devient et son voisin suit', () => {
  const p0 = base();
  const e = etageDe(p0);
  const cmds: Commande[] = [
    { type: 'ajouterMur', mur: { id: 'h', etageId: e, a: { x: 0, y: 0 }, b: { x: 3000, y: 80 }, epaisseurMm: 200 } },
    { type: 'ajouterMur', mur: { id: 'v', etageId: e, a: { x: 3000, y: 80 }, b: { x: 3000, y: 2000 }, epaisseurMm: 200 } },
  ];
  const p = cmds.reduce(appliquer, p0);
  const apres = commandesRedresserMurs(p, ['h']).reduce(appliquer, p);
  assert.deepEqual(apres.murs.h?.b, { x: 3000, y: 0 });
  assert.deepEqual(apres.murs.v?.a, { x: 3000, y: 0 });
  assert.deepEqual(apres.murs.v?.b, { x: 3000, y: 2000 });
});

test('redresser : un mur oblique choisit l’axe le plus proche, ou celui qu’on impose', () => {
  const p0 = base();
  const e = etageDe(p0);
  const p = appliquer(p0, { type: 'ajouterMur', mur: { id: 'o', etageId: e, a: { x: 0, y: 0 }, b: { x: 1000, y: 700 }, epaisseurMm: 200 } });
  assert.deepEqual(commandesRedresserMurs(p, ['o']).reduce(appliquer, p).murs.o?.b, { x: 1000, y: 0 });
  assert.deepEqual(commandesRedresserMurs(p, ['o'], 'vertical').reduce(appliquer, p).murs.o?.b, { x: 0, y: 700 });
});

test('copier-coller : murs, portes et symboles contre le mur sont recopiés, décalés, sans circuit', () => {
  const p0 = base();
  const e = etageDe(p0);
  const cmds: Commande[] = [
    { type: 'ajouterMur', mur: { id: 'm', etageId: e, a: { x: 0, y: 0 }, b: { x: 4000, y: 0 }, epaisseurMm: 200 } },
    { type: 'ajouterOuverture', ouverture: { id: 'o', etageId: e, murId: 'm', type: 'porte', distanceMm: 1500, largeurMm: 900, hauteurMm: 2100, allegeMm: 0, cote: 1, charniere: 'gauche' } },
    { type: 'ajouterElement', element: { id: 'el', etageId: e, symboleId: 'x', position: { x: 300, y: 100 }, rotationDeg: 0, hauteurCm: 30, murId: 'm', point: 2 } },
  ];
  const p = cmds.reduce(appliquer, p0);
  const presse = copierPlan(p, [{ type: 'mur', id: 'm' }]);
  assert.equal(presse.murs.length, 1);
  assert.equal(presse.ouvertures.length, 1);
  assert.equal(presse.elements.length, 1);
  const { commandes, cles } = commandesCollerPlan(presse, e, { x: 500, y: 600 });
  assert.equal(cles.length, 3);
  const q = commandes.reduce(appliquer, p);
  assert.equal(Object.keys(q.murs).length, 2);
  const nouveau = Object.values(q.murs).find((m) => m.id !== 'm') as Mur;
  assert.deepEqual(nouveau.a, { x: 500, y: 600 });
  const nouvelEl = Object.values(q.elements).find((x) => x.id !== 'el');
  assert.equal(nouvelEl?.circuitId, undefined);
  assert.equal(nouvelEl?.murId, nouveau.id);
  assert.equal(Object.values(q.ouvertures).filter((o) => o.murId === nouveau.id).length, 1);
  // une porte seule (mur non copié) n'est pas copiée
  assert.equal(copierPlan(p, [{ type: 'ouverture', id: 'o' }]).ouvertures.length, 0);
});
