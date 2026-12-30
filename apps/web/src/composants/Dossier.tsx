import type { CSSProperties } from 'react';
import { BoutonsZoomPage, useZoomPage } from './ZoomPage.tsx';
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { calculerElevation, CODES_INFLUENCE, construireCartouche, ECHELLES, elementsTerre, LIBELLE_GROUPE_INFLUENCE, lignesInfluences, texteNormal, valeurEcart, genererMateriel, LIBELLE_TYPE_LIAISON, liaisonsTerre, listeTableaux, PAGE_A4, TABLEAU_PAR_DEFAUT } from '@dessin-rgie/core';
import type { Commande, Id, ParametresDossier, Projet } from '@dessin-rgie/core';
import { couleurCircuit } from '../lib/circuits.ts';
import { bibliotheque } from '../symboles.ts';
import { T } from '../textes.ts';
import { PageAnnexeDossier } from './Annexes.tsx';
import { BoutonOutil, ColonneOutils, SeparateurOutils } from './ColonneOutils.tsx';
import { ChampTexte } from './Champs.tsx';
import { cadreVue, ElevationSvg } from './ElevationSvg.tsx';
import { decouperCircuits, PageListeCircuits } from './ListeCircuits.tsx';
import { PageA4 } from './PageA4.tsx';
import { boiteDuContenu } from './Plan.tsx';
import { PlanStatique } from './PlanStatique.tsx';
import { boiteSchemaTerre, SchemaTerreSvg } from './SchemaTerreSvg.tsx';
import { disposerPourDossier, PageDessin } from './Unifilaire.tsx';

/** Unités de page par mm de papier (1169 unités = 297 mm) */
const U_PAR_MM = PAGE_A4.largeur / 297;
const ZONE = { x: 20, y: 20, w: PAGE_A4.largeur - 40, h: 660 };
const HAUTEUR_TEXTE_MM = 2.4;
const LIGNES_MATERIEL_PAR_PAGE = 22;
const ELEVATIONS_PAR_PAGE = 2;
const LIGNES_INFLUENCES_PAR_PAGE = 15;

const DEFAUTS: Required<Omit<ParametresDossier, 'objet'>> = { couverture: true, unifilaire: true, plan: true, elevations: true, listeCircuits: true, materiel: true, terre: true, influences: false, annexes: true };

type Descripteur =
  | { type: 'couverture'; titre: string }
  | { type: 'unifilaire'; tableauId: Id | undefined; index: number; titre: string }
  | { type: 'plan'; etageId: Id; titre: string }
  | { type: 'elevations'; ids: Id[]; titre: string }
  | { type: 'terre'; etageId: Id; titre: string }
  | { type: 'circuits'; index: number; titre: string }
  | { type: 'materiel'; index: number; titre: string }
  | { type: 'influences'; index: number; titre: string }
  | { type: 'annexe'; annexeId: Id; index: number; titre: string };

export function parametresDossier(p: Projet): Required<Omit<ParametresDossier, 'objet'>> {
  return { ...DEFAUTS, ...(p.dossier ?? {}) } as Required<Omit<ParametresDossier, 'objet'>>;
}

/** Liste ordonnée des pages du dossier ; la numérotation globale en découle. */
export function pagesDuDossier(projet: Projet): Descripteur[] {
  const o = parametresDossier(projet);
  const pages: Descripteur[] = [];
  // plusieurs étages : le nom de l'étage figure dans le titre de page et au sommaire
  const avecNom = (titre: string, etageId: string): string => (Object.keys(projet.etages).length > 1 ? `${titre} — ${projet.etages[etageId]?.nom ?? ''}` : titre);
  if (o.couverture) pages.push({ type: 'couverture', titre: T.dsCouverture });
  if (o.unifilaire) {
    for (const t of listeTableaux(projet, (projet.infos.tableau ?? TABLEAU_PAR_DEFAUT).nom)) {
      const { d } = disposerPourDossier(projet, t.id);
      d.pages.forEach((_, i) => pages.push({ type: 'unifilaire', tableauId: t.id, index: i, titre: T.ongletUnifilaire }));
    }
  }
  if (o.plan) for (const e of Object.values(projet.etages)) pages.push({ type: 'plan', etageId: e.id, titre: avecNom(T.ongletPlan, e.id) });
  if (o.elevations) {
    const ids = Object.values(projet.elevations ?? {})
      .filter((e) => e.dansDossier !== false && projet.murs[e.murId] !== undefined)
      .map((e) => e.id);
    for (let i = 0; i < ids.length; i += ELEVATIONS_PAR_PAGE) pages.push({ type: 'elevations', ids: ids.slice(i, i + ELEVATIONS_PAR_PAGE), titre: T.ongletElevations });
  }
  if (o.terre) {
    for (const e of Object.values(projet.etages)) {
      if (elementsTerre(projet, bibliotheque, e.id).length > 0 || liaisonsTerre(projet, bibliotheque, e.id).length > 0) pages.push({ type: 'terre', etageId: e.id, titre: avecNom(T.dsTerre, e.id) });
    }
  }
  if (o.listeCircuits) decouperCircuits(projet).forEach((_, i) => pages.push({ type: 'circuits', index: i, titre: T.listeCircuits }));
  if (o.materiel) {
    const n = Math.max(1, Math.ceil(genererMateriel(projet, bibliotheque).length / LIGNES_MATERIEL_PAR_PAGE));
    for (let i = 0; i < n; i++) pages.push({ type: 'materiel', index: i, titre: T.materiel });
  }
  if (o.influences) {
    const n = Math.max(1, Math.ceil(lignesInfluences(projet).length / LIGNES_INFLUENCES_PAR_PAGE));
    for (let i = 0; i < n; i++) pages.push({ type: 'influences', index: i, titre: T.dsInfluences });
  }
  if (o.annexes) {
    (projet.annexes ?? []).forEach((a, n) => {
      a.pages.forEach((_, i) => pages.push({ type: 'annexe', annexeId: a.id, index: i, titre: `${T.dsAnnexeNumero} ${n + 1} — ${a.nom}` }));
    });
  }
  return pages;
}

/** Plus petit N normalisé tel que la boîte (mm) tienne dans la zone de dessin au 1:N. */
function echellePlan(largeurMm: number, hauteurMm: number, dispoLargeurUnites: number, dispoHauteurUnites: number): number {
  for (const n of ECHELLES) if ((largeurMm / n) * U_PAR_MM <= dispoLargeurUnites && (hauteurMm / n) * U_PAR_MM <= dispoHauteurUnites) return n;
  return ECHELLES[ECHELLES.length - 1] as number;
}

function PagePlan({ projet, etageId, numero, total }: { projet: Projet; etageId: Id; numero: number; total: number }) {
  const b = boiteDuContenu(projet, etageId);
  const L = b.x1 - b.x0;
  const H = b.y1 - b.y0;
  const n = echellePlan(L, H, ZONE.w, ZONE.h - 24);
  const largeurU = (L / n) * U_PAR_MM;
  const hauteurU = (H / n) * U_PAR_MM;
  const x = ZONE.x + (ZONE.w - largeurU) / 2;
  const y = ZONE.y + 24 + (ZONE.h - 24 - hauteurU) / 2;
  return (
    <PageA4 cartouche={construireCartouche(projet, { page: numero, total, date: new Date() })} titrePage={Object.keys(projet.etages).length > 1 ? `${T.ongletPlan} — ${projet.etages[etageId]?.nom ?? ''}` : T.ongletPlan}>
      <text x={ZONE.x} y={ZONE.y + 14} className="ds-titre-page">
        {T.ongletPlan} — {projet.etages[etageId]?.nom ?? ''}
      </text>
      <text x={ZONE.x + ZONE.w} y={ZONE.y + 14} textAnchor="end" className="ds-echelle" data-echelle={n}>
        {T.dsEchelle} 1:{n}
      </text>
      <svg x={x} y={y} width={largeurU} height={hauteurU} viewBox={`${b.x0} ${b.y0} ${L} ${H}`} className="ds-dessin">
        <PlanStatique projet={projet} etageId={etageId} k={U_PAR_MM / n} avecPieces avecCouleursCircuits={false} />
      </svg>
    </PageA4>
  );
}

function PageTerre({ projet, etageId, numero, total }: { projet: Projet; etageId: Id; numero: number; total: number }) {
  const b = boiteSchemaTerre(projet, etageId);
  const L = b.x1 - b.x0;
  const H = b.y1 - b.y0;
  const bandeau = 64;
  const n = echellePlan(L, H, ZONE.w, ZONE.h - 24 - bandeau);
  const largeurU = (L / n) * U_PAR_MM;
  const hauteurU = (H / n) * U_PAR_MM;
  const x = ZONE.x + (ZONE.w - largeurU) / 2;
  const y = ZONE.y + 24 + (ZONE.h - 24 - bandeau - hauteurU) / 2;
  const liaisons = liaisonsTerre(projet, bibliotheque, etageId);
  const yB = ZONE.y + ZONE.h - bandeau + 14;
  const sections = (['conducteur_principal', 'equipotentielle'] as const).filter((t) => liaisons.some((l) => l.liaison.type === t));
  return (
    <PageA4 cartouche={construireCartouche(projet, { page: numero, total, date: new Date() })} titrePage={Object.keys(projet.etages).length > 1 ? `${T.dsTerre} — ${projet.etages[etageId]?.nom ?? ''}` : T.dsTerre}>
      <text x={ZONE.x} y={ZONE.y + 14} className="ds-titre-page">
        {T.dsTerre} — {projet.etages[etageId]?.nom ?? ''}
      </text>
      <text x={ZONE.x + ZONE.w} y={ZONE.y + 14} textAnchor="end" className="ds-echelle" data-echelle={n}>
        {T.dsEchelle} 1:{n}
      </text>
      <svg x={x} y={y} width={largeurU} height={hauteurU} viewBox={`${b.x0} ${b.y0} ${L} ${H}`} className="ds-dessin" data-terre-page>
        <SchemaTerreSvg projet={projet} etageId={etageId} k={U_PAR_MM / n} />
      </svg>
      <g className="terre-legende" data-terre-legende transform={`translate(${ZONE.x} ${yB})`}>
        <line x1={0} y1={0} x2={40} y2={0} className="terre-trace terre-conducteur_principal" strokeWidth={2.6} />
        <text x={48} y={4} className="uni-texte">
          {T.terreLegendePrincipal}
        </text>
        <line x1={0} y1={20} x2={40} y2={20} className="terre-trace terre-equipotentielle" strokeWidth={1.7} strokeDasharray="7 4.5" />
        <text x={48} y={24} className="uni-texte">
          {T.terreLegendeEquipotentielle}
        </text>
        {sections.length > 0 &&
          liaisons.slice(0, 6).map((l, i) => (
            <text key={l.liaison.id} x={330} y={4 + i * 11} className="uni-texte-petit">
              {LIBELLE_TYPE_LIAISON[l.liaison.type]}
              {l.etiquette !== '' ? ` — ${l.etiquette}` : ''} ({(Math.round(l.longueurMm / 100) / 10).toLocaleString('fr-BE')} m)
            </text>
          ))}
      </g>
    </PageA4>
  );
}

function PageElevations({ projet, ids, numero, total }: { projet: Projet; ids: Id[]; numero: number; total: number }) {
  const hCase = ZONE.h / ELEVATIONS_PAR_PAGE;
  return (
    <PageA4 cartouche={construireCartouche(projet, { page: numero, total, date: new Date() })} titrePage={T.ongletElevations}>
      {ids.map((id, i) => {
        const e = projet.elevations?.[id];
        if (e === undefined) return null;
        const vue = calculerElevation(projet, e);
        if (vue === null) return null;
        const haut = ZONE.y + i * hCase;
        const dispoW = ZONE.w;
        const dispoH = hCase - 26;
        // plus grande échelle pour laquelle la vue, texte de 2,4 mm compris, tient dans la case
        let n = ECHELLES[ECHELLES.length - 1] as number;
        for (const c of ECHELLES) {
          const cadre = cadreVue(vue, HAUTEUR_TEXTE_MM * c);
          if ((cadre.w / c) * U_PAR_MM <= dispoW && (cadre.h / c) * U_PAR_MM <= dispoH) {
            n = c;
            break;
          }
        }
        const police = HAUTEUR_TEXTE_MM * n;
        const cadre = cadreVue(vue, police);
        const wU = (cadre.w / n) * U_PAR_MM;
        const hU = (cadre.h / n) * U_PAR_MM;
        return (
          <g key={id} data-elevation-page={id}>
            <text x={ZONE.x} y={haut + 14} className="ds-titre-page">
              {e.nom} — {projet.murs[e.murId] !== undefined ? `${T.dsMur} ${Math.round(vue.longueurMm / 10)} cm` : ''}
            </text>
            <text x={ZONE.x + ZONE.w} y={haut + 14} textAnchor="end" className="ds-echelle">
              {T.dsEchelle} 1:{n}
            </text>
            <svg x={ZONE.x + (dispoW - wU) / 2} y={haut + 22} width={wU} height={hU} viewBox={`${cadre.x} ${cadre.y} ${cadre.w} ${cadre.h}`} className="ds-dessin">
              <ElevationSvg vue={vue} police={police} legende couleurDe={(id) => couleurCircuit(projet, id)} />
            </svg>
          </g>
        );
      })}
    </PageA4>
  );
}

function PageInfluences({ projet, index, numero, total }: { projet: Projet; index: number; numero: number; total: number }) {
  const lignes = lignesInfluences(projet).slice(index * LIGNES_INFLUENCES_PAR_PAGE, (index + 1) * LIGNES_INFLUENCES_PAR_PAGE);
  const X0 = 24;
  const Y0 = 56;
  const W_N = 26;
  const W_BAT = 92;
  const W_LOC = 140;
  const W_C = 24.5;
  const W_REM = 190;
  const H_GROUPE = 16;
  const H_LIB = 148;
  const H_CODE = 15;
  const H_NORMAL = 17;
  const H_LIGNE = 24;
  const xCode = (i: number) => X0 + W_N + W_BAT + W_LOC + i * W_C;
  const xRem = xCode(CODES_INFLUENCE.length);
  const largeur = xRem + W_REM - X0;
  const yLib = Y0 + H_GROUPE;
  const yCode = yLib + H_LIB;
  const yNormal = yCode + H_CODE;
  const yLignes = yNormal + H_NORMAL;
  const bas = yLignes + H_LIGNE * LIGNES_INFLUENCES_PAR_PAGE;
  const groupes = (['environnement', 'utilisation', 'batiment', 'explosion'] as const).map((g) => {
    const idx = CODES_INFLUENCE.map((c, i) => (c.groupe === g ? i : -1)).filter((i) => i >= 0);
    return { g, debut: idx[0] ?? 0, n: idx.length };
  });
  return (
    <PageA4 cartouche={construireCartouche(projet, { page: numero, total, date: new Date() })} titrePage={T.dsInfluences}>
      <g className="liste-circuits" data-liste="influences">
        <text x={X0} y={Y0 - 28} className="ds-titre-page">
          {T.dsInfluencesTitre}
        </text>
        <text x={X0} y={Y0 - 12} className="uni-texte-petit">
          {T.dsInfluencesNote}
        </text>
        {/* colonnes de gauche */}
        {[
          [X0, W_N, 'N°'],
          [X0 + W_N, W_BAT, T.influenceBatiment],
          [X0 + W_N + W_BAT, W_LOC, T.influenceLocal],
        ].map(([x, w, t]) => (
          <g key={String(t)}>
            <rect x={x as number} y={Y0} width={w as number} height={H_GROUPE + H_LIB + H_CODE} className="liste-entete" />
            <text x={(x as number) + (w as number) / 2} y={Y0 + (H_GROUPE + H_LIB + H_CODE) / 2} textAnchor="middle" className="liste-gras" style={{ fontSize: 8.5 }}>
              {t as string}
            </text>
          </g>
        ))}
        {groupes.map(({ g, debut, n }) => (
          <g key={g}>
            <rect x={xCode(debut)} y={Y0} width={n * W_C} height={H_GROUPE} className="liste-entete" />
            <text x={xCode(debut) + (n * W_C) / 2} y={Y0 + 12} textAnchor="middle" className="liste-gras" style={{ fontSize: 9 }}>
              {LIBELLE_GROUPE_INFLUENCE[g]}
            </text>
          </g>
        ))}
        {CODES_INFLUENCE.map((c, i) => (
          <g key={c.code}>
            <rect x={xCode(i)} y={yLib} width={W_C} height={H_LIB} className="liste-entete" />
            <text transform={`translate(${xCode(i) + W_C / 2 + 3} ${yCode - 4}) rotate(-90)`} className="uni-texte-petit" style={{ fontSize: 7.5 }}>
              {c.libelle}
            </text>
            <rect x={xCode(i)} y={yCode} width={W_C} height={H_CODE} className="liste-entete" />
            <text x={xCode(i) + W_C / 2} y={yCode + 11} textAnchor="middle" className="liste-gras" style={{ fontSize: c.code === 'POUSSIERE' ? 6 : 9 }}>
              {c.code === 'POUSSIERE' ? 'POUS.' : c.code}
            </text>
            <rect x={xCode(i)} y={yNormal} width={W_C} height={H_NORMAL} className="liste-bande" />
            <text x={xCode(i) + W_C / 2} y={yNormal + 12} textAnchor="middle" className="liste-texte" style={{ fontSize: 8.5 }}>
              {texteNormal(c)}
            </text>
          </g>
        ))}
        <rect x={xRem} y={Y0} width={W_REM} height={H_GROUPE + H_LIB + H_CODE} className="liste-entete" />
        <text x={xRem + W_REM / 2} y={Y0 + (H_GROUPE + H_LIB + H_CODE) / 2} textAnchor="middle" className="liste-gras" style={{ fontSize: 9 }}>
          {T.influenceRemarques}
        </text>
        <rect x={X0} y={yNormal} width={W_N + W_BAT + W_LOC} height={H_NORMAL} className="liste-bande" />
        <text x={X0 + 6} y={yNormal + 12} className="liste-gras" style={{ fontSize: 8.5 }}>
          {T.influenceNonSpecifiques}
        </text>
        <rect x={xRem} y={yNormal} width={W_REM} height={H_NORMAL} className="liste-bande" />
        {/* lignes */}
        {lignes.map((l, i) => {
          const y = yLignes + i * H_LIGNE;
          return (
            <g key={l.id} className="liste-ligne" data-influence-page-ligne={l.id}>
              <text x={X0 + W_N / 2} y={y + 16} textAnchor="middle" className="liste-texte" style={{ fontSize: 9 }}>
                {index * LIGNES_INFLUENCES_PAR_PAGE + i + 1}
              </text>
              <text x={X0 + W_N + 4} y={y + 16} className="liste-texte" style={{ fontSize: 9 }}>
                {l.batiment ?? ''}
              </text>
              <text x={X0 + W_N + W_BAT + 4} y={y + 16} className="liste-texte" style={{ fontSize: 9 }}>
                {l.local}
              </text>
              {CODES_INFLUENCE.map((c, k) => {
                const v = valeurEcart(l, c.code);
                return v === undefined ? null : (
                  <text key={c.code} x={xCode(k) + W_C / 2} y={y + 16} textAnchor="middle" className="liste-gras" style={{ fontSize: 10 }} data-ecart={c.code}>
                    {v}
                  </text>
                );
              })}
              <text x={xRem + 4} y={y + 16} className="liste-texte" style={{ fontSize: 8.5 }}>
                {l.explication.length > 46 ? `${l.explication.slice(0, 45)}…` : l.explication}
              </text>
            </g>
          );
        })}
        {/* quadrillage */}
        {Array.from({ length: LIGNES_INFLUENCES_PAR_PAGE + 1 }, (_, i) => (
          <line key={`h${i}`} x1={X0} y1={yLignes + i * H_LIGNE} x2={X0 + largeur} y2={yLignes + i * H_LIGNE} className="uni-trait fin" />
        ))}
        {[X0, X0 + W_N, X0 + W_N + W_BAT, ...CODES_INFLUENCE.map((_, i) => xCode(i)), xRem, xRem + W_REM].map((x, i) => (
          <line key={`v${i}`} x1={x} y1={yNormal} x2={x} y2={bas} className="uni-trait fin" />
        ))}
      </g>
    </PageA4>
  );
}

function PageMateriel({ projet, index, numero, total }: { projet: Projet; index: number; numero: number; total: number }) {
  const lignes = genererMateriel(projet, bibliotheque).slice(index * LIGNES_MATERIEL_PAR_PAGE, (index + 1) * LIGNES_MATERIEL_PAR_PAGE);
  const X0 = 48;
  const Y0 = 48;
  const H = 25;
  const W = 900;
  return (
    <PageA4 cartouche={construireCartouche(projet, { page: numero, total, date: new Date() })} titrePage={T.materiel}>
      <g className="liste-circuits" data-liste="materiel">
        <rect x={X0} y={Y0} width={W} height={H} className="liste-entete" />
        <text x={X0 + 12} y={Y0 + 18} className="liste-gras">
          {T.designation}
        </text>
        <text x={X0 + 560} y={Y0 + 18} className="liste-gras">
          {T.dsReference}
        </text>
        <text x={X0 + 790} y={Y0 + 18} className="liste-gras">
          {T.dsQuantite}
        </text>
        {lignes.length === 0 && (
          <text x={X0 + 12} y={Y0 + H + 22} className="liste-texte">
            {T.materielVide}
          </text>
        )}
        {lignes.map((l, i) => {
          const y = Y0 + H * (i + 1);
          return (
            <g key={`${l.designation}-${i}`} className="liste-ligne">
              {i % 2 === 0 && <rect x={X0} y={y} width={W} height={H} className="liste-bande" />}
              <line x1={X0} y1={y + H} x2={X0 + W} y2={y + H} className="uni-trait fin" />
              <text x={X0 + 12} y={y + 17} className="liste-texte">
                {l.designation}
              </text>
              <text x={X0 + 560} y={y + 17} className="liste-texte">
                {l.ref}
              </text>
              <text x={X0 + 790} y={y + 17} className="liste-texte">
                {l.quantite} {l.unite}
              </text>
            </g>
          );
        })}
      </g>
    </PageA4>
  );
}

function PageCouverture({ projet, objet, sommaire }: { projet: Projet; objet: string; sommaire: { titre: string; page: number }[] }) {
  const { largeur, hauteur, cadre } = PAGE_A4;
  const i = projet.infos;
  const c = construireCartouche(projet, { page: 1, total: 1, date: new Date() }); // seules les infos du projet servent ici : la couverture n'est pas numérotée
  const contact = (titre: string, k: typeof i.client, x: number) => (
    <g>
      <text x={x} y={430} className="ds-couv-titre-bloc">
        {titre}
      </text>
      {[k.nom, k.organisme ?? '', k.adresse ?? '', k.telephone ?? '', k.email ?? '', k.tva === undefined ? '' : `${T.numeroTva} ${k.tva}`].filter((t) => t !== '').map((t, n) => (
        <text key={n} x={x} y={454 + n * 20} className="ds-couv-texte">
          {t}
        </text>
      ))}
    </g>
  );
  return (
    <svg className="page-a4" viewBox={`0 0 ${largeur} ${hauteur}`} role="img" aria-label={T.dsCouverture} data-page="couverture" data-couverture>
      <rect x={0} y={0} width={largeur} height={hauteur} className="uni-fond" />
      <rect x={cadre} y={cadre} width={largeur - 2 * cadre} height={hauteur - 2 * cadre} className="page-cadre" />
      <text x={largeur / 2} y={130} textAnchor="middle" className="ds-couv-objet">
        {objet}
      </text>
      <text x={largeur / 2} y={190} textAnchor="middle" className="ds-couv-titre">
        {i.titre}
      </text>
      <line x1={300} y1={215} x2={largeur - 300} y2={215} className="uni-trait" />
      <text x={largeur / 2} y={252} textAnchor="middle" className="ds-couv-texte">
        {c.tension} — {c.amperage} — {T.dsCompteur} {c.numeroCompteur}
      </text>
      <text x={largeur / 2} y={278} textAnchor="middle" className="ds-couv-texte">
        {T.dsVersion} {c.version} — {c.date}
      </text>
      {c.ean !== '' && (
        <text x={largeur / 2} y={304} textAnchor="middle" className="ds-couv-texte" data-ean>
          {T.codeEan} {c.ean}
        </text>
      )}
      {i.dessinateur.logo !== undefined && i.dessinateur.logo !== '' && <image href={i.dessinateur.logo} x={830} y={330} width={200} height={85} preserveAspectRatio="xMinYMid meet" data-logo />}
      {contact(T.client, i.client, 70)}
      {contact(T.controleur, i.controleur, 450)}
      {contact(T.dessinateur, i.dessinateur, 830)}
      <text x={70} y={600} className="ds-couv-titre-bloc">
        {T.dsContenu}
      </text>
      {sommaire.map((s, n) => (
        <g key={`${s.titre}-${n}`}>
          <text x={70} y={626 + n * 17} className="ds-couv-sommaire">
            {s.titre}
          </text>
          <text x={420} y={626 + n * 17} textAnchor="end" className="ds-couv-sommaire">
            {s.page}
          </text>
        </g>
      ))}
    </svg>
  );
}

/** Regroupe les pages consécutives de même type pour le sommaire (« Plan de position … 4 »). */
function sommaireDe(pages: Descripteur[]): { titre: string; page: number }[] {
  const decalage = pages[0]?.type === 'couverture' ? 1 : 0;
  const res: { titre: string; page: number }[] = [];
  pages.forEach((p, i) => {
    if (p.type === 'couverture') return;
    const prec = pages[i - 1];
    if (prec !== undefined && prec.type === p.type && p.type !== 'plan' && p.type !== 'terre' && !(p.type === 'annexe' && prec.type === 'annexe' && prec.annexeId !== p.annexeId)) return;
    res.push({ titre: p.titre, page: i + 1 - decalage });
  });
  return res;
}

export function PagesDuDossier({ projet }: { projet: Projet }) {
  const pages = useMemo(() => pagesDuDossier(projet), [projet]);
  const dispositions = useMemo(() => new Map(listeTableaux(projet, (projet.infos.tableau ?? TABLEAU_PAR_DEFAUT).nom).map((t) => [t.id ?? '', disposerPourDossier(projet, t.id).d] as const)), [projet]);
  const circuits = useMemo(() => decouperCircuits(projet), [projet]);
  // La couverture n'est pas numérotée : la première page suivante est « 1/N ».
  const decalage = pages[0]?.type === 'couverture' ? 1 : 0;
  const total = pages.length - decalage;
  const sommaire = sommaireDe(pages);
  return (
    <>
      {pages.map((p, i) => {
        const numero = i + 1 - decalage;
        switch (p.type) {
          case 'couverture':
            return <PageCouverture key={i} projet={projet} objet={projet.dossier?.objet ?? T.dsObjetDefaut} sommaire={sommaire} />;
          case 'unifilaire': {
            const d = dispositions.get(p.tableauId ?? '');
            const page = d?.pages[p.index];
            if (d === undefined || page === undefined) return null;
            return (
              <PageA4 key={i} cartouche={construireCartouche(projet, { page: numero, total, date: new Date() })} titrePage={T.ongletUnifilaire}>
                <PageDessin page={page} avecSansCircuit={false} sansCircuit={[]} pas={d.pasLigne} cible={null} />
              </PageA4>
            );
          }
          case 'plan':
            return <PagePlan key={i} projet={projet} etageId={p.etageId} numero={numero} total={total} />;
          case 'elevations':
            return <PageElevations key={i} projet={projet} ids={p.ids} numero={numero} total={total} />;
          case 'terre':
            return <PageTerre key={i} projet={projet} etageId={p.etageId} numero={numero} total={total} />;
          case 'circuits':
            return <PageListeCircuits key={i} projet={projet} page={circuits[p.index] ?? []} numero={numero} total={total} />;
          case 'influences':
            return <PageInfluences key={i} projet={projet} index={p.index} numero={numero} total={total} />;
          case 'annexe': {
            const annexe = (projet.annexes ?? []).find((a) => a.id === p.annexeId);
            if (annexe === undefined) return null;
            return <PageAnnexeDossier key={i} annexe={annexe} index={p.index} titre={p.titre} cartouche={construireCartouche(projet, { page: numero, total, date: new Date() })} />;
          }
          case 'materiel':
            return <PageMateriel key={i} projet={projet} index={p.index} numero={numero} total={total} />;
        }
      })}
    </>
  );
}

interface Props {
  projet: Projet;
  onCommande: (c: Commande) => void;
}

export function Dossier({ projet, onCommande }: Props) {
  const o = parametresDossier(projet);
  const [imprime, setImprime] = useState(false);
  const nb = useMemo(() => pagesDuDossier(projet).length, [projet]);

  useEffect(() => {
    if (!imprime) return;
    document.body.classList.add('impression');
    const fin = () => {
      document.body.classList.remove('impression');
      setImprime(false);
    };
    window.addEventListener('afterprint', fin, { once: true });
    const t = window.setTimeout(() => window.print(), 80);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('afterprint', fin);
      document.body.classList.remove('impression');
    };
  }, [imprime]);

  const zoomPage = useZoomPage();
  const bascule = (cle: keyof typeof DEFAUTS, label: string) => (
    <label className="ligne" key={cle}>
      <input type="checkbox" checked={o[cle]} data-section={cle} onChange={(e) => onCommande({ type: 'modifierDossier', patch: { [cle]: e.currentTarget.checked } })} />
      {label}
    </label>
  );

  return (
    <div className="zone-unifilaire-complete uni-avec-colonne" data-vue="dossier">
      <ColonneOutils label={T.dsOutils}>
        <SeparateurOutils />
        <BoutonsZoomPage z={zoomPage} prefixe="dossier" />
        <BoutonOutil icone="exporter" texte={T.dsImprimerCourt} nom={T.dsImprimer} titre={T.dsImprimer} desactive={nb === 0} donnees={{ 'data-action': 'imprimer-dossier' }} onClick={() => setImprime(true)} />
      </ColonneOutils>
      <div className="uni-centre">
      <div className="uni-outil ds-outil">
        <div className="ds-sections" role="group" aria-label={T.dsSections}>
          {bascule('couverture', T.dsCouverture)}
          {bascule('unifilaire', T.ongletUnifilaire)}
          {bascule('plan', T.ongletPlan)}
          {bascule('elevations', T.ongletElevations)}
          {bascule('terre', T.dsTerre)}
          {bascule('listeCircuits', T.listeCircuits)}
          {bascule('materiel', T.materiel)}
          {bascule('influences', T.dsInfluences)}
          {bascule('annexes', T.dsAnnexes)}
        </div>
        <ChampTexte label={T.dsObjet} valeur={projet.dossier?.objet ?? T.dsObjetDefaut} onValider={(objet) => onCommande({ type: 'modifierDossier', patch: { objet } })} />
        <span className="aide" data-nb-pages={nb}>
          {nb} {T.dsPages} — {T.dsAidePdf}
        </span>
      </div>
      <div className="zone-unifilaire" data-dossier-apercu style={{ '--zoom': zoomPage.zoom } as CSSProperties}>
        <PagesDuDossier projet={projet} />
      </div>
      </div>
      {imprime &&
        createPortal(
          <div id="zone-impression">
            <PagesDuDossier projet={projet} />
          </div>,
          document.body,
        )}
    </div>
  );
}
