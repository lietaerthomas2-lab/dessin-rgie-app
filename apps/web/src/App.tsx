import { useCallback, useEffect, useRef, useState } from 'react';
import { ErreurCommande, validerProjet, creerProjetVide } from '@dessin-rgie/core';
import type { Commande } from '@dessin-rgie/core';
import { Icone } from './composants/Icones.tsx';
import { ListeCircuits } from './composants/ListeCircuits.tsx';
import { PanneauTableau } from './composants/PanneauTableau.tsx';
import { BarreEtages } from './composants/BarreEtages.tsx';
import { Dossier } from './composants/Dossier.tsx';
import { GestionAnnexes } from './composants/Annexes.tsx';
import { Elevations } from './composants/Elevations.tsx';
import { SchemaTerre } from './composants/SchemaTerre.tsx';
import { Influences } from './composants/Influences.tsx';
import { Galerie } from './composants/Galerie.tsx';
import { PanneauInfos } from './composants/PanneauInfos.tsx';
import { Canevas } from './composants/Canevas.tsx';
import { Unifilaire } from './composants/Unifilaire.tsx';
import { PanneauCircuits } from './composants/PanneauCircuits.tsx';
import { PanneauPieces } from './composants/PanneauPieces.tsx';
import { PanneauMateriel } from './composants/PanneauMateriel.tsx';
import { PanneauLegende } from './composants/PanneauLegende.tsx';
import { PanneauAPlacer } from './composants/PanneauAPlacer.tsx';
import { PanneauSelection } from './composants/PanneauSelection.tsx';
import { Palette } from './composants/Palette.tsx';
import { Plan } from './composants/Plan.tsx';
import type { Outil, Selection } from './composants/Plan.tsx';
import { choisirDossier, etatDossier, nomDossier, oublierDossier, reautoriserDossier, synchroDisponible } from './lib/dossierSync.ts';
import type { EtatSync } from './lib/dossierSync.ts';
import { driveClientId, driveConnecter, driveDeconnecter, driveDefinirClientId, driveEtat, prechargerGoogle } from './lib/driveApi.ts';
import type { EtatDrive } from './lib/driveApi.ts';
import { BoutonsHistorique, ContexteHistorique, compteur } from './composants/BoutonsHistorique.tsx';
import { auMoinsUn, ecrireAuto } from './lib/sauvegardeAuto.ts';
import { exporterProjet, lireFichierProjet, nomDeFichier, projetEnJson } from './lib/fichier.ts';
import { charger, sauvegarder } from './lib/stockage.ts';
import { listeSymboles } from './symboles.ts';
import { dispatch, getHistorique, redo, remplacerProjet, undo, useHistorique } from './store.ts';
import { T } from './textes.ts';
import { avecTouche, TOUCHE_GRILLE, TOUCHE_ORTHO, TOUCHE_OUTIL } from './lib/raccourcis.ts';
import { BarreChantier } from './composants/BarreChantier.tsx';
import { EVENEMENT_NOUVELLE_VERSION } from './lib/miseAJour.ts';
import { useEcranAllume } from './lib/ecranAllume.ts';
import { AideRaccourcis } from './composants/AideRaccourcis.tsx';

type Statut = 'ok' | 'enregistrement' | 'erreur';

export function App() {
  const historique = useHistorique();
  const projet = historique.present;
  const [etageChoisi, setEtageChoisi] = useState('rdc');
  // L'étage choisi peut avoir disparu (suppression, annulation, ouverture d'un autre projet) : on retombe sur le premier.
  const ETAGE = etageChoisi in projet.etages ? etageChoisi : (Object.keys(projet.etages)[0] ?? 'rdc');

  const [vueActive, setVueActive] = useState<'plan' | 'unifilaire' | 'canevas' | 'liste' | 'galerie' | 'elevations' | 'terre' | 'influences' | 'dossier'>('plan');
  const [modeRectangle, setModeRectangle] = useState(false);
  const [aideOuverte, setAideOuverte] = useState(false);
  const [chantier, setChantierBrut] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('dessin-rgie:chantier') === '1';
    } catch {
      return false;
    }
  });
  const setChantier = (v: boolean) => {
    setChantierBrut(v);
    try {
      window.localStorage.setItem('dessin-rgie:chantier', v ? '1' : '0');
    } catch {
      /* stockage indisponible */
    }
  };
  useEcranAllume(chantier);
  const [nouvelleVersion, setNouvelleVersion] = useState(false);
  useEffect(() => {
    const f = () => setNouvelleVersion(true);
    window.addEventListener(EVENEMENT_NOUVELLE_VERSION, f);
    return () => window.removeEventListener(EVENEMENT_NOUVELLE_VERSION, f);
  }, []);
  const [outil, setOutil] = useState<Outil>('mur');
  useEffect(() => {
    if (outil !== 'selection') setModeRectangle(false);
  }, [outil]);
  const [symboleId, setSymboleId] = useState<string | null>(listeSymboles[0]?.id ?? null);
  const [selectionBrute, setSelection] = useState<Selection>(null);
  const [grille, setGrille] = useState(true);
  const [ortho, setOrtho] = useState(true);
  const [panneauOuvert, setPanneauOuvert] = useState(false);
  const [ajustement, setAjustement] = useState(0);
  const [pret, setPret] = useState(false);
  const [statut, setStatut] = useState<Statut>('ok');
  const [message, setMessage] = useState<string | null>(null);
  const [syncEtat, setSyncEtat] = useState<EtatSync>('inactif');
  const [syncNom, setSyncNom] = useState<string | null>(null);
  const [syncOuvert, setSyncOuvert] = useState(false);
  const dernierSync = useRef<unknown>(null);
  const [driveEtatUi, setDriveEtatUi] = useState<EtatDrive>(driveEtat());
  const [driveId, setDriveId] = useState(driveClientId());
  const sauvegardeActive = syncEtat === 'actif' || driveEtatUi === 'actif';
  const sauvegardeAttente = syncEtat === 'a-autoriser' || driveEtatUi === 'a-connecter';
  const champFichier = useRef<HTMLInputElement>(null);
  const minuteurMessage = useRef<number | undefined>(undefined);

  const afficherMessage = useCallback((texte: string) => {
    setMessage(texte);
    window.clearTimeout(minuteurMessage.current);
    minuteurMessage.current = window.setTimeout(() => setMessage(null), 4000);
  }, []);

  // La sélection peut viser un élément qui n'existe plus (annuler, supprimer) : on l'ignore alors.
  const existe = (sel: NonNullable<Selection>): boolean => {
    switch (sel.type) {
      case 'element':
        return sel.id in projet.elements;
      case 'mur':
        return sel.id in projet.murs;
      case 'ouverture':
        return sel.id in projet.ouvertures;
      case 'escalier':
        return sel.id in projet.escaliers;
      case 'piece':
        return sel.id in projet.pieces;
    }
  };
  const selection: Selection = selectionBrute !== null && existe(selectionBrute) ? selectionBrute : null;

  const onCommande = useCallback(
    (c: Commande) => {
      try {
        dispatch(c);
      } catch (err) {
        if (err instanceof ErreurCommande) afficherMessage(err.message);
        else throw err;
      }
    },
    [afficherMessage],
  );

  // ---- chargement au démarrage ----
  useEffect(() => {
    let annule = false;
    (async () => {
      try {
        const brut = await charger();
        if (annule) return;
        if (brut !== null) {
          const r = validerProjet(brut);
          if (r.ok) {
            remplacerProjet(r.projet);
            setAjustement((n) => n + 1);
          } else afficherMessage(T.erreurChargement);
        }
      } catch {
        // IndexedDB indisponible (navigation privée, par exemple) : on travaille sans sauvegarde locale.
        setStatut('erreur');
      }
      if (!annule) setPret(true);
    })();
    return () => {
      annule = true;
    };
  }, [afficherMessage]);

  // ---- sauvegarde automatique dans le dossier choisi (Google Drive pour ordinateur) ----
  useEffect(() => {
    void etatDossier().then((e) => {
      setSyncEtat(e);
      setSyncNom(nomDossier());
    });
    // Google Drive direct : on prépare la bibliothèque de connexion et on tente un renouvellement discret
    if (driveEtat() !== 'inactif') {
      void driveConnecter(true).then(setDriveEtatUi);
    }
  }, []);

  useEffect(() => {
    if (!pret) return;
    if (dernierSync.current === null) {
      // au démarrage on n'écrase rien : on attend la première modification
      dernierSync.current = projet;
      return;
    }
    if (!sauvegardeActive) return;
    const t = window.setTimeout(() => {
      void ecrireAuto(nomDeFichier(projet.infos.titre), projetEnJson(projet)).then((r) => {
        if (r.dossier === false) setSyncEtat('a-autoriser');
        if (r.drive === false) setDriveEtatUi(driveEtat());
      });
    }, 1500);
    return () => window.clearTimeout(t);
  }, [projet, pret, sauvegardeActive]);

  const syncChoisir = async () => {
    setSyncEtat(await choisirDossier());
    setSyncNom(nomDossier());
  };
  const syncReautoriser = async () => setSyncEtat(await reautoriserDossier());
  const syncMaintenant = async () => {
    const r = await ecrireAuto(nomDeFichier(projet.infos.titre), projetEnJson(projet));
    if (r.dossier === false) setSyncEtat('a-autoriser');
    if (r.drive === false) setDriveEtatUi(driveEtat());
    afficherMessage(auMoinsUn(r) ? T.syncEnvoye : T.syncErreur);
  };
  const driveConnecterClic = async () => {
    driveDefinirClientId(driveId);
    const e = await driveConnecter(false);
    setDriveEtatUi(e);
    if (e === 'actif') afficherMessage(T.driveConnecte);
  };
  const driveDeconnecterClic = () => {
    driveDeconnecter();
    setDriveEtatUi('inactif');
  };
  const syncDesactiver = async () => {
    await oublierDossier();
    setSyncEtat('inactif');
    setSyncNom(null);
  };

  // ---- sauvegarde automatique ----
  useEffect(() => {
    if (!pret) return;
    setStatut('enregistrement');
    const t = window.setTimeout(() => {
      sauvegarder(projet).then(
        () => setStatut('ok'),
        () => setStatut('erreur'),
      );
    }, 400);
    return () => window.clearTimeout(t);
  }, [projet, pret]);

  // Dernière chance quand on quitte la page ou qu'on change d'onglet.
  useEffect(() => {
    if (!pret) return;
    const vider = () => {
      void sauvegarder(getHistorique().present).catch(() => undefined);
    };
    const surVisibilite = () => {
      if (document.visibilityState === 'hidden') vider();
    };
    window.addEventListener('pagehide', vider);
    document.addEventListener('visibilitychange', surVisibilite);
    return () => {
      window.removeEventListener('pagehide', vider);
      document.removeEventListener('visibilitychange', surVisibilite);
    };
  }, [pret]);

  // ---- raccourcis annuler / rétablir ----
  useEffect(() => {
    const f = (ev: KeyboardEvent) => {
      const t = ev.target;
      if (t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      if (!(ev.ctrlKey || ev.metaKey)) return;
      const touche = ev.key.toLowerCase();
      if (touche === 'z' && !ev.shiftKey) {
        ev.preventDefault();
        undo();
      } else if (touche === 'y' || (touche === 'z' && ev.shiftKey)) {
        ev.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, []);

  // ---- raccourcis d'outils du plan (une lettre) et aide « ? » ----
  const vueRef = useRef(vueActive);
  vueRef.current = vueActive;
  useEffect(() => {
    const f = (ev: KeyboardEvent) => {
      const t = ev.target;
      if (t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
      if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (ev.key === '?') {
        ev.preventDefault();
        setAideOuverte((o) => !o);
        return;
      }
      if (vueRef.current !== 'plan' || ev.key.length !== 1) return;
      const touche = ev.key.toUpperCase();
      // R (pivoter) est géré par le plan lui-même
      const outilVise = (Object.keys(TOUCHE_OUTIL) as Outil[]).find((o) => TOUCHE_OUTIL[o] === touche);
      if (outilVise !== undefined) {
        ev.preventDefault();
        if (outilVise === 'symbole') {
          setOutil('symbole');
          setSymboleId((s) => s ?? listeSymboles[0]?.id ?? null);
        } else setOutil(outilVise);
      } else if (touche === TOUCHE_GRILLE) {
        ev.preventDefault();
        setGrille((g) => !g);
      } else if (touche === TOUCHE_ORTHO) {
        ev.preventDefault();
        setOrtho((o) => !o);
      }
    };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, []);

  const nouveau = () => {
    if (!window.confirm(T.confirmerNouveau)) return;
    remplacerProjet(creerProjetVide({ titre: T.projetParDefaut }));
    setSelection(null);
    setAjustement((n) => n + 1);
  };

  const ouvrirFichier = async (fichier: File | undefined) => {
    if (fichier === undefined) return;
    const p = await lireFichierProjet(fichier);
    if (p === null) return afficherMessage(T.erreurImport);
    remplacerProjet(p);
    setSelection(null);
    setAjustement((n) => n + 1);
    afficherMessage(T.importOk);
  };

  const choisirSymbole = (id: string) => {
    setSymboleId(id);
    setOutil('symbole');
  };
  const choisirEtage = (id: string) => {
    if (id === ETAGE) return;
    setEtageChoisi(id);
    setSelection(null);
    setAjustement((a) => a + 1);
  };
  const allerAuPlan = (elementId: string) => {
    const etageDeLElement = projet.elements[elementId]?.etageId;
    if (etageDeLElement !== undefined && etageDeLElement !== ETAGE) {
      setEtageChoisi(etageDeLElement);
      setAjustement((a) => a + 1);
    }
    setSelection({ type: 'element', id: elementId });
    setOutil('selection');
    setVueActive('plan');
  };
  const poserDepuisGalerie = (id: string) => {
    choisirSymbole(id);
    setVueActive('plan');
  };

  const libelleStatut =
    statut === 'ok' ? T.enregistre : statut === 'enregistrement' ? T.enregistrement : T.erreurEnregistrement;

  return (
    <ContexteHistorique.Provider value={{ annuler: undo, refaire: redo, nbPasse: historique.passe.length, nbFutur: historique.futur.length }}>
      <div className="app">
        <header className="entete">
          <input
            className="titre-projet"
            aria-label={T.titreProjetPlaceholder}
            placeholder={T.titreProjetPlaceholder}
            // key : le champ se réinitialise quand un autre projet est ouvert
            key={projet.infos.titre}
            defaultValue={projet.infos.titre}
            onBlur={(e) => {
              if (e.currentTarget.value !== projet.infos.titre) {
                onCommande({ type: 'modifierInfos', patch: { titre: e.currentTarget.value } });
              }
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') e.currentTarget.blur();
            }}
          />
          <div className="entete-actions">
            <button type="button" onClick={undo} disabled={historique.passe.length === 0} aria-label={T.annuler} title={`${T.annuler} (Ctrl+Z)`}>
              <Icone nom="annuler" />
              {historique.passe.length > 0 && <i className="entete-badge">{compteur(historique.passe.length)}</i>}
            </button>
            <button type="button" onClick={redo} disabled={historique.futur.length === 0} aria-label={T.refaire} title={`${T.refaire} (Ctrl+Y)`}>
              <Icone nom="refaire" />
              {historique.futur.length > 0 && <i className="entete-badge">{compteur(historique.futur.length)}</i>}
            </button>
            <span className="separateur" />
            <button type="button" data-action="mode-chantier" aria-pressed={chantier} onClick={() => setChantier(!chantier)} aria-label={T.chantier} title={T.chantierAide}>
              <Icone nom="symbole" />
              <span className="libelle">{T.chantier}</span>
            </button>
            <button type="button" data-action="aide-raccourcis" onClick={() => setAideOuverte(true)} aria-label={T.raccourcis} title={`${T.raccourcis} (?)`}>
              <span aria-hidden="true">?</span>
            </button>
            <button type="button" onClick={nouveau} aria-label={T.nouveau} title={T.nouveau}>
              <Icone nom="nouveau" />
              <span className="libelle">{T.nouveau}</span>
            </button>
            <button type="button" onClick={() => champFichier.current?.click()} aria-label={T.ouvrir} title={T.ouvrir}>
              <Icone nom="ouvrir" />
              <span className="libelle">{T.ouvrir}</span>
            </button>
            <button type="button" onClick={() => void exporterProjet(projet).then((d) => { if (d === 'dossier') afficherMessage(T.syncExportDossier); })} aria-label={T.exporter} title={T.exporter}>
              <Icone nom="exporter" />
              <span className="libelle">{T.exporter}</span>
            </button>
            <div className="sync-zone">
              <button type="button" className={`sync-bouton ${sauvegardeActive ? 'actif' : sauvegardeAttente ? 'a-autoriser' : 'inactif'}`} data-action="sync-ouvrir" aria-expanded={syncOuvert} aria-label={T.syncTitre} title={T.syncTitre} onClick={() => { setSyncOuvert((o) => !o); void prechargerGoogle().catch(() => {}); }}>
                <Icone nom="nuage" />
                <span className="libelle">{T.syncLibelle}</span>
                {(sauvegardeActive || sauvegardeAttente) && <span className="sync-point" data-etat={sauvegardeActive ? 'actif' : 'a-autoriser'} />}
              </button>
              {syncOuvert && (
                <div className="sync-panneau" role="dialog" aria-label={T.syncTitre} data-zone="sync-panneau">
                  <strong>{T.syncTitre}</strong>
                  <p>{T.syncAide}</p>
                  {synchroDisponible() ? (
                    <section className="sync-section" data-zone="sync-dossier">
                      <h4>{T.syncSectionDossier}</h4>
                      {syncNom !== null && (
                        <p>
                          {T.syncDossier} <strong data-zone="sync-nom">{syncNom}</strong>
                        </p>
                      )}
                      {syncEtat === 'actif' && <p className="sync-ok">{T.syncActive}</p>}
                      {syncEtat === 'a-autoriser' && <p>{T.syncReautoriserAide}</p>}
                      <div className="sync-boutons">
                        {syncEtat === 'a-autoriser' && (
                          <button type="button" className="primaire" data-action="sync-reautoriser" onClick={() => void syncReautoriser()}>
                            {T.syncReautoriser}
                          </button>
                        )}
                        <button type="button" data-action="sync-choisir" onClick={() => void syncChoisir()}>
                          {syncNom === null ? T.syncChoisir : T.syncChanger}
                        </button>
                        {syncNom !== null && (
                          <button type="button" data-action="sync-desactiver" onClick={() => void syncDesactiver()}>
                            {T.syncDesactiver}
                          </button>
                        )}
                      </div>
                    </section>
                  ) : (
                    <p className="sync-info">{T.syncNonDispo}</p>
                  )}
                  <section className="sync-section" data-zone="sync-drive">
                    <h4>{T.syncSectionDrive}</h4>
                    <p>{T.driveAide}</p>
                    <label className="champ-inline">
                      {T.driveIdentifiant}
                      <input type="text" data-champ="drive-client-id" value={driveId} placeholder="123456789-abc.apps.googleusercontent.com" autoCapitalize="off" autoCorrect="off" spellCheck={false} onChange={(e) => setDriveId(e.currentTarget.value)} />
                    </label>
                    {driveEtatUi === 'actif' && <p className="sync-ok">{T.driveActif}</p>}
                    {driveEtatUi === 'a-connecter' && <p>{T.driveReconnecterAide}</p>}
                    <div className="sync-boutons">
                      <button type="button" className={driveEtatUi === 'a-connecter' ? 'primaire' : ''} data-action="drive-connecter" disabled={driveId.trim() === ''} onClick={() => void driveConnecterClic()}>
                        {driveEtatUi === 'inactif' ? T.driveConnecter : T.driveReconnecter}
                      </button>
                      {driveEtatUi !== 'inactif' && (
                        <button type="button" data-action="drive-deconnecter" onClick={driveDeconnecterClic}>
                          {T.driveDeconnecter}
                        </button>
                      )}
                    </div>
                  </section>
                  <div className="sync-boutons">
                    {sauvegardeActive && (
                      <button type="button" data-action="sync-maintenant" onClick={() => void syncMaintenant()}>
                        {T.syncMaintenant}
                      </button>
                    )}
                    <button type="button" onClick={() => setSyncOuvert(false)}>
                      {T.syncFermer}
                    </button>
                  </div>
                </div>
              )}
            </div>
            <button
              type="button"
              className="bascule-panneau"
              aria-pressed={panneauOuvert}
              onClick={() => setPanneauOuvert((o) => !o)}
              aria-label={T.legende}
              title={T.legende}
            >
              <Icone nom="legende" />
            </button>
            <input
              ref={champFichier}
              type="file"
              accept=".json,application/json"
              hidden
              onChange={(e) => {
                void ouvrirFichier(e.currentTarget.files?.[0]);
                e.currentTarget.value = '';
              }}
            />
          </div>
          <span className={`statut ${statut}`} role="status">
            {libelleStatut}
          </span>
        </header>

        <div className="onglets" role="tablist">
          <button type="button" role="tab" aria-selected={vueActive === 'plan'} onClick={() => setVueActive('plan')}>
            {T.ongletPlan}
          </button>
          <button type="button" role="tab" aria-selected={vueActive === 'unifilaire' || vueActive === 'canevas'} onClick={() => setVueActive('unifilaire')}>
            {T.ongletUnifilaire}
          </button>
          <button type="button" role="tab" aria-selected={vueActive === 'elevations'} onClick={() => setVueActive('elevations')}>
            {T.ongletElevations}
          </button>
          <button type="button" role="tab" aria-selected={vueActive === 'terre'} onClick={() => setVueActive('terre')}>
            {T.ongletTerre}
          </button>
          <button type="button" role="tab" aria-selected={vueActive === 'influences'} onClick={() => setVueActive('influences')}>
            {T.ongletInfluences}
          </button>
          <button type="button" role="tab" aria-selected={vueActive === 'dossier'} onClick={() => setVueActive('dossier')}>
            {T.ongletDossier}
          </button>
          <button type="button" role="tab" aria-selected={vueActive === 'liste'} onClick={() => setVueActive('liste')}>
            {T.ongletListe}
          </button>
          <button type="button" role="tab" aria-selected={vueActive === 'galerie'} onClick={() => setVueActive('galerie')}>
            {T.ongletGalerie}
          </button>
        </div>

        <div className={(vueActive === 'plan' ? (outil === 'symbole' ? 'corps avec-palette' : 'corps') : 'corps sans-outils') + (chantier && vueActive === 'plan' ? ' mode-chantier' : '')}>
          {vueActive === 'plan' && (
          <nav className="outils" aria-label="Outils">
          <div className="colonne-outils colonne-historique">
            <BoutonsHistorique />
          </div>
            <div className="outil-groupe" role="group" aria-label={T.outilSelection}>
              <button type="button" aria-pressed={outil === 'selection'} title={avecTouche(T.outilSelection, TOUCHE_OUTIL.selection)} aria-keyshortcuts={TOUCHE_OUTIL.selection} onClick={() => setOutil('selection')}>
                <Icone nom="selection" />
                <span>{T.outilSelection}</span>
              </button>
              <button type="button" className="outil-multi" data-action="plan-multi-mode" aria-pressed={modeRectangle} title={T.rectangleSelection} onClick={() => { setOutil('selection'); setModeRectangle((m) => !m); }}>
                <Icone nom="multiple" />
                <span>{T.outilMultiple}</span>
              </button>
            </div>
            <button type="button" aria-pressed={outil === 'mur'} title={avecTouche(T.outilMur, TOUCHE_OUTIL.mur)} aria-keyshortcuts={TOUCHE_OUTIL.mur} onClick={() => setOutil('mur')}>
              <Icone nom="mur" />
              <span>{T.outilMur}</span>
            </button>
            <button type="button" aria-pressed={outil === 'arc'} title={avecTouche(T.outilArc, TOUCHE_OUTIL.arc)} aria-keyshortcuts={TOUCHE_OUTIL.arc} onClick={() => setOutil('arc')}>
              <Icone nom="arc" />
              <span>{T.outilArc}</span>
            </button>
            <button type="button" aria-pressed={outil === 'porte'} title={avecTouche(T.outilPorte, TOUCHE_OUTIL.porte)} aria-keyshortcuts={TOUCHE_OUTIL.porte} onClick={() => setOutil('porte')}>
              <Icone nom="porte" />
              <span>{T.outilPorte}</span>
            </button>
            <button type="button" aria-pressed={outil === 'fenetre'} title={avecTouche(T.outilFenetre, TOUCHE_OUTIL.fenetre)} aria-keyshortcuts={TOUCHE_OUTIL.fenetre} onClick={() => setOutil('fenetre')}>
              <Icone nom="fenetre" />
              <span>{T.outilFenetre}</span>
            </button>
            <button type="button" aria-pressed={outil === 'baie'} title={avecTouche(T.outilBaie, TOUCHE_OUTIL.baie)} aria-keyshortcuts={TOUCHE_OUTIL.baie} onClick={() => setOutil('baie')}>
              <Icone nom="baie" />
              <span>{T.outilBaie}</span>
            </button>
            <button type="button" aria-pressed={outil === 'escalier'} title={avecTouche(T.outilEscalier, TOUCHE_OUTIL.escalier)} aria-keyshortcuts={TOUCHE_OUTIL.escalier} onClick={() => setOutil('escalier')}>
              <Icone nom="escalier" />
              <span>{T.outilEscalier}</span>
            </button>
            <button type="button" aria-pressed={outil === 'colimacon'} title={avecTouche(T.outilColimacon, TOUCHE_OUTIL.colimacon)} aria-keyshortcuts={TOUCHE_OUTIL.colimacon} onClick={() => setOutil('colimacon')}>
              <Icone nom="colimacon" />
              <span>{T.outilColimacon}</span>
            </button>
            <button
              type="button"
              aria-pressed={outil === 'symbole'}
              title={avecTouche(T.outilSymbole, TOUCHE_OUTIL.symbole)}
              aria-keyshortcuts={TOUCHE_OUTIL.symbole}
              onClick={() => {
                setOutil('symbole');
                if (symboleId === null && listeSymboles[0] !== undefined) setSymboleId(listeSymboles[0].id);
              }}
            >
              <Icone nom="symbole" />
              <span>{T.outilSymbole}</span>
            </button>
            <button type="button" aria-pressed={outil === 'lier'} title={avecTouche(T.outilLier, TOUCHE_OUTIL.lier)} aria-keyshortcuts={TOUCHE_OUTIL.lier} onClick={() => setOutil('lier')}>
              <Icone nom="lien" />
              <span>{T.outilLier}</span>
            </button>
            <span className="separateur" />
            <button type="button" aria-pressed={grille} title={avecTouche(T.grille, TOUCHE_GRILLE)} aria-keyshortcuts={TOUCHE_GRILLE} onClick={() => setGrille((g) => !g)}>
              <Icone nom="grille" />
              <span>{T.grille}</span>
            </button>
            <button type="button" aria-pressed={ortho} title={avecTouche(T.ortho, TOUCHE_ORTHO)} aria-keyshortcuts={TOUCHE_ORTHO} onClick={() => setOrtho((o) => !o)}>
              <Icone nom="ortho" />
              <span>{T.ortho}</span>
            </button>
          </nav>
          )}

          {vueActive === 'plan' && outil === 'symbole' && <Palette symboleId={symboleId} onChoisir={choisirSymbole} projet={projet} onCommande={onCommande} />}
          <main className="centre">
            {(vueActive === 'plan' || vueActive === 'unifilaire' || vueActive === 'canevas' || vueActive === 'elevations' || vueActive === 'terre') && (
              <BarreEtages projet={projet} etageId={ETAGE} onChoisir={choisirEtage} onCommande={onCommande} />
            )}
            {(vueActive === 'unifilaire' || vueActive === 'canevas') && (
              <div className="uni-mode" role="group" aria-label={T.modeUniAide}>
                <button type="button" data-mode="page" aria-pressed={vueActive === 'unifilaire'} onClick={() => setVueActive('unifilaire')}>
                  {T.modeUniPage}
                </button>
                <button type="button" data-mode="editeur" aria-pressed={vueActive === 'canevas'} onClick={() => setVueActive('canevas')}>
                  {T.modeUniEditeur}
                </button>
                <span className="aide">{T.modeUniAide}</span>
              </div>
            )}
            {vueActive === 'canevas' && <Canevas projet={projet} etageId={ETAGE} onAllerAuPlan={allerAuPlan} onCommande={onCommande} onMessage={afficherMessage} />}
            {vueActive === 'elevations' && <Elevations projet={projet} etageId={ETAGE} onCommande={onCommande} onMessage={afficherMessage} />}
            {vueActive === 'terre' && <SchemaTerre projet={projet} etageId={ETAGE} onCommande={onCommande} onMessage={afficherMessage} />}
            {vueActive === 'influences' && <Influences projet={projet} onCommande={onCommande} />}
            {vueActive === 'dossier' && <Dossier projet={projet} onCommande={onCommande} />}
            {vueActive === 'liste' && <ListeCircuits projet={projet} onMessage={afficherMessage} />}
            {vueActive === 'galerie' && <Galerie projet={projet} onPoser={poserDepuisGalerie} onCommande={onCommande} onMessage={afficherMessage} />}
            {vueActive === 'unifilaire' && <Unifilaire projet={projet} etageId={ETAGE} onCommande={onCommande} onAllerAuPlan={allerAuPlan} onMessage={afficherMessage} />}
            {vueActive === 'plan' && <Plan
              projet={projet}
              etageId={ETAGE}
              outil={outil}
              symboleId={symboleId}
              selection={selection}
              onSelection={setSelection}
              grille={grille}
              ortho={ortho}
              onCommande={onCommande}
              onMessage={afficherMessage}
              ajustement={ajustement}
              modeRectangle={modeRectangle}
              onModeRectangle={setModeRectangle}
            />}
          </main>

          <aside className={panneauOuvert ? 'panneau ouvert' : 'panneau'}>
            <button type="button" className="fermer-panneau" onClick={() => setPanneauOuvert(false)} aria-label="Fermer">
              <Icone nom="fermer" />
            </button>
            <PanneauSelection projet={projet} selection={selection} onCommande={onCommande} />
            <PanneauAPlacer projet={projet} etageId={ETAGE} onVoir={(id) => { allerAuPlan(id); setPanneauOuvert(false); }} />
            <PanneauPieces projet={projet} etageId={ETAGE} selectionnee={selection?.type === 'piece' ? selection.id : null} onChoisir={(id) => setSelection({ type: 'piece', id })} onCommande={onCommande} />
            <PanneauCircuits projet={projet} onCommande={onCommande} />
            <PanneauLegende projet={projet} etageId={ETAGE} />
            <PanneauMateriel projet={projet} />
            <PanneauTableau projet={projet} onCommande={onCommande} />
            <PanneauInfos projet={projet} onCommande={onCommande} />
            <GestionAnnexes projet={projet} onCommande={onCommande} />
          </aside>
        </div>

        {message !== null && (
          <div className="message" role="alert">
            {message}
          </div>
        )}
      </div>
      {chantier && vueActive === 'plan' && (
        <BarreChantier
          outil={outil}
          symboleId={symboleId}
          onOutil={(o) => {
            setOutil(o);
            if (o === 'symbole' && symboleId === null && listeSymboles[0] !== undefined) setSymboleId(listeSymboles[0].id);
          }}
          onChoisirSymbole={choisirSymbole}
          onAnnuler={undo}
          annulable={historique.passe.length > 0}
          element={selection?.type === 'element' ? (projet.elements[selection.id] ?? null) : null}
          onNote={(texte) => selection?.type === 'element' && onCommande({ type: 'modifierElement', id: selection.id, patch: { note: texte } })}
          onMessage={afficherMessage}
          onQuitter={() => setChantier(false)}
        />
      )}
      {nouvelleVersion && (
        <div className="bandeau-mise-a-jour" role="status" data-zone="nouvelle-version">
          {T.nouvelleVersion}
          <button type="button" data-action="recharger" onClick={() => window.location.reload()}>
            {T.recharger}
          </button>
          <button type="button" aria-label={T.fermer} onClick={() => setNouvelleVersion(false)}>
            ✕
          </button>
        </div>
      )}
      {aideOuverte && <AideRaccourcis onFermer={() => setAideOuverte(false)} />}
    </ContexteHistorique.Provider>
  );
}
