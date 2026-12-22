import { commandesImporterDxf, deviner, lireDxf, MAX_SEGMENTS_IMPORT, mursDepuisDxf } from '@dessin-rgie/core';
import type { Commande, Id, LectureDxf, Projet, UniteDxf } from '@dessin-rgie/core';
import { useMemo, useState } from 'react';
import { T } from '../textes.ts';

interface Props {
  projet: Projet;
  etageId: Id;
  onCommande: (c: Commande) => void;
  onFermer: () => void;
}

const UNITES: UniteDxf[] = ['mm', 'cm', 'm', 'in', 'ft'];
const MOTIFS_MURS = /mur|wall|gros|struct|ma[cç]onn|a-wall|paroi|cloison/i;

/** Fenêtre d'import d'un plan DXF : choix du fichier, des couches, de l'unité, aperçu, puis création des murs. */
export function ImportDxf({ projet, etageId, onCommande, onFermer }: Props) {
  const [lecture, setLecture] = useState<LectureDxf | null>(null);
  const [nom, setNom] = useState('');
  const [choisies, setChoisies] = useState<Set<string>>(new Set());
  const [unite, setUnite] = useState<UniteDxf>('mm');
  const [epaisseur, setEpaisseur] = useState(200);
  const [double, setDouble] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const ouvrir = async (f: File | undefined) => {
    if (f === undefined) return;
    setErreur(null);
    try {
      const l = lireDxf(await f.text());
      if (l.segments.length === 0) throw new Error('Aucun trait (LINE, polyligne) trouvé dans ce fichier.');
      const parNom = l.couches.filter((c) => MOTIFS_MURS.test(c.nom)).map((c) => c.nom);
      setDouble(false);
      setChoisies(new Set(parNom.length > 0 ? parNom : [l.couches[0]?.nom ?? '']));
      setUnite(deviner(l.unite, l.etendue));
      setNom(f.name);
      setLecture(l);
    } catch (e) {
      setLecture(null);
      setErreur(e instanceof Error ? e.message : String(e));
    }
  };

  const resultat = useMemo(() => (lecture === null ? null : mursDepuisDxf(lecture, { couches: choisies, unite, epaisseurMm: epaisseur, doubleTrait: double })), [lecture, choisies, unite, epaisseur, double]);
  const etage = projet.etages[etageId];
  const trop = resultat !== null && resultat.murs.length > MAX_SEGMENTS_IMPORT;

  const apercu = useMemo(() => {
    if (resultat === null || resultat.murs.length === 0) return null;
    const pts = resultat.murs.flatMap((m) => [m.a, m.b]);
    const x0 = Math.min(...pts.map((q) => q.x));
    const y0 = Math.min(...pts.map((q) => q.y));
    const w = Math.max(...pts.map((q) => q.x)) - x0 || 1;
    const h = Math.max(...pts.map((q) => q.y)) - y0 || 1;
    return { x0, y0, w, h };
  }, [resultat]);

  const importer = () => {
    if (resultat === null) return;
    try {
      onCommande({ type: 'lot', commandes: commandesImporterDxf(projet, etageId, resultat.murs, epaisseur) });
      onFermer();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : String(e));
    }
  };

  const ignores = lecture === null ? [] : Object.entries(lecture.ignores);
  return (
    <div className="modale" role="dialog" aria-modal="true" aria-label={T.importDxfTitre} data-zone="import-dxf">
      <div className="modale-corps">
        <h2>{T.importDxfTitre}</h2>
        <p className="aide">{T.importDxfAide}</p>
        <label className="champ">
          <span>{T.importDxfFichier}</span>
          <input type="file" accept=".dxf,.DXF" data-champ="dxf-fichier" onChange={(e) => void ouvrir(e.currentTarget.files?.[0])} />
        </label>
        {erreur !== null && (
          <p className="avertissement" role="alert" data-zone="dxf-erreur">
            {erreur}
          </p>
        )}
        {lecture !== null && resultat !== null && (
          <>
            <p>
              <strong>{nom}</strong> — {lecture.segments.length} {T.importDxfTraits}, {T.importDxfLong} {Math.round(lecture.etendue)} {unite}
            </p>
            <fieldset className="groupe-champs" data-zone="dxf-couches">
              <legend>{T.importDxfCouches}</legend>
              {lecture.couches.map((c) => (
                <label className="ligne" key={c.nom}>
                  <input
                    type="checkbox"
                    data-couche={c.nom}
                    checked={choisies.has(c.nom)}
                    onChange={(e) => {
                      const s = new Set(choisies);
                      if (e.currentTarget.checked) s.add(c.nom);
                      else s.delete(c.nom);
                      setChoisies(s);
                    }}
                  />
                  {c.nom} <span className="aide">({c.nb} {T.importDxfTraits})</span>
                </label>
              ))}
            </fieldset>
            <div className="ligne-champs">
              <label className="champ champ-texte">
                <span>
                  {T.importDxfUnite} ({lecture.unite !== null ? T.importDxfUniteAuto : T.importDxfUniteDevinee})
                </span>
                <select data-champ="dxf-unite" value={unite} onChange={(e) => setUnite(e.currentTarget.value as UniteDxf)}>
                  {UNITES.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </label>
              <label className="champ champ-texte">
                <span>{T.importDxfEpaisseur}</span>
                <input type="number" min={20} max={1000} value={epaisseur} data-champ="dxf-epaisseur" onChange={(e) => setEpaisseur(Math.max(20, Number(e.currentTarget.value) || 200))} />
              </label>
            </div>
            {resultat.paires > 0 && (
              <label className="ligne">
                <input type="checkbox" data-champ="dxf-double" checked={double} onChange={(e) => setDouble(e.currentTarget.checked)} />
                {T.importDxfDouble} <span className="aide">({resultat.paires} {T.importDxfPaires})</span>
              </label>
            )}
            {apercu !== null && (
              <svg className="dxf-apercu" viewBox={`${apercu.x0 - apercu.w * 0.03} ${apercu.y0 - apercu.h * 0.03} ${apercu.w * 1.06} ${apercu.h * 1.06}`} role="img" aria-label="Aperçu" data-zone="dxf-apercu">
                {resultat.murs.map((m, i) => (
                  <line key={i} x1={m.a.x} y1={m.a.y} x2={m.b.x} y2={m.b.y} stroke="#333" strokeWidth={Math.max(m.epaisseurMm ?? epaisseur, apercu.w / 250)} vectorEffect="none" />
                ))}
              </svg>
            )}
            <p data-zone="dxf-resume">
              <strong>{resultat.murs.length}</strong> {T.importDxfResume} « {etage?.nom ?? ''} » ({resultat.ecartes} {T.importDxfEcartes}).
            </p>
            {trop && <p className="avertissement">Trop de traits (maximum {MAX_SEGMENTS_IMPORT}) : décochez des couches.</p>}
            {ignores.length > 0 && (
              <p className="aide">
                {T.importDxfIgnores} {ignores.map(([t, n]) => `${n} ${t}`).join(', ')}.
              </p>
            )}
            <p className="aide">{T.importDxfAjoutes}</p>
          </>
        )}
        <div className="actions">
          <button type="button" className="primaire" data-action="dxf-importer" disabled={resultat === null || resultat.murs.length === 0 || trop} onClick={importer}>
            {T.importDxfLancer}
          </button>
          <button type="button" data-action="dxf-fermer" onClick={onFermer}>
            {T.importDxfFermer}
          </button>
        </div>
      </div>
    </div>
  );
}
