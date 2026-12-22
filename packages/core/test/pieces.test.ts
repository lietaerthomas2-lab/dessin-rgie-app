import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appliquer, detecterPieces, nomAutomatique, pieceContenant, rafraichirNomsAuto, synchroniserPieces } from '../src/index.ts';
import type { Commande } from '../src/index.ts';
import { appliquerTout, bib, element, mur, projetVide } from './helpers.ts';

// Deux pièces côte à côte : 5 m × 4 m et 3 m × 4 m, cloison en T (ses bouts touchent à peine les murs extérieurs)
const murs: Commande[] = [
  [0, 0, 8000, 0], [8000, 0, 8000, 4000], [8000, 4000, 0, 4000], [0, 4000, 0, 0], [5000, 20, 5000, 3980],
].map(([ax, ay, bx, by], i) => ({ type: 'ajouterMur', mur: mur(`m${i}`, ax!, ay!, bx!, by!) }) as Commande);

test('deux pièces fermées sont détectées, avec leur surface', () => {
  const p = appliquerTout(projetVide(), murs);
  const d = detecterPieces(p, 'rdc');
  assert.equal(d.length, 2);
  const surfaces = d.map((x) => x.surfaceM2).sort((a, b) => b - a);
  assert.ok(Math.abs((surfaces[0] ?? 0) - 4.8 * 3.8) < 0.3, `grande pièce ${surfaces[0]}`);
  assert.ok(Math.abs((surfaces[1] ?? 0) - 2.8 * 3.8) < 0.3, `petite pièce ${surfaces[1]}`);
});

test('un plan ouvert ne donne aucune pièce', () => {
  const p = appliquerTout(projetVide(), murs.slice(0, 3));
  assert.equal(detecterPieces(p, 'rdc').length, 0);
});

test('les pièces sont nommées, le nom saisi survit au déplacement d\'un mur et à la division', () => {
  let p = synchroniserPieces(appliquerTout(projetVide(), murs));
  assert.equal(Object.keys(p.pieces).length, 2);
  assert.ok(Object.values(p.pieces).every((x) => x.nomAuto === true && /^Pièce \d$/.test(x.nom)));
  const grande = Object.values(p.pieces).find((x) => pieceContenant(p, 'rdc', { x: 2500, y: 2000 })?.id === x.id)!;
  p = appliquer(p, { type: 'renommerPiece', id: grande.id, nom: 'Chambre 3' });
  assert.equal(p.pieces[grande.id]?.nomAuto, undefined);
  // la cloison recule de 50 cm : même pièce, même nom
  p = synchroniserPieces(appliquer(p, { type: 'deplacerMur', id: 'm4', a: { x: 4500, y: 20 }, b: { x: 4500, y: 3980 } }));
  assert.equal(Object.keys(p.pieces).length, 2);
  assert.equal(pieceContenant(p, 'rdc', { x: 2500, y: 2000 })?.nom, 'Chambre 3');
  // on supprime la cloison : une seule pièce, qui garde un nom
  p = synchroniserPieces(appliquer(p, { type: 'supprimerMur', id: 'm4' }));
  assert.equal(Object.keys(p.pieces).length, 1);
  assert.equal(Object.keys(synchroniserPieces(p).pieces).join(), Object.keys(p.pieces).join());
});

test('nom automatique : « Circuit prises et interrupteur chambre 3 », qui suit le nom de la pièce', () => {
  let p = synchroniserPieces(appliquerTout(projetVide(), murs));
  const chambre = pieceContenant(p, 'rdc', { x: 2500, y: 2000 })!;
  p = appliquer(p, { type: 'renommerPiece', id: chambre.id, nom: 'Chambre 3' });
  p = appliquerTout(p, [
    { type: 'creerCircuit', circuit: { id: 'c1', nom: 'Circuit', nomAuto: true } },
    { type: 'ajouterElement', element: { ...element('e1', 'prise-simple-2p-t', 1000, 1000), circuitId: 'c1' } },
    { type: 'ajouterElement', element: { ...element('e2', 'prise-simple-2p-t', 2000, 1000), circuitId: 'c1' } },
    { type: 'ajouterElement', element: { ...element('e3', 'interrupteur-simple', 3000, 1000), circuitId: 'c1' } },
  ]);
  assert.equal(nomAutomatique(p, bib, 'c1'), 'Circuit prises et interrupteur chambre 3');
  p = rafraichirNomsAuto(p, bib);
  assert.equal(p.circuits['c1']?.nom, 'Circuit prises et interrupteur chambre 3');
  p = rafraichirNomsAuto(appliquer(p, { type: 'renommerPiece', id: chambre.id, nom: 'Salon' }), bib);
  assert.equal(p.circuits['c1']?.nom, 'Circuit prises et interrupteur salon');
  // un nom saisi à la main met fin au suivi automatique
  p = appliquer(p, { type: 'modifierCircuit', id: 'c1', patch: { nom: 'Prises du fond' } });
  assert.equal(rafraichirNomsAuto(appliquer(p, { type: 'renommerPiece', id: chambre.id, nom: 'Hall' }), bib).circuits['c1']?.nom, 'Prises du fond');
});

test('étiquette de pièce déplaçable (et réinitialisable), conservée par la synchronisation', () => {
  let p = synchroniserPieces(appliquerTout(projetVide(), murs));
  const id = Object.keys(p.pieces)[0]!;
  p = appliquer(p, { type: 'deplacerEtiquettePiece', id, position: { x: 1234.4, y: 999 } });
  assert.deepEqual(p.pieces[id]?.etiquette, { x: 1234, y: 999 });
  p = synchroniserPieces(appliquer(p, { type: 'deplacerMur', id: 'm4', a: { x: 4500, y: 20 }, b: { x: 4500, y: 3980 } }));
  assert.deepEqual(p.pieces[id]?.etiquette, { x: 1234, y: 999 });
  p = appliquer(p, { type: 'deplacerEtiquettePiece', id, position: null });
  assert.equal(p.pieces[id]?.etiquette, undefined);
});

test('annexes : ajouter, renommer, réordonner, supprimer ; données invalides refusées', async () => {
  const { validerProjet } = await import('../src/index.ts');
  const page = { image: 'data:image/jpeg;base64,AAAA', largeur: 100, hauteur: 80 };
  let p = appliquerTout(projetVide(), [
    { type: 'ajouterAnnexe', annexe: { id: 'a1', nom: 'Photo coffret', origine: 'photo', pages: [page] } },
    { type: 'ajouterAnnexe', annexe: { id: 'a2', nom: 'Certificat', origine: 'pdf', pleinePage: true, pages: [page, page] } },
  ]);
  assert.equal(validerProjet(p).ok, true);
  p = appliquer(p, { type: 'deplacerAnnexe', id: 'a2', sens: -1 });
  assert.deepEqual(p.annexes?.map((a) => a.id), ['a2', 'a1']);
  p = appliquer(p, { type: 'modifierAnnexe', id: 'a1', patch: { nom: '  Tableau  ' } });
  assert.equal(p.annexes?.find((a) => a.id === 'a1')?.nom, 'Tableau');
  assert.throws(() => appliquer(p, { type: 'modifierAnnexe', id: 'a1', patch: { nom: ' ' } }));
  assert.throws(() => appliquer(p, { type: 'ajouterAnnexe', annexe: { id: 'a3', nom: 'x', origine: 'photo', pages: [{ ...page, image: 'http://x' }] } }));
  p = appliquer(p, { type: 'supprimerAnnexe', id: 'a2' });
  assert.equal(p.annexes?.length, 1);
});

test('cartouche : EAN, TVA et logo du dessinateur', async () => {
  const { creerProjetVide, construireCartouche, validerProjet } = await import('../src/index.ts');
  const p = creerProjetVide();
  p.infos.installation.codeEan = '541448900000000000';
  p.infos.dessinateur = { nom: 'A', tva: 'BE 0123.456.789', logo: 'data:image/png;base64,AAAA' };
  const c = construireCartouche(p, { page: 1, total: 2, date: new Date(2026, 0, 2) });
  assert.equal(c.ean, '541448900000000000');
  assert.equal(c.dessinateur.tva, 'BE 0123.456.789');
  assert.equal(validerProjet(JSON.parse(JSON.stringify(p))).ok, true);
  p.infos.dessinateur.signature = 'data:image/png;base64,BBBB';
  assert.equal(validerProjet(JSON.parse(JSON.stringify(p))).ok, true);
  p.infos.dessinateur.signature = 'http://x/s.png';
  assert.equal(validerProjet(JSON.parse(JSON.stringify(p))).ok, false);
  p.infos.dessinateur.signature = undefined;
  p.infos.dessinateur.logo = 'http://x/y.png';
  assert.equal(validerProjet(JSON.parse(JSON.stringify(p))).ok, false);
});
