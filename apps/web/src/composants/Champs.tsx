import type { CourbeDisjoncteur, Disjoncteur } from '@dessin-rgie/core';
import { T } from '../textes.ts';

/** Champ texte : valide à la sortie du champ ou avec Entrée. */
export function ChampTexte({ label, valeur, onValider, exemple, autoFocus }: { label: string; valeur: string; onValider: (v: string) => void; exemple?: string; autoFocus?: boolean }) {
  return (
    <label className="champ champ-texte">
      <span>{label}</span>
      <input
        type="text"
        key={valeur}
        defaultValue={valeur}
        autoFocus={autoFocus}
        placeholder={exemple}
        onBlur={(e) => {
          if (e.currentTarget.value !== valeur) onValider(e.currentTarget.value);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
    </label>
  );
}

export function ChampNombreLibre({ label, valeur, onValider, min = 1 }: { label: string; valeur: number | ''; onValider: (v: number) => void; min?: number }) {
  return (
    <label className="champ champ-texte">
      <span>{label}</span>
      <input
        type="number"
        inputMode="decimal"
        min={min}
        key={String(valeur)}
        defaultValue={valeur}
        onBlur={(e) => {
          const v = e.currentTarget.valueAsNumber;
          if (Number.isFinite(v) && v >= min && v !== valeur) onValider(v);
          else e.currentTarget.value = String(valeur);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
    </label>
  );
}

export const DISJONCTEUR_PAR_DEFAUT: Disjoncteur = { poles: 2, courbe: 'C', calibreA: 16, pouvoirCoupureA: 3000 };

/** Saisie d'un disjoncteur : tant que le calibre n'est pas donné, rien n'est inventé (affiché « à préciser »). */
export function ChampsDisjoncteur({ valeur, onChange }: { valeur: Disjoncteur | undefined; onChange: (d: Disjoncteur | undefined) => void }) {
  const d = valeur;
  const maj = (patch: Partial<Disjoncteur>) => onChange({ ...(d ?? DISJONCTEUR_PAR_DEFAUT), ...patch });
  return (
    <div className="ligne-champs">
      <ChampNombreLibre label={T.calibreA} valeur={d?.calibreA ?? ''} onValider={(v) => maj({ calibreA: v })} />
      <label className="champ champ-texte">
        <span>{T.poles}</span>
        <select value={d?.poles ?? 2} disabled={d === undefined} onChange={(e) => maj({ poles: Number(e.currentTarget.value) as Disjoncteur['poles'] })}>
          {[1, 2, 3, 4].map((n) => (
            <option key={n} value={n}>
              {n}P
            </option>
          ))}
        </select>
      </label>
      <label className="champ champ-texte">
        <span>{T.courbe}</span>
        <select value={d?.courbe ?? 'C'} disabled={d === undefined} onChange={(e) => maj({ courbe: e.currentTarget.value as CourbeDisjoncteur })}>
          {(['B', 'C', 'D'] as const).map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </label>
      <ChampNombreLibre label={T.pouvoirCoupure} valeur={d?.pouvoirCoupureA ?? ''} onValider={(v) => maj({ pouvoirCoupureA: v })} />
    </div>
  );
}
