import { useEffect, useMemo, useRef, useState } from 'react';
import {
  filsDe,
  CABLE_PAR_DEFAUT,
  POSE_PAR_DEFAUT,
  prochaineLettreCircuit,
  DISJONCTEUR_LIBRE_DEFAUT,
  disjoncteurLibre,
  repereSuivant,
  genererCanevas,
  genererId,
  hauteurNoeud,
  LARGEUR_SYMBOLE,
  largeurNoeud,
  etiquettesElements,
  lettresCircuits,
  positionBorne,
  texteDifferentiel,
  texteDisjoncteur,
  TABLEAU_PAR_DEFAUT,
  differentielsAvecGeneral,
} from '@dessin-rgie/core';
import type { Borne, BorneRef, Commande, Fil, Id, NoeudCanevas, Point, Projet, TypeNoeud } from '@dessin-rgie/core';
import { bibliotheque } from '../symboles.ts';
import { positionParDefaut } from '../lib/aplacer.ts';
import { T } from '../textes.ts';
import { Palette } from './Palette.tsx';
import { EditeurSymbole } from './EditeurSymbole.tsx';
import { GlypheUnifilaireG, largeurGlyphe } from './GlypheUnifilaire.tsx';
import { ChampNombreLibre, ChampsDisjoncteur, ChampTexte, DISJONCTEUR_PAR_DEFAUT } from './Champs.tsx';
import { DIFFERENTIEL_PAR_DEFAUT, EditeurDifferentiel } from './EditeurDifferentiel.tsx';
import { EditeurCircuit } from './EditeurCircuit.tsx';
import { MenuContextuel } from './MenuContextuel.tsx';

type Outil = 'selection' | 'zone' | 'fil' | TypeNoeud;
type Sel = { type: 'noeud' | 'fil'; id: Id } | null;
interface Vue {
  x: number;
  y: number;
  w: number;
  h: number;
}
interface Glisse {
  id: Id;
  depart: Point;
  ids: Id[];
  dx: number;
  dy: number;
  bouge: boolean;
}

/** Nœud de connexion proposé (en orange) quand un élément est choisi : l'élément s'y raccorde. */
interface Attache {
  cle: string;
  noeudId: Id;
  genre: 'aval' | 'amont' | 'barre-haut' | 'barre-bas';
  p: Point;
}

const PAS = 10;
const snap = (v: number) => Math.round(v / PAS) * PAS;
const VUE_DEFAUT: Vue = { x: 0, y: 0, w: 1000, h: 640 };
const OUTILS: { id: Outil; texte: string }[] = [
  { id: 'selection', texte: T.cvSelection },
  { id: 'zone', texte: T.cvZone },
  { id: 'fil', texte: T.cvFil },
  { id: 'tableau', texte: T.cvTableau },
  { id: 'barre', texte: T.cvBarre },
  { id: 'disjoncteur', texte: T.cvDisjoncteur },
  { id: 'differentiel', texte: T.cvDifferentiel },
  { id: 'symbole', texte: T.cvSymbole },
  { id: 'compteur', texte: T.cvCompteur },
];

interface Props {
  projet: Projet;
  etageId: Id;
  onAllerAuPlan: (elementId: Id) => void;
  onCommande: (c: Commande) => void;
  onMessage: (t: string) => void;
}

/** Schéma libre façon QElectroTech : on pose des éléments, on les relie par des fils. Les circuits et différentiels restent ceux du projet. */
export function Canevas({ projet, etageId, onAllerAuPlan, onCommande, onMessage }: Props) {
  const cv = projet.canevas ?? { noeuds: {}, fils: {} };
  const svg = useRef<SVGSVGElement>(null);
  const [outil, setOutil] = useState<Outil>('selection');
  const [sel, setSel] = useState<Sel>(null);
  const [vue, setVue] = useState<Vue>(VUE_DEFAUT);
  const [choix, setChoix] = useState<string>('nouveau');
  const [symboleChoisi, setSymboleChoisi] = useState<string | null>(null);
  const [filDepart, setFilDepart] = useState<BorneRef | null>(null);
  const [curseur, setCurseur] = useState<Point | null>(null);
  const [glisse, setGlisse] = useState<Glisse | null>(null);
  const [libre, setLibre] = useState(false);
  const [multi, setMulti] = useState<Id[]>([]);
  const [bande, setBande] = useState<{ a: Point; b: Point } | null>(null);
  const [nomCoffret, setNomCoffret] = useState('');
  const [coffretCible, setCoffretCible] = useState('');
  const [menu, setMenu] = useState<{ x: number; y: number; id: Id } | null>(null);
  const pan = useRef<{ sx: number; sy: number; vue: Vue } | null>(null);
  const lettres = useMemo(() => lettresCircuits(projet), [projet]);
  const etiquettes = useMemo(() => etiquettesElements(projet), [projet]);
  const diffs = (projet.infos.tableau ?? TABLEAU_PAR_DEFAUT).differentiels;
  const noeuds = Object.values(cv.noeuds);

  // La sélection peut viser un élément qui n'existe plus (annuler, supprimer).
  const multiValide = multi.filter((i) => i in cv.noeuds);
  const selValide: Sel = sel !== null && (sel.type === 'noeud' ? sel.id in cv.noeuds : sel.id in cv.fils) ? sel : null;

  const circuitsLibres = Object.values(projet.circuits).filter((c) => !noeuds.some((n) => n.circuitId === c.id));
  const elementsLibres = Object.values(projet.elements).filter((e) => e.etageId === etageId && bibliotheque.get(e.symboleId)?.categorie !== 'terre' && !noeuds.some((n) => n.elementId === e.id));
  const diffsLibres = diffs.filter((d) => !noeuds.some((n) => n.differentielId === d.id));

  const versMonde = (e: { clientX: number; clientY: number }): Point => {
    const el = svg.current;
    const m = el?.getScreenCTM();
    if (el === null || m === null || m === undefined) return { x: 0, y: 0 };
    const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    return { x: q.x, y: q.y };
  };

  const retirer = (s: NonNullable<Sel>) => {
    onCommande(s.type === 'noeud' ? { type: 'supprimerNoeud', id: s.id } : { type: 'supprimerFil', id: s.id });
    setSel(null);
  };

  useEffect(() => {
    const surTouche = (e: KeyboardEvent) => {
      const cible = e.target;
      if (cible instanceof HTMLElement && /^(INPUT|SELECT|TEXTAREA)$/.test(cible.tagName)) return;
      if ((e.key === 'Delete' || e.key === 'Backspace') && selValide !== null) {
        e.preventDefault();
        retirer(selValide);
      }
      if (e.key === 'Escape') {
        setFilDepart(null);
        setOutil('selection');
      }
    };
    window.addEventListener('keydown', surTouche);
    return () => window.removeEventListener('keydown', surTouche);
  });

  const toutVoir = () => {
    if (noeuds.length === 0) return setVue(VUE_DEFAUT);
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const n of noeuds) {
      x0 = Math.min(x0, n.position.x - (n.type === 'tableau' || n.type === 'barre' ? 0 : 60));
      y0 = Math.min(y0, n.type === 'tableau' ? n.position.y - 20 : n.position.y - hauteurNoeud(n) - (n.type === 'disjoncteur' && n.circuitId !== undefined ? 90 : 20));
      x1 = Math.max(x1, n.position.x + (n.type === 'tableau' || n.type === 'barre' ? largeurNoeud(n) : n.type === 'symbole' ? 150 : 140));
      y1 = Math.max(y1, n.type === 'tableau' ? n.position.y + hauteurNoeud(n) + 20 : n.position.y + 20);
    }
    const w = Math.max(x1 - x0 + 80, 300);
    const rect = svg.current?.getBoundingClientRect();
    const ratio = rect !== undefined && rect.width > 0 ? rect.height / rect.width : 0.64;
    const h = Math.max(y1 - y0 + 80, w * ratio);
    setVue({ x: x0 - 40, y: y0 - 40, w: Math.max(w, h / ratio), h: Math.max(h, w * ratio) });
  };

  // Au premier affichage d'un schéma déjà rempli, on le cadre.
  const cadre = useRef(noeuds.length === 0); // un schéma vide ne se recadre pas dès le premier symbole posé
  useEffect(() => {
    if (!cadre.current && noeuds.length > 0) {
      cadre.current = true;
      toutVoir();
    }
  });

  const zoom = (f: number, centre?: Point) => {
    setVue((v) => {
      const c = centre ?? { x: v.x + v.w / 2, y: v.y + v.h / 2 };
      return { x: c.x - (c.x - v.x) * f, y: c.y - (c.y - v.y) * f, w: v.w * f, h: v.h * f };
    });
  };

  const poser = (type: TypeNoeud, p: Point, att?: Attache) => {
    // l'appareil se pose centré sur le clic ; il se dessine vers le haut à partir de sa borne amont
    const appareil = type === 'disjoncteur' || type === 'differentiel' || type === 'compteur';
    let position = { x: snap(p.x), y: snap(appareil ? p.y + hauteurNoeud({ type }) / 2 : p.y) };
    const id = genererId('n');
    // raccordement guidé : la place et les fils découlent du nœud de connexion choisi
    const fils: Fil[] = [];
    const parent = att !== undefined ? cv.noeuds[att.noeudId] : undefined;
    if (att !== undefined && parent !== undefined) {
      const h = hauteurNoeud({ type });
      if (att.genre === 'aval') {
        if (type === 'symbole') {
          const lignes = filsDe(cv, parent.id, 'aval').map((x) => cv.noeuds[x.autre.noeudId]).filter((x): x is NoeudCanevas => x?.type === 'symbole');
          const y = parent.type === 'symbole' ? att.p.y : lignes.length > 0 ? Math.min(...lignes.map((x) => x.position.y)) - 40 : att.p.y - 90;
          position = { x: snap(att.p.x + 10), y: snap(y) };
        } else position = { x: snap(att.p.x), y: snap(att.p.y - 40) };
        fils.push({ id: genererId('f'), de: { noeudId: parent.id, borne: 'aval' }, vers: { noeudId: id, borne: 'amont' } });
      } else if (att.genre === 'amont') {
        position = { x: snap(att.p.x), y: snap(att.p.y + 40 + h) };
        fils.push({ id: genererId('f'), de: { noeudId: id, borne: 'aval' }, vers: { noeudId: parent.id, borne: 'amont' } });
      } else {
        const f = Math.min(1, Math.max(0, (snap(p.x) - parent.position.x) / largeurNoeud(parent)));
        if (att.genre === 'barre-haut') {
          position = { x: snap(p.x), y: snap(parent.position.y - 30) };
          fils.push({ id: genererId('f'), de: { noeudId: parent.id, borne: f }, vers: { noeudId: id, borne: 'amont' } });
        } else {
          position = { x: snap(p.x), y: snap(parent.position.y + 40 + h) };
          fils.push({ id: genererId('f'), de: { noeudId: id, borne: 'aval' }, vers: { noeudId: parent.id, borne: f } });
        }
      }
    }
    const cmds: Commande[] = [];
    const noeud: NoeudCanevas = { id, type, position };
    if (type === 'barre') noeud.largeur = 200;
    if (type === 'tableau') {
      noeud.largeur = 400;
      noeud.hauteur = 360;
      noeud.texte = (projet.infos.tableau ?? TABLEAU_PAR_DEFAUT).nom;
    }
    if (type === 'compteur') noeud.texte = 'kWh';
    const repere = repereSuivant(projet.canevas, type);
    if (repere !== undefined) noeud.repere = repere;
    if (type === 'disjoncteur') {
      if (choix === 'libre') noeud.disjoncteur = DISJONCTEUR_LIBRE_DEFAUT;
      else if (choix === 'nouveau' || !(choix in projet.circuits)) {
        const cid = genererId('circ');
        cmds.push({ type: 'creerCircuit', circuit: { id: cid, nom: `${T.prefixeCircuit} ${prochaineLettreCircuit(projet)}`, nomAuto: true, disjoncteur: DISJONCTEUR_PAR_DEFAUT, cable: CABLE_PAR_DEFAUT, pose: POSE_PAR_DEFAUT } });
        noeud.circuitId = cid;
      } else noeud.circuitId = choix;
    }
    if (type === 'differentiel') {
      if (choix === 'nouveau' || !diffs.some((d) => d.id === choix)) {
        const did = genererId('diff');
        cmds.push({ type: 'ajouterDifferentiel', differentiel: { ...DIFFERENTIEL_PAR_DEFAUT, id: did } });
        noeud.differentielId = did;
      } else noeud.differentielId = choix;
    }
    if (type === 'symbole') {
      if (choix !== 'nouveau' && choix in projet.elements) noeud.elementId = choix;
      else {
        const sym = symboleChoisi !== null ? bibliotheque.get(symboleChoisi) : undefined;
        if (sym === undefined) return onMessage(T.cvChoisirSymbole);
        const eid = genererId('el');
        cmds.push({
          type: 'ajouterElement',
          element: { id: eid, etageId, symboleId: sym.id, position: positionParDefaut(projet, etageId), rotationDeg: 0, hauteurCm: sym.hauteurDefautCm, aPlacer: true },
        });
        noeud.elementId = eid;
      }
    }
    cmds.push({ type: 'ajouterNoeud', noeud });
    for (const f of fils) cmds.push({ type: 'ajouterFil', fil: f });
    onCommande(cmds.length === 1 ? (cmds[0] as Commande) : { type: 'lot', commandes: cmds });
    setChoix('nouveau');
    // en mode guidé, l'élément reste choisi : on enchaîne les raccordements
    if (type !== 'symbole' && att === undefined) setOutil('selection');
    setSel({ type: 'noeud', id });
  };

  const relier = (a: BorneRef, b: BorneRef) => {
    const na = cv.noeuds[a.noeudId];
    const nb = cv.noeuds[b.noeudId];
    if (na === undefined || nb === undefined) return;
    // Sur une barre, le fil s'accroche à l'aplomb de l'appareil qu'il rejoint.
    const aplomb = (barre: NoeudCanevas, autre: NoeudCanevas, brute: Borne): Borne =>
      autre.type === 'barre' ? brute : Math.min(1, Math.max(0, (autre.position.x - barre.position.x) / largeurNoeud(barre)));
    const ra: BorneRef = na.type === 'barre' ? { noeudId: na.id, borne: aplomb(na, nb, a.borne) } : a;
    const rb: BorneRef = nb.type === 'barre' ? { noeudId: nb.id, borne: aplomb(nb, na, b.borne) } : b;
    onCommande({ type: 'ajouterFil', fil: { id: genererId('f'), de: ra, vers: rb } });
  };

  const surBas = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    const p = versMonde(e);
    const cible = e.target instanceof Element ? e.target : null;
    if (outil === 'fil') {
      const b = cible?.closest('[data-borne]') ?? null;
      if (b === null) return setFilDepart(null);
      const noeudId = b.getAttribute('data-noeud') ?? '';
      const brut = b.getAttribute('data-borne') ?? '';
      const n = cv.noeuds[noeudId];
      if (n === undefined) return;
      const borne: Borne = brut === 'barre' ? Math.min(1, Math.max(0, (p.x - n.position.x) / largeurNoeud(n))) : (brut as Borne);
      const ref: BorneRef = { noeudId, borne };
      if (filDepart === null) setFilDepart(ref);
      else {
        relier(filDepart, ref);
        setFilDepart(null);
      }
      return;
    }
    if (outil !== 'selection' && outil !== 'zone') {
      if (guide) {
        const a = cible?.closest('[data-attache]') ?? null;
        const att = attaches.find((x) => x.cle === a?.getAttribute('data-attache'));
        if (att === undefined) return onMessage(T.cvAideGuide);
        return poser(outil, p, att);
      }
      return poser(outil, p);
    }
    const n = cible?.closest('[data-noeud-sel]') ?? null;
    if (n !== null) {
      const id = n.getAttribute('data-noeud-sel') ?? '';
      const noeud = cv.noeuds[id];
      if (e.shiftKey || (outil === 'zone' && !multiValide.includes(id))) {
        // sélection multiple : Maj + clic ajoute ou retire l'élément
        setSel(null);
        setMulti(multiValide.includes(id) ? multiValide.filter((i) => i !== id) : e.shiftKey ? [...multiValide, id] : [id]);
        return;
      }
      if (!multiValide.includes(id)) setMulti([]);
      setSel(multiValide.includes(id) && multiValide.length > 1 ? null : { type: 'noeud', id });
      if (noeud !== undefined) {
        let ids = multiValide.includes(id) && multiValide.length > 1 ? multiValide : [id];
        if (noeud.type === 'tableau' && ids.length === 1) {
          const l = largeurNoeud(noeud);
          const h = hauteurNoeud(noeud);
          ids = [id, ...noeuds.filter((o) => o.type !== 'tableau' && o.position.x >= noeud.position.x && o.position.x <= noeud.position.x + l && o.position.y >= noeud.position.y && o.position.y <= noeud.position.y + h).map((o) => o.id)];
        }
        setGlisse({ id, depart: p, ids, dx: 0, dy: 0, bouge: false });
        e.currentTarget.setPointerCapture(e.pointerId);
      }
      return;
    }
    const f = cible?.closest('[data-fil-sel]') ?? null;
    if (f !== null) {
      setMulti([]);
      return setSel({ type: 'fil', id: f.getAttribute('data-fil-sel') ?? '' });
    }
    setSel(null);
    if (outil === 'zone') {
      // rectangle de sélection à la souris
      if (!e.shiftKey) setMulti([]);
      setBande({ a: p, b: p });
      e.currentTarget.setPointerCapture(e.pointerId);
      return;
    }
    setMulti([]);
    pan.current = { sx: e.clientX, sy: e.clientY, vue };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const surBouge = (e: React.PointerEvent<SVGSVGElement>) => {
    const p = versMonde(e);
    if (outil === 'fil' && filDepart !== null) setCurseur(p);
    if (bande !== null) setBande({ ...bande, b: p });
    if (glisse !== null) {
      const dx = snap(p.x - glisse.depart.x);
      const dy = snap(p.y - glisse.depart.y);
      setGlisse({ ...glisse, dx, dy, bouge: glisse.bouge || dx !== 0 || dy !== 0 });
    } else if (pan.current !== null) {
      const rect = e.currentTarget.getBoundingClientRect();
      const k = pan.current.vue.w / rect.width;
      const v0 = pan.current.vue;
      setVue({ ...v0, x: v0.x - (e.clientX - pan.current.sx) * k, y: v0.y - (e.clientY - pan.current.sy) * k });
    }
  };

  const surHaut = () => {
    pan.current = null;
    if (bande !== null) {
      const x0 = Math.min(bande.a.x, bande.b.x);
      const x1 = Math.max(bande.a.x, bande.b.x);
      const y0 = Math.min(bande.a.y, bande.b.y);
      const y1 = Math.max(bande.a.y, bande.b.y);
      const dedans = noeuds
        .filter((n) => n.type !== 'tableau' && n.position.x >= x0 && n.position.x <= x1 && n.position.y - hauteurNoeud(n) / 2 >= y0 && n.position.y - hauteurNoeud(n) / 2 <= y1)
        .map((n) => n.id);
      setMulti((m) => [...new Set([...m.filter((i) => i in cv.noeuds), ...dedans])]);
      setBande(null);
      return;
    }
    if (glisse !== null && glisse.bouge) {
      const cmds: Commande[] = glisse.ids.flatMap((id) => {
        const n = cv.noeuds[id];
        return n === undefined ? [] : [{ type: 'deplacerNoeud' as const, id, position: { x: n.position.x + glisse.dx, y: n.position.y + glisse.dy } }];
      });
      // Un appareil lâché sur un fil s'intercale dans ce fil : le courant passe par lui.
      const n = cv.noeuds[glisse.id];
      const inser = n !== undefined && glisse.ids.length === 1 ? insertion(n, glisse.dx, glisse.dy) : [];
      const tous = [...cmds, ...inser];
      onCommande(tous.length === 1 ? (tous[0] as Commande) : { type: 'lot', commandes: tous });
      if (inser.length > 0) onMessage(T.cvInsere);
    }
    setGlisse(null);
  };

  /** Commandes qui intercalent l'appareil (déplacé de dx, dy) dans le fil le plus proche, s'il est posé dessus. */
  const insertion = (n: NoeudCanevas, dx: number, dy: number): Commande[] => {
    const inserable = (n.type === 'disjoncteur' && n.circuitId === undefined) || n.type === 'differentiel' || n.type === 'compteur';
    if (!inserable || filsDe(cv, n.id).length > 0) return [];
    const centre = { x: n.position.x + dx, y: n.position.y + dy - hauteurNoeud(n) / 2 };
    let meilleur: { fil: (typeof cv.fils)[string]; d: number } | null = null;
    for (const fil of Object.values(cv.fils)) {
      const a = pos(fil.de);
      const b = pos(fil.vers);
      if (a === null || b === null) continue;
      const d = distancePolyligne(centre, pointsFil(fil, a, b));
      if (d <= 18 && (meilleur === null || d < meilleur.d)) meilleur = { fil, d };
    }
    if (meilleur === null) return [];
    const { fil } = meilleur;
    const a = pos(fil.de);
    const b = pos(fil.vers);
    if (a === null || b === null) return [];
    const [bas, haut] = a.y >= b.y ? [fil.de, fil.vers] : [fil.vers, fil.de];
    return [
      { type: 'supprimerFil', id: fil.id },
      { type: 'ajouterFil', fil: { id: genererId('f'), de: bas, vers: { noeudId: n.id, borne: 'amont' }, ...(fil.cable !== undefined && { cable: fil.cable }) } },
      { type: 'ajouterFil', fil: { id: genererId('f'), de: { noeudId: n.id, borne: 'aval' }, vers: haut } },
    ];
  };

  const decalage = (id: Id): Point => (glisse !== null && glisse.ids.includes(id) ? { x: glisse.dx, y: glisse.dy } : { x: 0, y: 0 });
  const noeudAffiche = (n: NoeudCanevas): NoeudCanevas => {
    const d = decalage(n.id);
    return d.x === 0 && d.y === 0 ? n : { ...n, position: { x: n.position.x + d.x, y: n.position.y + d.y } };
  };
  const affiches = noeuds.map(noeudAffiche);
  const parId = new Map(affiches.map((n) => [n.id, n]));
  const pos = (r: BorneRef): Point | null => {
    const n = parId.get(r.noeudId);
    return n === undefined ? null : positionBorne(n, r.borne);
  };

  /** Tracé d'un fil : vers un symbole, d'abord le tronc vertical puis la branche horizontale ; sinon en angles droits. */
  const pointsFil = (f: Fil, a: Point, b: Point): Point[] => {
    const lateral = [f.de, f.vers].find((r) => r.borne === 'amont' && cv.noeuds[r.noeudId]?.type === 'symbole');
    if (lateral !== undefined) {
      const [s, o] = lateral === f.de ? [a, b] : [b, a];
      return o.x === s.x || o.y === s.y ? [o, s] : [o, { x: o.x, y: s.y }, s];
    }
    // sous un disjoncteur, les lignes partent sous le texte de son câble
    const sousDisj = [f.de, f.vers].some((r) => r.borne === 'aval' && cv.noeuds[r.noeudId]?.type === 'disjoncteur' && cv.noeuds[r.noeudId]?.circuitId !== undefined);
    return pointsChemin(a, b, sousDisj ? Math.max(a.y, b.y) - 80 : undefined);
  };
  const chemin = (pts: Point[]): string => `M${pts.map((q) => `${q.x} ${q.y}`).join('L')}`;

  // Première ouverture : si le projet a déjà des circuits ou des différentiels, le schéma est dessiné d'après eux
  const dejaPropose = useRef(false);
  useEffect(() => {
    if (dejaPropose.current) return;
    dejaPropose.current = true;
    const aDessiner = Object.keys(projet.circuits).length > 0 || (projet.infos.tableau?.differentiels.length ?? 0) > 0;
    if (projet.canevas === undefined && aDessiner) onCommande({ type: 'remplacerCanevas', canevas: genererCanevas(projet, bibliotheque) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const disposer = () => {
    if (noeuds.length > 0 && !window.confirm(T.cvDisposerConfirme)) return;
    onCommande({ type: 'remplacerCanevas', canevas: genererCanevas(projet, bibliotheque) });
    cadre.current = false;
  };

  // nœuds de connexion proposés pour l'élément choisi (mode guidé)
  const outilGuide = outil === 'disjoncteur' || outil === 'differentiel' || outil === 'compteur' || outil === 'symbole';
  const guide = outilGuide && !libre && noeuds.length > 0;
  const attaches: Attache[] = [];
  if (guide) {
    for (const n of affiches) {
      if (n.type === 'barre' && outil !== 'symbole') {
        // une barre accepte n'importe quel appareil, au-dessus comme en dessous
        attaches.push({ cle: `${n.id}:barre-haut`, noeudId: n.id, genre: 'barre-haut', p: n.position });
        attaches.push({ cle: `${n.id}:barre-bas`, noeudId: n.id, genre: 'barre-bas', p: n.position });
      }
      const appareil = n.type === 'disjoncteur' || n.type === 'differentiel' || n.type === 'compteur';
      if (outil === 'symbole') {
        const aval = positionBorne(n, 'aval');
        const ok = (n.type === 'disjoncteur' && n.circuitId !== undefined) || (n.type === 'symbole' && filsDe(cv, n.id, 'aval').length === 0);
        if (ok && aval !== null) attaches.push({ cle: `${n.id}:aval`, noeudId: n.id, genre: 'aval', p: aval });
      } else if (appareil) {
        for (const b of ['aval', 'amont'] as const) {
          const pt = positionBorne(n, b);
          if (pt !== null && filsDe(cv, n.id, b).length === 0) attaches.push({ cle: `${n.id}:${b}`, noeudId: n.id, genre: b, p: pt });
        }
      }
    }
  }

  const transformer = (id: Id, vers: 'disjoncteur' | 'differentiel') => {
    try {
      onCommande({ type: 'transformerNoeud', id, vers });
    } catch (e) {
      onMessage(e instanceof Error ? e.message : String(e));
    }
    setMenu(null);
  };
  const noeudMenu = menu !== null ? cv.noeuds[menu.id] : undefined;

  const aide = guide ? T.cvAideGuide : outil === 'fil' ? T.cvAideFil : outil === 'zone' ? T.cvAideZone : outil === 'selection' ? T.cvAideSel : T.cvAidePoser;
  const noeudSel = selValide?.type === 'noeud' ? cv.noeuds[selValide.id] : undefined;
  const filSel = selValide?.type === 'fil' ? cv.fils[selValide.id] : undefined;

  return (
    <div className={outil === 'symbole' && choix === 'nouveau' ? 'zone-canevas avec-palette' : 'zone-canevas'}>
      <div className="barre-unifilaire barre-canevas" role="toolbar" aria-label={T.ongletCanevas}>
        {OUTILS.map((o) => (
          <button
            key={o.id}
            type="button"
            aria-pressed={outil === o.id}
            data-outil={o.id}
            onClick={() => {
              setOutil(o.id);
              setFilDepart(null);
              setChoix('nouveau');
            }}
          >
            {o.texte}
          </button>
        ))}
        <label className="cv-libre">
          <input type="checkbox" checked={libre} data-action="dessiner-librement" onChange={(e) => setLibre(e.currentTarget.checked)} />
          {T.cvDessinerLibrement}
        </label>
        {outil === 'disjoncteur' && (
          <select aria-label={T.cvDisjoncteur} value={choix} onChange={(e) => setChoix(e.currentTarget.value)}>
            <option value="nouveau">{T.cvNouveauCircuit}</option>
            <option value="libre">{T.cvSansCircuit}</option>
            {circuitsLibres.map((c) => (
              <option key={c.id} value={c.id}>
                {lettres.get(c.id) ?? '?'} — {c.nom}
              </option>
            ))}
          </select>
        )}
        {outil === 'differentiel' && (
          <select aria-label={T.cvDifferentiel} value={choix} onChange={(e) => setChoix(e.currentTarget.value)}>
            <option value="nouveau">{T.cvNouveau}</option>
            {diffsLibres.map((d) => (
              <option key={d.id} value={d.id}>
                {diffs.indexOf(d) + 1} — {texteDifferentiel(d).type}
              </option>
            ))}
          </select>
        )}
        {outil === 'symbole' && elementsLibres.length > 0 && (
          <select aria-label={T.cvSymbole} value={choix} onChange={(e) => setChoix(e.currentTarget.value)}>
            <option value="nouveau">{T.cvNouveau}</option>
            {elementsLibres.map((e) => (
              <option key={e.id} value={e.id}>
                {bibliotheque.get(e.symboleId)?.nom ?? e.symboleId} {etiquettes.get(e.id) !== undefined ? `(${etiquettes.get(e.id)})` : ''}
              </option>
            ))}
          </select>
        )}
        <span className="separateur" />
        <button type="button" onClick={() => zoom(0.8)} aria-label={T.cvPlusUn}>
          +
        </button>
        <button type="button" onClick={() => zoom(1.25)} aria-label={T.cvMoinsUn}>
          −
        </button>
        <button type="button" onClick={toutVoir}>
          {T.cvToutVoir}
        </button>
        <button type="button" onClick={disposer} data-action="disposer">
          {T.cvDisposer}
        </button>
      </div>
      <p className="aide aide-canevas">{aide}</p>

      {outil === 'symbole' && choix === 'nouveau' && <Palette symboleId={symboleChoisi} onChoisir={setSymboleChoisi} />}

      <svg
        ref={svg}
        className={`canevas-svg outil-${outil}`}
        viewBox={`${vue.x} ${vue.y} ${vue.w} ${vue.h}`}
        onContextMenu={(e) => {
          const n = e.target instanceof Element ? e.target.closest('[data-noeud-sel]') : null;
          if (n === null) return;
          e.preventDefault();
          const id = n.getAttribute('data-noeud-sel') ?? '';
          setSel({ type: 'noeud', id });
          setMenu({ x: e.clientX, y: e.clientY, id });
        }}
        onPointerDown={surBas}
        onPointerMove={surBouge}
        onPointerUp={surHaut}
        onPointerCancel={surHaut}
        onWheel={(e) => zoom(e.deltaY > 0 ? 1.1 : 0.9, versMonde(e))}
      >
        <defs>
          <pattern id="cv-grille" width={PAS * 2} height={PAS * 2} patternUnits="userSpaceOnUse">
            <circle cx="0" cy="0" r="0.8" className="cv-point-grille" />
          </pattern>
        </defs>
        <rect x={vue.x - 5000} y={vue.y - 5000} width={vue.w + 10000} height={vue.h + 10000} fill="url(#cv-grille)" className="cv-fond" />
        {noeuds.length === 0 && (
          <text x={vue.x + vue.w / 2} y={vue.y + vue.h / 2} textAnchor="middle" className="cv-vide">
            {T.cvVide}
          </text>
        )}

        {affiches.filter((n) => n.type === 'tableau').map((n) => (
          <Cadre key={n.id} n={n} choisi={selValide?.id === n.id} />
        ))}

        {Object.values(cv.fils).map((f) => {
          const a = pos(f.de);
          const b = pos(f.vers);
          if (a === null || b === null) return null;
          const d = chemin(pointsFil(f, a, b));
          return (
            <g key={f.id} className={selValide?.id === f.id ? 'cv-fil choisi' : 'cv-fil'} data-fil-sel={f.id}>
              <path d={d} className="cv-fil-trait" />
              <path d={d} className="cv-fil-zone" />
              {f.cable !== undefined && (
                <text x={(a.x + b.x) / 2 + 6} y={(a.y + b.y) / 2 - 4} className="cv-texte-petit">
                  {f.cable}
                </text>
              )}
            </g>
          );
        })}

        {affiches.filter((n) => n.type !== 'tableau').map((n) => (
          <g key={n.id} className={selValide?.id === n.id ? 'cv-noeud choisi' : multiValide.includes(n.id) ? 'cv-noeud choisi multi' : 'cv-noeud'} data-noeud-sel={n.id}>
            {n.type === 'barre' && <Barre n={n} />}
            {n.type === 'disjoncteur' && <Appareil n={n} projet={projet} lettre={n.circuitId !== undefined ? lettres.get(n.circuitId) : undefined} alimente={filsDe(cv, n.id, 'amont').length > 0} />}
            {n.type === 'differentiel' && <Appareil n={n} projet={projet} />}
            {n.type === 'compteur' && <Compteur n={n} />}
            {n.type === 'symbole' && <SymboleNoeud n={n} projet={projet} etiquette={n.elementId !== undefined ? etiquettes.get(n.elementId) : undefined} />}
          </g>
        ))}

        {/* les barres d'abord : les bornes des appareils posés dessus restent atteignables */}
        {outil === 'fil' && [...affiches.filter((n) => n.type === 'barre'), ...affiches.filter((n) => n.type !== 'tableau' && n.type !== 'barre')].map((n) => <Bornes key={n.id} n={n} actif={filDepart} />)}
        {outil === 'fil' && filDepart !== null && curseur !== null && (() => {
          const a = pos(filDepart);
          return a === null ? null : <path d={chemin(pointsChemin(a, { x: snap(curseur.x), y: snap(curseur.y) }))} className="cv-fil-apercu" />;
        })()}
        {bande !== null && (
          <rect x={Math.min(bande.a.x, bande.b.x)} y={Math.min(bande.a.y, bande.b.y)} width={Math.abs(bande.b.x - bande.a.x)} height={Math.abs(bande.b.y - bande.a.y)} className="cv-bande" />
        )}
        {guide &&
          attaches.map((a) => {
            const n = parId.get(a.noeudId);
            if (n === undefined) return null;
            return a.genre === 'barre-haut' || a.genre === 'barre-bas' ? (
              <rect key={a.cle} x={n.position.x - 6} y={a.genre === 'barre-haut' ? n.position.y - 30 : n.position.y + 6} width={largeurNoeud(n) + 12} height={24} data-attache={a.cle} className="cv-attache-barre" />
            ) : (
              <circle key={a.cle} cx={a.p.x} cy={a.p.y} r={9} data-attache={a.cle} className="cv-attache" />
            );
          })}
      </svg>

      {menu !== null && noeudMenu !== undefined && (
        <MenuContextuel x={menu.x} y={menu.y} titre={noeudMenu.repere ?? T.cvMenuElement} onFermer={() => setMenu(null)}>
          {(noeudMenu.type === 'disjoncteur' || noeudMenu.type === 'differentiel') && (
            <button
              type="button"
              data-action="transformer"
              disabled={noeudMenu.type === 'disjoncteur' && noeudMenu.circuitId !== undefined}
              title={noeudMenu.type === 'disjoncteur' && noeudMenu.circuitId !== undefined ? T.cvMenuCircuitNonTransf : undefined}
              onClick={() => transformer(noeudMenu.id, noeudMenu.type === 'disjoncteur' ? 'differentiel' : 'disjoncteur')}
            >
              {noeudMenu.type === 'disjoncteur' ? T.cvMenuEnDifferentiel : T.cvMenuEnDisjoncteur}
            </button>
          )}
          <button
            type="button"
            data-action="supprimer-noeud"
            onClick={() => {
              retirer({ type: 'noeud', id: noeudMenu.id });
              setMenu(null);
            }}
          >
            {T.cvMenuSupprimer}
          </button>
        </MenuContextuel>
      )}

      <div className="fiche-canevas" aria-live="polite">
        {multiValide.length > 0 && noeudSel === undefined && (
          <PanneauMulti
            projet={projet}
            ids={multiValide}
            nom={nomCoffret}
            onNom={setNomCoffret}
            cible={coffretCible}
            onCible={setCoffretCible}
            onCommande={(c) => {
              try {
                onCommande(c);
                if (c.type === 'creerCoffretDepuisNoeuds') setNomCoffret('');
              } catch (err) {
                onMessage(err instanceof Error ? err.message : String(err));
              }
            }}
            onVider={() => setMulti([])}
            onSupprime={() => {
              onCommande({ type: 'lot', commandes: multiValide.map((id) => ({ type: 'supprimerNoeud' as const, id })) });
              setMulti([]);
            }}
          />
        )}
        {multiValide.length === 0 && noeudSel === undefined && filSel === undefined && noeuds.length === 0 && <p className="aide">{T.cvVide}</p>}
        {noeudSel !== undefined && (
          <>
            {noeudSel.type === 'disjoncteur' && noeudSel.circuitId !== undefined && (
              <EditeurCircuit projet={projet} circuitId={noeudSel.circuitId} onCommande={onCommande} onSupprime={() => setSel(null)} />
            )}
            {noeudSel.type === 'differentiel' && noeudSel.differentielId !== undefined && (
              <EditeurDifferentiel projet={projet} differentielId={noeudSel.differentielId} onCommande={onCommande} onSupprime={() => setSel(null)} />
            )}
            {noeudSel.type !== 'symbole' && noeudSel.type !== 'tableau' && (
              <ChampTexte label={T.cvRepere} valeur={noeudSel.repere ?? ''} exemple={repereSuivant(projet.canevas, noeudSel.type) ?? ''} onValider={(v) => onCommande({ type: 'modifierNoeud', id: noeudSel.id, patch: { repere: v.trim() } })} />
            )}
            {noeudSel.type === 'disjoncteur' && noeudSel.circuitId === undefined && (
              <>
                <ChampTexte label={T.cvTexte} valeur={noeudSel.texte ?? ''} exemple={T.cvDesignationExemple} onValider={(v) => onCommande({ type: 'modifierNoeud', id: noeudSel.id, patch: { texte: v.trim() } })} />
                <ChampsDisjoncteur valeur={disjoncteurLibre(noeudSel)} onChange={(d) => d !== undefined && onCommande({ type: 'modifierNoeud', id: noeudSel.id, patch: { disjoncteur: d } })} />
              </>
            )}
            {noeudSel.type === 'symbole' && noeudSel.elementId !== undefined && (
              <EditeurSymbole projet={projet} elementIds={[noeudSel.elementId]} onCommande={onCommande} onAllerAuPlan={onAllerAuPlan} onFermer={() => setSel(null)} />
            )}
            {(noeudSel.type === 'tableau' || noeudSel.type === 'compteur') && (
              <ChampTexte label={noeudSel.type === 'tableau' ? T.cvTitre : T.cvTexte} valeur={noeudSel.texte ?? ''} onValider={(v) => onCommande({ type: 'modifierNoeud', id: noeudSel.id, patch: { texte: v } })} />
            )}
            {(noeudSel.type === 'tableau' || noeudSel.type === 'barre') && (
              <ChampNombreLibre label={T.cvLargeur} valeur={largeurNoeud(noeudSel)} min={20} onValider={(v) => onCommande({ type: 'modifierNoeud', id: noeudSel.id, patch: { largeur: snap(v) } })} />
            )}
            {noeudSel.type === 'tableau' && (
              <ChampNombreLibre label={T.cvHauteur} valeur={hauteurNoeud(noeudSel)} min={20} onValider={(v) => onCommande({ type: 'modifierNoeud', id: noeudSel.id, patch: { hauteur: snap(v) } })} />
            )}
            <div className="actions">
              <button type="button" onClick={() => retirer({ type: 'noeud', id: noeudSel.id })}>
                {T.cvRetirer}
              </button>
            </div>
          </>
        )}
        {filSel !== undefined && (
          <>
            <ChampTexte label={T.cvFilCable} valeur={filSel.cable ?? ''} exemple="XVB 4x10" onValider={(v) => onCommande({ type: 'modifierFil', id: filSel.id, cable: v.trim() })} />
            <div className="actions">
              <button type="button" onClick={() => retirer({ type: 'fil', id: filSel.id })}>
                {T.cvSupprimerFil}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Cadre({ n, choisi }: { n: NoeudCanevas; choisi: boolean }) {
  const l = largeurNoeud(n);
  const h = hauteurNoeud(n);
  return (
    <g className={choisi ? 'cv-cadre choisi' : 'cv-cadre'} data-noeud-sel={n.id}>
      <rect x={n.position.x} y={n.position.y} width={l} height={h} className="cv-cadre-rect" />
      <rect x={n.position.x} y={n.position.y} width={l} height={22} className="cv-cadre-titre" />
      <text x={n.position.x + 8} y={n.position.y + 15} className="cv-texte-titre">
        {n.texte ?? ''}
      </text>
    </g>
  );
}

function Barre({ n }: { n: NoeudCanevas }) {
  const l = largeurNoeud(n);
  return (
    <>
      <line x1={n.position.x} y1={n.position.y} x2={n.position.x + l} y2={n.position.y} className="cv-barre" />
      <rect x={n.position.x - 4} y={n.position.y - 8} width={l + 8} height={16} className="cv-zone" />
      {n.repere !== undefined && (
        <text x={n.position.x - 8} y={n.position.y + 4} textAnchor="end" className="cv-repere">
          {n.repere}
        </text>
      )}
    </>
  );
}

function Repere({ x, y, texte }: { x: number; y: number; texte?: string | undefined }) {
  return texte === undefined ? null : (
    <text x={x} y={y} textAnchor="end" className="cv-repere">
      {texte}
    </text>
  );
}

function Compteur({ n }: { n: NoeudCanevas }) {
  const { x } = n.position;
  const t = n.position.y - hauteurNoeud(n);
  return (
    <>
      <line x1={x} y1={t} x2={x} y2={t + 15} className="cv-trait" />
      <rect x={x - 30} y={t + 15} width={60} height={30} className="cv-boite" />
      <text x={x} y={t + 35} textAnchor="middle" className="cv-texte">
        {n.texte ?? ''}
      </text>
      <line x1={x} y1={t + 45} x2={x} y2={n.position.y} className="cv-trait" />
      <rect x={x - 34} y={t} width={68} height={60} className="cv-zone" />
      <Repere x={x - 36} y={t + 34} texte={n.repere} />
    </>
  );
}

/** Disjoncteur ou différentiel : fil, contact ouvert, boîte, textes à droite. Dessiné vers le haut à partir de la borne amont (x, y). */
function Appareil({ n, projet, lettre, alimente }: { n: NoeudCanevas; projet: Projet; lettre?: string | undefined; alimente?: boolean }) {
  const { x } = n.position;
  const t = n.position.y - hauteurNoeud(n);
  const circuit = n.type === 'disjoncteur' && n.circuitId !== undefined;
  const base = (
    <>
      <line x1={x} y1={t} x2={x} y2={t + 30} className="cv-trait" />
      <circle cx={x} cy={t + 52} r={2} className="cv-borne-plein" />
      <line x1={x} y1={t + 52} x2={x + 10} y2={t + 32} className="cv-trait cv-fort" />
      <line x1={x} y1={t + 52} x2={x} y2={t + 100} className="cv-trait" />
      <rect x={x - 22} y={circuit ? t - 72 : t} width={circuit ? 52 : 120} height={circuit ? 172 : 100} className="cv-zone" />
      <Repere x={x - 8} y={t + 58} texte={n.repere} />
    </>
  );
  if (n.type === 'differentiel') {
    const d = differentielsAvecGeneral(projet.infos.tableau ?? TABLEAU_PAR_DEFAUT).find((o) => o.id === n.differentielId);
    if (d === undefined) return base;
    const tx = texteDifferentiel(d);
    return (
      <>
        {base}
        <rect x={x + 2} y={t + 39} width={6} height={6} className="cv-boite" />
        <text x={x + 16} y={t + 44} className="cv-texte">
          {tx.type}
        </text>
        <text x={x + 16} y={t + 56} className="cv-texte">
          {tx.calibre}
        </text>
        <rect x={x + 16} y={t + 61} width={36} height={12} className="cv-boite" />
        <text x={x + 34} y={t + 70} textAnchor="middle" className="cv-texte">
          {tx.coupure}
        </text>
      </>
    );
  }
  if (!circuit) {
    // disjoncteur sans circuit : ses caractéristiques sont dans l'élément
    const dl = disjoncteurLibre(n);
    return (
      <>
        {base}
        <text x={x + 16} y={t + 44} className="cv-texte">
          {texteDisjoncteur(dl)}
        </text>
        <rect x={x + 16} y={t + 49} width={36} height={12} className="cv-boite" />
        <text x={x + 34} y={t + 58} textAnchor="middle" className="cv-texte">
          {dl.pouvoirCoupureA}
        </text>
        {n.texte !== undefined && n.texte !== '' && (
          <text x={x + 16} y={t + 76} className="cv-texte-petit">
            {n.texte}
          </text>
        )}
      </>
    );
  }
  const c = n.circuitId !== undefined ? projet.circuits[n.circuitId] : undefined;
  return (
    <>
      {base}
      {/* départ du tronc du circuit, au-dessus du disjoncteur */}
      <line x1={x} y1={t} x2={x} y2={t - 70} className="cv-trait" />
      {lettre !== undefined && (
        <text x={x - 8} y={t + 16} textAnchor="end" className="cv-lettre">
          {lettre}
        </text>
      )}
      {c !== undefined && (
        <>
          <text x={x + 16} y={t + 44} className="cv-texte">
            {c.disjoncteur !== undefined ? texteDisjoncteur(c.disjoncteur) : (c.protection ?? '')}
          </text>
          {c.disjoncteur !== undefined && (
            <>
              <rect x={x + 16} y={t + 49} width={36} height={12} className="cv-boite" />
              <text x={x + 34} y={t + 58} textAnchor="middle" className="cv-texte">
                {c.disjoncteur.pouvoirCoupureA}
              </text>
            </>
          )}
          {(c.cable ?? '') !== '' && (
            <text x={x + 16} y={t + 76} className="cv-texte-petit">
              {c.cable}
            </text>
          )}
          <text x={x + 16} y={t + 88} className="cv-texte-petit">
            {c.nom}
          </text>
        </>
      )}
      {alimente === false && <circle cx={x} cy={n.position.y} r={4} className="cv-alerte" />}
    </>
  );
}

/** Points d'accroche visibles avec l'outil Fil. */
function Bornes({ n, actif }: { n: NoeudCanevas; actif: BorneRef | null }) {
  if (n.type === 'barre') {
    const l = largeurNoeud(n);
    return <rect x={n.position.x - 6} y={n.position.y - 10} width={l + 12} height={20} data-noeud={n.id} data-borne="barre" className="cv-borne-barre" />;
  }
  return (
    <>
      {(['amont', 'aval'] as const).map((b) => {
        const p = positionBorne(n, b);
        if (p === null) return null;
        const choisie = actif?.noeudId === n.id && actif.borne === b;
        return <circle key={b} cx={p.x} cy={p.y} r={7} data-noeud={n.id} data-type={n.type} data-borne={b} className={choisie ? 'cv-borne choisie' : 'cv-borne'} />;
      })}
    </>
  );
}

/** Symbole de bout de ligne : le dessin de l'unifilaire tourné vers le haut, entre la borne amont (bas) et la borne aval (haut). */
function SymboleNoeud({ n, projet, etiquette }: { n: NoeudCanevas; projet: Projet; etiquette?: string | undefined }) {
  const { x, y } = n.position;
  const el = n.elementId !== undefined ? projet.elements[n.elementId] : undefined;
  const w = el !== undefined ? Math.max(largeurGlyphe(el.symboleId), 20) : 40;
  return (
    <>
      <line x1={x} y1={y} x2={x + LARGEUR_SYMBOLE} y2={y} className="cv-trait" />
      <g className="cv-glyphe">{el !== undefined && <GlypheUnifilaireG id={el.symboleId} x={x} y={y} />}</g>
      <text x={x + Math.min(w, LARGEUR_SYMBOLE) + 2} y={y - 12} className="cv-texte-petit">
        {etiquette ?? ''}
      </text>
      {el?.aPlacer === true && <circle cx={x + 8} cy={y - 8} r={3} className="cv-alerte" />}
      <rect x={x - 4} y={y - 18} width={LARGEUR_SYMBOLE + 8} height={36} className="cv-zone" />
    </>
  );
}

/** Fil en angles droits : verticale, horizontale, verticale (milieu imposé ou à mi-hauteur). */
function pointsChemin(a: Point, b: Point, milieu?: number): Point[] {
  if (a.x === b.x || a.y === b.y) return [a, b];
  const m = milieu ?? (a.y + b.y) / 2;
  return [a, { x: a.x, y: m }, { x: b.x, y: m }, b];
}

function distancePolyligne(p: Point, pts: Point[]): number {
  let mini = Infinity;
  for (let i = 1; i < pts.length; i += 1) {
    const a = pts[i - 1] as Point;
    const b = pts[i] as Point;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    const t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2));
    mini = Math.min(mini, Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)));
  }
  return mini;
}


function PanneauMulti({
  projet,
  ids,
  nom,
  onNom,
  cible,
  onCible,
  onCommande,
  onVider,
  onSupprime,
}: {
  projet: Projet;
  ids: Id[];
  nom: string;
  onNom: (v: string) => void;
  cible: string;
  onCible: (v: string) => void;
  onCommande: (c: Commande) => void;
  onVider: () => void;
  onSupprime: () => void;
}) {
  const cv = projet.canevas ?? { noeuds: {}, fils: {} };
  const circuitIds = ids.flatMap((i) => {
    const n = cv.noeuds[i];
    return n?.type === 'disjoncteur' && n.circuitId !== undefined && n.circuitId in projet.circuits ? [n.circuitId] : [];
  });
  const coffrets = Object.values(projet.sousTableaux ?? {});
  return (
    <div className="panneau-multi" data-zone="selection-multiple">
      <p>{T.cvMultiTitre(ids.length)}</p>
      <label>
        {T.cvCoffretNom}
        <input type="text" value={nom} data-champ="nom-coffret" placeholder={T.cvCoffretNomExemple} onChange={(e) => onNom(e.currentTarget.value)} />
      </label>
      <div className="actions">
        <button
          type="button"
          data-action="creer-coffret"
          onClick={() => onCommande({ type: 'creerCoffretDepuisNoeuds', id: genererId('st'), nom: nom.trim() === '' ? T.cvCoffretNomDefaut : nom, noeudIds: ids })}
        >
          {T.cvCoffretCreer}
        </button>
      </div>
      {coffrets.length > 0 && circuitIds.length > 0 && (
        <div className="actions">
          <select aria-label={T.cvCoffretExistant} value={cible} onChange={(e) => onCible(e.currentTarget.value)}>
            <option value="">{T.cvCoffretExistant}</option>
            {coffrets.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nom}
              </option>
            ))}
          </select>
          <button type="button" data-action="ranger-coffret" disabled={cible === ''} onClick={() => onCommande({ type: 'affecterCoffret', circuitIds, coffretId: cible })}>
            {T.cvCoffretRanger}
          </button>
          <button type="button" data-action="sortir-coffret" onClick={() => onCommande({ type: 'affecterCoffret', circuitIds, coffretId: null })}>
            {T.cvCoffretSortir}
          </button>
        </div>
      )}
      <div className="actions">
        <button type="button" onClick={onVider}>
          {T.cvMultiVider}
        </button>
        <button type="button" data-action="supprimer-multi" onClick={onSupprime}>
          {T.cvMenuSupprimer}
        </button>
      </div>
    </div>
  );
}
