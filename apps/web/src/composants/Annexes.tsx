import { useRef, useState } from 'react';
import type { Annexe, Commande, Projet } from '@dessin-rgie/core';
import { PAGE_A4 } from '@dessin-rgie/core';
import { annexeDepuisFichier } from '../lib/annexes.ts';
import { T } from '../textes.ts';
import { Icone } from './Icones.tsx';
import { PageA4 } from './PageA4.tsx';
import type { Cartouche as DonneesCartouche } from '@dessin-rgie/core';

/** Zone de la feuille (même cadre que le plan) où l'image est placée avec cartouche */
const ZONE = { x: 20, y: 20, w: PAGE_A4.largeur - 40, h: 660 };

/** Page d'annexe : soit dans le cadre avec cartouche (photos), soit page entière sans cartouche (PDF). */
export function PageAnnexeDossier({
  annexe,
  index,
  titre,
  cartouche,
}: {
  annexe: Annexe;
  index: number;
  titre: string;
  cartouche: DonneesCartouche;
}) {
  const page = annexe.pages[index];
  if (page === undefined) return null;
  const legende = annexe.pages.length > 1 ? `${titre} — ${index + 1}/${annexe.pages.length}` : titre;
  if (annexe.pleinePage === true) {
    return (
      <div className={`page-annexe ${page.largeur >= page.hauteur ? 'paysage' : 'portrait'}`} data-annexe-page={annexe.id} role="img" aria-label={legende}>
        <img src={page.image} alt={legende} />
      </div>
    );
  }
  return (
    <PageA4 cartouche={cartouche} titrePage={titre} etiquette={legende}>
      <image href={page.image} x={ZONE.x} y={ZONE.y} width={ZONE.w} height={ZONE.h} preserveAspectRatio="xMidYMid meet" data-annexe-page={annexe.id} />
      <text x={ZONE.x + 6} y={ZONE.y + ZONE.h + 26} className="ds-couv-texte">
        {legende}
      </text>
    </PageA4>
  );
}

/** Gestion des annexes : ajouter des photos et des PDF, les renommer, les ordonner, les retirer. */
export function GestionAnnexes({ projet, onCommande }: { projet: Projet; onCommande: (c: Commande) => void }) {
  const entree = useRef<HTMLInputElement>(null);
  const [occupe, setOccupe] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const annexes = projet.annexes ?? [];

  const ajouter = async (fichiers: FileList | null) => {
    if (fichiers === null || fichiers.length === 0) return;
    setOccupe(true);
    setErreur(null);
    const problemes: string[] = [];
    for (const f of [...fichiers]) {
      try {
        onCommande({ type: 'ajouterAnnexe', annexe: await annexeDepuisFichier(f) });
      } catch (e) {
        problemes.push(`${f.name} : ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    setErreur(problemes.length > 0 ? problemes.join(' — ') : null);
    setOccupe(false);
    if (entree.current !== null) entree.current.value = '';
  };

  return (
    <div className="ds-annexes" data-zone="annexes">
      <div className="ds-annexes-entete">
        <strong>{T.dsAnnexes}</strong>
        <input
          ref={entree}
          type="file"
          multiple
          accept="image/*,application/pdf,.pdf"
          hidden
          data-champ="annexe-fichier"
          onChange={(e) => void ajouter(e.currentTarget.files)}
        />
        <button type="button" data-action="annexe-ajouter" disabled={occupe} onClick={() => entree.current?.click()}>
          <Icone nom="ajouter" /> {occupe ? T.dsAnnexesImport : T.dsAnnexesAjouter}
        </button>
      </div>
      {erreur !== null && (
        <p className="avertissement" role="alert" data-zone="annexe-erreur">
          {erreur}
        </p>
      )}
      {annexes.length === 0 && !occupe && <p className="aide">{T.dsAnnexesVide}</p>}
      <ul className="ds-annexes-liste">
        {annexes.map((a, i) => (
          <li key={a.id} className="ds-annexe" data-annexe={a.id}>
            <img className="ds-annexe-mini" src={a.pages[0]?.image} alt="" />
            <div className="ds-annexe-corps">
              <input
                type="text"
                key={a.nom}
                defaultValue={a.nom}
                aria-label={T.dsAnnexeNom}
                data-champ="annexe-nom"
                onBlur={(e) => {
                  const v = e.currentTarget.value.trim();
                  if (v !== '' && v !== a.nom) onCommande({ type: 'modifierAnnexe', id: a.id, patch: { nom: v } });
                  else e.currentTarget.value = a.nom;
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur();
                }}
              />
              <span className="aide">
                {T.dsAnnexeNumero} {i + 1} — {a.origine === 'pdf' ? 'PDF' : T.dsAnnexePhoto}, {a.pages.length} {a.pages.length > 1 ? T.dsPages : T.dsPage}
              </span>
              <label className="ligne">
                <input
                  type="checkbox"
                  data-champ="annexe-pleine-page"
                  checked={a.pleinePage === true}
                  onChange={(e) => onCommande({ type: 'modifierAnnexe', id: a.id, patch: { pleinePage: e.currentTarget.checked } })}
                />
                {T.dsAnnexePleinePage}
              </label>
            </div>
            <div className="ds-annexe-actions">
              <button type="button" aria-label={T.monter} title={T.monter} disabled={i === 0} onClick={() => onCommande({ type: 'deplacerAnnexe', id: a.id, sens: -1 })}>
                ▲
              </button>
              <button type="button" aria-label={T.descendre} title={T.descendre} disabled={i === annexes.length - 1} onClick={() => onCommande({ type: 'deplacerAnnexe', id: a.id, sens: 1 })}>
                ▼
              </button>
              <button type="button" className="danger" aria-label={T.supprimer} title={T.supprimer} data-action="annexe-supprimer" onClick={() => onCommande({ type: 'supprimerAnnexe', id: a.id })}>
                <Icone nom="supprimer" />
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
