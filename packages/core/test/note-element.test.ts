import assert from 'node:assert/strict';
import { test } from 'node:test';
import { appliquer, validerProjet } from '../src/index.ts';
import { appliquerTout, element, projetVide } from './helpers.ts';

test('note sur un symbole : enregistrée, corrigée, effacée, relue depuis le fichier', () => {
  const etageId = Object.keys(projetVide().etages)[0] ?? '';
  const p = appliquerTout(projetVide(), [{ type: 'ajouterElement', element: element('e1', 'prise-simple', 1000, 1000) }]);
  void etageId;
  const q = appliquer(p, { type: 'modifierElement', id: 'e1', patch: { note: '  mur en brique, saignée impossible ' } });
  assert.equal(q.elements.e1?.note, 'mur en brique, saignée impossible');
  assert.ok(validerProjet(JSON.parse(JSON.stringify(q))).ok);
  const r = appliquer(q, { type: 'modifierElement', id: 'e1', patch: { hauteurCm: 40 } });
  assert.equal(r.elements.e1?.note, 'mur en brique, saignée impossible', 'une autre modification garde la note');
  const s = appliquer(r, { type: 'modifierElement', id: 'e1', patch: { note: '' } });
  assert.equal('note' in (s.elements.e1 ?? {}), false);
  assert.throws(() => appliquer(p, { type: 'modifierElement', id: 'e1', patch: { note: 'x'.repeat(2001) } }));
});
