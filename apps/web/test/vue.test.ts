import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  ajusterA, ecranVersMonde, K_MAX, K_MIN, mondeVersEcran, pincer, zoomerAutour,
} from '../src/lib/vue.ts';

const proche = (a: number, b: number, t = 1e-6) => Math.abs(a - b) <= t;

test('aller-retour monde <-> écran', () => {
  const v = { tx: 120, ty: -30, k: 0.25 };
  const m = ecranVersMonde(v, 300, 200);
  const e = mondeVersEcran(v, m);
  assert.ok(proche(e.x, 300) && proche(e.y, 200));
});

test('le zoom garde fixe le point sous le curseur', () => {
  const v = { tx: 50, ty: 70, k: 0.1 };
  const avant = ecranVersMonde(v, 400, 300);
  const v2 = zoomerAutour(v, 400, 300, 2);
  const apres = ecranVersMonde(v2, 400, 300);
  assert.ok(proche(avant.x, apres.x, 1e-4) && proche(avant.y, apres.y, 1e-4));
  assert.ok(proche(v2.k, 0.2));
});

test('le zoom est borné', () => {
  let v = { tx: 0, ty: 0, k: 1 };
  for (let i = 0; i < 40; i++) v = zoomerAutour(v, 0, 0, 2);
  assert.equal(v.k, K_MAX);
  for (let i = 0; i < 80; i++) v = zoomerAutour(v, 0, 0, 0.5);
  assert.equal(v.k, K_MIN);
});

test('ajuster une boîte : tout est visible et centré', () => {
  const v = ajusterA({ x0: 0, y0: 0, x1: 10000, y1: 5000 }, 1000, 600, 50);
  const a = mondeVersEcran(v, { x: 0, y: 0 });
  const b = mondeVersEcran(v, { x: 10000, y: 5000 });
  assert.ok(a.x >= 49 && a.y >= 0 && b.x <= 951 && b.y <= 600);
  assert.ok(proche((a.x + b.x) / 2, 500, 1e-3) && proche((a.y + b.y) / 2, 300, 1e-3));
});

test('pincement : écarter les doigts zoome, le point sous le milieu suit', () => {
  const vue = { tx: 0, ty: 0, k: 0.1 };
  const debut = { vue, a: { x: 400, y: 300 }, b: { x: 600, y: 300 } };
  const monde0 = ecranVersMonde(vue, 500, 300);
  const v = pincer(debut, { x: 300, y: 300 }, { x: 700, y: 300 });
  assert.ok(proche(v.k, 0.2));
  const sous = mondeVersEcran(v, monde0);
  assert.ok(proche(sous.x, 500, 1e-6) && proche(sous.y, 300, 1e-6));
  // déplacement à deux doigts sans changer l'écartement
  const v2 = pincer(debut, { x: 450, y: 350 }, { x: 650, y: 350 });
  assert.ok(proche(v2.k, 0.1));
  const sous2 = mondeVersEcran(v2, monde0);
  assert.ok(proche(sous2.x, 550) && proche(sous2.y, 350));
});
