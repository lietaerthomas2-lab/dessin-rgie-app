import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appliquer, creerProjetVide, rueEtNumero, titreDossierAuto } from '../src/index.ts';

test('rue et numéro : sans code postal ni commune', () => {
  assert.equal(rueEtNumero('Rue de la station 4, 1000 Bruxelles'), 'Rue de la station 4');
  assert.equal(rueEtNumero('Rue de la station 4 1000 Bruxelles'), 'Rue de la station 4');
  assert.equal(rueEtNumero('Avenue Louise 12\n1050 Ixelles'), 'Avenue Louise 12');
  assert.equal(rueEtNumero(undefined), '');
});

test('nom automatique du dossier : date client - rue n°', () => {
  const p0 = creerProjetVide({ dateDossier: '2026-11-24' });
  assert.equal(titreDossierAuto(p0.infos), null);
  const p1 = appliquer(p0, { type: 'modifierInfos', patch: { client: { nom: 'Dupont' } } });
  assert.equal(p1.infos.titre, '2026-11-24 Dupont');
  const p2 = appliquer(p1, { type: 'modifierInfos', patch: { client: { nom: 'Dupont', adresse: 'Rue de la station 4, 1000 Bruxelles' } } });
  assert.equal(p2.infos.titre, '2026-11-24 Dupont - Rue de la station 4');
  const p3 = appliquer(p2, { type: 'modifierInfos', patch: { dateDossier: '2026-12-01' } });
  assert.equal(p3.infos.titre, '2026-12-01 Dupont - Rue de la station 4');
  // titre saisi à la main : il n'est plus recalculé, jusqu'au retour au mode automatique
  const p4 = appliquer(p3, { type: 'modifierInfos', patch: { titre: 'Mon titre' } });
  const p5 = appliquer(p4, { type: 'modifierInfos', patch: { client: { nom: 'Martin', adresse: 'Rue X 1' } } });
  assert.equal(p5.infos.titre, 'Mon titre');
  const p6 = appliquer(p5, { type: 'modifierInfos', patch: { titreManuel: false } });
  assert.equal(p6.infos.titre, '2026-12-01 Martin - Rue X 1');
});
