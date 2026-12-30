import type { ReactNode } from 'react';
import type { Commande, Projet } from '@dessin-rgie/core';
import { NOMS_PIECES_COURANTS, commandesDeplacerMur, commandesRedresserMurs, distance, etiquettesElements, extremiteALongueur, liensCommande, numerosPoints, prochainPoint } from '@dessin-rgie/core';
import { formaterLongueur } from '../lib/magnetisme.ts';
import { bibliotheque } from '../symboles.ts';
import { T } from '../textes.ts';
import { ChampTexte } from './Champs.tsx';
import { Icone } from './Icones.tsx';
import { SymboleIcone } from './SymboleIcone.tsx';
import type { Selection } from './Plan.tsx';
import { Bloc } from './Bloc.tsx';

interface Props {
  projet: Projet;
  selection: Selection;
  onCommande: (c: Commande) => void;
}

/** Champ numérique : valide à la sortie du champ ou avec Entrée ; une valeur refusée revient à l'ancienne. */
function ChampNombre({
  label,
  valeur,
  min = 0,
  step = 1,
  onValider,
}: {
  label: string;
  valeur: number;
  min?: number;
  step?: number;
  onValider: (v: number) => void;
}) {
  return (
    <label className="champ">
      <span>{label}</span>
      <input
        type="number"
        inputMode="decimal"
        min={min}
        step={step}
        // key : le champ se réinitialise quand la valeur change (annuler, autre objet…)
        key={valeur}
        defaultValue={valeur}
        onBlur={(e) => {
          const v = e.currentTarget.valueAsNumber;
          if (Number.isFinite(v) && v !== valeur) onValider(v);
          e.currentTarget.value = String(valeur);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
        }}
      />
    </label>
  );
}

const cm = (mm: number) => Math.round(mm) / 10;
const mm = (valeurCm: number) => Math.round(valeurCm * 10);

export function PanneauSelection({ projet, selection, onCommande }: Props) {
  const cadre = (contenu: ReactNode) => (
    <Bloc titre={T.selection} ouvertParDefaut>
      {contenu}
    </Bloc>
  );

  if (selection === null) return cadre(<p className="aide">{T.selectionVide}</p>);

  if (selection.type === 'piece') {
    const piece = projet.pieces[selection.id];
    if (piece === undefined) return cadre(<p className="aide">{T.selectionVide}</p>);
    return cadre(
      <>
        <div className="fiche-titre">
          <strong>{T.piece}</strong>
        </div>
        <datalist id="noms-pieces-sel">
          {NOMS_PIECES_COURANTS.map((n) => (
            <option key={n} value={n} />
          ))}
        </datalist>
        <label className="champ champ-texte">
          <span>{T.nomPiece}</span>
          <input
            type="text"
            list="noms-pieces-sel"
            key={piece.nom}
            defaultValue={piece.nom}
            data-champ="nom-piece"
            onBlur={(e) => {
              const v = e.currentTarget.value.trim();
              if (v !== '' && v !== piece.nom) onCommande({ type: 'renommerPiece', id: piece.id, nom: v });
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
          />
        </label>
        <p className="aide">{T.pieceDeplacerAide}</p>
        {piece.etiquette !== undefined && (
          <button type="button" data-action="piece-recentrer" onClick={() => onCommande({ type: 'deplacerEtiquettePiece', id: piece.id, position: null })}>
            {T.pieceRecentrer}
          </button>
        )}
        {piece.nomAuto === true && <p className="aide">{T.nomAutoPiece}</p>}
      </>,
    );
  }

  if (selection.type === 'mur') {
    const mur = projet.murs[selection.id];
    if (mur === undefined) return null;
    return cadre(
      <>
        <ChampNombre
          label={T.epaisseurMm}
          valeur={mur.epaisseurMm}
          min={20}
          step={10}
          onValider={(v) => onCommande({ type: 'modifierMur', id: mur.id, patch: { epaisseurMm: v } })}
        />
        {mur.arcId === undefined && (
          <div className="actions">
            <button
              type="button"
              data-action="mur-horizontal"
              title={T.murHorizontal}
              onClick={() => {
                const cmds = commandesRedresserMurs(projet, [mur.id], 'horizontal');
                if (cmds.length > 0) onCommande({ type: 'lot', commandes: cmds });
              }}
            >
              <Icone nom="horizontal" /> {T.murHorizontalCourt}
            </button>
            <button
              type="button"
              data-action="mur-vertical"
              title={T.murVertical}
              onClick={() => {
                const cmds = commandesRedresserMurs(projet, [mur.id], 'vertical');
                if (cmds.length > 0) onCommande({ type: 'lot', commandes: cmds });
              }}
            >
              <Icone nom="vertical" /> {T.murVerticalCourt}
            </button>
          </div>
        )}
        <ChampNombre
          label={T.longueurCm}
          valeur={cm(distance(mur.a, mur.b))}
          min={5}
          onValider={(v) => {
            const b = extremiteALongueur(projet, mur.id, mm(v));
            if (b !== null) onCommande({ type: 'lot', commandes: commandesDeplacerMur(projet, mur.id, mur.a, b) });
          }}
        />
        <p className="aide">{T.murAide}</p>
        <div className="actions">
          <button type="button" className="danger" onClick={() => onCommande({ type: 'supprimerMur', id: mur.id })}>
            <Icone nom="supprimer" /> {T.supprimer}
          </button>
        </div>
      </>,
    );
  }

  if (selection.type === 'ouverture') {
    const o = projet.ouvertures[selection.id];
    if (o === undefined) return null;
    const modifier = (patch: Extract<Commande, { type: 'modifierOuverture' }>['patch']) =>
      onCommande({ type: 'modifierOuverture', id: o.id, patch });
    const estPorte = o.type === 'porte';
    const transformer = (type: 'porte' | 'fenetre' | 'baie') => {
      const patch: Extract<Commande, { type: 'modifierOuverture' }>['patch'] = { type };
      if (type === 'fenetre' && o.allegeMm === 0) {
        patch.allegeMm = 900;
        patch.hauteurMm = Math.min(o.hauteurMm, 1200);
      } else if (type !== 'fenetre' && o.allegeMm > 0) {
        patch.allegeMm = 0;
        patch.hauteurMm = type === 'porte' ? 2040 : 2100;
      }
      modifier(patch);
    };
    const libelles = { porte: T.porte, fenetre: T.fenetre, baie: T.baie } as const;
    return cadre(
      <>
        <div className="fiche-titre">
          <Icone nom={o.type} />
          <strong>{libelles[o.type]}</strong>
        </div>
        <div className="actions" data-zone="transformer-ouverture">
          <span className="aide">{T.transformerEn}</span>
          {(['porte', 'fenetre', 'baie'] as const)
            .filter((t) => t !== o.type)
            .map((t) => (
              <button key={t} type="button" data-action={`ouverture-en-${t}`} onClick={() => transformer(t)}>
                {libelles[t]}
              </button>
            ))}
        </div>
        <p className="aide">{T.surMur}</p>
        <ChampNombre label={T.largeurCm} valeur={cm(o.largeurMm)} step={1} onValider={(v) => modifier({ largeurMm: mm(v) })} />
        <ChampNombre label={T.hauteurOuvertureCm} valeur={cm(o.hauteurMm)} step={1} onValider={(v) => modifier({ hauteurMm: mm(v) })} />
        {!estPorte && <ChampNombre label={T.allegeCm} valeur={cm(o.allegeMm)} step={1} onValider={(v) => modifier({ allegeMm: mm(v) })} />}
        <div className="actions">
          {estPorte && (
            <>
              <button type="button" onClick={() => modifier({ cote: o.cote === 1 ? -1 : 1 })}>
                <Icone nom="pivoter" /> {T.inverserSens}
              </button>
              <button type="button" onClick={() => modifier({ charniere: o.charniere === 'gauche' ? 'droite' : 'gauche' })}>
                {T.charniere} {o.charniere === 'gauche' ? T.gauche : T.droite}
              </button>
            </>
          )}
          <button type="button" className="danger" onClick={() => onCommande({ type: 'supprimerOuverture', id: o.id })}>
            <Icone nom="supprimer" /> {T.supprimer}
          </button>
        </div>
      </>,
    );
  }

  if (selection.type === 'escalier') {
    const e = projet.escaliers[selection.id];
    if (e === undefined) return null;
    const modifier = (patch: Extract<Commande, { type: 'modifierEscalier' }>['patch']) =>
      onCommande({ type: 'modifierEscalier', id: e.id, patch });
    const colimacon = e.forme === 'colimacon';
    return cadre(
      <>
        <div className="fiche-titre">
          <Icone nom={colimacon ? 'colimacon' : 'escalier'} />
          <strong>{colimacon ? T.colimacon : T.escalier}</strong>
        </div>
        {colimacon ? (
          <ChampNombre label={T.diametreCm} valeur={cm(e.largeurMm)} onValider={(v) => modifier({ largeurMm: mm(v) })} />
        ) : (
          <>
            <ChampNombre label={T.largeurCm} valeur={cm(e.largeurMm)} onValider={(v) => modifier({ largeurMm: mm(v) })} />
            <ChampNombre label={T.longueurCm} valeur={cm(e.longueurMm)} onValider={(v) => modifier({ longueurMm: mm(v) })} />
          </>
        )}
        <ChampNombre label={T.nbMarches} valeur={e.nbMarches} min={2} onValider={(v) => modifier({ nbMarches: Math.round(v) })} />
        <ChampNombre label={T.angleDeg} valeur={Math.round(e.rotationDeg)} step={5} onValider={(v) => modifier({ rotationDeg: v })} />
        <div className="actions">
          {colimacon && (
            <button type="button" data-action="colimacon-sens" onClick={() => modifier({ sens: (e.sens ?? 1) === 1 ? -1 : 1 })}>
              {T.sensMontee} : {(e.sens ?? 1) === 1 ? T.sensHoraire : T.sensAntiHoraire}
            </button>
          )}
          <button type="button" onClick={() => modifier({ rotationDeg: e.rotationDeg - 90 })}>
            <Icone nom="pivoter" /> {T.pivoterGauche}
          </button>
          <button type="button" onClick={() => modifier({ rotationDeg: e.rotationDeg + 90 })}>
            <Icone nom="pivoter" /> {T.pivoterDroite}
          </button>
          <button type="button" className="danger" onClick={() => onCommande({ type: 'supprimerEscalier', id: e.id })}>
            <Icone nom="supprimer" /> {T.supprimer}
          </button>
        </div>
      </>,
    );
  }

  const el = projet.elements[selection.id];
  if (el === undefined) return null;
  const sym = bibliotheque.get(el.symboleId);
  const lies = liensCommande(projet, bibliotheque)
    .filter((l) => l.commandeId === el.id || l.chargeId === el.id)
    .map((l) => (l.commandeId === el.id ? l.chargeId : l.commandeId));
  const etiquettes = etiquettesElements(projet);
  const points = numerosPoints(projet);
  const partageSaLigne =
    el.circuitId !== undefined &&
    Object.values(projet.elements).some((e) => e.id !== el.id && e.circuitId === el.circuitId && points.get(e.id) === points.get(el.id));
  return cadre(
    <>
      <div className="fiche-titre">
        <SymboleIcone id={el.symboleId} taille={36} />
        <strong>{sym?.nom ?? el.symboleId}</strong>
      </div>
      <p className="aide">{el.murId !== undefined ? T.rattacheMur : T.libre}</p>
      <label className="champ champ-texte">
        <span>{T.circuit}</span>
        <select
          value={el.circuitId ?? ''}
          onChange={(e) => {
            const id = e.currentTarget.value;
            onCommande(id === '' ? { type: 'affecterCircuit', elementId: el.id, circuitId: null } : { type: 'affecterCircuit', elementId: el.id, circuitId: id, point: prochainPoint(projet, id) });
          }}
        >
          <option value="">{T.aucunCircuit}</option>
          {Object.values(projet.circuits).map((c) => (
            <option key={c.id} value={c.id}>
              {c.nom}
            </option>
          ))}
        </select>
      </label>
      {el.circuitId !== undefined && (
        <ChampNombre label={T.numeroPoint} valeur={numerosPoints(projet).get(el.id) ?? 1} min={1} onValider={(v) => onCommande({ type: 'modifierElement', id: el.id, patch: { point: Math.round(v) } })} />
      )}
      {lies.length > 0 && (
        <p className="aide liens-element">
          {T.lieA} :{' '}
          {lies.map((id) => `${bibliotheque.get(projet.elements[id]?.symboleId ?? '')?.nom ?? id} ${etiquettes.get(id) ?? ''}`.trim()).join(', ')}
        </p>
      )}
      <ChampTexte label={T.noteSymbole} valeur={el.note ?? ''} exemple={T.chantierNoteExemple} onValider={(v) => onCommande({ type: 'modifierElement', id: el.id, patch: { note: v } })} />
      <ChampNombre label={T.hauteurCm} valeur={el.hauteurCm} step={5} onValider={(v) => onCommande({ type: 'modifierElement', id: el.id, patch: { hauteurCm: v } })} />
      <ChampNombre label={T.angleDeg} valeur={Math.round(el.rotationDeg)} step={5} onValider={(v) => onCommande({ type: 'modifierElement', id: el.id, patch: { rotationDeg: v } })} />
      <div className="actions">
        <button type="button" data-action="element-pivoter-gauche" onClick={() => onCommande({ type: 'modifierElement', id: el.id, patch: { rotationDeg: el.rotationDeg - 90 } })}>
          <Icone nom="pivoter" /> {T.pivoterGauche}
        </button>
        <button type="button" data-action="element-pivoter-droite" onClick={() => onCommande({ type: 'modifierElement', id: el.id, patch: { rotationDeg: el.rotationDeg + 90 } })}>
          <Icone nom="pivoter" /> {T.pivoterDroite}
        </button>
        {partageSaLigne && (
          <button type="button" title={T.delierAide} onClick={() => onCommande({ type: 'delierElement', id: el.id })}>
            {T.delier}
          </button>
        )}
        <button type="button" className="danger" onClick={() => onCommande({ type: 'supprimerElement', id: el.id })}>
          <Icone nom="supprimer" /> {T.supprimer}
        </button>
      </div>
    </>,
  );
}
