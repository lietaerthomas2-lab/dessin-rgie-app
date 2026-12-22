import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { construireBibliotheque, validerSymbole } from '../../core/src/index.ts';

const racine = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const fichiers = readdirSync(join(racine, 'data')).filter((f) => f.endsWith('.json'));

test('la bibliothèque contient des symboles', () => {
  assert.ok(fichiers.length > 0);
});

for (const f of fichiers) {
  test(`symbole ${f} : JSON valide, SVG présent, id = nom du fichier`, () => {
    const brut = JSON.parse(readFileSync(join(racine, 'data', f), 'utf8'));
    const r = validerSymbole(brut);
    assert.ok(r.ok, r.ok ? '' : r.erreurs.join(' ; '));
    if (!r.ok) return;
    assert.equal(`${r.symbole.id}.json`, f);
    assert.ok(existsSync(join(racine, 'svg', r.symbole.svg)), `SVG manquant : ${r.symbole.svg}`);
    const svg = readFileSync(join(racine, 'svg', r.symbole.svg), 'utf8');
    assert.match(svg, /<svg[\s>]/);
  });
}

test('ids uniques dans la bibliothèque', () => {
  const symboles = fichiers.map((f) => {
    const r = validerSymbole(JSON.parse(readFileSync(join(racine, 'data', f), 'utf8')));
    if (!r.ok) throw new Error(f);
    return r.symbole;
  });
  assert.doesNotThrow(() => construireBibliotheque(symboles));
  assert.throws(() => construireBibliotheque([...symboles, ...symboles]));
});

test('le validateur rejette les symboles incorrects', () => {
  const mauvais = [
    null,
    {},
    { id: 'Prise Double', nom: 'x' },
    { id: 'ok', nom: 'x', categorie: 'c', svg: 'x.png', tailleMm: { w: 1, h: 1 }, ancre: { x: 0, y: 0 }, hauteurDefautCm: 0, pointsAccroche: [] },
    { id: 'ok', nom: 'x', categorie: 'c', svg: 'x.svg', tailleMm: { w: 0, h: 1 }, ancre: { x: 0, y: 0 }, hauteurDefautCm: 0, pointsAccroche: [] },
    { id: 'ok', nom: 'x', categorie: 'c', svg: 'x.svg', tailleMm: { w: 1, h: 1 }, ancre: { x: 0, y: 0 }, hauteurDefautCm: 0, pointsAccroche: [{ id: 'a', x: 0, y: 0 }, { id: 'a', x: 1, y: 1 }] },
  ];
  for (const m of mauvais) assert.equal(validerSymbole(m).ok, false);
});

test('aucun SVG ne contient de code exécutable (ils sont insérés tels quels dans la page)', () => {
  const interdit = [/<script/i, /\son[a-z]+\s*=/i, /javascript:/i, /<foreignObject/i, /<iframe/i];
  for (const f of readdirSync(join(racine, 'svg')).filter((n) => n.endsWith('.svg'))) {
    const svg = readFileSync(join(racine, 'svg', f), 'utf8');
    for (const motif of interdit) assert.doesNotMatch(svg, motif, `${f} : contenu non autorisé ${motif}`);
  }
});

test('les dessins d\'unifilaire existent, sont sûrs et ont leur ligne de raccordement en y = 0', () => {
  const avec = fichiers
    .map((f) => JSON.parse(readFileSync(join(racine, 'data', f), 'utf8')))
    .filter((d) => d.unifilaire !== undefined);
  assert.ok(avec.length >= 8, 'les symboles de prises, interrupteurs et luminaires ont un dessin d\'unifilaire');
  for (const d of avec) {
    const chemin = join(racine, 'svg-uni', d.unifilaire.svg);
    assert.ok(existsSync(chemin), `SVG d'unifilaire manquant : ${d.unifilaire.svg}`);
    const svg = readFileSync(chemin, 'utf8');
    assert.doesNotMatch(svg, /<script|\son[a-z]+\s*=|javascript:|<foreignObject/i);
    assert.match(svg, /viewBox="0 -18 \d+ 36"/, `${d.id} : viewBox attendu « 0 -18 L 36 »`);
  }
});
