import { coffretAlimente, coffretsEnAval, genererId, lettresCircuits, listeTableaux, MODES_POSE, nomAutomatique, nomsDifferentiels, texteDifferentiel, TABLEAU_PAR_DEFAUT } from '@dessin-rgie/core';
import type { Commande, Id, ModePose, Projet } from '@dessin-rgie/core';
import { bibliotheque } from '../symboles.ts';
import { T } from '../textes.ts';
import { ChampsDisjoncteur, ChampTexte } from './Champs.tsx';
import { Icone } from './Icones.tsx';

/** Types de câble proposés dans la liste déroulante (début du texte du câble) */
const TYPES_CABLE = ['VOB', 'XGB', 'XVB', 'EXVB', 'CTMB', 'H07V-U', 'H07V-R'] as const;

/** Classes de réaction au feu (« E ca » s'écrit aussi « Eca ») */
const CLASSES_FEU = ['Eca', 'Cca', 'Aca', 'B1ca', 'B2ca', 'Dca', 'Fca'] as const;

/** Sections proposées, en mm² (écrites avec la virgule : 3G2,5) */
const NOMBRES_CONDUCTEURS = ['1', '2', '3', '4', '5'] as const;
const SECTIONS = ['1,5', '2,5', '4', '6', '10', '16'] as const;

interface CableDecoupe {
  type: string;
  classe: string;
  /** « 3G2,5 » : nombre de conducteurs, G (avec terre) ou x, section */
  conducteurs: { nb: string; sep: string; section: string } | null;
  reste: string;
}

/** Sépare le texte d'un câble en type, classe de réaction au feu, conducteurs et section, puis le reste. */
function decouperCable(texte: string): CableDecoupe {
  let reste = texte.trim();
  const type = TYPES_CABLE.find((t) => new RegExp(`^${t}(\\s|$)`, 'i').test(reste)) ?? '';
  if (type !== '') reste = reste.slice(type.length).trim();
  const m = /^(A|B1|B2|C|D|E|F)\s?ca(\s|$)/i.exec(reste);
  const classe = m === null ? '' : (CLASSES_FEU.find((k) => k.toLowerCase() === `${m[1] ?? ''}ca`.toLowerCase()) ?? '');
  if (classe !== '' && m !== null) reste = reste.slice(m[0].length).trim();
  const c = /^(\d+)\s?([GgXx×])\s?(\d+(?:[.,]\d+)?)(?:\s?mm²?)?(?=\s|$)/.exec(reste);
  const conducteurs = c === null ? null : { nb: c[1] ?? '', sep: c[2] ?? 'G', section: (c[3] ?? '').replace('.', ',') };
  if (c !== null) reste = reste.slice(c[0].length).trim();
  return { type, classe, conducteurs, reste };
}

function recomposerCable(d: CableDecoupe): string {
  const cond = d.conducteurs === null ? '' : `${d.conducteurs.nb}${d.conducteurs.sep}${d.conducteurs.section}`;
  return [d.type, d.classe, cond, d.reste].filter((x) => x !== '').join(' ');
}

interface Props {
  projet: Projet;
  circuitId: Id;
  onCommande: (c: Commande) => void;
  /** Champ à mettre au premier plan (clic droit sur le câble) */
  focus?: 'cable';
  onSupprime?: () => void;
  /** Afficher l'unifilaire d'un coffret (après sa création, ou « Voir le coffret ») */
  onCoffret?: (id: Id) => void;
}

/** Nom, lettre, disjoncteur et câble d'un circuit : même formulaire dans le panneau et dans le menu de l'unifilaire. */
export function EditeurCircuit({ projet, circuitId, onCommande, focus, onSupprime, onCoffret }: Props) {
  const c = projet.circuits[circuitId];
  if (c === undefined) return null;
  const lettre = lettresCircuits(projet).get(c.id) ?? '?';
  const diffs = (projet.infos.tableau ?? TABLEAU_PAR_DEFAUT).differentiels.filter((d) => d.coffretId === undefined);
  const alimente = coffretAlimente(projet, c.id);
  const enAval = coffretsEnAval(projet, c.id);
  const tableaux = listeTableaux(projet, (projet.infos.tableau ?? TABLEAU_PAR_DEFAUT).nom).filter((t) => t.id === undefined || !enAval.has(t.id));
  const texteCable = c.cable ?? '';
  const decoupe = decouperCable(texteCable);
  const { type: typeActuel, classe: classeActuelle } = decoupe;
  const ecrire = (d: CableDecoupe) => onCommande({ type: 'modifierCircuit', id: c.id, patch: { cable: recomposerCable(d) } });
  const recomposer = (type: string, classe: string) => ecrire({ ...decoupe, type, classe });
  const sectionActuelle = decoupe.conducteurs?.section ?? '';
  const changerSection = (v: string) => ecrire({ ...decoupe, conducteurs: v === '' ? null : { nb: decoupe.conducteurs?.nb ?? '3', sep: decoupe.conducteurs?.sep ?? 'G', section: v } });
  const changerNombre = (v: string) => ecrire({ ...decoupe, conducteurs: v === '' ? null : { nb: v, sep: decoupe.conducteurs?.sep ?? 'G', section: decoupe.conducteurs?.section ?? '2,5' } });
  const avecTerre = (decoupe.conducteurs?.sep ?? 'G').toLowerCase() === 'g';
  const changerTerre = (terre: boolean) => ecrire({ ...decoupe, conducteurs: { nb: decoupe.conducteurs?.nb ?? '3', sep: terre ? 'G' : 'x', section: decoupe.conducteurs?.section ?? '2,5' } });
  const cable = (
    <div key="cable" className="groupe-cable">
      <label className="champ champ-texte">
        <span>{T.typeCable}</span>
        <select value={typeActuel} data-champ="type-cable" onChange={(e) => recomposer(e.currentTarget.value, classeActuelle)}>
          <option value="">{T.typeCableAutre}</option>
          {TYPES_CABLE.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </label>
      <label className="champ champ-texte">
        <span>{T.classeFeu}</span>
        <select value={classeActuelle} data-champ="classe-feu" onChange={(e) => recomposer(typeActuel, e.currentTarget.value)}>
          <option value="">{T.typeCableAutre}</option>
          {CLASSES_FEU.map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
      </label>
      <label className="champ champ-texte">
        <span>{T.nombreConducteurs}</span>
        <select value={NOMBRES_CONDUCTEURS.includes((decoupe.conducteurs?.nb ?? '') as (typeof NOMBRES_CONDUCTEURS)[number]) ? (decoupe.conducteurs?.nb ?? '') : ''} data-champ="nombre-conducteurs" onChange={(e) => changerNombre(e.currentTarget.value)}>
          <option value="">{T.typeCableAutre}</option>
          {NOMBRES_CONDUCTEURS.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <label className="ligne">
        <input type="checkbox" checked={decoupe.conducteurs !== null && avecTerre} data-champ="conducteur-terre" onChange={(e) => changerTerre(e.currentTarget.checked)} />
        {T.conducteurTerre}
      </label>
      <label className="champ champ-texte">
        <span>{T.sectionCable}</span>
        <select value={SECTIONS.includes(sectionActuelle as (typeof SECTIONS)[number]) ? sectionActuelle : ''} data-champ="section-cable" onChange={(e) => changerSection(e.currentTarget.value)}>
          <option value="">{T.typeCableAutre}</option>
          {SECTIONS.map((x) => (
            <option key={x} value={x}>
              {x} mm²
            </option>
          ))}
        </select>
      </label>
      <ChampTexte
        label={T.cable}
        valeur={texteCable}
        exemple={T.cableExemple}
        autoFocus={focus === 'cable'}
        onValider={(v) => onCommande({ type: 'modifierCircuit', id: c.id, patch: { cable: v.trim() } })}
      />
    </div>
  );
  const pose = c.pose ?? { mode: 'paroi' as ModePose };
  const changerPose = (patch: Partial<typeof pose>) => onCommande({ type: 'modifierCircuit', id: c.id, patch: { pose: { ...pose, ...patch } } });
  const poseCable = (
    <fieldset className="groupe-champs" key="pose" data-zone="pose-cable">
      <legend>{T.poseCable}</legend>
      <label className="champ champ-texte">
        <span>{T.poseMode}</span>
        <select value={pose.mode} data-champ="pose-mode" onChange={(e) => changerPose({ mode: e.currentTarget.value as ModePose })}>
          {MODES_POSE.map((m) => (
            <option key={m} value={m}>
              {T.posesMode[m]}
            </option>
          ))}
        </select>
      </label>
      <label className="ligne">
        <input type="checkbox" checked={pose.conduit === true} data-champ="pose-conduit" onChange={(e) => changerPose({ conduit: e.currentTarget.checked })} />
        {T.poseConduit}
      </label>
    </fieldset>
  );
  return (
    <div className="circuit-detail">
      {focus === 'cable' && cable}
      {focus === 'cable' && poseCable}
      <ChampTexte label={T.nomCircuit} valeur={c.nom} exemple={T.nomCircuitExemple} onValider={(v) => v.trim() !== '' && onCommande({ type: 'modifierCircuit', id: c.id, patch: { nom: v.trim() } })} />
      <label className="champ champ-case">
        <input
          type="checkbox"
          data-champ="nom-auto"
          checked={c.nomAuto === true}
          onChange={(e) => {
            const auto = e.currentTarget.checked;
            const propose = auto ? nomAutomatique(projet, bibliotheque, c.id) : null;
            onCommande({ type: 'modifierCircuit', id: c.id, patch: { nomAuto: auto, ...(propose !== null && { nom: propose }) } });
          }}
        />
        <span>{T.nomAutoCircuit}</span>
      </label>
      <ChampTexte label={T.lettre} valeur={lettre} onValider={(v) => v.trim() !== '' && onCommande({ type: 'modifierCircuit', id: c.id, patch: { lettre: v.trim().toUpperCase() } })} />
      <label className="champ champ-texte">
        <span>{T.differentiel}</span>
        <select value={c.differentielId ?? ''} onChange={(e) => onCommande({ type: 'modifierCircuit', id: c.id, patch: { differentielId: e.currentTarget.value === '' ? null : e.currentTarget.value } })}>
          <option value="">{T.aucunDifferentiel}</option>
          {diffs.map((d, i) => (
            <option key={d.id} value={d.id}>
              {nomsDifferentiels(projet).get(d.id) ?? i + 1} — {texteDifferentiel(d).type}, {texteDifferentiel(d).calibre}
            </option>
          ))}
        </select>
      </label>
      {tableaux.length > 1 && (
        <label className="champ champ-texte">
          <span>{T.partDe}</span>
          <select value={c.tableauId ?? ''} data-champ="tableau-du-circuit" onChange={(e) => onCommande({ type: 'modifierCircuit', id: c.id, patch: { tableauId: e.currentTarget.value === '' ? null : e.currentTarget.value } })}>
            {tableaux.map((t) => (
              <option key={t.id ?? ''} value={t.id ?? ''}>
                {t.nom}
              </option>
            ))}
          </select>
        </label>
      )}
      <div className="actions">
        {alimente === undefined ? (
          <button
            type="button"
            data-action="creer-coffret"
            onClick={() => {
              const id = genererId('st');
              onCommande({ type: 'ajouterSousTableau', sousTableau: { id, nom: `${T.coffret} ${c.nom}`, circuitAmontId: c.id } });
              onCoffret?.(id);
              onSupprime?.();
            }}
          >
            {T.creerCoffret}
          </button>
        ) : (
          <button
            type="button"
            data-action="voir-coffret"
            onClick={() => {
              onCoffret?.(alimente.id);
              onSupprime?.();
            }}
          >
            {T.voirCoffret} « {alimente.nom} »
          </button>
        )}
      </div>
      <fieldset className="groupe-champs">
        <legend>{T.disjoncteur}</legend>
        <ChampsDisjoncteur valeur={c.disjoncteur} onChange={(d) => onCommande({ type: 'modifierCircuit', id: c.id, patch: { disjoncteur: d } })} />
      </fieldset>
      {focus !== 'cable' && cable}
      {focus !== 'cable' && poseCable}
      <div className="actions">
        <button
          type="button"
          className="danger"
          onClick={() => {
            onCommande({ type: 'supprimerCircuit', id: c.id });
            onSupprime?.();
          }}
        >
          <Icone nom="supprimer" /> {T.supprimer}
        </button>
      </div>
    </div>
  );
}
