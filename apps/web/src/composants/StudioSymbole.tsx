import { useEffect, useMemo, useRef, useState } from 'react';
import { boiteForme, cheminDemi, deplacerChemin, formesVersSvg, formeVersSvg, idPersoDepuisNom, nettoyerSvg, svgVersFormes, transformerForme, transformerPoint } from '@dessin-rgie/core';
import type { Commande, DessinPerso, FaceMur, Forme, NoeudUni, OperationForme, Projet, Symbole, SymbolePerso } from '@dessin-rgie/core';
import { bibliotheque, parCategorie } from '../symboles.ts';
import { T } from '../textes.ts';

type Vue = 'plan' | 'uni';
type Outil = 'sel' | 'ligne' | 'rect' | 'cercle' | 'demi' | 'arc' | 'texte' | 'noeud';
interface Zone {
  x: number;
  y: number;
  w: number;
  h: number;
}
/** Un dessin en cours d'édition : des formes, ou un SVG importé figé. */
interface Dessin {
  zone: Zone;
  formes: Forme[];
  figé?: string;
}
interface Etat {
  plan: Dessin;
  uni: Dessin;
  /** Nœuds de connexion du dessin unifilaire */
  noeuds: NoeudUni[];
}
type Glisse =
  | { genre: 'creer'; depart: { x: number; y: number } }
  | { genre: 'deplacer'; indices: number[]; depart: { x: number; y: number } }
  | { genre: 'bande' }
  | { genre: 'noeud'; i: number }
  | { genre: 'poignee'; i: number; h: number; original: Forme };

/** Entrée à gauche de la ligne ; une « commande » a aussi sa sortie à droite. */
const noeudsParDefaut = (zone: Zone, role: 'commande' | 'charge'): NoeudUni[] => [
  { id: 'e1', x: zone.x, y: 0, genre: 'entree' },
  ...(role === 'commande' ? [{ id: 's1', x: zone.x + zone.w, y: 0, genre: 'sortie' as const }] : []),
];
const SENS_FACE: Record<OperationForme, Record<FaceMur, FaceMur>> = {
  'pivoter-droite': { haut: 'droite', droite: 'bas', bas: 'gauche', gauche: 'haut' },
  'pivoter-gauche': { haut: 'gauche', gauche: 'bas', bas: 'droite', droite: 'haut' },
  'miroir-h': { haut: 'haut', bas: 'bas', gauche: 'droite', droite: 'gauche' },
  'miroir-v': { haut: 'bas', bas: 'haut', gauche: 'gauche', droite: 'droite' },
};

const ZONE_PLAN: Zone = { x: 0, y: 0, w: 200, h: 200 };
const zoneUni = (w: number): Zone => ({ x: 0, y: -18, w, h: 36 });

const dessinVide = (zone: Zone): Dessin => ({ zone, formes: [] });
const arrondi = (v: number) => Math.round(v * 100) / 100;

/** Comment charger un dessin existant dans l'éditeur. */
function chargerDessin(d: DessinPerso | undefined, defaut: Zone): Dessin {
  if (d === undefined) return dessinVide(defaut);
  const r = nettoyerSvg(d.svg);
  if (!r.ok) return dessinVide(defaut);
  const zone = { x: r.minX, y: r.minY, w: r.w, h: r.h };
  const formes = d.formes ?? svgVersFormes(r.svg);
  return formes !== undefined ? { zone, formes } : { zone, formes: [], figé: r.svg };
}

const deplacer = (f: Forme, dx: number, dy: number): Forme => {
  switch (f.t) {
    case 'ligne':
    case 'arc':
      return { ...f, x1: f.x1 + dx, y1: f.y1 + dy, x2: f.x2 + dx, y2: f.y2 + dy, ...(f.t === 'arc' && { cx: f.cx + dx, cy: f.cy + dy }) } as Forme;
    case 'rect':
    case 'texte':
      return { ...f, x: f.x + dx, y: f.y + dy };
    case 'cercle':
    case 'demi':
      return { ...f, cx: f.cx + dx, cy: f.cy + dy };
    case 'chemin':
      return { ...f, d: deplacerChemin(f.d, dx, dy) };
  }
};

/** Poignées d'une forme (points qu'on peut tirer). */
function poignees(f: Forme): { x: number; y: number }[] {
  switch (f.t) {
    case 'ligne':
      return [{ x: f.x1, y: f.y1 }, { x: f.x2, y: f.y2 }];
    case 'arc':
      return [{ x: f.x1, y: f.y1 }, { x: f.x2, y: f.y2 }, { x: f.cx, y: f.cy }];
    case 'rect':
      return [{ x: f.x + f.w, y: f.y + f.h }];
    case 'cercle':
      return [{ x: f.cx + f.r, y: f.cy }];
    case 'demi':
      return [f.sens === 'haut' ? { x: f.cx, y: f.cy - f.r } : f.sens === 'bas' ? { x: f.cx, y: f.cy + f.r } : f.sens === 'gauche' ? { x: f.cx - f.r, y: f.cy } : { x: f.cx + f.r, y: f.cy }];
    default:
      return [];
  }
}

function tirer(f: Forme, h: number, p: { x: number; y: number }): Forme {
  switch (f.t) {
    case 'ligne':
      return h === 0 ? { ...f, x1: p.x, y1: p.y } : { ...f, x2: p.x, y2: p.y };
    case 'arc':
      return h === 0 ? { ...f, x1: p.x, y1: p.y } : h === 1 ? { ...f, x2: p.x, y2: p.y } : { ...f, cx: p.x, cy: p.y };
    case 'rect':
      return { ...f, w: p.x - f.x, h: p.y - f.y };
    case 'cercle':
      return { ...f, r: arrondi(Math.hypot(p.x - f.cx, p.y - f.cy)) };
    case 'demi':
      return demiVers(f, p);
    default:
      return f;
  }
}

/** Demi-cercle tiré vers un point : le sens est celui de l'axe dominant, le rayon la distance sur cet axe. */
function demiVers(f: Extract<Forme, { t: 'demi' }>, p: { x: number; y: number }): Forme {
  const dx = p.x - f.cx;
  const dy = p.y - f.cy;
  const horizontal = Math.abs(dx) >= Math.abs(dy);
  const sens = horizontal ? (dx < 0 ? 'gauche' : 'droite') : dy < 0 ? 'haut' : 'bas';
  return { ...f, sens, r: arrondi(horizontal ? Math.abs(dx) : Math.abs(dy)) };
}

/** Forme valable (non réduite à un point) et orientée normalement. */
function normaliser(f: Forme): Forme | null {
  switch (f.t) {
    case 'ligne':
    case 'arc':
      return f.x1 === f.x2 && f.y1 === f.y2 ? null : f;
    case 'rect': {
      const x = f.w < 0 ? f.x + f.w : f.x;
      const y = f.h < 0 ? f.y + f.h : f.y;
      return Math.abs(f.w) < 0.5 || Math.abs(f.h) < 0.5 ? null : { ...f, x, y, w: Math.abs(f.w), h: Math.abs(f.h) };
    }
    case 'cercle':
    case 'demi':
      return f.r < 0.5 ? null : f;
    default:
      return f;
  }
}

function boiteTexte(f: Extract<Forme, { t: 'texte' }>) {
  const w = Math.max(f.texte.length * f.taille * 0.6, f.taille);
  return { x: f.x - w / 2, y: f.y - f.taille, w, h: f.taille * 1.3 };
}

/** Contour d'une forme, pour la désigner du doigt (invisible) ou la surligner. */
function Contour({ f, ...props }: { f: Forme } & Record<string, unknown>) {
  switch (f.t) {
    case 'ligne':
      return <line x1={f.x1} y1={f.y1} x2={f.x2} y2={f.y2} {...props} />;
    case 'rect':
      return <rect x={f.x} y={f.y} width={f.w} height={f.h} {...props} />;
    case 'cercle':
      return <circle cx={f.cx} cy={f.cy} r={f.r} {...props} />;
    case 'arc':
      return <path d={`M${f.x1} ${f.y1} Q${f.cx} ${f.cy} ${f.x2} ${f.y2}`} {...props} />;
    case 'demi':
      return <path d={cheminDemi(f)} {...props} />;
    case 'chemin':
      return <path d={f.d} {...props} />;
    case 'texte': {
      const b = boiteTexte(f);
      return <rect x={b.x} y={b.y} width={b.w} height={b.h} {...props} />;
    }
  }
}

interface Props {
  projet: Projet;
  /** Symbole à modifier (absent = nouveau) */
  initial?: SymbolePerso | undefined;
  /** Symbole intégré dont on part pour en faire un nouveau */
  graine?: Symbole | undefined;
  /** Dessins de la graine (SVG déjà nettoyés) */
  graineDessins?: { plan: DessinPerso; uni?: DessinPerso } | undefined;
  onCommande: (c: Commande) => void;
  onMessage: (m: string) => void;
  onFermer: () => void;
}

export function StudioSymbole({ projet, initial, graine, graineDessins, onCommande, onMessage, onFermer }: Props) {
  const modele: Symbole | undefined = initial?.symbole ?? graine;
  const dessinsModele = initial ?? graineDessins;
  const [nom, setNom] = useState(initial !== undefined ? initial.symbole.nom : graine !== undefined ? `${graine.nom} (copie)` : '');
  const [categorie, setCategorie] = useState(modele?.categorie ?? 'prises');
  const [nouvelleCategorie, setNouvelleCategorie] = useState('');
  const [description, setDescription] = useState(modele?.description ?? '');
  const [hauteurCm, setHauteurCm] = useState(modele?.hauteurDefautCm ?? 30);
  const [face, setFace] = useState<FaceMur | 'libre'>(modele === undefined ? 'bas' : (modele.faceMur ?? 'libre'));
  const [taille, setTaille] = useState(modele?.tailleMm ?? { w: 200, h: 200 });
  const [ancre, setAncre] = useState(modele?.ancre ?? { x: 100, y: 100 });
  const [avecUni, setAvecUni] = useState(modele === undefined ? true : modele.unifilaire !== undefined);
  const [role, setRole] = useState<'commande' | 'charge'>(modele?.unifilaire?.role ?? 'charge');
  const [etat, setEtat] = useState<Etat>(() => {
    const uni = dessinsModele?.uni !== undefined ? chargerDessin(dessinsModele.uni, zoneUni(40)) : dessinVide(zoneUni(40));
    return {
      plan: chargerDessin(dessinsModele?.plan, ZONE_PLAN),
      uni,
      noeuds: modele?.unifilaire?.noeuds ?? noeudsParDefaut(uni.zone, modele?.unifilaire?.role ?? 'charge'),
    };
  });
  const [historique, setHistorique] = useState<{ passe: Etat[]; futur: Etat[] }>({ passe: [], futur: [] });
  const [vue, setVue] = useState<Vue>('plan');
  const [outil, setOutil] = useState<Outil>('ligne');
  const [selection, setSelection] = useState<number[]>([]);
  const sel: number | null = selection.length === 1 ? (selection[0] as number) : null;
  const setSel = (v: number | null) => setSelection(v === null ? [] : [v]);
  const [delta, setDelta] = useState<{ dx: number; dy: number } | null>(null);
  const [bande, setBande] = useState<{ a: { x: number; y: number }; b: { x: number; y: number } } | null>(null);
  const [genreNoeud, setGenreNoeud] = useState<'entree' | 'sortie'>('entree');
  const [noeudDrag, setNoeudDrag] = useState<{ i: number; x: number; y: number } | null>(null);
  const [glisse, setGlisse] = useState<Glisse | null>(null);
  const [apercu, setApercu] = useState<Forme | null>(null);
  const svg = useRef<SVGSVGElement | null>(null);

  const dessin = etat[vue];
  const zone = dessin.zone;
  const pas = vue === 'plan' ? Math.max(1, Math.round(zone.w / 20)) : 2;
  const epaisseur = vue === 'plan' ? (8 * zone.w) / 200 : 1.6;
  const marge = Math.max(zone.w, zone.h) * 0.08;

  const changer = (suite: (e: Etat) => Etat) => {
    setHistorique((h) => ({ passe: [...h.passe.slice(-60), etat], futur: [] }));
    setEtat(suite);
  };
  const remplacerForme = (i: number, f: Forme) => changer((e) => ({ ...e, [vue]: { ...e[vue], formes: e[vue].formes.map((x, k) => (k === i ? f : x)) } }));
  const annuler = () => {
    const dernier = historique.passe[historique.passe.length - 1];
    if (dernier === undefined) return;
    setHistorique({ passe: historique.passe.slice(0, -1), futur: [etat, ...historique.futur] });
    setEtat(dernier);
    setSel(null);
  };
  const refaire = () => {
    const prochain = historique.futur[0];
    if (prochain === undefined) return;
    setHistorique({ passe: [...historique.passe, etat], futur: historique.futur.slice(1) });
    setEtat(prochain);
    setSel(null);
  };
  const supprimerSel = () => {
    if (selection.length === 0) return;
    changer((e) => ({ ...e, [vue]: { ...e[vue], formes: e[vue].formes.filter((_, k) => !selection.includes(k)) } }));
    setSelection([]);
  };

  /** Pivote ou retourne la sélection (ou tout le dessin s'il n'y a pas de sélection). */
  const transformer = (op: OperationForme) => {
    if (dessin.figé !== undefined) {
      onMessage(T.syFigeOp);
      return;
    }
    const toutes = selection.length === 0;
    const indices = toutes ? dessin.formes.map((_, i) => i) : selection;
    let c = { x: zone.x + zone.w / 2, y: zone.y + zone.h / 2 };
    if (!toutes) {
      const boites = indices.map((i) => boiteForme(dessin.formes[i] as Forme));
      c = { x: (Math.min(...boites.map((b) => b.x0)) + Math.max(...boites.map((b) => b.x1))) / 2, y: (Math.min(...boites.map((b) => b.y0)) + Math.max(...boites.map((b) => b.y1))) / 2 };
    }
    changer((e) => {
      const formes = e[vue].formes.map((f, i) => (indices.includes(i) ? transformerForme(f, op, c) : f));
      let zoneNouvelle = e[vue].zone;
      if (toutes && vue === 'plan' && (op === 'pivoter-droite' || op === 'pivoter-gauche') && zone.w !== zone.h) {
        zoneNouvelle = { x: c.x - zone.h / 2, y: c.y - zone.w / 2, w: zone.h, h: zone.w };
      }
      const noeuds = toutes && vue === 'uni' ? e.noeuds.map((n) => ({ ...n, ...transformerPoint(n, op, c) })) : e.noeuds;
      return { ...e, [vue]: { ...e[vue], formes, zone: zoneNouvelle }, noeuds };
    });
    if (toutes && vue === 'plan') {
      // la taille réelle, l'ancre et la face contre le mur suivent le dessin
      const v = { x: ancre.x - taille.w / 2, y: ancre.y - taille.h / 2 };
      if (op === 'pivoter-droite') {
        setAncre({ x: taille.h / 2 - v.y, y: taille.w / 2 + v.x });
        setTaille({ w: taille.h, h: taille.w });
      } else if (op === 'pivoter-gauche') {
        setAncre({ x: taille.h / 2 + v.y, y: taille.w / 2 - v.x });
        setTaille({ w: taille.h, h: taille.w });
      } else if (op === 'miroir-h') setAncre({ x: taille.w - ancre.x, y: ancre.y });
      else setAncre({ x: ancre.x, y: taille.h - ancre.y });
      if (face !== 'libre') setFace(SENS_FACE[op][face]);
    }
  };

  useEffect(() => {
    const touche = (e: KeyboardEvent) => {
      const cible = e.target as HTMLElement | null;
      if (cible !== null && ['INPUT', 'TEXTAREA', 'SELECT'].includes(cible.tagName)) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && selection.length > 0) {
        e.preventDefault();
        supprimerSel();
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        annuler();
      }
    };
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  });

  const versDessin = (e: { clientX: number; clientY: number }) => {
    const el = svg.current;
    const m = el?.getScreenCTM();
    if (el === null || m === null || m === undefined) return { x: 0, y: 0 };
    const pt = el.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const q = pt.matrixTransform(m.inverse());
    return { x: arrondi(Math.round(q.x / pas) * pas), y: arrondi(Math.round(q.y / pas) * pas) };
  };

  const versDessinLibre = (e: { clientX: number; clientY: number }) => {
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
    if (dessin.figé !== undefined) return;
    const p = versDessin(e);
    const cible = e.target as Element;
    const poigneeH = cible.getAttribute('data-poignee');
    if (poigneeH !== null && sel !== null) {
      const original = dessin.formes[sel];
      if (original === undefined) return;
      setGlisse({ genre: 'poignee', i: sel, h: Number(poigneeH), original });
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    if (outil === 'noeud' && vue === 'uni') {
      const k = cible.getAttribute('data-noeud');
      if (k !== null) {
        const n = etat.noeuds[Number(k)];
        if (n === undefined) return;
        setNoeudDrag({ i: Number(k), x: n.x, y: n.y });
        setGlisse({ genre: 'noeud', i: Number(k) });
      } else {
        const prefixe = genreNoeud === 'entree' ? 'e' : 's';
        let num = 1;
        while (etat.noeuds.some((n) => n.id === `${prefixe}${num}`)) num += 1;
        if (etat.noeuds.length >= 12) return;
        changer((s) => ({ ...s, noeuds: [...s.noeuds, { id: `${prefixe}${num}`, x: p.x, y: p.y, genre: genreNoeud }] }));
        return;
      }
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    if (outil === 'sel') {
      const i = cible.getAttribute('data-forme');
      if (i === null) {
        // rectangle de sélection à la souris
        if (!e.shiftKey) setSelection([]);
        const libre = versDessinLibre(e);
        setBande({ a: libre, b: libre });
        setGlisse({ genre: 'bande' });
        e.currentTarget.setPointerCapture(e.pointerId);
        return;
      }
      const idx = Number(i);
      if (dessin.formes[idx] === undefined) return;
      if (e.shiftKey) {
        // Maj + clic : ajouter ou retirer de la sélection
        setSelection(selection.includes(idx) ? selection.filter((k) => k !== idx) : [...selection, idx]);
        return;
      }
      const dedans = selection.includes(idx);
      if (!dedans) setSelection([idx]);
      setGlisse({ genre: 'deplacer', indices: dedans ? selection : [idx], depart: p });
      setDelta({ dx: 0, dy: 0 });
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    if (outil === 'texte') {
      const texte = window.prompt(T.syTexteDemande, '');
      if (texte !== null && texte.trim() !== '') {
        const taille = vue === 'plan' ? Math.round((zone.w / 200) * 36) : 8;
        changer((s) => ({ ...s, [vue]: { ...s[vue], formes: [...s[vue].formes, { t: 'texte', x: p.x, y: p.y, texte: texte.trim(), taille }] } }));
        setSel(dessin.formes.length);
        setOutil('sel');
      }
      return;
    }
    const depart = p;
    const f: Forme =
      outil === 'ligne'
        ? { t: 'ligne', x1: p.x, y1: p.y, x2: p.x, y2: p.y }
        : outil === 'rect'
          ? { t: 'rect', x: p.x, y: p.y, w: 0, h: 0 }
          : outil === 'cercle'
            ? { t: 'cercle', cx: p.x, cy: p.y, r: 0 }
            : outil === 'demi'
              ? { t: 'demi', cx: p.x, cy: p.y, r: 0, sens: 'haut' }
              : { t: 'arc', x1: p.x, y1: p.y, x2: p.x, y2: p.y, cx: p.x, cy: p.y };
    setApercu(f);
    setGlisse({ genre: 'creer', depart });
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const surBouge = (e: React.PointerEvent<SVGSVGElement>) => {
    if (glisse === null) return;
    const p = versDessin(e);
    if (glisse.genre === 'bande') {
      const libre = versDessinLibre(e);
      setBande((b) => (b === null ? b : { ...b, b: libre }));
      return;
    }
    if (glisse.genre === 'noeud') {
      setNoeudDrag({ i: glisse.i, x: p.x, y: p.y });
      return;
    }
    if (glisse.genre === 'creer' && apercu !== null) {
      const d = glisse.depart;
      if (apercu.t === 'ligne') setApercu({ ...apercu, x2: p.x, y2: p.y });
      else if (apercu.t === 'rect') setApercu({ ...apercu, w: p.x - d.x, h: p.y - d.y });
      else if (apercu.t === 'cercle') setApercu({ ...apercu, r: arrondi(Math.hypot(p.x - d.x, p.y - d.y)) });
      else if (apercu.t === 'demi') setApercu(demiVers(apercu, p));
      else if (apercu.t === 'arc') {
        const mx = (d.x + p.x) / 2;
        const my = (d.y + p.y) / 2;
        const l = Math.hypot(p.x - d.x, p.y - d.y);
        const nx = l === 0 ? 0 : -(p.y - d.y) / l;
        const ny = l === 0 ? 0 : (p.x - d.x) / l;
        setApercu({ ...apercu, x2: p.x, y2: p.y, cx: arrondi(mx + nx * l * 0.3), cy: arrondi(my + ny * l * 0.3) });
      }
    } else if (glisse.genre === 'deplacer') {
      setDelta({ dx: p.x - glisse.depart.x, dy: p.y - glisse.depart.y });
    } else if (glisse.genre === 'poignee') {
      setApercu(tirer(glisse.original, glisse.h, p));
    }
  };

  const surHaut = () => {
    if (glisse === null) return;
    if (glisse.genre === 'bande') {
      if (bande !== null) {
        const x0 = Math.min(bande.a.x, bande.b.x);
        const x1 = Math.max(bande.a.x, bande.b.x);
        const y0 = Math.min(bande.a.y, bande.b.y);
        const y1 = Math.max(bande.a.y, bande.b.y);
        const touchees = dessin.formes.flatMap((f, i) => {
          const b = boiteForme(f);
          return b.x1 >= x0 && b.x0 <= x1 && b.y1 >= y0 && b.y0 <= y1 ? [i] : [];
        });
        if (x1 - x0 > 1 || y1 - y0 > 1) setSelection((s) => [...new Set([...s, ...touchees])]);
      }
      setBande(null);
      setGlisse(null);
      return;
    }
    if (glisse.genre === 'noeud') {
      if (noeudDrag !== null) {
        const { i, x, y } = noeudDrag;
        const n = etat.noeuds[i];
        if (n !== undefined && (n.x !== x || n.y !== y)) changer((s) => ({ ...s, noeuds: s.noeuds.map((o, k) => (k === i ? { ...o, x, y } : o)) }));
      }
      setNoeudDrag(null);
      setGlisse(null);
      return;
    }
    if (glisse.genre === 'deplacer') {
      if (delta !== null && (delta.dx !== 0 || delta.dy !== 0)) {
        const { dx, dy } = delta;
        changer((s) => ({ ...s, [vue]: { ...s[vue], formes: s[vue].formes.map((f, i) => (glisse.indices.includes(i) ? deplacer(f, dx, dy) : f)) } }));
      }
      setDelta(null);
      setGlisse(null);
      return;
    }
    const f = apercu !== null ? normaliser(apercu) : null;
    if (glisse.genre === 'creer') {
      if (f !== null) {
        const n = dessin.formes.length;
        changer((s) => ({ ...s, [vue]: { ...s[vue], formes: [...s[vue].formes, f] } }));
        setSel(n);
      }
    } else if (glisse.genre === 'poignee' && f !== null && JSON.stringify(f) !== JSON.stringify(glisse.original)) {
      remplacerForme(glisse.i, f);
    }
    setGlisse(null);
    setApercu(null);
  };

  const vueEnCours = (i: number): Forme | undefined => {
    if (glisse?.genre === 'deplacer' && delta !== null && glisse.indices.includes(i)) return deplacer(dessin.formes[i] as Forme, delta.dx, delta.dy);
    if (glisse?.genre === 'poignee' && glisse.i === i && apercu !== null) return apercu;
    return dessin.formes[i];
  };
  const formesVisibles = dessin.formes.map((_, i) => vueEnCours(i) as Forme);
  const selForme = sel !== null ? vueEnCours(sel) : undefined;

  const changerForme = (patch: Partial<Forme>) => {
    if (sel === null || selForme === undefined) return;
    remplacerForme(sel, { ...selForme, ...patch } as Forme);
  };

  // ---- import SVG ----
  const importerSvg = async (fichier: File | undefined) => {
    if (fichier === undefined) return;
    const r = nettoyerSvg(await fichier.text());
    if (!r.ok) {
      onMessage(T.sySvgRefuse + r.erreur);
      return;
    }
    const zoneImport = { x: r.minX, y: r.minY, w: r.w, h: r.h };
    const formes = svgVersFormes(r.svg);
    changer((e) => ({ ...e, [vue]: formes !== undefined ? { zone: zoneImport, formes } : { zone: zoneImport, formes: [], figé: r.svg } }));
    if (vue === 'plan') {
      const k = 200 / Math.max(r.w, r.h);
      const t = { w: Math.round(r.w * k), h: Math.round(r.h * k) };
      setTaille(t);
      setAncre({ x: t.w / 2, y: t.h / 2 });
    }
    setSel(null);
  };

  // ---- enregistrement ----
  const construire = (): SymbolePerso | null => {
    if (nom.trim() === '') {
      onMessage(T.syNomRequis);
      return null;
    }
    const vide = (d: Dessin) => d.figé === undefined && d.formes.length === 0;
    if (vide(etat.plan)) {
      onMessage(T.syDessinVide);
      return null;
    }
    let id = initial?.symbole.id ?? idPersoDepuisNom(nom);
    if (initial === undefined) {
      const base = id;
      for (let i = 2; bibliotheque.has(id); i += 1) id = `${base}-${i}`;
    }
    const cat = categorie === '__nouvelle' ? nouvelleCategorie.trim().toLowerCase() : categorie;
    if (cat === '') {
      onMessage(T.syCategorie);
      return null;
    }
    const dessinVersPerso = (d: Dessin, ep: number): DessinPerso =>
      d.figé !== undefined ? { svg: d.figé } : { svg: formesVersSvg(d.formes, d.zone, ep), formes: d.formes };
    const uniActif = avecUni && !vide(etat.uni);
    if (uniActif && (!etat.noeuds.some((n) => n.genre === 'entree') || (role === 'commande' && !etat.noeuds.some((n) => n.genre === 'sortie')))) {
      onMessage(T.syNoeudsRequis);
      return null;
    }
    const symbole: Symbole = {
      id,
      nom: nom.trim(),
      categorie: cat,
      svg: `${id}.svg`,
      tailleMm: { w: taille.w, h: taille.h },
      ancre,
      hauteurDefautCm: hauteurCm,
      pointsAccroche: [{ id: 'centre', x: 0, y: 0 }],
      ...(face !== 'libre' && { faceMur: face }),
      ...(uniActif && { unifilaire: { svg: `${id}.svg`, role, noeuds: etat.noeuds } }),
      ...(description.trim() !== '' && { description: description.trim() }),
      article: { ref: '', designation: nom.trim() },
      perso: true,
    };
    return {
      symbole,
      plan: dessinVersPerso(etat.plan, (8 * etat.plan.zone.w) / 200),
      ...(uniActif && { uni: dessinVersPerso(etat.uni, 1.6) }),
    };
  };

  const enregistrer = () => {
    const perso = construire();
    if (perso === null) return;
    onCommande({ type: 'enregistrerSymbolePerso', perso });
    onMessage(T.syEnregistre);
    onFermer();
  };

  const exporter = () => {
    const perso = construire();
    if (perso === null) return;
    const blob = new Blob([JSON.stringify(perso, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${perso.symbole.id}.symbole-rgie.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  };

  const supprimerSymbole = () => {
    if (initial === undefined) return;
    if (Object.values(projet.elements).some((e) => e.symboleId === initial.symbole.id)) {
      onMessage(T.syEmploye);
      return;
    }
    if (!window.confirm(T.sySupprimeConfirme)) return;
    onCommande({ type: 'supprimerSymbolePerso', id: initial.symbole.id });
    onFermer();
  };

  const categories = useMemo(() => parCategorie().map(([c]) => c), []);
  const apercuSvg = useMemo(() => (etat.plan.figé ?? formesVersSvg(etat.plan.formes, etat.plan.zone, (8 * etat.plan.zone.w) / 200)), [etat.plan]);
  const apercuUni = useMemo(() => (etat.uni.figé ?? formesVersSvg(etat.uni.formes, etat.uni.zone, 1.6)), [etat.uni]);

  const vb = `${zone.x - marge} ${zone.y - marge} ${zone.w + 2 * marge} ${zone.h + 2 * marge}`;
  const kAncre = zone.w / Math.max(taille.w, 1);
  const outils: [Outil, string][] = [
    ['sel', T.syOutilSel],
    ['ligne', T.syOutilLigne],
    ['rect', T.syOutilRect],
    ['cercle', T.syOutilCercle],
    ['demi', T.syOutilDemi],
    ['arc', T.syOutilArc],
    ['texte', T.syOutilTexte],
    ...(vue === 'uni' ? ([['noeud', T.syOutilNoeud]] as [Outil, string][]) : []),
  ];
  const nombreChamp = (valeur: number, onChange: (v: number) => void, min = 0) => (
    <input type="number" value={valeur} min={min} onChange={(e) => Number.isFinite(e.currentTarget.valueAsNumber) && onChange(e.currentTarget.valueAsNumber)} />
  );

  return (
    <div className="studio" data-studio>
      <header className="studio-entete">
        <button type="button" onClick={onFermer}>
          ← {T.syRetour}
        </button>
        <h2>{initial !== undefined ? T.syTitreModif : T.syTitreNouveau}</h2>
        <div className="studio-actions">
          <button type="button" onClick={exporter}>
            {T.syExporter}
          </button>
          {initial !== undefined && (
            <button type="button" onClick={supprimerSymbole}>
              {T.sySupprimer}
            </button>
          )}
          <button type="button" className="primaire" data-action="enregistrer-symbole" onClick={enregistrer}>
            {T.syEnregistrer}
          </button>
        </div>
      </header>

      <div className="studio-corps">
        <div className="studio-dessin">
          <div className="studio-onglets" role="tablist">
            <button type="button" role="tab" aria-selected={vue === 'plan'} onClick={() => { setVue('plan'); setSel(null); if (outil === 'noeud') setOutil('sel'); }}>
              {T.syOngletPlan}
            </button>
            <button type="button" role="tab" aria-selected={vue === 'uni'} data-vue="uni" onClick={() => { setVue('uni'); setSel(null); }}>
              {T.syOngletUni}
            </button>
          </div>
          <div className="studio-outils" role="toolbar">
            {outils.map(([o, libelle]) => (
              <button key={o} type="button" data-outil={o} aria-pressed={outil === o} onClick={() => setOutil(o)}>
                {libelle}
              </button>
            ))}
            <span className="studio-sep" />
            <button type="button" onClick={annuler} disabled={historique.passe.length === 0}>
              {T.syAnnuler}
            </button>
            <button type="button" onClick={refaire} disabled={historique.futur.length === 0}>
              {T.syRefaire}
            </button>
            <button type="button" onClick={() => transformer('pivoter-gauche')} data-action="pivoter-gauche" title={T.syPivoterGauche}>
              ↺ 90°
            </button>
            <button type="button" onClick={() => transformer('pivoter-droite')} data-action="pivoter-droite" title={T.syPivoterDroite}>
              ↻ 90°
            </button>
            <button type="button" onClick={() => transformer('miroir-h')} data-action="miroir-h" title={T.syMiroirH}>
              ⇋
            </button>
            <button type="button" onClick={() => transformer('miroir-v')} data-action="miroir-v" title={T.syMiroirV}>
              ⇅
            </button>
            <button type="button" onClick={supprimerSel} disabled={selection.length === 0} data-action="supprimer-forme">
              {T.syEffacer}
            </button>
            <label className="bouton-fichier">
              {T.syImporterSvg}
              <input type="file" accept=".svg,image/svg+xml" data-import-svg onChange={(e) => { void importerSvg(e.currentTarget.files?.[0]); e.currentTarget.value = ''; }} />
            </label>
          </div>
          <p className="aide">{vue === 'plan' ? T.syAideDessin : T.syAideUni}</p>
          {dessin.figé !== undefined ? (
            <div className="studio-fige">
              <p>{T.syFigeSvg}</p>
              <div className="studio-apercu-grand" dangerouslySetInnerHTML={{ __html: dessin.figé }} />
              <button type="button" onClick={() => changer((e) => ({ ...e, [vue]: dessinVide(e[vue].zone) }))}>
                {T.syRedessiner}
              </button>
            </div>
          ) : (
            <svg
              ref={svg}
              className={`studio-svg outil-${outil}`}
              viewBox={vb}
              onPointerDown={surBas}
              onPointerMove={surBouge}
              onPointerUp={surHaut}
              onPointerCancel={surHaut}
              data-studio-svg
            >
              <rect x={zone.x} y={zone.y} width={zone.w} height={zone.h} className="studio-cadre" />
              {Array.from({ length: Math.floor(zone.w / pas) + 1 }).flatMap((_, i) =>
                Array.from({ length: Math.floor(zone.h / pas) + 1 }).map((__, j) => (
                  <circle key={`${i}-${j}`} cx={zone.x + i * pas} cy={zone.y + j * pas} r={(pas * (vue === 'plan' ? 1 : 1)) / 14} className="studio-point" />
                )),
              )}
              {vue === 'uni' && <line x1={zone.x} y1={0} x2={zone.x + zone.w} y2={0} className="studio-axe" />}
              {vue === 'plan' && (
                <g className="studio-ancre" transform={`translate(${zone.x + ancre.x * kAncre} ${zone.y + ancre.y * (zone.h / Math.max(taille.h, 1))})`}>
                  <line x1={-pas} y1={0} x2={pas} y2={0} />
                  <line x1={0} y1={-pas} x2={0} y2={pas} />
                </g>
              )}
              <g
                fill="none"
                stroke="currentColor"
                strokeWidth={epaisseur}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="studio-formes"
                dangerouslySetInnerHTML={{ __html: formesVisibles.map(formeVersSvg).join('') + (glisse?.genre === 'creer' && apercu !== null ? formeVersSvg(apercu) : '') }}
              />
              {outil === 'sel' &&
                formesVisibles.map((f, i) => (
                  <Contour key={i} f={f} data-forme={i} className="studio-prise" strokeWidth={Math.max(epaisseur * 2.5, pas)} />
                ))}
              {selection.length > 1 && selection.map((i) => (formesVisibles[i] !== undefined ? <Contour key={`h${i}`} f={formesVisibles[i] as Forme} className="studio-halo" strokeWidth={epaisseur * 1.8} /> : null))}
              {selForme !== undefined && <Contour f={selForme} className="studio-halo" strokeWidth={epaisseur * 1.8} />}
              {bande !== null && (
                <rect x={Math.min(bande.a.x, bande.b.x)} y={Math.min(bande.a.y, bande.b.y)} width={Math.abs(bande.b.x - bande.a.x)} height={Math.abs(bande.b.y - bande.a.y)} className="studio-bande" />
              )}
              {vue === 'uni' &&
                etat.noeuds.map((n, i) => {
                  const x = noeudDrag?.i === i ? noeudDrag.x : n.x;
                  const y = noeudDrag?.i === i ? noeudDrag.y : n.y;
                  return (
                    <g key={n.id} className={`studio-noeud ${n.genre}`}>
                      <circle cx={x} cy={y} r={Math.max(pas * 1.1, 2.2)} data-noeud={i} />
                      <text x={x} y={y - pas * 1.6} textAnchor="middle" fontSize={pas * 1.6}>
                        {n.genre === 'entree' ? 'E' : 'S'}
                      </text>
                    </g>
                  );
                })}
              {selForme !== undefined && poignees(selForme).map((h, i) => <circle key={i} cx={h.x} cy={h.y} r={Math.max(pas * 0.6, 2.5)} data-poignee={i} className="studio-poignee" />)}
            </svg>
          )}
        </div>

        <aside className="studio-fiche">
          <label>
            {T.syNom}
            <input type="text" value={nom} data-champ="nom" onChange={(e) => setNom(e.currentTarget.value)} />
          </label>
          <label>
            {T.syCategorie}
            <select value={categorie} onChange={(e) => setCategorie(e.currentTarget.value)}>
              {[...new Set([...categories, categorie])].filter((c) => c !== '__nouvelle').map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
              <option value="__nouvelle">{T.syNouvelleCategorie}</option>
            </select>
          </label>
          {categorie === '__nouvelle' && <input type="text" value={nouvelleCategorie} placeholder={T.syCategorie} onChange={(e) => setNouvelleCategorie(e.currentTarget.value)} />}
          <label>
            {T.syDescription}
            <input type="text" value={description} onChange={(e) => setDescription(e.currentTarget.value)} />
          </label>

          {selForme !== undefined && selForme.t !== 'ligne' && selForme.t !== 'arc' && (
            <fieldset>
              {selForme.t === 'demi' && (
                <label className="ligne">
                  <input type="checkbox" checked={selForme.ouvert === true} data-champ="ouvert" onChange={(e) => changerForme({ ouvert: e.currentTarget.checked } as Partial<Forme>)} />
                  {T.syOuvert}
                </label>
              )}
              {(selForme.t === 'rect' || selForme.t === 'cercle' || selForme.t === 'demi' || selForme.t === 'chemin') && (
                <label className="ligne">
                  <input type="checkbox" checked={selForme.plein === true} onChange={(e) => changerForme({ plein: e.currentTarget.checked } as Partial<Forme>)} />
                  {T.syPlein}
                </label>
              )}
              {selForme.t === 'texte' && (
                <>
                  <label>
                    {T.syTexteChamp}
                    <input type="text" value={selForme.texte} onChange={(e) => changerForme({ texte: e.currentTarget.value } as Partial<Forme>)} />
                  </label>
                  <label>
                    {T.syTailleTexte}
                    {nombreChamp(selForme.taille, (v) => changerForme({ taille: v } as Partial<Forme>), 1)}
                  </label>
                </>
              )}
            </fieldset>
          )}

          {vue === 'plan' ? (
            <>
              <label>
                {T.syFaceMur}
                <select value={face} onChange={(e) => setFace(e.currentTarget.value as FaceMur | 'libre')}>
                  <option value="libre">{T.syPoseLibre}</option>
                  <option value="bas">{T.syFaceBas}</option>
                  <option value="haut">{T.syFaceHaut}</option>
                  <option value="gauche">{T.syFaceGauche}</option>
                  <option value="droite">{T.syFaceDroite}</option>
                </select>
              </label>
              <label>
                {T.syHauteur}
                {nombreChamp(hauteurCm, setHauteurCm)}
              </label>
              <fieldset>
                <legend>{T.syTaille}</legend>
                <div className="duo">
                  {nombreChamp(taille.w, (w) => setTaille({ ...taille, w }), 20)}
                  {nombreChamp(taille.h, (h) => setTaille({ ...taille, h }), 20)}
                </div>
              </fieldset>
              <fieldset>
                <legend>{T.syAncre}</legend>
                <div className="duo">
                  {nombreChamp(ancre.x, (x) => setAncre({ ...ancre, x }))}
                  {nombreChamp(ancre.y, (y) => setAncre({ ...ancre, y }))}
                </div>
                <button type="button" onClick={() => setAncre({ x: taille.w / 2, y: taille.h / 2 })}>
                  {T.syCentrer}
                </button>
              </fieldset>
            </>
          ) : (
            <>
              <fieldset className="studio-noeuds" data-zone="noeuds-uni">
                <legend>{T.syNoeuds}</legend>
                <p className="aide">{T.syNoeudsAide}</p>
                <label>
                  {T.syNoeudPoser}
                  <select value={genreNoeud} data-champ="genre-noeud" onChange={(e) => setGenreNoeud(e.currentTarget.value as 'entree' | 'sortie')}>
                    <option value="entree">{T.syNoeudEntree}</option>
                    <option value="sortie">{T.syNoeudSortie}</option>
                  </select>
                </label>
                {etat.noeuds.map((n, i) => (
                  <div className="duo" key={n.id} data-noeud-ligne={n.id}>
                    <select
                      value={n.genre}
                      onChange={(e) => changer((s) => ({ ...s, noeuds: s.noeuds.map((o, k) => (k === i ? { ...o, genre: e.currentTarget.value as 'entree' | 'sortie' } : o)) }))}
                    >
                      <option value="entree">{T.syNoeudEntree}</option>
                      <option value="sortie">{T.syNoeudSortie}</option>
                    </select>
                    {nombreChamp(n.x, (x) => changer((s) => ({ ...s, noeuds: s.noeuds.map((o, k) => (k === i ? { ...o, x } : o)) })), -1000)}
                    {nombreChamp(n.y, (y) => changer((s) => ({ ...s, noeuds: s.noeuds.map((o, k) => (k === i ? { ...o, y } : o)) })), -1000)}
                    <button type="button" data-action="supprimer-noeud" onClick={() => changer((s) => ({ ...s, noeuds: s.noeuds.filter((_, k) => k !== i) }))}>
                      ✕
                    </button>
                  </div>
                ))}
                <button type="button" data-action="noeuds-defaut" onClick={() => changer((s) => ({ ...s, noeuds: noeudsParDefaut(s.uni.zone, role) }))}>
                  {T.syNoeudsDefaut}
                </button>
              </fieldset>
              <label className="ligne">
                <input type="checkbox" checked={avecUni} data-champ="avec-uni" onChange={(e) => setAvecUni(e.currentTarget.checked)} />
                {T.syAvecUni}
              </label>
              <label>
                {T.syRole}
                <select value={role} onChange={(e) => setRole(e.currentTarget.value as 'commande' | 'charge')}>
                  <option value="charge">{T.syRoleCharge}</option>
                  <option value="commande">{T.syRoleCommande}</option>
                </select>
              </label>
              <label>
                {T.syLargeurUni}
                {nombreChamp(etat.uni.zone.w, (w) => changer((e) => ({ ...e, uni: { ...e.uni, zone: { ...e.uni.zone, w: Math.max(12, Math.min(120, w)) } } })), 12)}
              </label>
            </>
          )}

          <div className="studio-apercus">
            <span>{T.syApercu}</span>
            <div className="studio-apercu" dangerouslySetInnerHTML={{ __html: apercuSvg }} />
            {avecUni && <div className="studio-apercu uni" dangerouslySetInnerHTML={{ __html: apercuUni }} />}
          </div>
          <p className="aide">{T.syProjetInfo}</p>
        </aside>
      </div>
    </div>
  );
}
