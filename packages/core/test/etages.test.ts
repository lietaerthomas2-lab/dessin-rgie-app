import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appliquer, commandeAjouterEtage, commandesCopierStructure, commandesSupprimerEtage, synchroniserPieces, validerProjet } from '../src/index.ts';
import { appliquerTout, mur, projetVide } from './helpers.ts';

const carre = (etageId: string) =>
  [mur(`${etageId}-a`, 0, 0, 4000, 0), mur(`${etageId}-b`, 4000, 0, 4000, 4000), mur(`${etageId}-c`, 4000, 4000, 0, 4000), mur(`${etageId}-d`, 0, 4000, 0, 0)].map((m) => ({ ...m, etageId }));

test('ajouter, ordonner et renommer des étages', () => {
  let p = projetVide();
  const haut = commandeAjouterEtage(p, false);
  p = appliquer(p, haut.commande);
  const cave = commandeAjouterEtage(p, true);
  p = appliquer(p, cave.commande);
  assert.deepEqual(Object.values(p.etages).map((e) => e.nom), ['Sous-sol', 'Rez-de-chaussée', 'Étage 1']);
  p = appliquer(p, { type: 'deplacerEtage', id: haut.id, sens: -1 });
  assert.deepEqual(Object.keys(p.etages).slice(1), [haut.id, 'rdc']);
  assert.equal(validerProjet(JSON.parse(JSON.stringify(p))).ok, true);
  assert.throws(() => appliquer(p, { type: 'ajouterEtage', etage: { id: 'x', nom: 'sous-sol' } }));
});

test('copier la structure puis supprimer un étage emporte tout son contenu', () => {
  let p = projetVide();
  p = appliquerTout(p, carre('rdc').map((m) => ({ type: 'ajouterMur', mur: m }) as const));
  p = appliquer(p, { type: 'ajouterOuverture', ouverture: { id: 'o1', etageId: 'rdc', murId: 'rdc-a', type: 'porte', distanceMm: 2000, largeurMm: 900, hauteurMm: 2100, allegeMm: 0, cote: 1, charniere: 'gauche' } });
  const haut = commandeAjouterEtage(p, false);
  p = appliquer(p, haut.commande);
  p = appliquerTout(p, commandesCopierStructure(p, 'rdc', haut.id));
  assert.equal(Object.values(p.murs).filter((m) => m.etageId === haut.id).length, 4);
  assert.equal(Object.values(p.ouvertures).filter((o) => o.etageId === haut.id).length, 1);
  p = synchroniserPieces(p);
  const noms = Object.values(p.pieces).map((x) => x.nom);
  assert.equal(new Set(noms).size, noms.length, `noms uniques entre étages : ${noms.join(', ')}`);
  assert.throws(() => appliquer(p, { type: 'supprimerEtage', id: haut.id }), /pas vide/);
  p = appliquerTout(p, commandesSupprimerEtage(p, haut.id));
  assert.equal(Object.keys(p.etages).length, 1);
  assert.equal(Object.values(p.murs).every((m) => m.etageId === 'rdc'), true);
  assert.equal(Object.values(p.pieces).every((x) => x.etageId === 'rdc'), true);
  assert.throws(() => appliquer(p, { type: 'supprimerEtage', id: 'rdc' }), /au moins un étage/);
});

test('noms automatiques des différentiels', async () => {
  const { nomsDifferentiels } = await import('../src/index.ts');
  let p = projetVide();
  p = appliquer(p, { type: 'ajouterDifferentiel', differentiel: { id: 'd1', type: 'A', sensibiliteMa: 30, calibreA: 40, poles: 2, pouvoirCoupureA: 3000 } });
  p = appliquer(p, { type: 'ajouterDifferentiel', differentiel: { id: 'd2', type: 'A', sensibiliteMa: 30, calibreA: 40, poles: 2, pouvoirCoupureA: 3000 } });
  assert.equal(nomsDifferentiels(p).get('d1'), 'Diff30 (vide)');
  assert.equal(nomsDifferentiels(p).get('d2'), 'Diff30 (vide) (2)');
  for (const [i, l] of ['A', 'B', 'C', 'D', 'E'].entries()) {
    p = appliquer(p, { type: 'creerCircuit', circuit: { id: `c${i}`, nom: `Circuit ${l}`, lettre: l, differentielId: 'd1' } as never });
  }
  p = appliquer(p, { type: 'creerCircuit', circuit: { id: 'cf', nom: 'F', lettre: 'F', differentielId: 'd2' } as never });
  const noms = nomsDifferentiels(p);
  assert.equal(noms.get('d1'), 'Diff30 A->E');
  assert.equal(noms.get('d2'), 'Diff30 F');
  assert.equal(noms.get('diff-general'), 'Diff300 général');
});

test('influences externes : une ligne automatique par pièce', async () => {
  const { synchroniserInfluences, AIDE_INFLUENCE, CODES_INFLUENCE } = await import('../src/index.ts');
  for (const c of CODES_INFLUENCE) assert.ok(AIDE_INFLUENCE[c.code]?.explication, `aide manquante : ${c.code}`);
  for (const c of CODES_INFLUENCE) for (const k of Object.keys(AIDE_INFLUENCE[c.code]?.niveaux ?? {})) assert.ok(c.valeurs.includes(Number(k)), `${c.code} ${k}`);
  let p = projetVide();
  p = appliquerTout(p, carre('rdc').map((m) => ({ type: 'ajouterMur', mur: m }) as const));
  p = synchroniserPieces(p);
  p = synchroniserInfluences(p);
  const lignes = Object.values(p.influences);
  assert.equal(lignes.length, 1);
  assert.equal(lignes[0]?.local, Object.values(p.pieces)[0]?.nom);
  assert.equal(lignes[0]?.auto, true);
  assert.equal(synchroniserInfluences(p), p, 'idempotent');
  // renommer la pièce renomme le local
  const pid = Object.keys(p.pieces)[0] as string;
  p = synchroniserInfluences(appliquer(p, { type: 'renommerPiece', id: pid, nom: 'Salon' }));
  assert.equal(Object.values(p.influences)[0]?.local, 'Salon');
  // supprimer la ligne : pas recréée ; rétablir : recréée
  p = synchroniserInfluences(appliquer(p, { type: 'supprimerInfluence', id: Object.keys(p.influences)[0] as string }));
  assert.equal(Object.keys(p.influences).length, 0);
  p = synchroniserInfluences(appliquer(p, { type: 'retablirInfluencesPieces' }));
  assert.equal(Object.keys(p.influences).length, 1);
  // pièce disparue : ligne vide retirée, ligne avec écarts conservée
  const id = Object.keys(p.influences)[0] as string;
  p = appliquer(p, { type: 'definirEcartInfluence', id, code: 'AD', valeur: 4 });
  const sansMurs = appliquerTout(p, Object.values(p.murs).map((m) => ({ type: 'supprimerMur', id: m.id }) as const));
  const apres = synchroniserInfluences(synchroniserPieces(sansMurs));
  assert.equal(Object.keys(apres.influences).length, 1);
  assert.equal(Object.values(apres.influences)[0]?.auto, undefined);
  assert.equal(Object.values(apres.influences)[0]?.pieceId, undefined);
});
