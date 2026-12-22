import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appliquerTout, projetVide } from './helpers.ts';
import { commandesImporterDxf, deviner, lireDxf, mursDepuisDxf, synchroniserPieces } from '../src/index.ts';

const paires = (...l: (string | number)[]) => l.join('\n') + '\n';
const ligne = (couche: string, x1: number, y1: number, x2: number, y2: number) => paires(0, 'LINE', 8, couche, 10, x1, 20, y1, 30, 0, 11, x2, 21, y2, 31, 0);
const entete = paires(0, 'SECTION', 2, 'HEADER', 9, '$INSUNITS', 70, 5, 0, 'ENDSEC', 0, 'SECTION', 2, 'ENTITIES');
const pied = paires(0, 'ENDSEC', 0, 'EOF');

test('DXF : traits, polylignes, couches, unité, éléments ignorés', () => {
  const dxf =
    entete +
    ligne('MURS', 0, 0, 500, 0) +
    paires(0, 'LWPOLYLINE', 8, 'MURS', 90, 4, 70, 1, 10, 500, 20, 0, 10, 500, 20, 400, 10, 0, 20, 400) +
    paires(0, 'POLYLINE', 8, 'COTES', 70, 0, 0, 'VERTEX', 8, 'COTES', 10, 0, 20, 500, 0, 'VERTEX', 8, 'COTES', 10, 100, 20, 500, 0, 'SEQEND') +
    paires(0, 'CIRCLE', 8, 'MOBILIER', 10, 1, 20, 1, 40, 5) +
    paires(0, 'TEXT', 8, 'TEXTES', 10, 1, 20, 1, 1, 'Salon') +
    pied;
  const l = lireDxf(dxf);
  assert.equal(l.unite, 'cm');
  assert.equal(l.segments.length, 1 + 3 + 1);
  assert.deepEqual(l.couches, [{ nom: 'MURS', nb: 4 }, { nom: 'COTES', nb: 1 }]);
  assert.deepEqual(l.ignores, { CIRCLE: 1, TEXT: 1 });
  assert.equal(l.etendue, 500);
});

test('DXF : refuse ce qui n\'est pas un DXF texte', () => {
  assert.throws(() => lireDxf('AC1032\u0000binaire'), /DXF/);
});

test('DXF : murs en mm, axe Y retourné, calés à 1 m ; doubles et traits courts écartés', () => {
  const dxf = entete + ligne('MURS', 0, 0, 500, 0) + ligne('MURS', 500, 0, 0, 0) + ligne('MURS', 500, 0, 500, 400) + ligne('MURS', 0, 0, 5, 0) + ligne('AUTRE', 9, 9, 99, 9) + pied;
  const l = lireDxf(dxf);
  const r = mursDepuisDxf(l, { couches: new Set(['MURS']), unite: 'cm', epaisseurMm: 200 });
  assert.equal(r.murs.length, 2);
  assert.equal(r.ecartes, 2);
  assert.deepEqual(r.murs[0], { a: { x: 1000, y: 5000 }, b: { x: 6000, y: 5000 } });
  assert.deepEqual(r.murs[1], { a: { x: 6000, y: 5000 }, b: { x: 6000, y: 1000 } });
  assert.equal(deviner(null, 12), 'm');
  assert.equal(deviner(null, 1500), 'cm');
  assert.equal(deviner(null, 12000), 'mm');
  assert.equal(deviner('in', 12000), 'in');
});

test('DXF : un rectangle importé donne 4 murs et une pièce', () => {
  const dxf = entete + paires(0, 'LWPOLYLINE', 8, 'MURS', 90, 4, 70, 1, 10, 0, 20, 0, 10, 600, 20, 0, 10, 600, 20, 400, 10, 0, 20, 400) + pied;
  const l = lireDxf(dxf);
  const r = mursDepuisDxf(l, { couches: new Set(['MURS']), unite: 'cm', epaisseurMm: 200 });
  let p = appliquerTout(projetVide(), commandesImporterDxf(projetVide(), 'rdc', r.murs, 200));
  p = synchroniserPieces(p);
  assert.equal(Object.keys(p.murs).length, 4);
  assert.equal(Object.keys(p.pieces).length, 1);
  assert.throws(() => commandesImporterDxf(projetVide(), 'inconnu', r.murs, 200), /Étage inconnu/);
});

test('DXF : murs à double trait fusionnés en murs de 200 mm sur leur axe', () => {
  const dxf =
    entete +
    // contour extérieur 800 x 600 cm, contour intérieur décalé de 20 cm
    ligne('M', 0, 0, 800, 0) + ligne('M', 800, 0, 800, 600) + ligne('M', 800, 600, 0, 600) + ligne('M', 0, 600, 0, 0) +
    ligne('M', 20, 20, 780, 20) + ligne('M', 780, 20, 780, 580) + ligne('M', 780, 580, 20, 580) + ligne('M', 20, 580, 20, 20) +
    pied;
  const l = lireDxf(dxf);
  const simple = mursDepuisDxf(l, { couches: new Set(['M']), unite: 'cm', epaisseurMm: 200 });
  assert.equal(simple.murs.length, 8);
  assert.equal(simple.paires, 4);
  const r = mursDepuisDxf(l, { couches: new Set(['M']), unite: 'cm', epaisseurMm: 100, doubleTrait: true });
  assert.equal(r.murs.length, 4);
  assert.ok(r.murs.every((m) => m.epaisseurMm === 200));
  // axes : le contour extérieur est à x = 1000..9000 ; l'axe est à 100 mm du bord, les murs vont d'axe en axe
  const xs = r.murs.flatMap((m) => [m.a.x, m.b.x]);
  assert.deepEqual([Math.min(...xs), Math.max(...xs)], [1100, 8900]);
  let p = appliquerTout(projetVide(), commandesImporterDxf(projetVide(), 'rdc', r.murs, 100));
  p = synchroniserPieces(p);
  assert.equal(Object.keys(p.murs).length, 4);
  assert.equal(Object.keys(p.pieces).length, 1);
  assert.equal(Object.values(p.murs)[0]?.epaisseurMm, 200);
});
