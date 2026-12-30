import { useRef, useState } from 'react';
import { nettoyerSvg, validerSymbolePerso } from '@dessin-rgie/core';
import type { Commande, DessinPerso, OrganisationSymboles, Projet, Symbole, SymbolePerso } from '@dessin-rgie/core';
import { affichage, affichageUnifilaire, bibliotheque, parCategorie } from '../symboles.ts';
import { BoutonOutil, ColonneOutils } from './ColonneOutils.tsx';
import { StudioSymbole } from './StudioSymbole.tsx';
import { T } from '../textes.ts';
import { GlypheUnifilaireVignette } from './GlypheUnifilaire.tsx';
import { SymboleIcone } from './SymboleIcone.tsx';

/** Galerie : chaque symbole de la bibliothèque, vu sur le plan et sur le schéma unifilaire. */
interface Props {
  projet: Projet;
  onPoser: (id: string) => void;
  onCommande: (c: Commande) => void;
  onMessage: (m: string) => void;
}

type Edition = { initial?: SymbolePerso; graine?: Symbole; graineDessins?: { plan: DessinPerso; uni?: DessinPerso } } | null;

/** Dessins d'un symbole intégré, repris en SVG pour pouvoir le copier et le modifier. */
function dessinsDe(id: string): { plan: DessinPerso; uni?: DessinPerso } | undefined {
  const a = affichage(id);
  if (a === undefined) return undefined;
  const plan = nettoyerSvg(`<svg viewBox="0 0 ${a.vw} ${a.vh}">${a.interieur}</svg>`);
  if (!plan.ok) return undefined;
  const u = affichageUnifilaire(id);
  const uni = u !== undefined ? nettoyerSvg(`<svg viewBox="0 ${u.minY} ${u.vw} ${u.vh}">${u.interieur}</svg>`) : null;
  return { plan: { svg: plan.svg }, ...(uni?.ok === true && { uni: { svg: uni.svg } }) };
}

export function Galerie({ projet, onPoser, onCommande, onMessage }: Props) {
  const groupes = parCategorie(projet.organisationSymboles);
  const entree = useRef<HTMLInputElement>(null);
  const [edition, setEdition] = useState<Edition>(null);
  const [organiser, setOrganiser] = useState(false);
  /** Enregistre l'ordre affiché (après modification) dans le projet. */
  const enregistrerOrganisation = (g: [string, { id: string; categorie: string }[]][]) => {
    if (onCommande === undefined) return;
    const defaut = new Map(parCategorie().flatMap(([c, l]) => l.map((s) => [s.id, c] as const)));
    const categorieDe: Record<string, string> = {};
    const ordreSymboles: Record<string, string[]> = {};
    for (const [c, l] of g) {
      ordreSymboles[c] = l.map((s) => s.id);
      for (const s of l) if (defaut.get(s.id) !== c) categorieDe[s.id] = c;
    }
    const organisation: OrganisationSymboles = { ordreCategories: g.map(([c]) => c), ordreSymboles, categorieDe };
    onCommande({ type: 'organiserSymboles', organisation });
  };
  const copie = () => groupes.map(([c, l]) => [c, l.map((s) => ({ id: s.id, categorie: c }))] as [string, { id: string; categorie: string }[]]);
  const deplacer = <X,>(l: X[], i: number, sens: -1 | 1): X[] => {
    const j = i + sens;
    if (j < 0 || j >= l.length) return l;
    const r = [...l];
    [r[i], r[j]] = [r[j] as X, r[i] as X];
    return r;
  };
  const monterCategorie = (i: number, sens: -1 | 1) => enregistrerOrganisation(deplacer(copie(), i, sens));
  const monterSymbole = (categorie: string, id: string, sens: -1 | 1) => {
    const g = copie();
    const ligne = g.find(([c]) => c === categorie);
    if (ligne === undefined) return;
    ligne[1] = deplacer(ligne[1], ligne[1].findIndex((s) => s.id === id), sens);
    enregistrerOrganisation(g);
  };
  const changerCategorie = (id: string, depuis: string, vers: string) => {
    let cible = vers;
    if (vers === '__nouvelle') {
      const saisie = window.prompt(T.paletteNouvelleCategorie)?.trim();
      if (saisie === undefined || saisie === '') return;
      cible = saisie;
    }
    if (cible === depuis) return;
    const g = copie();
    const source = g.find(([c]) => c === depuis);
    if (source === undefined) return;
    source[1] = source[1].filter((s) => s.id !== id);
    let dest = g.find(([c]) => c === cible);
    if (dest === undefined) {
      dest = [cible, []];
      g.push(dest);
    }
    dest[1] = [...dest[1], { id, categorie: cible }];
    enregistrerOrganisation(g.filter(([, l]) => l.length > 0));
  };
  const reglage = organiser;

  const importer = async (fichiers: FileList | null) => {
    for (const f of Array.from(fichiers ?? [])) {
      try {
        const r = validerSymbolePerso(JSON.parse(await f.text()));
        if (!r.ok) {
          onMessage(T.syFichierRefuse);
          continue;
        }
        let id = r.perso.symbole.id;
        const existant = projet.symbolesPerso?.[id] !== undefined;
        if (!existant) {
          const base = id;
          for (let i = 2; bibliotheque.has(id); i += 1) id = `${base}-${i}`;
        }
        onCommande({ type: 'enregistrerSymbolePerso', perso: { ...r.perso, symbole: { ...r.perso.symbole, id, svg: `${id}.svg`, ...(r.perso.symbole.unifilaire !== undefined && { unifilaire: { ...r.perso.symbole.unifilaire, svg: `${id}.svg` } }) } } });
        onMessage(T.syImporte);
      } catch {
        onMessage(T.syFichierRefuse);
      }
    }
  };

  if (edition !== null) {
    return (
      <StudioSymbole
        key={edition.initial?.symbole.id ?? edition.graine?.id ?? 'nouveau'}
        projet={projet}
        initial={edition.initial}
        graine={edition.graine}
        graineDessins={edition.graineDessins}
        onCommande={onCommande}
        onMessage={onMessage}
        onFermer={() => setEdition(null)}
      />
    );
  }
  return (
    <div className="zone-unifilaire-complete uni-avec-colonne">
    <ColonneOutils label={T.galerieOutils}>
      <BoutonOutil icone="ajouter" texte={T.syCreerCourt} nom={T.syCreer} titre={T.syCreer} donnees={{ 'data-action': 'creer-symbole' }} onClick={() => setEdition({})} />
      <BoutonOutil icone="selection" texte={organiser ? T.paletteTerminer : T.paletteOrganiser} nom={organiser ? T.paletteTerminer : T.paletteOrganiser} titre={T.paletteOrganiser} actif={organiser} donnees={{ 'data-action': 'palette-organiser' }} onClick={() => setOrganiser((o) => !o)} />
      {organiser && projet.organisationSymboles !== undefined && (
        <BoutonOutil icone="annuler" texte={T.paletteOrdreOrigine} nom={T.paletteOrdreOrigine} titre={T.paletteOrdreOrigine} donnees={{ 'data-action': 'palette-ordre-origine' }} onClick={() => onCommande({ type: 'organiserSymboles', organisation: null })} />
      )}
      <BoutonOutil icone="ouvrir" texte={T.syImporterCourt} nom={T.syImporter} titre={T.syImporter} onClick={() => entree.current?.click()} />
    </ColonneOutils>
    <div className="uni-centre">
    <div className="zone-galerie">
      <div className="galerie-barre">
        <p className="aide">{T.galerieIntro}</p>
        <input ref={entree} hidden type="file" accept=".json,application/json" multiple data-import-symbole onChange={(e) => { void importer(e.currentTarget.files); e.currentTarget.value = ''; }} />
      </div>
      {groupes.map(([categorie, symboles], indexCategorie) => (
        <section key={categorie} className="galerie-groupe" aria-label={categorie} data-famille={categorie}>
          <h2>
            {categorie}
            {reglage && (
              <span className="palette-deplacer">
                <button type="button" data-action="categorie-monter" data-cat={categorie} aria-label={`${T.paletteMonter} : ${categorie}`} disabled={indexCategorie === 0} onClick={() => monterCategorie(indexCategorie, -1)}>▲</button>
                <button type="button" data-action="categorie-descendre" data-cat={categorie} aria-label={`${T.paletteDescendre} : ${categorie}`} disabled={indexCategorie === groupes.length - 1} onClick={() => monterCategorie(indexCategorie, 1)}>▼</button>
              </span>
            )}
          </h2>
          <div className="galerie-grille">
            {symboles.map((s, indexSymbole) => (
              <article key={s.id} className="carte-symbole" data-symbole-id={s.id}>
                <header>
                  <strong>{s.nom}</strong>
                  {s.aValider === true && <span className="badge-valider">{T.aValider}</span>}
                  {s.perso === true && <span className="badge-perso">{T.syPerso}</span>}
                </header>
                <div className="carte-dessins">
                  <figure>
                    <div className="vue-plan">
                      <SymboleIcone id={s.id} taille={72} />
                    </div>
                    <figcaption>{T.surLePlan}</figcaption>
                  </figure>
                  <figure>
                    <div className="vue-uni">
                      {affichageUnifilaire(s.id) !== undefined ? (
                        <GlypheUnifilaireVignette id={s.id} hauteur={56} />
                      ) : (
                        <span className="aide">—</span>
                      )}
                    </div>
                    <figcaption>{affichageUnifilaire(s.id) !== undefined ? T.surUnifilaire : T.pasSurUnifilaire}</figcaption>
                  </figure>
                </div>
                {s.description !== undefined && <p className="carte-desc">{s.description}</p>}
                <p className="carte-meta">{s.faceMur !== undefined ? T.poseContreMur : T.poseLibre}</p>
                {reglage && (
                  <div className="palette-reglage">
                    <button type="button" data-action="symbole-monter" data-sym={s.id} aria-label={`${T.paletteMonter} : ${s.nom}`} disabled={indexSymbole === 0} onClick={() => monterSymbole(categorie, s.id, -1)}>▲</button>
                    <button type="button" data-action="symbole-descendre" data-sym={s.id} aria-label={`${T.paletteDescendre} : ${s.nom}`} disabled={indexSymbole === symboles.length - 1} onClick={() => monterSymbole(categorie, s.id, 1)}>▼</button>
                    <select data-action="symbole-categorie" data-sym={s.id} aria-label={`${T.paletteCategorieDe} ${s.nom}`} value={categorie} onChange={(e) => changerCategorie(s.id, categorie, e.currentTarget.value)}>
                      {groupes.map(([c]) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                      <option value="__nouvelle">{T.paletteNouvelleCategorieOption}</option>
                    </select>
                  </div>
                )}
                <div className="carte-boutons">
                  <button type="button" onClick={() => onPoser(s.id)}>
                    {T.poser}
                  </button>
                  {s.perso === true ? (
                    <button type="button" data-action="modifier-symbole" onClick={() => { const initial = projet.symbolesPerso?.[s.id]; if (initial !== undefined) setEdition({ initial }); }}>
                      {T.syModifier}
                    </button>
                  ) : (
                    <button type="button" data-action="copier-symbole" onClick={() => { const d = dessinsDe(s.id); if (d !== undefined) setEdition({ graine: s, graineDessins: d }); }}>
                      {T.syCopier}
                    </button>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>
      ))}
    </div>
    </div>
    </div>
  );
}
