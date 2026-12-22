import type { Bibliotheque } from '../model/symbole.ts';
import type { Circuit, Id, Piece, Projet } from '../model/types.ts';
import { pieceContenant } from './pieces.ts';

interface Genre {
  /** Clé de regroupement et d'ordre */
  ordre: number;
  singulier: string;
  pluriel: string;
  /** Mot invariable (« éclairage ») : jamais de pluriel */
  invariable?: boolean;
}

const G = (ordre: number, singulier: string, pluriel = singulier + 's', invariable = false): Genre => ({ ordre, singulier, pluriel, invariable });

/** Genre d'un symbole pour composer le nom d'un circuit, ou null s'il n'y entre pas (câbles, protections, terre…). */
function genreDe(symboleId: string, categorie: string, nom: string): Genre | null {
  if (categorie === 'prises') return /data/.test(symboleId) ? G(2, 'prise data', 'prises data') : G(1, 'prise');
  if (categorie === 'commandes') {
    if (/bouton-poussoir/.test(symboleId)) return G(3, 'bouton poussoir', 'boutons poussoirs');
    if (/detecteur/.test(symboleId)) return G(4, 'détecteur', 'détecteurs');
    if (/thermostat/.test(symboleId)) return G(5, 'thermostat', 'thermostats');
    if (/minuterie|telerupteur|interrupteur-horaire|gradateur/.test(symboleId)) return G(3, 'interrupteur', 'interrupteurs');
    return G(3, 'interrupteur', 'interrupteurs');
  }
  if (categorie === 'éclairage') return G(6, 'éclairage', 'éclairage', true);
  if (categorie === 'ventilation') return G(7, 'ventilation', 'ventilation', true);
  if (categorie === 'chauffage') return /chauffe-eau/.test(symboleId) ? G(8, 'chauffe-eau', 'chauffe-eau', true) : G(8, 'chauffage', 'chauffage', true);
  if (categorie === 'appareils') {
    const noms: Record<string, string> = {
      cuisiniere: 'cuisinière', 'four-electrique': 'four', frigo: 'frigo', congelateur: 'congélateur', 'lave-linge': 'lave-linge',
      'lave-vaisselle': 'lave-vaisselle', 'micro-ondes': 'micro-ondes', 'seche-linge': 'sèche-linge',
      'borne-recharge-vehicule': 'borne de recharge', 'electromenager-fixe': 'électroménager', moteur: 'moteur', 'compteur-kwh': '',
    };
    const n = noms[symboleId] ?? nom.toLowerCase();
    return n === '' ? null : G(9, n, n, true);
  }
  if (categorie === 'signalisation') return G(10, nom.toLowerCase().split(/[ ,]/)[0] ?? 'signalisation', undefined, true);
  if (categorie === 'domotique') return G(11, 'domotique', 'domotique', true);
  if (categorie === 'sources') return /panneau-solaire/.test(symboleId) ? G(12, 'panneaux solaires', 'panneaux solaires', true) : null;
  return null;
}

const enMinuscule = (nom: string): string => (/^[A-ZÀ-Ý]{2,}\b/.test(nom) ? nom : nom.charAt(0).toLowerCase() + nom.slice(1));

function liste(mots: string[]): string {
  if (mots.length <= 1) return mots[0] ?? '';
  return `${mots.slice(0, -1).join(', ')} et ${mots[mots.length - 1]}`;
}

/** Texte des pièces : « chambre 3 », « salon et cuisine », « plusieurs pièces ». */
function textePieces(pieces: Piece[]): string {
  if (pieces.length === 0) return '';
  if (pieces.length > 3) return 'plusieurs pièces';
  return liste(pieces.map((x) => enMinuscule(x.nom)));
}

/**
 * Nom d'un circuit composé de ce qu'il alimente et de l'endroit : « Circuit prises et interrupteur chambre 3 ».
 * Renvoie null s'il n'a encore aucun symbole utilisable.
 */
export function nomAutomatique(p: Projet, bib: Bibliotheque, circuitId: Id): string | null {
  const elements = Object.values(p.elements).filter((e) => e.circuitId === circuitId);
  const genres = new Map<string, { genre: Genre; n: number }>();
  const pieces = new Map<Id, Piece>();
  for (const e of elements) {
    const s = bib.get(e.symboleId);
    if (s !== undefined) {
      const g = genreDe(e.symboleId, s.categorie, s.nom);
      if (g !== null) {
        const cle = `${String(g.ordre).padStart(2, '0')}:${g.singulier}`;
        const deja = genres.get(cle);
        if (deja !== undefined) deja.n++;
        else genres.set(cle, { genre: g, n: 1 });
      }
    }
    const piece = pieceContenant(p, e.etageId, e.position);
    if (piece !== undefined) pieces.set(piece.id, piece);
  }
  if (genres.size === 0 && pieces.size === 0) return null;
  const mots = [...genres.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([, { genre, n }]) => (genre.invariable === true || n === 1 ? genre.singulier : genre.pluriel));
  // pièces les plus citées d'abord (nombre de symboles du circuit dans chacune)
  const compte = new Map<Id, number>();
  for (const e of elements) {
    const x = pieceContenant(p, e.etageId, e.position);
    if (x !== undefined) compte.set(x.id, (compte.get(x.id) ?? 0) + 1);
  }
  const ordonnees = [...pieces.values()].sort((a, b) => (compte.get(b.id) ?? 0) - (compte.get(a.id) ?? 0) || a.nom.localeCompare(b.nom, 'fr'));
  return ['Circuit', liste(mots), textePieces(ordonnees)].filter((x) => x !== '').join(' ');
}

/**
 * Remet à jour le nom des circuits en mode automatique (qui suit les symboles et les noms de pièces).
 * Deux circuits qui auraient le même nom sont numérotés (« … 2 »). Renvoie le même objet si rien ne change.
 */
export function rafraichirNomsAuto(p: Projet, bib: Bibliotheque): Projet {
  const auto = Object.values(p.circuits).filter((c) => c.nomAuto === true);
  if (auto.length === 0) return p;
  const manuels = new Set(Object.values(p.circuits).filter((c) => c.nomAuto !== true).map((c) => c.nom));
  const utilises = new Set(manuels);
  const maj: Record<Id, Circuit> = {};
  for (const c of auto.sort((a, b) => a.id.localeCompare(b.id))) {
    const base = nomAutomatique(p, bib, c.id) ?? c.nom;
    let nom = base;
    // le numéro ajouté reste stable : on garde le nom actuel s'il est déjà « base n »
    for (let n = 2; utilises.has(nom); n++) nom = `${base} ${n}`;
    utilises.add(nom);
    if (nom !== c.nom) maj[c.id] = { ...c, nom };
  }
  if (Object.keys(maj).length === 0) return p;
  return { ...p, circuits: { ...p.circuits, ...maj } };
}
