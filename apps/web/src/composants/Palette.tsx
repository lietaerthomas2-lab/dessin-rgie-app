import { useState } from 'react';
import { parCategorie } from '../symboles.ts';
import { T } from '../textes.ts';
import { SymboleIcone } from './SymboleIcone.tsx';

interface Props {
  symboleId: string | null;
  onChoisir: (id: string) => void;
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

/** Galerie de symboles du plan : une colonne à gauche, une famille par menu déroulant. */
export function Palette({ symboleId, onChoisir }: Props) {
  const groupes = parCategorie();
  const [ouvertes, setOuvertes] = useState<string[] | '*'>(() => lire() ?? [groupes.find(([, l]) => l.some((s) => s.id === symboleId))?.[0] ?? groupes[0]?.[0] ?? '']);
  const [recherche, setRecherche] = useState('');
  if (groupes.length === 0) return <aside className="palette palette-colonne vide">{T.aucunSymbole}</aside>;
  const toutes = ouvertes === '*';
  const q = recherche.trim().toLowerCase();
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
      {groupes.map(([categorie, symboles]) => {
        const visibles = q === '' ? symboles : symboles.filter((s) => s.nom.toLowerCase().includes(q));
        if (visibles.length === 0) return null;
        return (
          <details key={categorie} className="palette-famille" open={estOuverte(categorie)} data-famille={categorie} onToggle={(e) => q === '' && e.currentTarget.open !== estOuverte(categorie) && maj(categorie, e.currentTarget.open)}>
            <summary>
              {categorie} <span className="palette-nb">{visibles.length}</span>
            </summary>
            <div className="palette-grille">
              {visibles.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  role="option"
                  aria-selected={s.id === symboleId}
                  className={s.id === symboleId ? 'palette-symbole actif' : 'palette-symbole'}
                  onClick={() => onChoisir(s.id)}
                >
                  <SymboleIcone id={s.id} />
                  <span>{s.nom}</span>
                </button>
              ))}
            </div>
          </details>
        );
      })}
    </aside>
  );
}
