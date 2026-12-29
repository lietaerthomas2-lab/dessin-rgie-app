import { AIDE_INFLUENCE, CODES_INFLUENCE, genererId, LIBELLE_GROUPE_INFLUENCE, lignesInfluences, texteNormal, valeurEcart } from '@dessin-rgie/core';
import type { Commande, GroupeInfluence, Influence, Projet } from '@dessin-rgie/core';
import { BoutonOutil, ColonneOutils } from './ColonneOutils.tsx';
import { T } from '../textes.ts';

interface Props {
  projet: Projet;
  onCommande: (c: Commande) => void;
}

const GROUPES: GroupeInfluence[] = ['environnement', 'utilisation', 'batiment', 'explosion'];

function Texte({ valeur, onValider, etiquette, largeur }: { valeur: string; onValider: (v: string) => void; etiquette: string; largeur: number }) {
  return (
    <input
      type="text"
      key={valeur}
      defaultValue={valeur}
      aria-label={etiquette}
      style={{ width: largeur }}
      onBlur={(e) => {
        if (e.currentTarget.value !== valeur) onValider(e.currentTarget.value);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
    />
  );
}

const ETAPES_AIDE = [
  'Les lignes sont créées toutes seules : une par pièce du plan de position (le nom suit celui de la pièce). Ajoutez à la main un local qui n’est pas sur le plan (extérieur, bâtiment annexe…).',
  'La ligne grisée « Influences externes non spécifiques » donne, pour chaque colonne, la valeur considérée comme courante. Si votre local est dans ce cas, ne touchez à rien.',
  'Ne remplissez une case que si le local s’écarte de cette valeur courante : choisissez alors le chiffre qui décrit la situation (survolez la case ou lisez le glossaire ci-dessous). Un chiffre plus élevé veut en général dire une contrainte plus sévère.',
  'Dans « Remarques », justifiez chaque écart en quelques mots (ex. « salle de bain : projections d’eau »). Les colonnes GAZ et POUSSIÈRE ne servent que pour une zone à risque d’explosion.',
  'Les lettres des colonnes viennent du RGIE : A = environnement, B = utilisation, C = bâtiment. Passez la souris sur un en-tête pour lire son nom complet.',
];

/** Explication d'une valeur : « 3 — Aspersion (pluie) » */
const titreValeur = (code: string, v: number): string => {
  const n = AIDE_INFLUENCE[code]?.niveaux?.[v];
  return n === undefined ? String(v) : `${v} — ${n}`;
};

function AideInfluences() {
  return (
    <details className="influences-aide" data-zone="aide-influences" open>
      <summary>{T.influenceAideTitre}</summary>
      <ol>
        {ETAPES_AIDE.map((e) => (
          <li key={e}>{e}</li>
        ))}
      </ol>
      <details className="influences-glossaire" data-zone="glossaire-influences">
        <summary>{T.influenceAideColonnes}</summary>
        <table>
          <thead>
            <tr>
              <th>{T.influenceAideCode}</th>
              <th>{T.influenceAideSens}</th>
              <th>{T.influenceAideChiffres}</th>
            </tr>
          </thead>
          <tbody>
            {GROUPES.flatMap((g) => [
              <tr key={g} className={`inf-${g}`}>
                <th colSpan={3}>{LIBELLE_GROUPE_INFLUENCE[g]}</th>
              </tr>,
              ...CODES_INFLUENCE.filter((c) => c.groupe === g).map((c) => {
                const a = AIDE_INFLUENCE[c.code];
                return (
                  <tr key={c.code} data-aide-code={c.code}>
                    <td>
                      <strong>{c.code === 'POUSSIERE' ? 'POUSSIÈRE' : c.code}</strong>
                      <br />
                      {c.libelle}
                      <br />
                      <span className="aide">Courant : {texteNormal(c) === '' ? '—' : texteNormal(c)}</span>
                    </td>
                    <td>
                      {a?.explication}
                      {a?.exemple !== undefined && (
                        <>
                          <br />
                          <em>
                            {T.influenceAideExemple} : {a.exemple}
                          </em>
                        </>
                      )}
                    </td>
                    <td>
                      {a?.niveaux === undefined ? (
                        <span className="aide">{c.valeurs[0]} à {c.valeurs[c.valeurs.length - 1]}</span>
                      ) : (
                        <ul>
                          {Object.keys(a.niveaux)
                            .map(Number)
                            .map((v) => (
                              <li key={v} className={c.normales.includes(v) ? 'normal' : undefined}>
                                {titreValeur(c.code, v)}
                              </li>
                            ))}
                        </ul>
                      )}
                    </td>
                  </tr>
                );
              }),
            ])}
          </tbody>
        </table>
      </details>
    </details>
  );
}

/** Tableau des influences externes : valeurs non spécifiques du bâtiment, puis une ligne par local qui s'en écarte. */
export function Influences({ projet, onCommande }: Props) {
  const lignes = lignesInfluences(projet);
  const ajouter = () => onCommande({ type: 'ajouterInfluence', influence: { id: genererId('inf'), local: '', ecarts: [], explication: '' } });
  return (
    <div className="zone-unifilaire-complete uni-avec-colonne">
      <ColonneOutils label={T.infOutils}>
        <BoutonOutil icone="ajouter" texte={T.influenceAjouterCourt} nom={T.influenceAjouter} titre={T.influenceAjouter} donnees={{ 'data-action': 'influence-ajouter' }} onClick={ajouter} />
        <BoutonOutil icone="refaire" texte={T.influenceRetablirCourt} nom={T.influenceRetablir} titre={T.influenceRetablir} donnees={{ 'data-action': 'influences-retablir' }} onClick={() => onCommande({ type: 'retablirInfluencesPieces' })} />
      </ColonneOutils>
      <div className="uni-centre">
      <div className="influences-vue" data-vue="influences">
      <div className="uni-outil influences-outil">
        <span className="aide">{T.influenceAide}</span>
      </div>
      <AideInfluences />
      <div className="influences-defilement">
        <table className="influences-tableau" data-tableau-influences>
          <thead>
            <tr>
              <th rowSpan={3} className="inf-n">
                {T.influenceNumero}
              </th>
              <th rowSpan={3} className="inf-texte">
                {T.influenceBatiment}
              </th>
              <th rowSpan={3} className="inf-texte">
                {T.influenceLocal}
              </th>
              {GROUPES.map((g) => (
                <th key={g} colSpan={CODES_INFLUENCE.filter((c) => c.groupe === g).length} className={`inf-groupe inf-${g}`}>
                  {LIBELLE_GROUPE_INFLUENCE[g]}
                </th>
              ))}
              <th rowSpan={3} className="inf-texte">
                {T.influenceRemarques}
              </th>
              <th rowSpan={3} />
            </tr>
            <tr>
              {CODES_INFLUENCE.map((c) => (
                <th key={c.code} className="inf-libelle" title={`${c.libelle} — ${AIDE_INFLUENCE[c.code]?.explication ?? ''}`}>
                  <span>{c.libelle}</span>
                </th>
              ))}
            </tr>
            <tr>
              {CODES_INFLUENCE.map((c) => (
                <th key={c.code} className="inf-code" title={c.libelle}>
                  {c.code === 'POUSSIERE' ? 'POUS.' : c.code}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="inf-normal" data-ligne-normale>
              <td colSpan={3}>{T.influenceNonSpecifiques}</td>
              {CODES_INFLUENCE.map((c) => (
                <td key={c.code} className="inf-case">
                  {texteNormal(c)}
                </td>
              ))}
              <td colSpan={2} />
            </tr>
            {lignes.map((l: Influence, i) => (
              <tr key={l.id} data-influence-ligne={l.id}>
                <td className="inf-n">{i + 1}</td>
                <td>
                  <Texte valeur={l.batiment ?? ''} etiquette={T.influenceBatiment} largeur={100} onValider={(v) => onCommande({ type: 'modifierInfluence', id: l.id, patch: { batiment: v } })} />
                </td>
                <td title={l.pieceId !== undefined ? T.influenceAuto : undefined}>
                  <Texte
                    valeur={l.local}
                    etiquette={T.influenceLocal}
                    largeur={150}
                    onValider={(v) =>
                      l.pieceId !== undefined && v.trim() !== '' ? onCommande({ type: 'renommerPiece', id: l.pieceId, nom: v }) : onCommande({ type: 'modifierInfluence', id: l.id, patch: { local: v } })
                    }
                  />
                </td>
                {CODES_INFLUENCE.map((c) => {
                  const v = valeurEcart(l, c.code);
                  return (
                    <td key={c.code} className={`inf-case${v !== undefined ? ' inf-ecart' : ''}`}>
                      <select
                        data-code={c.code}
                        aria-label={`${c.code} — ${c.libelle}`}
                        title={v !== undefined ? titreValeur(c.code, v) : `${c.libelle} — ${T.influenceCaseVide}`}
                        value={v ?? ''}
                        onChange={(e) => onCommande({ type: 'definirEcartInfluence', id: l.id, code: c.code, valeur: e.currentTarget.value === '' ? null : Number(e.currentTarget.value) })}
                      >
                        <option value="">·</option>
                        {c.valeurs
                          .filter((x) => !c.normales.includes(x))
                          .map((x) => (
                            <option key={x} value={x} title={titreValeur(c.code, x)}>
                              {x}
                            </option>
                          ))}
                      </select>
                    </td>
                  );
                })}
                <td>
                  <Texte valeur={l.explication} etiquette={T.influenceRemarques} largeur={220} onValider={(v) => onCommande({ type: 'modifierInfluence', id: l.id, patch: { explication: v } })} />
                </td>
                <td>
                  <button type="button" className="danger" data-action="influence-supprimer" aria-label={T.supprimer} title={T.supprimer} onClick={() => onCommande({ type: 'supprimerInfluence', id: l.id })}>
                    ×
                  </button>
                </td>
              </tr>
            ))}
            {lignes.length === 0 && (
              <tr>
                <td colSpan={CODES_INFLUENCE.length + 5} className="aide">
                  {T.influenceVide}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
      </div>
    </div>
  );
}
