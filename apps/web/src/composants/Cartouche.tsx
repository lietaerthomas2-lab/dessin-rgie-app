import type { Cartouche as DonneesCartouche, Contact } from '@dessin-rgie/core';
import { T } from '../textes.ts';

interface Props {
  c: DonneesCartouche;
  /** Titre du schéma, ex. « Schéma unifilaire » */
  titrePage: string;
  x: number;
  y: number;
  largeur: number;
  hauteur?: number;
}

export const HAUTEUR_CARTOUCHE = 129;

function Zone({ x, y, w, h, titre, lignes, gras = [], logo, signature }: { x: number; y: number; w: number; h: number; titre: string; lignes: string[]; gras?: number[]; logo?: string; signature?: string }) {
  const avecImages = (logo !== undefined && logo !== '') || (signature !== undefined && signature !== '');
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} className="cartouche-case" />
      <text x={x + 8} y={y + 15} className="cartouche-titre">
        {couperTexte(titre, Math.floor((w - 16) / 7), 1)[0] ?? ''}
      </text>
      {avecImages && logo !== undefined && logo !== '' && <image href={logo} x={x + w - 76} y={y + 20} width={70} height={38} preserveAspectRatio="xMaxYMin meet" data-logo />}
      {avecImages && signature !== undefined && signature !== '' && <image href={signature} x={x + w - 76} y={y + 62} width={70} height={h - 68} preserveAspectRatio="xMaxYMin meet" data-signature />}
      {lignes
        .flatMap((l, i) => (l === '' ? [] : couperTexte(l, Math.floor((w - 24 - (avecImages ? 78 : 0)) / 6.1), 2).map((m, k) => ({ m, gras: gras.includes(i), k }))))
        .slice(0, 7)
        .map((l, i) => (
          <text key={i} x={x + 14} y={y + 34 + i * 14} className={l.gras ? 'cartouche-texte gras' : 'cartouche-texte'}>
            {l.m}
          </text>
        ))}
    </g>
  );
}

/** Coupe un texte en lignes d'au plus `max` caractères (aux espaces) ; au-delà de `maxLignes`, la dernière finit par « … ». */
export function couperTexte(texte: string, max: number, maxLignes: number): string[] {
  const mots = texte.split(/\s+/).filter((m) => m !== '');
  const lignes: string[] = [];
  let cour = '';
  for (const m of mots) {
    const essai = cour === '' ? m : `${cour} ${m}`;
    if (essai.length > max && cour !== '') {
      lignes.push(cour);
      cour = m;
    } else cour = essai;
  }
  if (cour !== '') lignes.push(cour);
  if (lignes.length > maxLignes) {
    const gardees = lignes.slice(0, maxLignes);
    gardees[maxLignes - 1] = `${(gardees[maxLignes - 1] ?? '').slice(0, max - 1)}…`;
    return gardees;
  }
  return lignes.map((l) => (l.length > max ? `${l.slice(0, max - 1)}…` : l));
}

const lignesContact = (c: Contact) => [c.nom, c.organisme ?? '', c.adresse ?? '', c.telephone ?? '', c.email ?? '', c.tva === undefined ? '' : `TVA ${c.tva}`];

/** Cartouche commun à tous les schémas : contrôleur, client, dessinateur, bloc technique. */
export function Cartouche({ c, titrePage, x, y, largeur, hauteur = HAUTEUR_CARTOUCHE }: Props) {
  const w = largeur / 4;
  return (
    <g className="cartouche">
      <Zone x={x} y={y} w={w} h={hauteur} titre={T.controleur} lignes={lignesContact(c.controleur)} gras={[0]} />
      <Zone x={x + w} y={y} w={w} h={hauteur} titre={T.client} lignes={lignesContact(c.client)} gras={[0]} />
      <Zone x={x + 2 * w} y={y} w={w} h={hauteur} titre={T.dessinateur} lignes={lignesContact(c.dessinateur)} gras={[0]} logo={c.dessinateur.logo} signature={c.dessinateur.signature} />
      <Zone
        x={x + 3 * w}
        y={y}
        w={w}
        h={hauteur}
        titre={c.titre === '' ? T.titreSansNom : c.titre}
        lignes={[
          `p. ${c.page}`,
          titrePage,
          `${c.date} · ${c.version}`,
          `${T.compteur} ${c.numeroCompteur === '' ? '—' : c.numeroCompteur}`,
          ...(c.ean === '' ? [] : [`EAN ${c.ean}`]),
          `${c.amperage} · ${c.tension}`,
        ]}
        gras={[0, 1]}
      />
    </g>
  );
}
