import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appliquer, creerProjetVide, validerProjet } from '../src/index.ts';
import type { OrganisationSymboles } from '../src/index.ts';

test('organisation des symboles : enregistrée dans le projet, survit à un aller-retour JSON, null = ordre d’origine', () => {
  let p = creerProjetVide();
  const org: OrganisationSymboles = { ordreCategories: ['Prises', 'Éclairage'], ordreSymboles: { Prises: ['b', 'a'] }, categorieDe: { x: 'Prises' } };
  p = appliquer(p, { type: 'organiserSymboles', organisation: org });
  assert.deepEqual(p.organisationSymboles, org);
  const relu = JSON.parse(JSON.stringify(p)) as typeof p;
  assert.equal(validerProjet(relu).ok, true);
  assert.deepEqual(relu.organisationSymboles, org);
  p = appliquer(p, { type: 'organiserSymboles', organisation: null });
  assert.equal(p.organisationSymboles, undefined);
});

test('organisation des symboles : valeurs invalides refusées', () => {
  const p = creerProjetVide();
  assert.throws(() => appliquer(p, { type: 'organiserSymboles', organisation: { categorieDe: { x: '  ' } } }));
  assert.throws(() => appliquer(p, { type: 'organiserSymboles', organisation: { ordreCategories: [3 as unknown as string] } }));
  const mauvais = { ...p, organisationSymboles: { categorieDe: { x: 5 } } } as unknown;
  assert.equal(validerProjet(mauvais).ok, false);
});

test('pièces types du projet : enregistrement, rejet des données invalides, effacement', async () => {
  const { appliquer, creerProjetVide } = await import('../src/index.ts');
  const m = { cle: 'perso-1', nom: 'Ma pièce', largeurMm: 2000, profondeurMm: 2000, murs: [{ a: { x: 0, y: 0 }, b: { x: 2000, y: 0 }, epaisseurMm: 200 }], ouvertures: [], elements: [] };
  const p = appliquer(creerProjetVide(), { type: 'enregistrerModelesPieces', modeles: [m] });
  assert.equal(p.modelesPieces?.length, 1);
  assert.throws(() => appliquer(p, { type: 'enregistrerModelesPieces', modeles: [{ ...m, murs: [] }] }));
  assert.throws(() => appliquer(p, { type: 'enregistrerModelesPieces', modeles: [m, m] }));
  assert.equal(appliquer(p, { type: 'enregistrerModelesPieces', modeles: [] }).modelesPieces, undefined);
});
