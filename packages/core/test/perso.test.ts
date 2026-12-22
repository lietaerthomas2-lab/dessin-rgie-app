import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deplacerChemin, appliquer, creerProjetVide, ErreurCommande, formesVersSvg, idPersoDepuisNom, nettoyerSvg, svgVersFormes, validerProjet, validerSymbolePerso } from '../src/index.ts';
import type { Forme, SymbolePerso } from '../src/index.ts';
import { element, projetVide } from './helpers.ts';

const formes: Forme[] = [
  { t: 'ligne', x1: 100, y1: 190, x2: 100, y2: 130 },
  { t: 'cercle', cx: 100, cy: 100, r: 30, plein: true },
  { t: 'rect', x: 40, y: 40, w: 120, h: 20 },
  { t: 'arc', x1: 55, y1: 95, x2: 145, y2: 95, cx: 100, cy: 165 },
  { t: 'texte', x: 100, y: 20, texte: 'a<b & c', taille: 20 },
];

function perso(id = 'perso-prise-cave', extra: Partial<SymbolePerso> = {}): SymbolePerso {
  return {
    symbole: {
      id,
      nom: 'Prise de cave',
      categorie: 'prises',
      svg: `${id}.svg`,
      tailleMm: { w: 200, h: 200 },
      ancre: { x: 100, y: 100 },
      hauteurDefautCm: 30,
      pointsAccroche: [{ id: 'centre', x: 0, y: 0 }],
      faceMur: 'bas',
      unifilaire: { svg: `${id}.svg`, role: 'charge' },
    },
    plan: { svg: formesVersSvg(formes, { x: 0, y: 0, w: 200, h: 200 }, 8), formes },
    uni: { svg: formesVersSvg([{ t: 'ligne', x1: 0, y1: 0, x2: 20, y2: 0 }], { x: 0, y: -18, w: 40, h: 36 }, 1.6) },
    ...extra,
  };
}

test('nettoyerSvg : refuse les scripts et supprime événements, liens, styles et images', () => {
  assert.equal(nettoyerSvg('<svg viewBox="0 0 10 10"><script>alert(1)</script></svg>').ok, false);
  assert.equal(nettoyerSvg('<svg viewBox="0 0 10 10"><foreignObject/></svg>').ok, false);
  assert.equal(nettoyerSvg('<!DOCTYPE svg [<!ENTITY x "y">]><svg viewBox="0 0 10 10"/>').ok, false);
  const r = nettoyerSvg(
    '<svg viewBox="0 0 10 10" onload="x()"><image href="http://x/a.png"/><a href="javascript:x()"><path d="M0 0L5 5" onclick="x()" style="fill:url(#a)" stroke="red"/></a><rect width="javascript:1" height="3"/></svg>',
  );
  assert.ok(r.ok);
  if (r.ok) {
    assert.ok(!/onload|onclick|javascript|image|href|style|url\(/.test(r.svg), r.svg);
    assert.ok(r.svg.includes('stroke="currentColor"'), 'les couleurs deviennent currentColor');
    assert.ok(r.svg.includes('<path d="M0 0L5 5"'));
  }
});

test('nettoyerSvg : cadre depuis viewBox ou width/height ; refus sans dimensions', () => {
  const a = nettoyerSvg('<svg xmlns="http://www.w3.org/2000/svg" width="40px" height="20px"><line x1="0" y1="0" x2="4" y2="4"/></svg>');
  assert.ok(a.ok && a.w === 40 && a.h === 20);
  assert.equal(nettoyerSvg('<svg><line/></svg>').ok, false);
  assert.equal(nettoyerSvg('pas du svg').ok, false);
});

test('formes → SVG → formes : aller-retour, texte échappé', () => {
  const svg = formesVersSvg(formes, { x: 0, y: 0, w: 200, h: 200 }, 8);
  assert.ok(svg.includes('a&lt;b &amp; c'));
  assert.ok(!svg.includes('<b '));
  const retour = svgVersFormes(svg);
  assert.deepEqual(retour, formes);
  assert.equal(svgVersFormes('<svg viewBox="0 0 1 1"><g transform="rotate(5)"><line x1="0" y1="0" x2="1" y2="1"/></g></svg>'), undefined);
});

test('symbole personnalisé : enregistrement, remplacement, suppression refusée si posé', () => {
  let p = projetVide();
  p = appliquer(p, { type: 'enregistrerSymbolePerso', perso: perso() });
  assert.equal(p.symbolesPerso?.['perso-prise-cave']?.symbole.perso, true);
  p = appliquer(p, { type: 'enregistrerSymbolePerso', perso: perso('perso-prise-cave', { plan: { svg: '<svg viewBox="0 0 200 200"><circle cx="1" cy="1" r="1" onclick="x()"/></svg>' } }) });
  assert.ok(!p.symbolesPerso?.['perso-prise-cave']?.plan.svg.includes('onclick'));
  assert.throws(() => appliquer(p, { type: 'enregistrerSymbolePerso', perso: perso('prise-sans-prefixe') }), ErreurCommande);
  assert.throws(() => appliquer(p, { type: 'enregistrerSymbolePerso', perso: perso('perso-x', { uni: undefined }) }), ErreurCommande);
  p = appliquer(p, { type: 'ajouterElement', element: element('el', 'perso-prise-cave', 0, 0) });
  assert.throws(() => appliquer(p, { type: 'supprimerSymbolePerso', id: 'perso-prise-cave' }), ErreurCommande);
  p = appliquer(p, { type: 'supprimerElement', id: 'el' });
  p = appliquer(p, { type: 'supprimerSymbolePerso', id: 'perso-prise-cave' });
  assert.equal(Object.keys(p.symbolesPerso ?? {}).length, 0);
});

test('un projet enregistré garde ses symboles ; un fichier trafiqué est refusé', () => {
  const p = appliquer(creerProjetVide(), { type: 'enregistrerSymbolePerso', perso: perso() });
  assert.ok(validerProjet(JSON.parse(JSON.stringify(p))).ok);
  const trafique = JSON.parse(JSON.stringify(p));
  trafique.symbolesPerso['perso-prise-cave'].plan.svg = '<svg viewBox="0 0 1 1"><script>1</script></svg>';
  assert.equal(validerProjet(trafique).ok, false);
});

test('identifiant depuis un nom', () => {
  assert.equal(idPersoDepuisNom('Prise de cave n°2 !'), 'perso-prise-de-cave-n-2');
  assert.equal(idPersoDepuisNom('???'), 'perso-symbole');
  assert.ok(validerSymbolePerso(perso()).ok);
});

test('deplacerChemin : absolu décalé, relatif inchangé', () => {
  assert.equal(deplacerChemin('M10 10 L20 10 H30 V40 Z', 5, 1), 'M15 11 L25 11 H35 V41 Z');
  assert.equal(deplacerChemin('M0 0 l10 0 c1 1 2 2 3 3', 5, 5), 'M5 5 l10 0 c1 1 2 2 3 3');
  assert.equal(deplacerChemin('M0 0 A5 5 0 1 0 10 0', 1, 2), 'M1 2 A5 5 0 1 0 11 2');
});

test('demi-cercle : les quatre sens et l’arc ouvert font l’aller-retour SVG', () => {
  for (const sens of ['haut', 'bas', 'gauche', 'droite'] as const) {
    for (const ouvert of [false, true]) {
      const f: Forme = { t: 'demi', cx: 100, cy: 80, r: 30, sens, ...(ouvert && { ouvert }) };
      const svg = formesVersSvg([f], { x: 0, y: 0, w: 200, h: 200 }, 8);
      assert.deepEqual(svgVersFormes(svg), [f], `${sens} ${ouvert}`);
    }
  }
  assert.ok(formesVersSvg([{ t: 'demi', cx: 100, cy: 100, r: 20, sens: 'haut' }], { x: 0, y: 0, w: 200, h: 200 }, 8).includes('M80 100 A20 20 0 0 1 120 100 Z'));
});
