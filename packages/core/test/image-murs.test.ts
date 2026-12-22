import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appliquerTout, projetVide } from './helpers.ts';
import { commandesImporterDxf, detecterMurs, echelleDepuisDistance, mursImageEnMm, seuilOtsu, synchroniserPieces } from '../src/index.ts';

function plan() {
  const L = 240;
  const H = 180;
  const gris = new Uint8Array(L * H).fill(240);
  const rect = (x0: number, y0: number, x1: number, y1: number) => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) gris[y * L + x] = 20;
  };
  // pièce 200 x 140 px, murs de 8 px, avec un petit retrait aux angles
  rect(20, 20, 219, 27);
  rect(20, 152, 219, 159);
  rect(20, 20, 27, 159);
  rect(212, 20, 219, 159);
  // cote fine et mobilier : ignorés
  rect(40, 90, 200, 91);
  rect(100, 60, 130, 62);
  // bruit
  gris[5 * L + 5] = 0;
  return { largeur: L, hauteur: H, gris };
}

test('image : détection des murs épais, cotes fines ignorées, angles raccordés', () => {
  const img = plan();
  const s = seuilOtsu(img);
  assert.ok(s > 20 && s < 240);
  const murs = detecterMurs(img, { seuil: s, epaisseurMinPx: 4, epaisseurMaxPx: 20, longueurMinPx: 30 });
  assert.equal(murs.length, 4);
  assert.ok(murs.every((m) => m.epaisseurPx === 8));
  const mm = mursImageEnMm(murs, echelleDepuisDistance({ x: 20, y: 0 }, { x: 220, y: 0 }, 8000));
  assert.equal(mm.length, 4);
  assert.ok(mm.every((m) => m.epaisseurMm === 320));
  let p = appliquerTout(projetVide(), commandesImporterDxf(projetVide(), 'rdc', mm, 200));
  p = synchroniserPieces(p);
  assert.equal(Object.keys(p.pieces).length, 1);
});

test('image : échelle invalide refusée', () => {
  assert.throws(() => echelleDepuisDistance({ x: 1, y: 1 }, { x: 1, y: 1 }, 1000), /points/);
});
