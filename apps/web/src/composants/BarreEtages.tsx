import { commandeAjouterEtage, commandesCopierStructure, commandesSupprimerEtage } from '@dessin-rgie/core';
import type { Commande, Id, Projet } from '@dessin-rgie/core';
import { useEffect, useState } from 'react';
import { ImportDxf } from './ImportDxf.tsx';
import { ImportPhoto } from './ImportPhoto.tsx';
import { T } from '../textes.ts';

interface Props {
  projet: Projet;
  etageId: Id;
  onChoisir: (id: Id) => void;
  onCommande: (c: Commande) => void;
}

/** Vrai sur téléphone : les étages, la création et les imports passent alors dans des menus déroulants. */
function useTelephone(): boolean {
  const requete = '(max-width: 700px)';
  const [petit, setPetit] = useState(() => typeof window !== 'undefined' && window.matchMedia(requete).matches);
  useEffect(() => {
    const m = window.matchMedia(requete);
    const maj = () => setPetit(m.matches);
    m.addEventListener('change', maj);
    return () => m.removeEventListener('change', maj);
  }, []);
  return petit;
}

/** Sélecteur d'étage + gestion (ajout, sous-sol, nom, ordre, copie de la structure, suppression). */
export function BarreEtages({ projet, etageId, onChoisir, onCommande }: Props) {
  const etages = Object.values(projet.etages);
  const [source, setSource] = useState<Id>('');
  const [importDxf, setImportDxf] = useState(false);
  const [importPhoto, setImportPhoto] = useState(false);
  const autres = etages.filter((e) => e.id !== etageId);
  const choixSource = autres.some((e) => e.id === source) ? source : (autres[0]?.id ?? '');
  const ajouter = (sousSol: boolean) => {
    const { id, commande } = commandeAjouterEtage(projet, sousSol);
    onCommande(commande);
    onChoisir(id);
  };
  const courant = projet.etages[etageId];
  const GestionEtage = () => (
      <details data-zone="etage-gerer">
        <summary>{T.etageGerer}</summary>
        <div className="menu-etage">
          {courant !== undefined && (
            <label className="champ champ-texte">
              <span>{T.etageNom}</span>
              <ChampTexteSimple key={courant.nom} valeur={courant.nom} onValider={(nom) => onCommande({ type: 'modifierEtage', id: etageId, patch: { nom } })} />
            </label>
          )}
          <div className="ligne-boutons">
            <button type="button" data-action="etage-monter" onClick={() => onCommande({ type: 'deplacerEtage', id: etageId, sens: 1 })}>
              ▶ {T.etageMonter}
            </button>
            <button type="button" data-action="etage-descendre" onClick={() => onCommande({ type: 'deplacerEtage', id: etageId, sens: -1 })}>
              ◀ {T.etageDescendre}
            </button>
          </div>
          {autres.length > 0 && (
            <>
              <label className="champ">
                <span>{T.etageCopier}</span>
                <select data-champ="etage-source" value={choixSource} onChange={(e) => setSource(e.currentTarget.value)}>
                  {autres.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.nom}
                    </option>
                  ))}
                </select>
              </label>
              <button type="button" data-action="etage-copier" onClick={() => onCommande({ type: 'lot', commandes: commandesCopierStructure(projet, choixSource, etageId) })}>
                {T.etageCopierBouton}
              </button>
            </>
          )}
          <button
            type="button"
            className="danger"
            data-action="etage-supprimer"
            disabled={etages.length < 2}
            title={etages.length < 2 ? T.etageDernier : undefined}
            onClick={() => {
              if (window.confirm(T.etageSupprimerConfirm)) onCommande({ type: 'lot', commandes: commandesSupprimerEtage(projet, etageId) });
            }}
          >
            {T.etageSupprimer}
          </button>
          <span className="aide">{T.etageFantomeAide}</span>
        </div>
      </details>
  );
  const telephone = useTelephone();
  const fermerMenu = (e: { currentTarget: HTMLElement }) => e.currentTarget.closest('details')?.removeAttribute('open');
  if (telephone) {
    return (
      <div className="barre-etages barre-etages-tel" role="group" aria-label={T.etages} data-zone="etages">
        <details className="menu-deroulant" data-zone="etage-liste">
          <summary>{T.etage} : {courant?.nom ?? ''} ▾</summary>
          <div className="menu-etage">
            {etages.map((e) => (
              <button key={e.id} type="button" className="etage-btn" data-etage={e.id} aria-pressed={e.id === etageId} onClick={(ev) => { onChoisir(e.id); fermerMenu(ev); }}>
                {e.nom}
              </button>
            ))}
            <button type="button" className="etage-btn" data-action="etage-ajouter" onClick={(ev) => { ajouter(false); fermerMenu(ev); }}>
              {T.etageAjouter}
            </button>
            <button type="button" className="etage-btn" data-action="etage-sous-sol" onClick={(ev) => { ajouter(true); fermerMenu(ev); }}>
              {T.etageSousSol}
            </button>
          </div>
        </details>
        <details className="menu-deroulant" data-zone="menu-importer">
          <summary>{T.importer} ▾</summary>
          <div className="menu-etage">
            <button type="button" className="etage-btn" data-action="dxf-ouvrir" onClick={(ev) => { setImportDxf(true); fermerMenu(ev); }}>
              {T.importDxf}
            </button>
            <button type="button" className="etage-btn" data-action="photo-ouvrir" onClick={(ev) => { setImportPhoto(true); fermerMenu(ev); }}>
              {T.importPhoto}
            </button>
          </div>
        </details>
        {importPhoto && <ImportPhoto projet={projet} etageId={etageId} onCommande={onCommande} onFermer={() => setImportPhoto(false)} />}
        {importDxf && <ImportDxf projet={projet} etageId={etageId} onCommande={onCommande} onFermer={() => setImportDxf(false)} />}
        {GestionEtage()}
      </div>
    );
  }
  return (
    <div className="barre-etages" role="group" aria-label={T.etages} data-zone="etages">
      {etages.map((e) => (
        <button key={e.id} type="button" className="etage-btn" data-etage={e.id} aria-pressed={e.id === etageId} onClick={() => onChoisir(e.id)}>
          {e.nom}
        </button>
      ))}
      <button type="button" className="etage-btn" data-action="etage-ajouter" onClick={() => ajouter(false)}>
        {T.etageAjouter}
      </button>
      <button type="button" className="etage-btn" data-action="etage-sous-sol" onClick={() => ajouter(true)}>
        {T.etageSousSol}
      </button>
      <button type="button" className="etage-btn" data-action="dxf-ouvrir" onClick={() => setImportDxf(true)}>
        {T.importDxf}
      </button>
      <button type="button" className="etage-btn" data-action="photo-ouvrir" onClick={() => setImportPhoto(true)}>
        {T.importPhoto}
      </button>
      {importPhoto && <ImportPhoto projet={projet} etageId={etageId} onCommande={onCommande} onFermer={() => setImportPhoto(false)} />}
      {importDxf && <ImportDxf projet={projet} etageId={etageId} onCommande={onCommande} onFermer={() => setImportDxf(false)} />}
      {GestionEtage()}
    </div>
  );
}

function ChampTexteSimple({ valeur, onValider }: { valeur: string; onValider: (v: string) => void }) {
  return (
    <input
      type="text"
      data-champ="etage-nom"
      defaultValue={valeur}
      onBlur={(e) => {
        const v = e.currentTarget.value.trim();
        if (v !== '' && v !== valeur) onValider(v);
        else e.currentTarget.value = valeur;
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur();
      }}
    />
  );
}
