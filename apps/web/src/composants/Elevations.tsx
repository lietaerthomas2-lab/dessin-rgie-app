import { useEffect, useMemo, useRef, useState } from 'react';
import {
  calculerElevation,
  deplacerLeLongDuMur,
  distanceOuvertureDepuisX,
  elevationsAGenerer,
  genererId,
  hauteurPlafondMm,
  lettresCircuits,
  NATURES_PASSE,
  poseDepuisElevation,
} from '@dessin-rgie/core';
import type { Commande, Id, NaturePasse, Point, Projet } from '@dessin-rgie/core';
import { couleurCircuit } from '../lib/circuits.ts';
import { boiteDuContenu } from './Plan.tsx';
import { bibliotheque, parCategorie } from '../symboles.ts';
import { NOMS_NATURES, T } from '../textes.ts';
import { ChampNombreLibre, ChampTexte } from './Champs.tsx';
import { BoutonOutil, ColonneOutils, SeparateurOutils } from './ColonneOutils.tsx';
import { cadreVue, ElevationSvg } from './ElevationSvg.tsx';
import type { SelectionVue } from './ElevationSvg.tsx';
import { PlanStatique } from './PlanStatique.tsx';

interface Props {
  projet: Projet;
  etageId: Id;
  onCommande: (c: Commande) => void;
  onMessage: (m: string) => void;
}

interface Glisse {
  type: 'element' | 'ouverture';
  id: Id;
  departX: number;
  departY: number;
  /** Écart entre le point saisi et le centre de l'objet */
  decX: number;
  decY: number;
  bouge: boolean;
}

const PAS_MM = 50;
const snap = (v: number) => Math.round(v / PAS_MM) * PAS_MM;

export function Elevations({ projet, etageId, onCommande, onMessage }: Props) {
  const liste = useMemo(() => Object.values(projet.elevations ?? {}).filter((e) => e.etageId === etageId), [projet.elevations, etageId]);
  const [choisieId, setChoisieId] = useState<Id | null>(null);
  const choisie = liste.find((e) => e.id === choisieId) ?? liste[0];
  const vue = useMemo(() => (choisie !== undefined ? calculerElevation(projet, choisie) : null), [projet, choisie]);
  const [selection, setSelection] = useState<SelectionVue>(null);
  const [apercu, setApercu] = useState<{ type: 'element' | 'ouverture'; id: Id; x: number; y?: number } | null>(null);
  const [ajout, setAjout] = useState<string>('');
  const glisse = useRef<Glisse | null>(null);
  // outil « passage de câbles »
  const [outilCable, setOutilCable] = useState(false);
  const [nature, setNature] = useState<NaturePasse>('encastre');
  const [cableTxt, setCableTxt] = useState('');
  const [circuitSel, setCircuitSel] = useState('');
  const [ortho, setOrtho] = useState(true);
  const [trace, setTrace] = useState<Point[]>([]);
  const [curseur, setCurseur] = useState<Point | null>(null);
  const svg = useRef<SVGSVGElement | null>(null);
  // rectangle de sélection (sélection multiple)
  const [modeRect, setModeRect] = useState(false);
  const [rect, setRect] = useState<{ a: Point; b: Point } | null>(null);
  const rectRef = useRef<{ a: Point; b: Point } | null>(null);
  const [multi, setMulti] = useState<{ elements: Id[]; ouvertures: Id[]; passes: Id[] }>({ elements: [], ouvertures: [], passes: [] });
  const nbMulti = multi.elements.length + multi.ouvertures.length + multi.passes.length;
  const viderMulti = () => setMulti({ elements: [], ouvertures: [], passes: [] });

  // la sélection disparaît avec son objet
  const existe =
    selection === null ||
    (selection.type === 'element'
      ? vue?.elements.some((e) => e.elementId === selection.id)
      : selection.type === 'ouverture'
        ? vue?.ouvertures.some((o) => o.id === selection.id)
        : vue?.passes.some((q) => q.id === selection.id));
  useEffect(() => {
    if (!existe) setSelection(null);
  }, [existe]);

  useEffect(() => {
    setTrace([]);
    setCurseur(null);
    setMulti({ elements: [], ouvertures: [], passes: [] });
  }, [choisie?.id]);

  /** Point de la vue (mm, y depuis le sol) sous le pointeur : calé sur 5 cm, aimanté aux symboles, aux bords et à l'angle droit. */
  const pointCable = (e: { clientX: number; clientY: number }, brut = false): Point | null => {
    if (vue === null) return null;
    const q = versVue(e);
    let x = Math.min(Math.max(snap(q.x), 0), vue.longueurMm);
    let y = Math.min(Math.max(snap(vue.hauteurMm - q.y), 0), vue.hauteurMm);
    const dernier = trace[trace.length - 1];
    if (!brut && ortho && dernier !== undefined) {
      if (Math.abs(x - dernier.x) >= Math.abs(y - dernier.y)) y = dernier.y;
      else x = dernier.x;
    }
    // aimant : un symbole proche (y compris son axe vertical)
    for (const el of vue.elements) {
      if (Math.hypot(el.x - x, el.y - y) < 120) return { x: el.x, y: el.y };
    }
    return { x, y };
  };

  const finirTrace = () => {
    if (choisie !== undefined && trace.length >= 2) {
      const id = genererId('pc');
      onCommande({
        type: 'ajouterPasse',
        elevationId: choisie.id,
        passe: { id, nature, points: trace, ...(cableTxt.trim() !== '' && { cable: cableTxt.trim() }), ...(circuitSel !== '' && { circuitId: circuitSel }) },
      });
      setSelection({ type: 'passe', id });
    }
    setTrace([]);
    setCurseur(null);
  };

  const symboles = useMemo(() => parCategorie(projet.organisationSymboles).flatMap(([, s]) => s).filter((s) => s.faceMur !== undefined), [projet.symbolesPerso, projet.organisationSymboles]);
  const etage = projet.etages[etageId];

  const generer = () => {
    const nouvelles = elevationsAGenerer(projet).filter((e) => e.etageId === etageId);
    if (nouvelles.length === 0) {
      onMessage(T.evRienAGenerer);
      return;
    }
    onCommande({ type: 'lot', commandes: nouvelles.map((elevation) => ({ type: 'ajouterElevation', elevation })) });
    setChoisieId(nouvelles[0]?.id ?? null);
  };

  /** Clic sur un mur du mini-plan : sa vue (côté du clic), créée au besoin. */
  const surMur = (murId: Id, pt: { x: number; y: number }) => {
    const mur = projet.murs[murId];
    if (mur === undefined) return;
    const produit = (mur.b.x - mur.a.x) * (pt.y - mur.a.y) - (mur.b.y - mur.a.y) * (pt.x - mur.a.x);
    const cote: 1 | -1 = produit >= 0 ? 1 : -1;
    const existante = liste.find((e) => e.murId === murId && e.cote === cote);
    if (existante !== undefined) {
      setChoisieId(existante.id);
      return;
    }
    const id = genererId('ev');
    onCommande({ type: 'ajouterElevation', elevation: { id, etageId, murId, cote, nom: `${T.evVue} ${liste.length + 1}` } });
    setChoisieId(id);
  };

  // ---- interactions dans la vue ----
  const versVue = (e: { clientX: number; clientY: number }) => {
    const el = svg.current;
    const m = el?.getScreenCTM();
    if (el === null || m === null || m === undefined) return { x: 0, y: 0 };
    const pt = el.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const q = pt.matrixTransform(m.inverse());
    return { x: q.x, y: q.y };
  };

  const surBas = (e: React.PointerEvent<SVGSVGElement>) => {
    if (vue === null || choisie === undefined) return;
    if (outilCable) {
      const pt = pointCable(e);
      if (pt === null) return;
      const dernier = trace[trace.length - 1];
      const brut = pointCable(e, true);
      // retoucher le dernier point termine le tracé
      if (dernier !== undefined && brut !== null && Math.hypot(brut.x - dernier.x, brut.y - dernier.y) < 100) finirTrace();
      else setTrace([...trace, pt]);
      return;
    }
    const cible = e.target as Element;
    if (nbMulti > 0) viderMulti();
    const el = cible.closest('[data-element-id]');
    const ou = cible.closest('[data-ouverture-id]');
    const p = versVue(e);
    if (el !== null) {
      const id = el.getAttribute('data-element-id') as string;
      const vu = vue.elements.find((x) => x.elementId === id);
      if (vu === undefined) return;
      setSelection({ type: 'element', id });
      glisse.current = { type: 'element', id, departX: p.x, departY: p.y, decX: vu.x - p.x, decY: vue.hauteurMm - vu.y - p.y, bouge: false };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    const pa = cible.closest('[data-passe-id]');
    if (el === null && ou === null && pa !== null) {
      setSelection({ type: 'passe', id: pa.getAttribute('data-passe-id') as string });
      return;
    }
    if (ou !== null) {
      const id = ou.getAttribute('data-ouverture-id') as string;
      const o = vue.ouvertures.find((x) => x.id === id);
      if (o === undefined) return;
      setSelection({ type: 'ouverture', id });
      glisse.current = { type: 'ouverture', id, departX: p.x, departY: p.y, decX: o.x + o.largeurMm / 2 - p.x, decY: 0, bouge: false };
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    // fond de la vue : rectangle de sélection (mode Multiple ou Maj), sinon poser le symbole choisi, sinon désélectionner
    if (modeRect || e.shiftKey) {
      setSelection(null);
      rectRef.current = { a: p, b: p };
      setRect(rectRef.current);
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    if (ajout !== '' && p.x >= 0 && p.x <= vue.longueurMm && p.y >= 0 && p.y <= vue.hauteurMm) {
      const sym = bibliotheque.get(ajout);
      const pose = poseDepuisElevation(projet, choisie, bibliotheque, ajout, snap(p.x));
      if (sym === undefined || pose === null) return;
      const id = genererId('el');
      onCommande({
        type: 'ajouterElement',
        element: { id, etageId, symboleId: ajout, position: pose.position, rotationDeg: pose.rotationDeg, murId: pose.murId, hauteurCm: Math.max(0, snap(vue.hauteurMm - p.y)) / 10 },
      });
      setSelection({ type: 'element', id });
      return;
    }
    setSelection(null);
  };

  const surBouge = (e: React.PointerEvent<SVGSVGElement>) => {
    if (outilCable) {
      setCurseur(trace.length > 0 ? pointCable(e) : null);
      return;
    }
    if (rectRef.current !== null) {
      rectRef.current = { ...rectRef.current, b: versVue(e) };
      setRect(rectRef.current);
      return;
    }
    const g = glisse.current;
    if (g === null || vue === null) return;
    const p = versVue(e);
    if (!g.bouge && Math.hypot(p.x - g.departX, p.y - g.departY) < vue.longueurMm / 400) return;
    g.bouge = true;
    const x = Math.min(Math.max(snap(p.x + g.decX), 0), vue.longueurMm);
    if (g.type === 'element') {
      const hauteur = Math.min(Math.max(snap(vue.hauteurMm - (p.y + g.decY)), 0), vue.hauteurMm);
      setApercu({ type: 'element', id: g.id, x, y: hauteur });
    } else setApercu({ type: 'ouverture', id: g.id, x });
  };

  const surHaut = () => {
    const r = rectRef.current;
    if (r !== null) {
      rectRef.current = null;
      setRect(null);
      if (vue === null) return;
      const x0 = Math.min(r.a.x, r.b.x);
      const x1 = Math.max(r.a.x, r.b.x);
      const y0 = Math.min(r.a.y, r.b.y);
      const y1 = Math.max(r.a.y, r.b.y);
      if (x1 - x0 < vue.longueurMm / 200 && y1 - y0 < vue.longueurMm / 200) return;
      const dedans = (x: number, y: number) => x >= x0 && x <= x1 && y >= y0 && y <= y1;
      const H = vue.hauteurMm;
      setMulti({
        elements: vue.elements.filter((el) => dedans(el.x, H - el.y)).map((el) => el.elementId),
        ouvertures: vue.ouvertures.filter((o) => dedans(o.x + o.largeurMm / 2, H - o.allegeMm - o.hauteurMm / 2)).map((o) => o.id),
        passes: vue.passes.filter((q) => q.points.length > 0 && q.points.every((pt) => dedans(pt.x, H - pt.y))).map((q) => q.id),
      });
      return;
    }
    const g = glisse.current;
    glisse.current = null;
    const a = apercu;
    setApercu(null);
    if (g === null || !g.bouge || a === null || choisie === undefined) return;
    if (g.type === 'element') {
      const position = deplacerLeLongDuMur(projet, choisie, g.id, a.x);
      if (position === null) return;
      onCommande({ type: 'lot', commandes: [{ type: 'deplacerElement', id: g.id, position }, { type: 'modifierElement', id: g.id, patch: { hauteurCm: (a.y ?? 0) / 10 } }] });
    } else {
      const distanceMm = distanceOuvertureDepuisX(projet, choisie, a.x);
      if (distanceMm !== null) onCommande({ type: 'deplacerOuverture', id: g.id, distanceMm });
    }
  };

  const supprimerMulti = () => {
    if (nbMulti === 0 || choisie === undefined) return;
    onCommande({
      type: 'lot',
      commandes: [
        ...multi.elements.map((id) => ({ type: 'supprimerElement' as const, id })),
        ...multi.ouvertures.map((id) => ({ type: 'supprimerOuverture' as const, id })),
        ...multi.passes.map((id) => ({ type: 'supprimerPasse' as const, elevationId: choisie.id, id })),
      ],
    });
    viderMulti();
  };

  const supprimerSel = () => {
    if (selection === null) return;
    if (selection.type === 'passe' && choisie !== undefined) onCommande({ type: 'supprimerPasse', elevationId: choisie.id, id: selection.id });
    else onCommande(selection.type === 'element' ? { type: 'supprimerElement', id: selection.id } : { type: 'supprimerOuverture', id: selection.id });
    setSelection(null);
  };

  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      const c = e.target as HTMLElement | null;
      if (c !== null && ['INPUT', 'TEXTAREA', 'SELECT'].includes(c.tagName)) return;
      if (outilCable && e.key === 'Escape') {
        setTrace([]);
        setCurseur(null);
        return;
      }
      if (outilCable && e.key === 'Enter') {
        e.preventDefault();
        finirTrace();
        return;
      }
      if (e.key === 'Escape' && nbMulti > 0) {
        viderMulti();
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && nbMulti > 0) {
        e.preventDefault();
        supprimerMulti();
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selection !== null) {
        e.preventDefault();
        supprimerSel();
      }
    };
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  });

  const boite = boiteDuContenu(projet, etageId);
  const elementSel = selection?.type === 'element' ? vue?.elements.find((e) => e.elementId === selection.id) : undefined;
  const passeSel = selection?.type === 'passe' ? vue?.passes.find((q) => q.id === selection.id) : undefined;
  const lettres = lettresCircuits(projet);
  const ouvertureSel = selection?.type === 'ouverture' ? vue?.ouvertures.find((o) => o.id === selection.id) : undefined;
  const cadre = vue !== null ? cadreVue(vue) : null;

  return (
    <div className="elevations" data-vue="elevations">
      <ColonneOutils label={T.evOutils} className="ev-colonne-outils" repliable>
        <BoutonOutil icone="ajuster" texte={T.evGenererCourt} nom={T.evGenerer} titre={T.evGenerer} donnees={{ 'data-action': 'generer-elevations' }} onClick={generer} />
        <SeparateurOutils />
        <BoutonOutil icone="multiple" texte={T.outilMultiple} nom={T.selectionMultiple} titre={T.selectionMultipleAide} actif={modeRect} desactive={vue === null} donnees={{ 'data-action': 'ev-multi' }} onClick={() => { setModeRect((m) => !m); setOutilCable(false); setTrace([]); setAjout(''); viderMulti(); }} />
        <BoutonOutil icone="lien" texte={T.evCableCourt} nom={T.evCableOutil} titre={T.evCableOutil} actif={outilCable} desactive={vue === null} donnees={{ 'data-action': 'outil-cable' }} onClick={() => { setOutilCable(!outilCable); setTrace([]); setCurseur(null); if (!outilCable) { setAjout(''); setModeRect(false); } }} />
        <BoutonOutil icone="pivoter" texte={T.evAutreFaceCourt} nom={T.evAutreFace} titre={T.evAutreFace} desactive={choisie === undefined} donnees={{ 'data-action': 'autre-face' }} onClick={() => { if (choisie !== undefined) onCommande({ type: 'modifierElevation', id: choisie.id, patch: { cote: choisie.cote === 1 ? -1 : 1 } }); }} />
        <SeparateurOutils />
        {nbMulti > 0 && <BoutonOutil icone="supprimer" texte={T.supprimer} nom={T.supprimerSelection} danger donnees={{ 'data-action': 'ev-supprimer-selection' }} onClick={supprimerMulti} />}
        <BoutonOutil icone="supprimer" texte={T.evSupprimerCourt} nom={T.evSupprimer} titre={T.evSupprimer} danger desactive={choisie === undefined} donnees={{ 'data-action': 'supprimer-elevation' }} onClick={() => { if (choisie !== undefined) { onCommande({ type: 'supprimerElevation', id: choisie.id }); setChoisieId(null); } }} />
      </ColonneOutils>

      <aside className="ev-colonne">
        <p className="aide">{T.evAideMini}</p>
        <svg className="ev-miniplan" viewBox={`${boite.x0} ${boite.y0} ${boite.x1 - boite.x0} ${boite.y1 - boite.y0}`} data-mini-plan>
          <PlanStatique projet={projet} etageId={etageId} k={0.05} avecEtiquettes={false} murSurligne={choisie !== undefined ? { murId: choisie.murId, cote: choisie.cote } : undefined} surMur={surMur} />
        </svg>
        <ul className="ev-liste" role="listbox" aria-label={T.evListe}>
          {liste.length === 0 && <li className="aide">{T.evAucune}</li>}
          {liste.map((e) => (
            <li key={e.id}>
              <button type="button" role="option" aria-selected={e.id === choisie?.id} className={e.id === choisie?.id ? 'actif' : ''} data-elevation-id={e.id} onClick={() => setChoisieId(e.id)}>
                {e.nom}
                {e.dansDossier === false && <span className="badge-valider">{T.evHorsDossier}</span>}
              </button>
            </li>
          ))}
        </ul>
      </aside>

      <section className="ev-centre">
        {vue === null || choisie === undefined || cadre === null ? (
          <p className="aide ev-vide">{T.evVide}</p>
        ) : (
          <>
            <div className="ev-barre">
              <ChampTexte label={T.evNom} valeur={choisie.nom} onValider={(nom) => onCommande({ type: 'modifierElevation', id: choisie.id, patch: { nom } })} />
              <label className="ligne">
                <input type="checkbox" checked={choisie.dansDossier !== false} onChange={(e) => onCommande({ type: 'modifierElevation', id: choisie.id, patch: { dansDossier: e.currentTarget.checked } })} />
                {T.evDansDossier}
              </label>
              <ChampNombreLibre label={T.evHauteurPlafond} valeur={Math.round(hauteurPlafondMm(etage) / 10)} min={180} onValider={(cm) => onCommande({ type: 'modifierEtage', id: etageId, patch: { hauteurPlafondMm: cm * 10 } })} />
            </div>
            {nbMulti > 0 && (
              <div className="ev-multi">
                <span data-zone="ev-nb-selection"><strong>{nbMulti}</strong> {T.multiTitre}</span>
              </div>
            )}
            <div className="ev-ajout">
              <label>
                {T.evAjouter}
                <select value={ajout} data-champ="ajout-symbole" onChange={(e) => { setAjout(e.currentTarget.value); if (e.currentTarget.value !== '') { setOutilCable(false); setTrace([]); } }}>
                  <option value="">{T.evAucunAjout}</option>
                  {symboles.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nom}
                    </option>
                  ))}
                </select>
              </label>
              <span className="aide">{ajout === '' ? T.evAideEdition : T.evAidePose}</span>
            </div>
            <div className="ev-cable-outil" data-outil-cable>
              {outilCable && (
                <>
                  <label>
                    {T.evCableNature}
                    <select value={nature} data-champ="nature-passe" onChange={(e) => setNature(e.currentTarget.value as NaturePasse)}>
                      {NATURES_PASSE.map((n) => (
                        <option key={n} value={n}>
                          {NOMS_NATURES[n]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    {T.evCableType}
                    <input type="text" value={cableTxt} data-champ="cable-passe" onChange={(e) => setCableTxt(e.currentTarget.value)} />
                  </label>
                  <label>
                    {T.evCableCircuit}
                    <select value={circuitSel} data-champ="circuit-passe" onChange={(e) => setCircuitSel(e.currentTarget.value)}>
                      <option value="">{T.evCableAucun}</option>
                      {Object.values(projet.circuits).map((c) => (
                        <option key={c.id} value={c.id}>
                          {lettres.get(c.id) ?? '?'} — {c.nom}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="ligne">
                    <input type="checkbox" checked={ortho} onChange={(e) => setOrtho(e.currentTarget.checked)} />
                    {T.evCableOrtho}
                  </label>
                  <button type="button" data-action="terminer-trace" disabled={trace.length < 2} onClick={finirTrace}>
                    {T.evCableTerminer}
                  </button>
                  <button type="button" disabled={trace.length === 0} onClick={() => { setTrace([]); setCurseur(null); }}>
                    {T.evCableAnnuler}
                  </button>
                  <span className="aide">{T.evCableAide}</span>
                </>
              )}
            </div>
            <svg
              ref={svg}
              className={`ev-svg${ajout !== '' || outilCable ? ' pose' : ''}${modeRect ? ' mode-rect' : ''}`}
              viewBox={`${cadre.x} ${cadre.y} ${cadre.w} ${cadre.h}`}
              onPointerDown={surBas}
              onPointerMove={surBouge}
              onPointerUp={surHaut}
              onPointerCancel={surHaut}
              data-elevation-svg
            >
              <ElevationSvg vue={vue} selection={selection} multiple={[...multi.elements, ...multi.ouvertures, ...multi.passes]} apercu={apercu} legende couleurDe={(id) => couleurCircuit(projet, id)} tracage={outilCable && trace.length > 0 ? { points: trace, nature, curseur } : null} />
              {rect !== null && <rect className="rect-selection" x={Math.min(rect.a.x, rect.b.x)} y={Math.min(rect.a.y, rect.b.y)} width={Math.abs(rect.a.x - rect.b.x)} height={Math.abs(rect.a.y - rect.b.y)} vectorEffect="non-scaling-stroke" pointerEvents="none" />}
            </svg>
            <p className="aide">{T.evRepercute}</p>
          </>
        )}
      </section>

      <aside className="ev-fiche">
        {elementSel !== undefined && vue !== null && choisie !== undefined && (
          <>
            <h3>{bibliotheque.get(elementSel.symboleId)?.nom ?? elementSel.symboleId}</h3>
            <ChampNombreLibre label={T.evHauteurPose} valeur={Math.round(elementSel.y / 10)} min={0} onValider={(cm) => onCommande({ type: 'modifierElement', id: elementSel.elementId, patch: { hauteurCm: cm } })} />
            <ChampNombreLibre
              label={T.evDistanceGauche}
              valeur={Math.round(elementSel.x / 10)}
              min={0}
              onValider={(cm) => {
                const position = deplacerLeLongDuMur(projet, choisie, elementSel.elementId, cm * 10);
                if (position !== null) onCommande({ type: 'deplacerElement', id: elementSel.elementId, position });
              }}
            />
            <button type="button" data-action="supprimer-objet" onClick={supprimerSel}>
              {T.evSupprimerSymbole}
            </button>
          </>
        )}
        {ouvertureSel !== undefined && vue !== null && choisie !== undefined && (
          <>
            <h3>{ouvertureSel.type === 'porte' ? T.evPorte : ouvertureSel.type === 'baie' ? T.baie : T.evFenetre}</h3>
            <ChampNombreLibre label={T.evLargeur} valeur={Math.round(ouvertureSel.largeurMm / 10)} min={20} onValider={(cm) => onCommande({ type: 'modifierOuverture', id: ouvertureSel.id, patch: { largeurMm: cm * 10 } })} />
            <ChampNombreLibre label={T.evHauteurOuv} valeur={Math.round(ouvertureSel.hauteurMm / 10)} min={20} onValider={(cm) => onCommande({ type: 'modifierOuverture', id: ouvertureSel.id, patch: { hauteurMm: cm * 10 } })} />
            <ChampNombreLibre label={T.evAllege} valeur={Math.round(ouvertureSel.allegeMm / 10)} min={0} onValider={(cm) => onCommande({ type: 'modifierOuverture', id: ouvertureSel.id, patch: { allegeMm: cm * 10 } })} />
            <ChampNombreLibre
              label={T.evDistanceGauche}
              valeur={Math.round(ouvertureSel.x / 10)}
              min={0}
              onValider={(cm) => {
                const d = distanceOuvertureDepuisX(projet, choisie, cm * 10 + ouvertureSel.largeurMm / 2);
                if (d !== null) onCommande({ type: 'deplacerOuverture', id: ouvertureSel.id, distanceMm: d });
              }}
            />
            <button type="button" data-action="supprimer-objet" onClick={supprimerSel}>
              {T.evSupprimerOuverture}
            </button>
          </>
        )}
        {passeSel !== undefined && choisie !== undefined && (
          <>
            <h3>{T.evPasseTitre}</h3>
            <label className="champ champ-texte">
              <span>{T.evCableNature}</span>
              <select value={passeSel.nature} data-champ="nature-selection" onChange={(e) => onCommande({ type: 'modifierPasse', elevationId: choisie.id, id: passeSel.id, patch: { nature: e.currentTarget.value as NaturePasse } })}>
                {NATURES_PASSE.map((n) => (
                  <option key={n} value={n}>
                    {NOMS_NATURES[n]}
                  </option>
                ))}
              </select>
            </label>
            <ChampTexte label={T.evCableType} valeur={passeSel.cable ?? ''} onValider={(cable) => onCommande({ type: 'modifierPasse', elevationId: choisie.id, id: passeSel.id, patch: { cable } })} />
            <label className="champ champ-texte">
              <span>{T.evCableCircuit}</span>
              <select value={passeSel.circuitId ?? ''} onChange={(e) => onCommande({ type: 'modifierPasse', elevationId: choisie.id, id: passeSel.id, patch: { circuitId: e.currentTarget.value === '' ? null : e.currentTarget.value } })}>
                <option value="">{T.evCableAucun}</option>
                {Object.values(projet.circuits).map((c) => (
                  <option key={c.id} value={c.id}>
                    {lettres.get(c.id) ?? '?'} — {c.nom}
                  </option>
                ))}
              </select>
            </label>
            <button type="button" data-action="supprimer-objet" onClick={supprimerSel}>
              {T.evCableSupprimer}
            </button>
          </>
        )}
        {elementSel === undefined && ouvertureSel === undefined && passeSel === undefined && <p className="aide">{T.evRienSelectionne}</p>}
      </aside>
    </div>
  );
}
