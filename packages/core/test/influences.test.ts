import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appliquerTout, projetVide } from './helpers.ts';
import { appliquer, CODES_INFLUENCE, ecartsCanoniques, ErreurCommande, estEcartInfluence, validerProjet, valeurEcart } from '../src/index.ts';

const ligne = (id = 'i1') => ({ type: 'ajouterInfluence' as const, influence: { id, local: 'Cave compteur', ecarts: [], explication: '' } });

test('catalogue : 26 codes, valeurs normales du tableau officiel', () => {
  assert.equal(CODES_INFLUENCE.length, 26);
  assert.equal(new Set(CODES_INFLUENCE.map((c) => c.code)).size, 26);
  assert.equal(estEcartInfluence('AD', 1), false);
  assert.equal(estEcartInfluence('AD', 4), true);
  assert.equal(estEcartInfluence('AA', 5), false, 'AA : 4, 5 ou 8 sont courants');
  assert.equal(estEcartInfluence('AA', 3), true);
  assert.equal(estEcartInfluence('BC', 3), false);
  assert.equal(estEcartInfluence('BC', 4), true);
  assert.equal(estEcartInfluence('AJ', 1), true, 'AJ : 2 est la valeur normale');
  assert.equal(estEcartInfluence('GAZ', 1), true);
  assert.equal(estEcartInfluence('ZZ', 1), false);
});

test('ajouter une ligne, fixer / retirer des écarts ; une valeur normale n’est pas un écart', () => {
  let p = appliquer(projetVide(), ligne());
  p = appliquer(p, { type: 'definirEcartInfluence', id: 'i1', code: 'AD', valeur: 4 });
  p = appliquer(p, { type: 'definirEcartInfluence', id: 'i1', code: 'AA', valeur: 8 });
  assert.equal(valeurEcart(p.influences.i1 as never, 'AD'), 4);
  assert.equal(valeurEcart(p.influences.i1 as never, 'AA'), undefined, 'AA 8 est normal');
  p = appliquer(p, { type: 'definirEcartInfluence', id: 'i1', code: 'BB', valeur: 2 });
  assert.deepEqual(p.influences.i1?.ecarts.map((e) => e.code), ['AD', 'BB'], 'ordre du catalogue');
  p = appliquer(p, { type: 'definirEcartInfluence', id: 'i1', code: 'AD', valeur: 1 });
  p = appliquer(p, { type: 'definirEcartInfluence', id: 'i1', code: 'BB', valeur: null });
  assert.deepEqual(p.influences.i1?.ecarts, []);
  assert.throws(() => appliquer(p, { type: 'definirEcartInfluence', id: 'i1', code: 'AD', valeur: 9 }), ErreurCommande);
  assert.throws(() => appliquer(p, { type: 'definirEcartInfluence', id: 'i1', code: 'XX', valeur: 1 }), ErreurCommande);
  assert.throws(() => appliquer(p, ligne()), ErreurCommande);
});

test('modifier local, bâtiment, explication ; supprimer', () => {
  let p = appliquer(projetVide(), ligne());
  p = appliquer(p, { type: 'modifierInfluence', id: 'i1', patch: { local: '  Atelier ', batiment: 'Bâtiment A', explication: 'Poussières de bois' } });
  assert.equal(p.influences.i1?.local, 'Atelier');
  assert.equal(p.influences.i1?.batiment, 'Bâtiment A');
  p = appliquer(p, { type: 'modifierInfluence', id: 'i1', patch: { batiment: null } });
  assert.equal(p.influences.i1?.batiment, undefined);
  assert.equal(p.influences.i1?.explication, 'Poussières de bois');
  p = appliquer(p, { type: 'supprimerInfluence', id: 'i1' });
  assert.equal(Object.keys(p.influences).length, 0);
  assert.throws(() => appliquer(p, { type: 'supprimerInfluence', id: 'i1' }), ErreurCommande);
});

test('validation du projet : écart inconnu refusé, projet valide accepté', () => {
  const p = appliquerTout(projetVide(), [ligne(), { type: 'definirEcartInfluence', id: 'i1', code: 'AE', valeur: 3 }]);
  assert.equal(validerProjet(JSON.parse(JSON.stringify(p))).ok, true);
  const mauvais = JSON.parse(JSON.stringify(p));
  mauvais.influences.i1.ecarts = [{ code: 'AE', valeur: 99 }];
  assert.equal(validerProjet(mauvais).ok, false);
  assert.deepEqual(ecartsCanoniques([{ code: 'BB', valeur: 2 }, { code: 'AD', valeur: 3 }]).map((e) => e.code), ['AD', 'BB']);
});
