import { useRef, useState } from 'react';
import { nettoyerSvg, validerSymbolePerso } from '@dessin-rgie/core';
import type { Commande, DessinPerso, Projet, Symbole, SymbolePerso } from '@dessin-rgie/core';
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
      <BoutonOutil icone="ouvrir" texte={T.syImporterCourt} nom={T.syImporter} titre={T.syImporter} onClick={() => entree.current?.click()} />
    </ColonneOutils>
    <div className="uni-centre">
    <div className="zone-galerie">
      <div className="galerie-barre">
        <p className="aide">{T.galerieIntro}</p>
        <input ref={entree} hidden type="file" accept=".json,application/json" multiple data-import-symbole onChange={(e) => { void importer(e.currentTarget.files); e.currentTarget.value = ''; }} />
      </div>
      {groupes.map(([categorie, symboles]) => (
        <section key={categorie} className="galerie-groupe" aria-label={categorie}>
          <h2>{categorie}</h2>
          <div className="galerie-grille">
            {symboles.map((s) => (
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
