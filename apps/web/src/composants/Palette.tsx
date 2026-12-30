import { useState } from 'react';
import type { Commande, Projet } from '@dessin-rgie/core';
import { parCategorie } from '../symboles.ts';
import { T } from '../textes.ts';
import { SymboleIcone } from './SymboleIcone.tsx';

interface Props {
  symboleId: string | null;
  onChoisir: (id: string) => void;
  /** Le projet porte l'ordre et les catégories choisis ; sans lui, la palette n'est pas modifiable. */
  projet?: Projet;
  onCommande?: (c: Commande) => void;
}

const CLE = 'dessin-rgie:palette';
/** Familles dépliées : '*' = toutes (valeur gardée d'une session à l'autre). */
function lire(): string[] | '*' | null {
  try {
    const v = window.localStorage.getItem(CLE);
    if (v === null) return null;
    return v === '*' ? '*' : (JSON.parse(v) as string[]);
  } catch {
    return null;
  }
}
function ecrire(v: string[] | '*') {
  try {
    window.localStorage.setItem(CLE, v === '*' ? '*' : JSON.stringify(v));
  } catch {
    /* stockage indisponible */
  }
}

const CLE_FAVORIS = 'dessin-rgie:palette-favoris';
const CLE_RECENTS = 'dessin-rgie:palette-recents';
const NB_RECENTS = 8;
function lireListe(cle: string): string[] {
  try {
    const v = JSON.parse(window.localStorage.getItem(cle) ?? '[]') as unknown;
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}
function ecrireListe(cle: string, v: string[]) {
  try {
    window.localStorage.setItem(cle, JSON.stringify(v));
  } catch {
    /* stockage indisponible */
  }
}
/** Minuscules sans accents : « electrique » trouve « Électrique ». */
const normaliser = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Galerie de symboles du plan : une colonne à gauche, une famille par menu déroulant. */
export function Palette({ symboleId, onChoisir, projet, onCommande }: Props) {
  const groupes = parCategorie(projet?.organisationSymboles);
  const [ouvertes, setOuvertes] = useState<string[] | '*'>(() => lire() ?? [groupes.find(([, l]) => l.some((s) => s.id === symboleId))?.[0] ?? groupes[0]?.[0] ?? '']);
  const [recherche, setRecherche] = useState('');
  const [favoris, setFavoris] = useState<string[]>(() => lireListe(CLE_FAVORIS));
  const [recents, setRecents] = useState<string[]>(() => lireListe(CLE_RECENTS));
  if (groupes.length === 0) return <aside className="palette palette-colonne vide">{T.aucunSymbole}</aside>;
  const toutes = ouvertes === '*';
  const q = normaliser(recherche.trim());
  const tous = groupes.flatMap(([categorie, l]) => l.map((s) => ({ ...s, categorie })));
  const parId = new Map(tous.map((s) => [s.id, s]));
  const choisir = (id: string) => {
    const suite = [id, ...recents.filter((r) => r !== id)].slice(0, NB_RECENTS);
    setRecents(suite);
    ecrireListe(CLE_RECENTS, suite);
    onChoisir(id);
  };
  const basculerFavori = (id: string) => {
    const suite = favoris.includes(id) ? favoris.filter((f) => f !== id) : [...favoris, id];
    setFavoris(suite);
    ecrireListe(CLE_FAVORIS, suite);
  };
  const listeRapide = (ids: string[], cle: string, titre: string) => {
    const symboles = ids.map((i) => parId.get(i)).filter((s): s is NonNullable<typeof s> => s !== undefined);
    if (q !== '' || symboles.length === 0) return null;
    return (
      <section className="palette-rapide" data-zone={cle} aria-label={titre}>
        <h4>{titre}</h4>
        <div className="palette-grille">
          {symboles.map((s) => (
            <button key={s.id} type="button" aria-pressed={s.id === symboleId} className={s.id === symboleId ? 'palette-symbole courant' : 'palette-symbole'} onClick={() => choisir(s.id)}>
              <SymboleIcone id={s.id} />
              <span>{s.nom}</span>
            </button>
          ))}
        </div>
      </section>
    );
  };
  const estOuverte = (c: string) => q !== '' || toutes || ouvertes.includes(c);
  const maj = (c: string, ouvert: boolean) => {
    const base = toutes ? groupes.map(([k]) => k) : ouvertes;
    const suite = ouvert ? [...new Set([...base, c])] : base.filter((k) => k !== c);
    setOuvertes(suite);
    ecrire(suite);
  };
  return (
    <aside className="palette palette-colonne" role="listbox" aria-label={T.palette}>
      <div className="palette-entete">
        <input type="search" value={recherche} placeholder={T.paletteRecherche} aria-label={T.paletteRecherche} onChange={(e) => setRecherche(e.currentTarget.value)} />
        <button
          type="button"
          data-action="palette-tout"
          onClick={() => {
            const v = toutes ? [] : '*';
            setOuvertes(v);
            ecrire(v);
          }}
        >
          {toutes ? T.paletteToutReplier : T.paletteToutDeplier}
        </button>
      </div>
      {listeRapide(favoris, 'palette-favoris', T.paletteFavoris)}
      {listeRapide(recents, 'palette-recents', T.paletteRecents)}
      {groupes.map(([categorie, symboles]) => {
        const visibles = q === '' ? symboles : symboles.filter((s) => normaliser(s.nom).includes(q) || normaliser(categorie).includes(q));
        if (visibles.length === 0) return null;
        return (
          <details key={categorie} className="palette-famille" open={estOuverte(categorie)} data-famille={categorie} onToggle={(e) => q === '' && e.currentTarget.open !== estOuverte(categorie) && maj(categorie, e.currentTarget.open)}>
            <summary>
              {categorie} <span className="palette-nb">{visibles.length}</span>
            </summary>
            <div className="palette-grille">
              {visibles.map((s) => (
                <div key={s.id} className="palette-item">
                  <button type="button" role="option" aria-selected={s.id === symboleId} className={s.id === symboleId ? 'palette-symbole actif' : 'palette-symbole'} onClick={() => choisir(s.id)}>
                    <SymboleIcone id={s.id} />
                    <span>{s.nom}</span>
                  </button>
                  <button
                    type="button"
                    className={favoris.includes(s.id) ? 'palette-etoile actif' : 'palette-etoile'}
                    data-action="palette-favori"
                    aria-pressed={favoris.includes(s.id)}
                    aria-label={`${favoris.includes(s.id) ? T.paletteRetirerFavori : T.paletteAjouterFavori} : ${s.nom}`}
                    title={favoris.includes(s.id) ? T.paletteRetirerFavori : T.paletteAjouterFavori}
                    onClick={() => basculerFavori(s.id)}
                  >
                    ★
                  </button>
                </div>
              ))}
            </div>
          </details>
        );
      })}
    </aside>
  );
}
