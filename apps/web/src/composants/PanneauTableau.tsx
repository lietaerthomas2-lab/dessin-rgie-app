import type { Commande, ModePose, PoseCable, Projet, Tableau } from '@dessin-rgie/core';
import { DIFFERENTIEL_GENERAL_PAR_DEFAUT, genererId, MODES_POSE, TABLEAU_PAR_DEFAUT } from '@dessin-rgie/core';
import { T } from '../textes.ts';
import { ChampsDisjoncteur, ChampTexte } from './Champs.tsx';
import { DIFFERENTIEL_PAR_DEFAUT, EditeurDifferentiel } from './EditeurDifferentiel.tsx';
import { Bloc } from './Bloc.tsx';

function ChampsPose({ zone, valeur, onChange }: { zone: string; valeur: PoseCable | undefined; onChange: (p: PoseCable) => void }) {
  const pose: PoseCable = valeur ?? { mode: 'paroi' };
  return (
    <div className="champs-pose" data-zone={zone}>
      <label className="champ champ-texte">
        <span>{T.poseMode}</span>
        <select value={pose.mode} data-champ="pose-mode" onChange={(e) => onChange({ ...pose, mode: e.currentTarget.value as ModePose })}>
          {MODES_POSE.map((m) => (
            <option key={m} value={m}>
              {T.posesMode[m]}
            </option>
          ))}
        </select>
      </label>
      <label className="ligne">
        <input type="checkbox" checked={pose.conduit === true} data-champ="pose-conduit" onChange={(e) => onChange({ ...pose, conduit: e.currentTarget.checked })} />
        {T.poseConduit}
      </label>
    </div>
  );
}

export function PanneauTableau({ projet, onCommande }: { projet: Projet; onCommande: (c: Commande) => void }) {
  const t: Tableau = projet.infos.tableau ?? TABLEAU_PAR_DEFAUT;
  const maj = (patch: Partial<Tableau>) => onCommande({ type: 'modifierInfos', patch: { tableau: { ...t, ...patch } } });
  return (
    <Bloc titre={T.tableau}>
      <ChampTexte label={T.nomTableau} valeur={t.nom} onValider={(v) => v.trim() !== '' && maj({ nom: v.trim() })} />
      <fieldset className="groupe-champs">
        <legend>{T.disjoncteurGeneral}</legend>
        <ChampsDisjoncteur valeur={t.disjoncteurGeneral} onChange={(d) => maj({ disjoncteurGeneral: d })} />
      </fieldset>
      <ChampTexte label={T.cableAmont} valeur={t.cableAmont ?? ''} exemple="Ex. VOB E ca 2x10" onValider={(v) => maj({ cableAmont: v.trim() })} />
      <ChampsPose zone="pose-cable-amont" valeur={t.poseCableAmont} onChange={(p) => maj({ poseCableAmont: p })} />
      <ChampTexte label={T.cableCompteur} valeur={t.cableCompteur ?? ''} exemple="Ex. XVB E ca 4x10" onValider={(v) => maj({ cableCompteur: v.trim() })} />
      <ChampsPose zone="pose-cable-compteur" valeur={t.poseCableCompteur} onChange={(p) => maj({ poseCableCompteur: p })} />
      <fieldset className="groupe-champs" data-zone="differentiel-general">
        <legend>{T.differentielGeneral}</legend>
        {t.differentielGeneral !== undefined ? (
          <>
            <EditeurDifferentiel projet={projet} differentielId={t.differentielGeneral.id} onCommande={onCommande} />
          </>
        ) : (
          <button type="button" data-action="ajouter-diff-general" onClick={() => maj({ differentielGeneral: DIFFERENTIEL_GENERAL_PAR_DEFAUT })}>
            {T.ajouterDiffGeneral}
          </button>
        )}
      </fieldset>
      <fieldset className="groupe-champs">
        <legend>{T.differentiels}</legend>
        {t.differentiels.filter((d) => d.coffretId === undefined).map((d) => (
          <EditeurDifferentiel key={d.id} projet={projet} differentielId={d.id} onCommande={onCommande} />
        ))}
        <button type="button" onClick={() => onCommande({ type: 'ajouterDifferentiel', differentiel: { ...DIFFERENTIEL_PAR_DEFAUT, id: genererId('diff') } })}>
          {T.ajouterDifferentiel}
        </button>
      </fieldset>
    </Bloc>
  );
}
