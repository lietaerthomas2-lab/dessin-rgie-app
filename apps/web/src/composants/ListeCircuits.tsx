import type { CSSProperties } from 'react';
import { BoutonsZoomPage, useZoomPage } from './ZoomPage.tsx';
import { construireCartouche, listeCircuitsDetaillee, TABLEAU_PAR_DEFAUT } from '@dessin-rgie/core';
import type { Projet } from '@dessin-rgie/core';
import { enregistrerFichier, nomDeFichier } from '../lib/fichier.ts';
import { bibliotheque } from '../symboles.ts';
import { T } from '../textes.ts';
import { BoutonOutil, ColonneOutils, SeparateurOutils } from './ColonneOutils.tsx';
import { PageA4 } from './PageA4.tsx';

const LIGNES_PAR_PAGE = 20;
const HAUTEUR_LIGNE = 27;
const X0 = 48;
const Y0 = 48;
const COLONNES = [
  { titre: T.lettre, x: 12, w: 56 },
  { titre: T.designation, x: 76, w: 380 },
  { titre: T.protection, x: 460, w: 120 },
  { titre: T.cable, x: 584, w: 170 },
  { titre: T.nbPoints, x: 758, w: 60 },
] as const;
const LARGEUR_TABLE = 830;

export const LIGNES_CIRCUITS_PAR_PAGE = LIGNES_PAR_PAGE;
type LigneCircuit = ReturnType<typeof listeCircuitsDetaillee>[number];

export function decouperCircuits(projet: Projet): LigneCircuit[][] {
  const lignes = listeCircuitsDetaillee(projet, bibliotheque);
  const pages: LigneCircuit[][] = [];
  for (let i = 0; i < Math.max(1, lignes.length); i += LIGNES_PAR_PAGE) pages.push(lignes.slice(i, i + LIGNES_PAR_PAGE));
  return pages;
}

export function PageListeCircuits({ projet, page, numero, total }: { projet: Projet; page: LigneCircuit[]; numero: number; total: number }) {
  const nomTableau = (projet.infos.tableau ?? TABLEAU_PAR_DEFAUT).nom;
  return (
    <PageA4 cartouche={construireCartouche(projet, { page: numero, total, date: new Date() })} titrePage={T.listeCircuits}>
          {/* en-tête : tableau, puis un circuit par ligne */}
          <g className="liste-circuits">
            <rect x={X0} y={Y0} width={LARGEUR_TABLE} height={HAUTEUR_LIGNE} className="liste-entete" />
            <line x1={X0} y1={Y0} x2={X0 + LARGEUR_TABLE} y2={Y0} className="uni-trait" />
            <text x={X0 + 12} y={Y0 + 19} className="liste-gras">
              {nomTableau}
            </text>
            {COLONNES.slice(1).map((c) => (
              <text key={c.titre} x={X0 + c.x} y={Y0 + 19} className="uni-texte liste-colonne">
                {c.titre}
              </text>
            ))}
            {page.map((l, i) => {
              const y = Y0 + HAUTEUR_LIGNE * (i + 1);
              return (
                <g key={l.circuitId} className="liste-ligne" data-lettre={l.lettre}>
                  {i % 2 === 0 && <rect x={X0} y={y} width={LARGEUR_TABLE} height={HAUTEUR_LIGNE} className="liste-bande" />}
                  <line x1={X0} y1={y + HAUTEUR_LIGNE} x2={X0 + LARGEUR_TABLE} y2={y + HAUTEUR_LIGNE} className="uni-trait fin" />
                  <text x={X0 + 12} y={y + 19} className="liste-gras">
                    {l.lettre}
                  </text>
                  <text x={X0 + 76} y={y + 18} className="liste-texte">
                    {l.coffret !== undefined ? `${l.nom} — ${l.coffret}` : l.nom}
                  </text>
                  <text x={X0 + 460} y={y + 18} className={l.protection === undefined ? 'liste-texte uni-doute' : 'liste-texte'}>
                    {l.protection ?? T.protectionAConfirmer}
                  </text>
                  <text x={X0 + 584} y={y + 18} className="liste-texte">
                    {l.cable ?? ''}
                  </text>
                  <text x={X0 + 758} y={y + 18} className="liste-texte">
                    {l.nbPoints}
                  </text>
                </g>
              );
            })}
          </g>
    </PageA4>
  );
}

/** Liste des circuits au format CSV (séparateur « ; », ouvre directement dans Excel). */
export function listeCircuitsCsv(projet: Projet): string {
  const champ = (v: string | number | undefined) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lignes = listeCircuitsDetaillee(projet, bibliotheque).map((l) => [l.lettre, l.nom, l.coffret, l.protection ?? T.protectionAConfirmer, l.cable, l.nbPoints].map(champ).join(';'));
  return '\uFEFF' + [[T.lettre, T.designation, 'Coffret', T.protection, T.cable, T.nbPoints].map(champ).join(';'), ...lignes].join('\r\n') + '\r\n';
}

export function ListeCircuits({ projet, onMessage }: { projet: Projet; onMessage?: (m: string) => void }) {
  const pages = decouperCircuits(projet);
  const exporter = async () => {
    const nom = nomDeFichier(projet.infos.titre).replace('.dessin-rgie.json', ' - circuits.csv');
    const d = await enregistrerFichier(nom, new Blob([listeCircuitsCsv(projet)], { type: 'text/csv;charset=utf-8' }));
    if (d === 'dossier') onMessage?.(T.syncExportDossier);
  };
  const zoomPage = useZoomPage();
  return (
    <div className="zone-unifilaire-complete uni-avec-colonne">
      <ColonneOutils label={T.listeOutils}>
        <SeparateurOutils />
        <BoutonsZoomPage z={zoomPage} prefixe="liste" />
        <BoutonOutil icone="exporter" texte={T.listeCsvCourt} nom={T.listeCsv} titre={T.listeCsvAide} donnees={{ 'data-action': 'liste-csv' }} onClick={() => void exporter()} />
      </ColonneOutils>
      <div className="uni-centre">
        <div className="zone-unifilaire" data-vue="liste-circuits" style={{ '--zoom': zoomPage.zoom } as CSSProperties}>
          {pages.map((page, n) => (
            <PageListeCircuits key={n} projet={projet} page={page} numero={n + 1} total={pages.length} />
          ))}
        </div>
      </div>
    </div>
  );
}
