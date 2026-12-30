import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as PointerReact } from 'react';
import {
  appliquer,
  centreDuGroupe,
  commandesCollerPlan,
  commandesDeplacerMur,
  commandesDeplacerMurLie,
  contourMur,
  commandesMursArc,
  commandesRedresserMurs,
  copierPlan,
  commandesSupprimerGroupe,
  boiteDuGroupe,
  commandesTransformerGroupe,
  homothetie,
  etiquettesElements,
  geometrieOuverture,
  genererId,
  liensCommande,
  longueurDuMur,
  pointsArc,
  presseEstVide,
  presseVide,
  poserContreMur,
  poserOuverture,
  rotationQuart,
  trouverAccroche,
} from '@dessin-rgie/core';
import type {
  CleObjet,
  Commande,
  Element as ElementPlan,
  Escalier,
  Id,
  Ouverture,
  Point,
  PressePapierPlan,
  Projet,
  TypeOuverture,
} from '@dessin-rgie/core';
import { DEFAUTS_OUVERTURE, nouvelEscalier, nouvelleOuverture } from '../lib/defauts.ts';
import { elementsAPlacer } from '../lib/aplacer.ts';
import { couleurCircuit } from '../lib/circuits.ts';
import { formaterLongueur, longueurMur, pointMagnetique } from '../lib/magnetisme.ts';
import type { PointMagnetique } from '../lib/magnetisme.ts';
import { ajusterA, ecranVersMonde, pincer, VUE_INITIALE, zoomerAutour } from '../lib/vue.ts';
import type { Boite, DebutPincement, Vue } from '../lib/vue.ts';
import { affichage, bibliotheque } from '../symboles.ts';
import { T } from '../textes.ts';
import { EscalierSvg } from './EscalierSvg.tsx';
import { analyserLongueur } from '../lib/longueur.ts';
import { commandesModeleSauve, modeleDepuisSelection } from '../lib/modelesPerso.ts';
import type { ModeleSauve } from '../lib/modelesPerso.ts';
import { commandesModelePiece, MODELES_PIECES } from '../lib/modelesPieces.ts';
import { Icone } from './Icones.tsx';
import type { NomIcone } from './Icones.tsx';
import { MenuContextuel } from './MenuContextuel.tsx';
import { OuvertureSvg } from './OuvertureSvg.tsx';
import { PiecesSvg } from './PiecesSvg.tsx';

export type Outil = 'selection' | 'mur' | 'arc' | 'porte' | 'fenetre' | 'baie' | 'escalier' | 'colimacon' | 'symbole' | 'lier';
export type TypeSelection = 'element' | 'mur' | 'ouverture' | 'escalier' | 'piece';
export type Selection = { type: TypeSelection; id: Id } | null;

interface Props {
  projet: Projet;
  etageId: Id;
  outil: Outil;
  symboleId: string | null;
  selection: Selection;
  onSelection: (s: Selection) => void;
  grille: boolean;
  ortho: boolean;
  onCommande: (c: Commande) => void;
  /** Message court pour l'utilisateur (ex. : lien impossible) */
  onMessage?: (texte: string) => void;
  /** À incrémenter pour recadrer la vue sur tout le contenu (ouverture d'un projet, etc.) */
  ajustement: number;
  /** Mode « rectangle de sélection » (bouton Multiple de la colonne d'outils) */
  modeRectangle: boolean;
  onModeRectangle: (actif: boolean) => void;
}

interface PointeurEcran extends Point {
  type: string;
}

type Geste =
  | { type: 'pan'; sx: number; sy: number; vue0: Vue }
  | { type: 'pincer'; debut: DebutPincement }
  | { type: 'deplacer'; id: Id; origine: Point; positionDepart: Point; sx: number; sy: number; deplace: boolean }
  | { type: 'deplacerOuverture'; id: Id; origine: Point; centreDepart: Point; sx: number; sy: number; deplace: boolean }
  | { type: 'deplacerEscalier'; id: Id; origine: Point; positionDepart: Point; sx: number; sy: number; deplace: boolean }
  | { type: 'mur'; sx: number; sy: number; creeDepart: boolean }
  | { type: 'rectangle'; sx: number; sy: number; origine: Point; deplace: boolean }
  | { type: 'murEdit'; id: Id; mode: 'corps' | 'a' | 'b'; origine: Point; a0: Point; b0: Point; sx: number; sy: number; deplace: boolean }
  | { type: 'etiquette'; id: Id; origine: Point; depart: Point; sx: number; sy: number; deplace: boolean }
  | { type: 'groupe'; origine: Point; sx: number; sy: number; deplace: boolean }
  | { type: 'echelle'; ancre: Point; coin: Point; deplace: boolean }
  | { type: 'tourner'; kind: 'element' | 'escalier'; id: Id; centre: Point }
  | { type: 'poser' }
  | { type: 'ignorer' };

interface Apercu {
  id: Id;
  position: Point;
  murId: Id | null;
  rotationDeg: number;
}

interface Curseur {
  point: Point;
  accroche: PointMagnetique['accroche'];
  ortho: boolean;
  rotationDeg: number;
  murId?: Id;
}

/** Ce qui se pose au prochain clic avec les outils Porte, Fenêtre et Escalier. */
type Fantome = { kind: 'ouverture'; ouverture: Ouverture } | { kind: 'escalier'; escalier: Escalier };

/** Outils qui montrent un fantôme avant la pose d'une porte, fenêtre, baie ou escalier. */
const estOutilFantome = (o: Outil): boolean => o === 'porte' || o === 'fenetre' || o === 'baie' || o === 'escalier' || o === 'colimacon';
const memeCle = (a: CleObjet, b: CleObjet): boolean => a.type === b.type && a.id === b.id;
const PAS_ROTATION_DEG = 15;

const GRILLE_MM = 50;
const EPAISSEUR_MUR_MM = 200;
const LONGUEUR_MIN_MM = 50;
const SEUIL_GLISSEMENT_PX = 8;
const BOITE_PAR_DEFAUT: Boite = { x0: 0, y0: 0, x1: 10000, y1: 7000 };

const arrondi = (p: Point): Point => ({ x: Math.round(p.x), y: Math.round(p.y) });

export function boiteDuContenu(p: Projet, etageId: Id): Boite {
  const pts: Point[] = [];
  for (const m of Object.values(p.murs)) if (m.etageId === etageId) pts.push(m.a, m.b);
  for (const e of Object.values(p.elements)) if (e.etageId === etageId) pts.push(e.position);
  for (const e of Object.values(p.escaliers)) if (e.etageId === etageId) pts.push(e.position);
  if (pts.length === 0) return BOITE_PAR_DEFAUT;
  const xs = pts.map((q) => q.x);
  const ys = pts.map((q) => q.y);
  const marge = 500;
  return {
    x0: Math.min(...xs) - marge,
    y0: Math.min(...ys) - marge,
    x1: Math.max(...xs) + marge,
    y1: Math.max(...ys) + marge,
  };
}

function typeOuverture(outil: Outil): TypeOuverture | null {
  return outil === 'porte' ? 'porte' : outil === 'fenetre' ? 'fenetre' : outil === 'baie' ? 'baie' : null;
}

export function Plan(props: Props) {
  const { projet, etageId, outil, symboleId, selection, onSelection, grille, ortho, onCommande } = props;

  const conteneur = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [taille, setTaille] = useState({ w: 0, h: 0 });
  const [vue, setVue] = useState<Vue>(VUE_INITIALE);
  const [murDepart, setMurDepart] = useState<Point | null>(null);
  /** Coins liés : déplacer un coin ou un mur entraîne les murs qui le partagent (réglage gardé sur l'appareil). */
  const [coinsLies, setCoinsLiesEtat] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('dessin-rgie:coins-lies') !== '0';
    } catch {
      return true;
    }
  });
  const setCoinsLies = (v: boolean) => {
    setCoinsLiesEtat(v);
    try {
      window.localStorage.setItem('dessin-rgie:coins-lies', v ? '1' : '0');
    } catch {
      /* stockage indisponible */
    }
  };
  /** Outil Arc : points déjà cliqués (début, fin) */
  const [arcPts, setArcPts] = useState<Point[]>([]);
  const [epaisseurNouveau, setEpaisseurNouveau] = useState(EPAISSEUR_MUR_MM);
  const presseRef = useRef<PressePapierPlan>(presseVide());
  const [nbCopies, setNbCopies] = useState(0);
  /** Dernière position de la souris / du stylet sur le plan (le collage se fait là) */
  const pointeurMonde = useRef<Point | null>(null);
  const [curseur, setCurseur] = useState<Curseur | null>(null);
  const [fantome, setFantome] = useState<Fantome | null>(null);
  const [apercu, setApercu] = useState<Apercu | null>(null);
  const [apercuOuverture, setApercuOuverture] = useState<Ouverture | null>(null);
  const [apercuEscalier, setApercuEscalier] = useState<Escalier | null>(null);
  /** Sélection multiple (rectangle de sélection, Maj + clic) */
  const [multi, setMulti] = useState<CleObjet[]>([]);
  /** Échelle saisie (en %) pour agrandir / réduire la sélection multiple */
  const [pourcentEchelle, setPourcentEchelle] = useState('120');
  const multiRef = useRef<CleObjet[]>([]);
  const [apercuEtiquette, setApercuEtiquette] = useState<{ id: Id; position: Point } | null>(null);
  const etiquetteRef = useRef<{ id: Id; position: Point } | null>(null);
  const [rectangle, setRectangle] = useState<{ a: Point; b: Point } | null>(null);
  /** Menu contextuel (clic droit, appui long) : position écran, objet visé (null = fond) et point du plan */
  const [menuPlan, setMenuPlan] = useState<{ x: number; y: number; cle: CleObjet | null; pos: Point } | null>(null);
  const cibleDroite = useRef<{ cle: CleObjet | null; x: number; y: number; pos: Point } | null>(null);
  const appuiLong = useRef<number | null>(null);
  /** Glisser avec le bouton gauche sur le fond trace aussi un rectangle (tablette, sans clic droit) */
  const modeRectangle = props.modeRectangle;
  const setModeRectangle = (v: boolean | ((m: boolean) => boolean)) => props.onModeRectangle(typeof v === 'function' ? v(props.modeRectangle) : v);
  /** Projet tel qu'il sera après un déplacement de mur / de groupe en cours (aperçu), et ses commandes */
  const [apercuProjet, setApercuProjet] = useState<Projet | null>(null);
  const [apercuErreur, setApercuErreur] = useState<string | null>(null);
  const planRef = useRef<Commande[] | null>(null);
  /** Outil Lier : premier symbole touché, en attente du second */
  const [lienDepart, setLienDepart] = useState<Id | null>(null);

  const pointeurs = useRef(new Map<number, PointeurEcran>());
  const geste = useRef<Geste | null>(null);
  const apercuRef = useRef<Apercu | null>(null);
  const apercuOuvertureRef = useRef<Ouverture | null>(null);
  const apercuEscalierRef = useRef<Escalier | null>(null);
  const curseurRef = useRef<Curseur | null>(null);
  const fantomeRef = useRef<Fantome | null>(null);
  const stylet = useRef(false);
  const espace = useRef(false);
  const dernierAjustement = useRef<number | null>(null);

  const majApercu = (a: Apercu | null) => {
    apercuRef.current = a;
    setApercu(a);
  };
  const majApercuOuverture = (o: Ouverture | null) => {
    apercuOuvertureRef.current = o;
    setApercuOuverture(o);
  };
  const majApercuEscalier = (e: Escalier | null) => {
    apercuEscalierRef.current = e;
    setApercuEscalier(e);
  };
  const majMulti = (m: CleObjet[]) => {
    multiRef.current = m;
    setMulti(m);
  };
  /** Aperçu d'une série de commandes (murs, groupe) : rien n'est enregistré avant le relâchement. */
  const majPlan = (cmds: Commande[] | null) => {
    planRef.current = cmds;
    if (cmds === null) {
      setApercuProjet(null);
      setApercuErreur(null);
      return;
    }
    try {
      setApercuProjet(cmds.reduce(appliquer, projet));
      setApercuErreur(null);
    } catch (err) {
      setApercuProjet(null);
      setApercuErreur(err instanceof Error ? err.message : String(err));
    }
  };
  const majCurseur = (c: Curseur | null) => {
    curseurRef.current = c;
    setCurseur(c);
  };
  const majFantome = (f: Fantome | null) => {
    fantomeRef.current = f;
    setFantome(f);
  };

  // ---- taille de la zone ----
  useEffect(() => {
    const el = conteneur.current;
    if (el === null) return;
    const mesurer = () => setTaille({ w: el.clientWidth, h: el.clientHeight });
    mesurer();
    const obs = new ResizeObserver(mesurer);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // ---- cadrage initial / demandé ----
  useEffect(() => {
    if (taille.w === 0 || taille.h === 0) return;
    if (dernierAjustement.current === props.ajustement) return;
    dernierAjustement.current = props.ajustement;
    setVue(ajusterA(boiteDuContenu(projet, etageId), taille.w, taille.h));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taille.w, taille.h, props.ajustement]);

  // ---- molette / pincement du pavé tactile (écouteur non passif pour pouvoir bloquer le défilement) ----
  useEffect(() => {
    const svg = svgRef.current;
    if (svg === null) return;
    const surMolette = (ev: WheelEvent) => {
      ev.preventDefault();
      const r = svg.getBoundingClientRect();
      const dy = ev.deltaMode === 1 ? ev.deltaY * 33 : ev.deltaY;
      const facteur = Math.exp(-dy * (ev.ctrlKey ? 0.01 : 0.0015));
      setVue((v) => zoomerAutour(v, ev.clientX - r.left, ev.clientY - r.top, facteur));
    };
    svg.addEventListener('wheel', surMolette, { passive: false });
    return () => svg.removeEventListener('wheel', surMolette);
  }, []);

  // ---- clavier ----
  useEffect(() => {
    const champ = (t: EventTarget | null) =>
      t instanceof HTMLElement && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
    const bas = (ev: KeyboardEvent) => {
      if (champ(ev.target)) return;
      if (ev.key === ' ') {
        espace.current = true;
        ev.preventDefault();
      } else if (ev.key === 'Escape') {
        setMurDepart(null);
        setArcPts([]);
        majCurseur(null);
        majFantome(null);
        setLienDepart(null);
        majMulti([]);
        onSelection(null);
      } else if ((ev.key === 'c' || ev.key === 'C') && (ev.ctrlKey || ev.metaKey)) {
        ev.preventDefault();
        copierSelection();
      } else if ((ev.key === 'v' || ev.key === 'V') && (ev.ctrlKey || ev.metaKey)) {
        ev.preventDefault();
        collerSelection();
      } else if ((ev.key === 'Delete' || ev.key === 'Backspace') && multiRef.current.length > 0) {
        ev.preventDefault();
        supprimerMulti();
      } else if ((ev.key === 'r' || ev.key === 'R') && !ev.ctrlKey && !ev.metaKey) {
        const quart = ev.shiftKey ? -1 : 1;
        if (multiRef.current.length > 0) {
          ev.preventDefault();
          pivoterMulti(quart);
        } else if (selection?.type === 'element' || selection?.type === 'escalier') {
          ev.preventDefault();
          pivoterSelection(selection, quart);
        }
      } else if ((ev.key === 'Delete' || ev.key === 'Backspace') && selection !== null && selection.type !== 'piece') {
        ev.preventDefault();
        const id = selection.id;
        onCommande(
          selection.type === 'mur'
            ? { type: 'supprimerMur', id }
            : selection.type === 'ouverture'
              ? { type: 'supprimerOuverture', id }
              : selection.type === 'escalier'
                ? { type: 'supprimerEscalier', id }
                : { type: 'supprimerElement', id },
        );
        onSelection(null);
      }
    };
    const haut = (ev: KeyboardEvent) => {
      if (ev.key === ' ') espace.current = false;
    };
    window.addEventListener('keydown', bas);
    window.addEventListener('keyup', haut);
    return () => {
      window.removeEventListener('keydown', bas);
      window.removeEventListener('keyup', haut);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selection, onCommande, onSelection, projet]);

  // ---- modèles de pièces ----
  const [panneauModeles, setPanneauModeles] = useState(false);
  const persos: ModeleSauve[] = projet.modelesPieces ?? [];
  const [modeleCle, setModeleCle] = useState(MODELES_PIECES[0]?.cle ?? '');
  const [dimModele, setDimModele] = useState<{ l: string; p: string }>({ l: '', p: '' });
  const [nomModele, setNomModele] = useState('');
  /** Modèles proposés : ceux fournis (sauf ceux remplacés) puis les modèles personnels. */
  const remplaces = new Set(persos.map((m) => m.remplace).filter((c): c is string => c !== undefined));
  const tousModeles: { cle: string; nom: string; largeurMm: number; profondeurMm: number; perso?: ModeleSauve }[] = [
    ...MODELES_PIECES.filter((m) => !remplaces.has(m.cle)),
    ...persos.map((m) => ({ cle: m.cle, nom: m.nom, largeurMm: m.largeurMm, profondeurMm: m.profondeurMm, perso: m })),
  ];
  const courant = tousModeles.find((m) => m.cle === modeleCle) ?? tousModeles[0];
  const modele = MODELES_PIECES.find((m) => m.cle === courant?.cle);
  const choisirModele = (cle: string) => {
    const m = tousModeles.find((x) => x.cle === cle);
    setModeleCle(cle);
    if (m !== undefined) {
      setDimModele({ l: String(m.largeurMm / 1000).replace('.', ','), p: String(m.profondeurMm / 1000).replace('.', ',') });
      setNomModele(m.nom);
    }
  };
  const sauverPersos = (l: ModeleSauve[]) => onCommande({ type: 'enregistrerModelesPieces', modeles: l });
  /** Enregistre la sélection : nouveau modèle, ou remplacement du modèle choisi (fourni ou personnel). */
  const enregistrerModele = (remplacer: boolean) => {
    const nom = nomModele.trim() === '' ? 'Ma pièce' : nomModele.trim();
    const cibleFournie = remplacer && courant !== undefined && courant.perso === undefined ? courant.cle : undefined;
    const cible = remplacer && courant?.perso !== undefined ? courant.perso : undefined;
    const cle = cible?.cle ?? cibleFournie ?? `perso-${Date.now().toString(36)}`;
    const remplace = cible?.remplace ?? cibleFournie;
    const m = modeleDepuisSelection(projet, clesSelection(), nom, cle, remplace);
    if (m === null) {
      props.onMessage?.(T.modeleSelectionVide);
      return;
    }
    sauverPersos([...persos.filter((x) => x.cle !== cle), m]);
    setModeleCle(cle);
    props.onMessage?.(T.modeleEnregistre);
  };
  const supprimerModele = () => {
    if (courant?.perso === undefined) return;
    const reste = persos.filter((x) => x.cle !== courant.cle);
    sauverPersos(reste);
    setModeleCle(courant.perso.remplace ?? MODELES_PIECES[0]?.cle ?? '');
  };
  const inserer = () => {
    if (courant === undefined) return;
    /** Dans ce panneau, un nombre sans unité est en mètres (« 5 » = 5 m ; « 3500 » reste 3500 mm). */
    const metres = (s: string): number | null => (/^\s*\d+([.,]\d+)?\s*$/.test(s) && Number(s.replace(',', '.')) <= 100 ? analyserLongueur(`${s.trim()} m`) : analyserLongueur(s));
    const l = courant.perso !== undefined ? courant.largeurMm : metres(dimModele.l === '' ? String(courant.largeurMm / 1000) : dimModele.l);
    const pr = courant.perso !== undefined ? courant.profondeurMm : metres(dimModele.p === '' ? String(courant.profondeurMm / 1000) : dimModele.p);
    if (l === null || pr === null || l < 500 || pr < 500) {
      props.onMessage?.(T.modeleDimensionsInvalides);
      return;
    }
    const centre = monde({ x: taille.w / 2, y: taille.h / 2 });
    const origine = { x: Math.round((centre.x - l / 2) / 100) * 100, y: Math.round((centre.y - pr / 2) / 100) * 100 };
    try {
      const r = courant.perso !== undefined
        ? commandesModeleSauve(etageId, courant.perso, origine)
        : modele !== undefined
          ? commandesModelePiece(projet, bibliotheque, etageId, modele, origine, l, pr, epaisseurNouveau)
          : null;
      if (r === null) return;
      onCommande({ type: 'lot', commandes: r.commandes });
      onSelection(null);
      majMulti([
        ...r.murs.map((id): CleObjet => ({ type: 'mur', id })),
        ...r.ouvertures.map((id): CleObjet => ({ type: 'ouverture', id })),
        ...r.elements.map((id): CleObjet => ({ type: 'element', id })),
      ]);
      setPanneauModeles(false);
      props.onMessage?.(T.modeleInsere);
    } catch (err) {
      props.onMessage?.(err instanceof Error ? err.message : String(err));
    }
  };

  // ---- longueur tapée au clavier pendant le tracé d'un mur ----
  const [saisieLongueur, setSaisieLongueur] = useState('');
  const champLongueur = useRef<HTMLInputElement | null>(null);
  useEffect(() => {
    setSaisieLongueur('');
    if (outil !== 'mur' || murDepart === null) return;
    const touche = (ev: KeyboardEvent) => {
      const dansChamp = ev.target instanceof HTMLElement && (ev.target.tagName === 'INPUT' || ev.target.tagName === 'TEXTAREA');
      if (dansChamp || ev.ctrlKey || ev.metaKey || ev.altKey) return;
      if (/^[0-9.,]$/.test(ev.key)) {
        ev.preventDefault();
        setSaisieLongueur(ev.key);
        window.setTimeout(() => champLongueur.current?.focus(), 0);
      }
    };
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  }, [outil, murDepart]);

  /** Crée le mur de la longueur tapée, dans la direction du curseur, et enchaîne sur son extrémité. */
  const validerLongueur = () => {
    const mm = analyserLongueur(saisieLongueur);
    if (mm === null || murDepart === null) {
      props.onMessage?.(T.longueurIllisible);
      return;
    }
    const cible = curseurRef.current?.point;
    let dx = cible !== undefined ? cible.x - murDepart.x : 1;
    let dy = cible !== undefined ? cible.y - murDepart.y : 0;
    if (Math.hypot(dx, dy) < 1) {
      dx = 1;
      dy = 0;
    }
    const l = Math.hypot(dx, dy);
    const fin = { x: Math.round(murDepart.x + (dx / l) * mm), y: Math.round(murDepart.y + (dy / l) * mm) };
    if (creerMur(murDepart, fin)) {
      setMurDepart(fin);
      setSaisieLongueur('');
    }
  };

  // ---- changer d'outil abandonne le tracé en cours ----
  useEffect(() => {
    setMurDepart(null);
    setArcPts([]);
    majCurseur(null);
    majFantome(null);
    setLienDepart(null);
    if (outil !== 'selection') majMulti([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outil, symboleId]);
  useEffect(() => {
    majMulti([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [etageId]);

  // ---- calculs de position ----
  const local = (e: { clientX: number; clientY: number }): Point => {
    const r = svgRef.current?.getBoundingClientRect();
    return { x: e.clientX - (r?.left ?? 0), y: e.clientY - (r?.top ?? 0) };
  };
  const monde = (s: Point): Point => ecranVersMonde(vue, s.x, s.y);
  const rayonPose = (typePointeur: string) => Math.max(300, (typePointeur === 'touch' ? 30 : 18) / vue.k);
  const pasGrille = grille ? GRILLE_MM : null;

  const aimanter = (pm: Point, typePointeur: string, depart: Point | null): PointMagnetique => {
    const rayon = (typePointeur === 'touch' ? 28 : 14) / vue.k;
    const acc = trouverAccroche(projet, bibliotheque, etageId, pm, rayon);
    return pointMagnetique(pm, depart, acc, { grilleMm: pasGrille, orthoActif: ortho, orthoToleranceDeg: 6 });
  };

  const sansMagnetisme = (pm: Point): Point =>
    arrondi(pointMagnetique(pm, null, null, { grilleMm: pasGrille, orthoActif: false, orthoToleranceDeg: 0 }).point);

  const calculerPose = (pm: Point, typePointeur: string): Curseur => {
    const sym = symboleId !== null ? bibliotheque.get(symboleId) : undefined;
    const surMur = sym !== undefined ? poserContreMur(projet, etageId, pm, rayonPose(typePointeur), sym) : null;
    if (surMur !== null) {
      return { point: surMur.point, accroche: null, ortho: false, rotationDeg: surMur.rotationDeg, murId: surMur.murId };
    }
    return { point: sansMagnetisme(pm), accroche: null, ortho: false, rotationDeg: 0 };
  };

  /** Porte / fenêtre : aimantée au mur le plus proche ; escalier : posé sur la grille. */
  const calculerFantome = (pm: Point, typePointeur: string): Fantome | null => {
    const type = typeOuverture(outil);
    if (type !== null) {
      const pose = poserOuverture(projet, etageId, pm, rayonPose(typePointeur), DEFAUTS_OUVERTURE[type].largeurMm);
      return pose === null ? null : { kind: 'ouverture', ouverture: nouvelleOuverture(type, etageId, pose, 'fantome') };
    }
    if (outil === 'escalier') return { kind: 'escalier', escalier: nouvelEscalier(etageId, sansMagnetisme(pm), 'fantome') };
    if (outil === 'colimacon') return { kind: 'escalier', escalier: nouvelEscalier(etageId, sansMagnetisme(pm), 'fantome', 'colimacon') };
    return null;
  };

  const supprimerMulti = () => {
    const cmds = commandesSupprimerGroupe(projet, multiRef.current);
    if (cmds.length > 0) onCommande({ type: 'lot', commandes: cmds });
    majMulti([]);
  };

  const pivoterMulti = (quart: 1 | -1) => {
    const cles = multiRef.current;
    if (cles.length === 0) return;
    const cmds = commandesTransformerGroupe(projet, cles, rotationQuart(centreDuGroupe(projet, cles), quart), 90 * quart);
    if (cmds.length > 0) onCommande({ type: 'lot', commandes: cmds });
  };

  /** Agrandit ou réduit la sélection multiple autour du centre de sa boîte (100 % = inchangé). */
  const echelleMulti = (pourcent: number) => {
    const cles = multiRef.current;
    const boite = boiteDuGroupe(projet, cles);
    if (boite === null || !Number.isFinite(pourcent) || pourcent < 5 || pourcent > 2000 || pourcent === 100) return;
    const k = pourcent / 100;
    const centre = { x: (boite.min.x + boite.max.x) / 2, y: (boite.min.y + boite.max.y) / 2 };
    const cmds = commandesTransformerGroupe(projet, cles, homothetie(centre, k), 0, k);
    try {
      if (cmds.length > 0) onCommande({ type: 'lot', commandes: cmds });
    } catch (err) {
      props.onMessage?.(err instanceof Error ? err.message : String(err));
    }
  };

  /** Objets actuellement sélectionnés (un seul ou plusieurs) */
  const clesSelection = (): CleObjet[] =>
    multiRef.current.length > 0 ? multiRef.current : selection !== null && selection.type !== 'piece' ? [{ type: selection.type, id: selection.id }] : [];

  const copierSelection = () => {
    const cles = clesSelection();
    const c = copierPlan(projet, cles);
    if (presseEstVide(c)) {
      props.onMessage?.(T.planRienACopier);
      return;
    }
    presseRef.current = c;
    setNbCopies(c.murs.length + c.elements.length + c.escaliers.length + c.ouvertures.length);
    props.onMessage?.(`${c.murs.length + c.elements.length + c.escaliers.length + c.ouvertures.length} ${T.planCopie}`);
  };

  /** Colle la copie à l'endroit du pointeur (sinon au centre de la vue), sur l'étage affiché. */
  const collerSelection = () => {
    const c = presseRef.current;
    if (presseEstVide(c)) {
      props.onMessage?.(T.planRienAColler);
      return;
    }
    const pts: Point[] = [...c.murs.flatMap((m) => [m.a, m.b]), ...c.elements.map((e) => e.position), ...c.escaliers.map((e) => e.position)];
    const xs = pts.map((q) => q.x);
    const ys = pts.map((q) => q.y);
    const centre = { x: (Math.min(...xs) + Math.max(...xs)) / 2, y: (Math.min(...ys) + Math.max(...ys)) / 2 };
    const cible = pointeurMonde.current ?? monde({ x: taille.w / 2, y: taille.h / 2 });
    const pas = pasGrille ?? 10;
    const delta = { x: Math.round((cible.x - centre.x) / pas) * pas, y: Math.round((cible.y - centre.y) / pas) * pas };
    const { commandes, cles } = commandesCollerPlan(c, etageId, delta);
    if (commandes.length === 0) return;
    onCommande({ type: 'lot', commandes });
    onSelection(null);
    majMulti(cles);
  };

  const cleDepuisCible = (cible: EventTarget | null): CleObjet | null => {
    const c = cible instanceof Element ? cible.closest('[data-element-id], [data-ouverture-id], [data-escalier-id], [data-mur-id]') : null;
    const el = c?.getAttribute('data-element-id') ?? null;
    const ou = c?.getAttribute('data-ouverture-id') ?? null;
    const es = c?.getAttribute('data-escalier-id') ?? null;
    const mu = c?.getAttribute('data-mur-id') ?? null;
    return el !== null ? { type: 'element', id: el } : ou !== null ? { type: 'ouverture', id: ou } : es !== null ? { type: 'escalier', id: es } : mu !== null ? { type: 'mur', id: mu } : null;
  };

  /** Ouvre le menu : l'objet visé est sélectionné (un arc de murs entier), sauf s'il fait déjà partie de la sélection multiple. */
  const ouvrirMenuPlan = (x: number, y: number, cle: CleObjet | null, pos: Point) => {
    if (cle !== null && !multiRef.current.some((c) => memeCle(c, cle))) {
      const mur = cle.type === 'mur' ? projet.murs[cle.id] : undefined;
      if (mur?.arcId !== undefined) {
        choisirObjets(Object.values(projet.murs).filter((m) => m.arcId === mur.arcId && m.etageId === etageId).map((m): CleObjet => ({ type: 'mur', id: m.id })));
      } else choisirObjets([cle]);
    }
    if (cle === null) {
      majMulti([]);
      onSelection(null);
    }
    setMenuPlan({ x, y, cle, pos });
  };

  const dupliquerSelection = () => {
    const c = copierPlan(projet, clesSelection());
    if (presseEstVide(c)) return;
    const { commandes, cles } = commandesCollerPlan(c, etageId, { x: 300, y: 300 });
    if (commandes.length === 0) return;
    onCommande({ type: 'lot', commandes });
    onSelection(null);
    majMulti(cles);
  };

  const supprimerSelectionMenu = () => {
    if (multiRef.current.length > 0) return supprimerMulti();
    if (selection === null || selection.type === 'piece') return;
    const id = selection.id;
    onCommande(selection.type === 'mur' ? { type: 'supprimerMur', id } : selection.type === 'ouverture' ? { type: 'supprimerOuverture', id } : selection.type === 'escalier' ? { type: 'supprimerEscalier', id } : { type: 'supprimerElement', id });
    onSelection(null);
  };

  const pivoterMenu = (quart: 1 | -1) => {
    if (multiRef.current.length > 0) return pivoterMulti(quart);
    if (selection?.type === 'element' || selection?.type === 'escalier') pivoterSelection(selection, quart);
  };

  const murIdsSelection = (): Id[] => clesSelection().filter((c) => c.type === 'mur').map((c) => c.id);

  const redresserSelection = (axe: 'auto' | 'horizontal' | 'vertical') => {
    const cmds = commandesRedresserMurs(projet, murIdsSelection(), axe);
    if (cmds.length === 0) props.onMessage?.(T.redresserRien);
    else onCommande({ type: 'lot', commandes: cmds });
  };

  const epaissirSelection = (epaisseurMm: number) => {
    const cmds: Commande[] = murIdsSelection().map((id) => ({ type: 'modifierMur', id, patch: { epaisseurMm } }));
    if (cmds.length > 0) onCommande({ type: 'lot', commandes: cmds });
  };

  const pivoterSelection = (sel: NonNullable<Selection>, quart: 1 | -1) => {
    if (sel.type === 'element') {
      const el = projet.elements[sel.id];
      if (el !== undefined) onCommande({ type: 'modifierElement', id: el.id, patch: { rotationDeg: el.rotationDeg + 90 * quart } });
    } else if (sel.type === 'escalier') {
      const esc = projet.escaliers[sel.id];
      if (esc !== undefined) onCommande({ type: 'modifierEscalier', id: esc.id, patch: { rotationDeg: esc.rotationDeg + 90 * quart } });
    }
  };

  /** Objets dont la référence tombe dans le rectangle (murs : entièrement dedans). */
  const objetsDansRectangle = (r: { a: Point; b: Point }): CleObjet[] => {
    const x0 = Math.min(r.a.x, r.b.x);
    const x1 = Math.max(r.a.x, r.b.x);
    const y0 = Math.min(r.a.y, r.b.y);
    const y1 = Math.max(r.a.y, r.b.y);
    const dedans = (q: Point) => q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1;
    const res: CleObjet[] = [];
    for (const m of Object.values(projet.murs)) if (m.etageId === etageId && dedans(m.a) && dedans(m.b)) res.push({ type: 'mur', id: m.id });
    for (const o of Object.values(projet.ouvertures)) {
      const m = projet.murs[o.murId];
      if (o.etageId === etageId && m !== undefined && dedans(geometrieOuverture(m, o).centre)) res.push({ type: 'ouverture', id: o.id });
    }
    for (const e of Object.values(projet.elements)) if (e.etageId === etageId && dedans(e.position)) res.push({ type: 'element', id: e.id });
    for (const e of Object.values(projet.escaliers)) if (e.etageId === etageId && dedans(e.position)) res.push({ type: 'escalier', id: e.id });
    return res;
  };

  const choisirObjets = (cles: CleObjet[]) => {
    if (cles.length === 1 && cles[0] !== undefined) {
      majMulti([]);
      onSelection({ type: cles[0].type, id: cles[0].id });
    } else {
      onSelection(null);
      majMulti(cles);
    }
  };

  const creerMur = (a: Point, b: Point): boolean => {
    if (longueurMur(a, b) < LONGUEUR_MIN_MM) return false;
    onCommande({
      type: 'ajouterMur',
      mur: { id: genererId('mur'), etageId, a: arrondi(a), b: arrondi(b), epaisseurMm: epaisseurNouveau },
    });
    return true;
  };

  const poserSymbole = (c: Curseur) => {
    if (symboleId === null) return;
    const sym = bibliotheque.get(symboleId);
    if (sym === undefined) return;
    const element: ElementPlan = {
      id: genererId('el'),
      etageId,
      symboleId,
      position: c.point,
      rotationDeg: c.rotationDeg,
      hauteurCm: sym.hauteurDefautCm,
      ...(c.murId !== undefined && { murId: c.murId }),
    };
    onCommande({ type: 'ajouterElement', element });
  };

  const poserFantome = (f: Fantome) => {
    if (f.kind === 'ouverture') {
      onCommande({ type: 'ajouterOuverture', ouverture: { ...f.ouverture, id: genererId('ouv') } });
    } else {
      onCommande({ type: 'ajouterEscalier', escalier: { ...f.escalier, id: genererId('esc') } });
    }
  };

  // ---- gestes ----
  const surPointeurBas = (e: PointerReact<SVGSVGElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    if (e.pointerType === 'pen') stylet.current = true;
    const s = local(e);
    pointeurs.current.set(e.pointerId, { ...s, type: e.pointerType });

    // Deux doigts : zoom + déplacement, quel que soit l'outil.
    if (pointeurs.current.size === 2) {
      const [a, b] = [...pointeurs.current.values()];
      if (a !== undefined && b !== undefined) {
        const g = geste.current;
        if (g?.type === 'mur' && g.creeDepart) setMurDepart(null);
        geste.current = { type: 'pincer', debut: { vue, a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y } } };
        majApercu(null);
        majApercuOuverture(null);
        majApercuEscalier(null);
        majCurseur(null);
        majFantome(null);
      }
      return;
    }
    if (pointeurs.current.size > 2) {
      geste.current = { type: 'ignorer' };
      return;
    }

    const navigationSeule = e.button === 1 || espace.current || (e.pointerType === 'touch' && stylet.current);
    if (navigationSeule) {
      geste.current = { type: 'pan', sx: s.x, sy: s.y, vue0: vue };
      return;
    }
    if (e.button === 2 && e.pointerType !== 'touch') {
      cibleDroite.current = outil === 'selection' ? { cle: cleDepuisCible(e.target), x: e.clientX, y: e.clientY, pos: monde(s) } : null;
      geste.current = { type: 'rectangle', sx: s.x, sy: s.y, origine: monde(s), deplace: false };
      return;
    }
    if (e.button !== 0) {
      geste.current = { type: 'ignorer' };
      return;
    }

    if (outil === 'selection') {
      const cibleBrute = e.target instanceof Element ? e.target : null;
      const m = monde(s);
      // Poignée de coin de la sélection multiple : on tire pour agrandir / réduire
      const poigneeEch = cibleBrute?.closest('[data-poignee-echelle]') ?? null;
      if (poigneeEch !== null && multiRef.current.length > 0) {
        const boite = boiteDuGroupe(projet, multiRef.current);
        const i = Number(poigneeEch.getAttribute('data-poignee-echelle'));
        if (boite !== null) {
          const xs = [boite.min.x, boite.max.x];
          const ys = [boite.min.y, boite.max.y];
          const coin = { x: xs[i % 2] ?? 0, y: ys[Math.floor(i / 2)] ?? 0 };
          const ancre = { x: xs[1 - (i % 2)] ?? 0, y: ys[1 - Math.floor(i / 2)] ?? 0 };
          if (Math.hypot(coin.x - ancre.x, coin.y - ancre.y) > 1) {
            geste.current = { type: 'echelle', ancre, coin, deplace: false };
            return;
          }
        }
      }
      // Poignée de rotation d'un symbole ou d'un escalier sélectionné
      const poigneeRot = cibleBrute?.closest('[data-poignee-rotation]') ?? null;
      if (poigneeRot !== null) {
        const [kind, id] = (poigneeRot.getAttribute('data-poignee-rotation') ?? '').split(':');
        const centre = kind === 'element' ? projet.elements[id ?? '']?.position : projet.escaliers[id ?? '']?.position;
        if ((kind === 'element' || kind === 'escalier') && id !== undefined && centre !== undefined) {
          geste.current = { type: 'tourner', kind, id, centre: { ...centre } };
          return;
        }
      }
      // Poignée d'extrémité d'un mur sélectionné
      const poigneeMur = cibleBrute?.closest('[data-mur-poignee]') ?? null;
      if (poigneeMur !== null) {
        const mid = poigneeMur.getAttribute('data-mur-id') ?? '';
        const mode = poigneeMur.getAttribute('data-mur-poignee') === 'b' ? 'b' : 'a';
        const mur = projet.murs[mid];
        if (mur !== undefined) {
          geste.current = { type: 'murEdit', id: mid, mode, origine: m, a0: { ...mur.a }, b0: { ...mur.b }, sx: s.x, sy: s.y, deplace: false };
          return;
        }
      }
      const cible = cibleBrute?.closest('[data-element-id], [data-ouverture-id], [data-escalier-id], [data-mur-id], [data-piece-id]') ?? null;
      const pieceId = cible?.getAttribute('data-piece-id') ?? null;
      const elId = cible?.getAttribute('data-element-id') ?? null;
      const ouvId = cible?.getAttribute('data-ouverture-id') ?? null;
      const escId = cible?.getAttribute('data-escalier-id') ?? null;
      const murId = cible?.getAttribute('data-mur-id') ?? null;
      const cle: CleObjet | null =
        elId !== null ? { type: 'element', id: elId }
        : ouvId !== null ? { type: 'ouverture', id: ouvId }
        : escId !== null ? { type: 'escalier', id: escId }
        : murId !== null ? { type: 'mur', id: murId }
        : null;

      // Appui long (doigt ou stylet) sur un objet : menu contextuel, sans déplacer l'objet
      if (cle !== null && e.pointerType !== 'mouse' && !modeRectangle) {
        const dx = e.clientX;
        const dy = e.clientY;
        const pid = e.pointerId;
        appuiLong.current = window.setTimeout(() => {
          appuiLong.current = null;
          const g = geste.current;
          const bouge = g !== null && 'deplace' in g && g.deplace;
          if (!pointeurs.current.has(pid) || g === null || g.type === 'pincer' || g.type === 'pan' || bouge) return;
          geste.current = { type: 'ignorer' };
          ouvrirMenuPlan(dx, dy, cle, m);
        }, 550);
      }
      // Maj / Ctrl / ⌘ + clic : ajoute ou retire l'objet de la sélection multiple
      if (cle !== null && (e.shiftKey || e.ctrlKey || e.metaKey || modeRectangle)) {
        const base = multiRef.current.length > 0 ? multiRef.current : selection !== null ? [{ type: selection.type, id: selection.id } as CleObjet] : [];
        const present = base.some((c) => memeCle(c, cle));
        choisirObjets(present ? base.filter((c) => !memeCle(c, cle)) : [...base, cle]);
        if (!present && base.length + 1 === 1) onSelection(cle);
        geste.current = { type: 'ignorer' };
        return;
      }
      // Glisser un objet déjà dans la sélection multiple : tout bouge ensemble
      if (cle !== null && multiRef.current.some((c) => memeCle(c, cle)) && cle.type !== 'ouverture') {
        geste.current = { type: 'groupe', origine: m, sx: s.x, sy: s.y, deplace: false };
        return;
      }
      // Mur courbe : un clic prend tout l'arc
      if (cle !== null && cle.type === 'mur') {
        const mur = projet.murs[cle.id];
        if (mur?.arcId !== undefined) {
          const groupe = Object.values(projet.murs)
            .filter((x) => x.arcId === mur.arcId && x.etageId === etageId)
            .map((x): CleObjet => ({ type: 'mur', id: x.id }));
          choisirObjets(groupe);
          geste.current = { type: 'groupe', origine: m, sx: s.x, sy: s.y, deplace: false };
          return;
        }
      }
      if (cle === null && pieceId !== null && !modeRectangle) {
        majMulti([]);
        onSelection({ type: 'piece', id: pieceId });
        const piece = projet.pieces[pieceId];
        const depart = piece?.etiquette ?? piece?.point;
        geste.current = depart !== undefined ? { type: 'etiquette', id: pieceId, origine: m, depart: { ...depart }, sx: s.x, sy: s.y, deplace: false } : { type: 'ignorer' };
        return;
      }
      if (cle === null && modeRectangle) {
        majMulti([]);
        onSelection(null);
        geste.current = { type: 'rectangle', sx: s.x, sy: s.y, origine: m, deplace: false };
        return;
      }
      majMulti([]);
      if (elId !== null) {
        const el = projet.elements[elId];
        onSelection({ type: 'element', id: elId });
        if (el !== undefined) {
          geste.current = { type: 'deplacer', id: elId, origine: m, positionDepart: { ...el.position }, sx: s.x, sy: s.y, deplace: false };
          return;
        }
      } else if (ouvId !== null) {
        const o = projet.ouvertures[ouvId];
        const mur = o !== undefined ? projet.murs[o.murId] : undefined;
        onSelection({ type: 'ouverture', id: ouvId });
        if (o !== undefined && mur !== undefined) {
          const t = mur.a;
          const longueur = longueurDuMur(mur) || 1;
          const centre = {
            x: t.x + ((mur.b.x - t.x) / longueur) * o.distanceMm,
            y: t.y + ((mur.b.y - t.y) / longueur) * o.distanceMm,
          };
          geste.current = { type: 'deplacerOuverture', id: ouvId, origine: m, centreDepart: centre, sx: s.x, sy: s.y, deplace: false };
          return;
        }
      } else if (escId !== null) {
        const esc = projet.escaliers[escId];
        onSelection({ type: 'escalier', id: escId });
        if (esc !== undefined) {
          geste.current = { type: 'deplacerEscalier', id: escId, origine: m, positionDepart: { ...esc.position }, sx: s.x, sy: s.y, deplace: false };
          return;
        }
      } else if (murId !== null) {
        const mur = projet.murs[murId];
        onSelection({ type: 'mur', id: murId });
        if (mur !== undefined) {
          geste.current = { type: 'murEdit', id: murId, mode: 'corps', origine: m, a0: { ...mur.a }, b0: { ...mur.b }, sx: s.x, sy: s.y, deplace: false };
          return;
        }
      } else {
        onSelection(null);
      }
      geste.current = { type: 'pan', sx: s.x, sy: s.y, vue0: vue };
      return;
    }

    if (outil === 'lier') {
      const cible = e.target instanceof Element ? e.target.closest('[data-element-id]') : null;
      const elId = cible?.getAttribute('data-element-id') ?? null;
      if (elId === null) {
        setLienDepart(null);
        geste.current = { type: 'pan', sx: s.x, sy: s.y, vue0: vue };
        return;
      }
      geste.current = { type: 'ignorer' };
      if (lienDepart === null || lienDepart === elId) {
        setLienDepart(lienDepart === elId ? null : elId);
        return;
      }
      const roleDe = (id: Id) => bibliotheque.get(projet.elements[id]?.symboleId ?? '')?.unifilaire?.role ?? 'charge';
      const r1 = roleDe(lienDepart);
      const r2 = roleDe(elId);
      if (r1 === r2) {
        props.onMessage?.(T.lierMemeRole);
        setLienDepart(elId);
        return;
      }
      onCommande({
        type: 'lierElements',
        commandeId: r1 === 'commande' ? lienDepart : elId,
        chargeId: r1 === 'commande' ? elId : lienDepart,
      });
      setLienDepart(null);
      return;
    }

    if (outil === 'arc') {
      const m = aimanter(monde(s), e.pointerType, null);
      const suite = [...arcPts, m.point];
      if (suite.length < 3) {
        setArcPts(suite);
      } else {
        const [p1, p2, p3] = suite as [Point, Point, Point];
        // p1 = début, p2 = fin, p3 = point de la courbe (l'arc passe par p3)
        const cmds = commandesMursArc(etageId, p1, p3, p2, epaisseurNouveau);
        if (cmds.length > 0) onCommande({ type: 'lot', commandes: cmds });
        setArcPts([]);
      }
      majCurseur({ point: m.point, accroche: m.accroche, ortho: false, rotationDeg: 0 });
      geste.current = { type: 'ignorer' };
      return;
    }

    if (outil === 'mur') {
      const m = aimanter(monde(s), e.pointerType, murDepart);
      if (murDepart === null) {
        setMurDepart(m.point);
        geste.current = { type: 'mur', sx: s.x, sy: s.y, creeDepart: true };
      } else {
        creerMur(murDepart, m.point);
        setMurDepart(m.point);
        geste.current = { type: 'mur', sx: s.x, sy: s.y, creeDepart: false };
      }
      majCurseur({ point: m.point, accroche: m.accroche, ortho: m.ortho, rotationDeg: 0 });
      return;
    }

    if (outil === 'symbole' && symboleId !== null) {
      geste.current = { type: 'poser' };
      majCurseur(calculerPose(monde(s), e.pointerType));
      return;
    }

    if (estOutilFantome(outil)) {
      geste.current = { type: 'poser' };
      majFantome(calculerFantome(monde(s), e.pointerType));
      return;
    }
    geste.current = { type: 'ignorer' };
  };

  const surPointeurMouvement = (e: PointerReact<SVGSVGElement>) => {
    const s = local(e);
    if (pointeurs.current.has(e.pointerId)) pointeurs.current.set(e.pointerId, { ...s, type: e.pointerType });
    const g = geste.current;

    if (g?.type === 'pincer') {
      const [a, b] = [...pointeurs.current.values()];
      if (a !== undefined && b !== undefined) setVue(pincer(g.debut, a, b));
      return;
    }
    if (g?.type === 'pan') {
      setVue({ ...g.vue0, tx: g.vue0.tx + s.x - g.sx, ty: g.vue0.ty + s.y - g.sy });
      return;
    }
    if (g?.type === 'ignorer') return;

    if (g?.type === 'etiquette') {
      if (!g.deplace && Math.hypot(s.x - g.sx, s.y - g.sy) < 6) return;
      g.deplace = true;
      const m = monde(s);
      const position = { x: Math.round(g.depart.x + m.x - g.origine.x), y: Math.round(g.depart.y + m.y - g.origine.y) };
      etiquetteRef.current = { id: g.id, position };
      setApercuEtiquette({ id: g.id, position });
      return;
    }

    if (g?.type === 'rectangle') {
      if (!g.deplace && Math.hypot(s.x - g.sx, s.y - g.sy) < 6) return;
      g.deplace = true;
      setRectangle({ a: g.origine, b: monde(s) });
      return;
    }

    if (g?.type === 'murEdit') {
      if (!g.deplace && Math.hypot(s.x - g.sx, s.y - g.sy) < 6) return;
      g.deplace = true;
      const m = monde(s);
      let a = g.a0;
      let b = g.b0;
      if (g.mode === 'corps') {
        const dx = m.x - g.origine.x;
        const dy = m.y - g.origine.y;
        a = sansMagnetisme({ x: g.a0.x + dx, y: g.a0.y + dy });
        b = { x: a.x + (g.b0.x - g.a0.x), y: a.y + (g.b0.y - g.a0.y) };
      } else if (g.mode === 'a') {
        a = arrondi(aimanter(m, e.pointerType, g.b0).point);
      } else {
        b = arrondi(aimanter(m, e.pointerType, g.a0).point);
      }
      if (longueurMur(a, b) < LONGUEUR_MIN_MM) return;
      majPlan((coinsLies ? commandesDeplacerMurLie : commandesDeplacerMur)(projet, g.id, a, b));
      return;
    }

    if (g?.type === 'groupe') {
      if (!g.deplace && Math.hypot(s.x - g.sx, s.y - g.sy) < 6) return;
      g.deplace = true;
      const m = monde(s);
      const pas = pasGrille ?? 1;
      const dx = Math.round((m.x - g.origine.x) / pas) * pas;
      const dy = Math.round((m.y - g.origine.y) / pas) * pas;
      majPlan(commandesTransformerGroupe(projet, multiRef.current, (q) => ({ x: q.x + dx, y: q.y + dy }), 0));
      return;
    }

    if (g?.type === 'echelle') {
      const m = monde(s);
      const vx = g.coin.x - g.ancre.x;
      const vy = g.coin.y - g.ancre.y;
      const brut = ((m.x - g.ancre.x) * vx + (m.y - g.ancre.y) * vy) / (vx * vx + vy * vy);
      const k = Math.min(20, Math.max(0.05, Math.round(brut * 100) / 100));
      g.deplace = true;
      majPlan(commandesTransformerGroupe(projet, multiRef.current, homothetie(g.ancre, k), 0, k));
      return;
    }

    if (g?.type === 'tourner') {
      const m = monde(s);
      const brut = (Math.atan2(m.y - g.centre.y, m.x - g.centre.x) * 180) / Math.PI + 90;
      const angle = Math.round(brut / PAS_ROTATION_DEG) * PAS_ROTATION_DEG;
      if (g.kind === 'element') {
        const el = projet.elements[g.id];
        if (el !== undefined) majApercu({ id: g.id, position: el.position, murId: el.murId ?? null, rotationDeg: angle });
      } else {
        const esc = projet.escaliers[g.id];
        if (esc !== undefined) majApercuEscalier({ ...esc, rotationDeg: angle });
      }
      return;
    }

    if (g?.type === 'deplacer') {
      if (!g.deplace && Math.hypot(s.x - g.sx, s.y - g.sy) < 6) return;
      g.deplace = true;
      const m = monde(s);
      const cible = { x: g.positionDepart.x + (m.x - g.origine.x), y: g.positionDepart.y + (m.y - g.origine.y) };
      const el = projet.elements[g.id];
      if (el === undefined) return;
      const symEl = bibliotheque.get(el.symboleId);
      const pose = symEl !== undefined ? poserContreMur(projet, etageId, cible, Math.max(300, 24 / vue.k), symEl) : null;
      if (pose !== null) {
        majApercu({ id: g.id, position: pose.point, murId: pose.murId, rotationDeg: pose.rotationDeg });
      } else {
        majApercu({ id: g.id, position: sansMagnetisme(cible), murId: null, rotationDeg: el.rotationDeg });
      }
      return;
    }

    if (g?.type === 'deplacerOuverture') {
      if (!g.deplace && Math.hypot(s.x - g.sx, s.y - g.sy) < 6) return;
      g.deplace = true;
      const o = projet.ouvertures[g.id];
      if (o === undefined) return;
      const m = monde(s);
      const cible = { x: g.centreDepart.x + (m.x - g.origine.x), y: g.centreDepart.y + (m.y - g.origine.y) };
      const pose = poserOuverture(projet, etageId, cible, Math.max(400, 28 / vue.k), o.largeurMm);
      if (pose !== null) {
        // Le long du même mur, la porte garde son sens d'ouverture ; sur un autre mur, elle prend le côté pointé.
        majApercuOuverture({ ...o, murId: pose.murId, distanceMm: pose.distanceMm, cote: pose.murId === o.murId ? o.cote : pose.cote });
      }
      return;
    }

    if (g?.type === 'deplacerEscalier') {
      if (!g.deplace && Math.hypot(s.x - g.sx, s.y - g.sy) < 6) return;
      g.deplace = true;
      const esc = projet.escaliers[g.id];
      if (esc === undefined) return;
      const m = monde(s);
      const cible = { x: g.positionDepart.x + (m.x - g.origine.x), y: g.positionDepart.y + (m.y - g.origine.y) };
      majApercuEscalier({ ...esc, position: sansMagnetisme(cible) });
      return;
    }

    // Survol (souris, stylet) ou doigt posé pendant un tracé : aperçu de ce qui sera créé.
    if (e.pointerType === 'touch' && g === null) return;
    if (e.pointerType !== 'touch') pointeurMonde.current = monde(s);
    if (outil === 'arc') {
      const m = aimanter(monde(s), e.pointerType, null);
      majCurseur({ point: m.point, accroche: m.accroche, ortho: false, rotationDeg: 0 });
    } else if (outil === 'mur') {
      const m = aimanter(monde(s), e.pointerType, murDepart);
      majCurseur({ point: m.point, accroche: m.accroche, ortho: m.ortho, rotationDeg: 0 });
    } else if (outil === 'symbole' && symboleId !== null) {
      majCurseur(calculerPose(monde(s), e.pointerType));
    } else if (estOutilFantome(outil)) {
      majFantome(calculerFantome(monde(s), e.pointerType));
    }
  };

  const finDeGeste = (e: PointerReact<SVGSVGElement>, annule: boolean) => {
    const g = geste.current;
    const s = local(e);
    pointeurs.current.delete(e.pointerId);
    if (appuiLong.current !== null) {
      window.clearTimeout(appuiLong.current);
      appuiLong.current = null;
    }
    if (g === null) return;
    const restants = pointeurs.current.size;

    if (g.type === 'ignorer') {
      if (restants === 0) geste.current = null;
      return;
    }
    if (g.type === 'pincer') {
      geste.current = restants > 0 ? { type: 'ignorer' } : null;
      return;
    }

    if (g.type === 'etiquette') {
      const a = etiquetteRef.current;
      etiquetteRef.current = null;
      setApercuEtiquette(null);
      if (!annule && g.deplace && a !== null) onCommande({ type: 'deplacerEtiquettePiece', id: a.id, position: a.position });
      geste.current = null;
      return;
    }
    if (g.type === 'rectangle') {
      setRectangle(null);
      if (!annule && g.deplace) {
        const m = monde(s);
        choisirObjets(objetsDansRectangle({ a: g.origine, b: m }));
      } else if (!annule) {
        terminerMur();
        const d = cibleDroite.current;
        if (e.button === 2 && d !== null) ouvrirMenuPlan(d.x, d.y, d.cle, d.pos);
      }
      cibleDroite.current = null;
      geste.current = null;
      return;
    }
    if (g.type === 'murEdit' || g.type === 'groupe' || g.type === 'echelle') {
      const cmds = planRef.current;
      majPlan(null);
      if (!annule && g.deplace && cmds !== null && cmds.length > 0) {
        onCommande(cmds.length === 1 && cmds[0] !== undefined ? cmds[0] : { type: 'lot', commandes: cmds });
      }
      geste.current = null;
      return;
    }
    if (g.type === 'tourner') {
      const a = apercuRef.current;
      const esc = apercuEscalierRef.current;
      majApercu(null);
      majApercuEscalier(null);
      if (!annule) {
        if (g.kind === 'element' && a !== null) onCommande({ type: 'modifierElement', id: a.id, patch: { rotationDeg: a.rotationDeg } });
        if (g.kind === 'escalier' && esc !== null) onCommande({ type: 'modifierEscalier', id: esc.id, patch: { rotationDeg: esc.rotationDeg } });
      }
      geste.current = null;
      return;
    }

    if (!annule) {
      if (g.type === 'mur' && g.creeDepart && murDepart !== null) {
        if (Math.hypot(s.x - g.sx, s.y - g.sy) > SEUIL_GLISSEMENT_PX) {
          const m = aimanter(monde(s), e.pointerType, murDepart);
          if (creerMur(murDepart, m.point)) setMurDepart(m.point);
        }
      } else if (g.type === 'poser') {
        if (outil === 'symbole') {
          const c = e.pointerType === 'touch' ? calculerPose(monde(s), 'touch') : curseurRef.current;
          if (c !== null) poserSymbole(c);
        } else {
          const f = e.pointerType === 'touch' ? calculerFantome(monde(s), 'touch') : fantomeRef.current;
          if (f !== null) poserFantome(f);
        }
      } else if (g.type === 'deplacer' && g.deplace) {
        const a = apercuRef.current;
        if (a !== null) {
          onCommande({ type: 'deplacerElement', id: a.id, position: a.position, murId: a.murId, rotationDeg: a.rotationDeg });
        }
      } else if (g.type === 'deplacerOuverture' && g.deplace) {
        const o = apercuOuvertureRef.current;
        if (o !== null) {
          onCommande({ type: 'deplacerOuverture', id: o.id, distanceMm: o.distanceMm, murId: o.murId, cote: o.cote });
        }
      } else if (g.type === 'deplacerEscalier' && g.deplace) {
        const esc = apercuEscalierRef.current;
        if (esc !== null) onCommande({ type: 'deplacerEscalier', id: esc.id, position: esc.position });
      }
    }
    if (g.type === 'deplacer') majApercu(null);
    if (g.type === 'deplacerOuverture') majApercuOuverture(null);
    if (g.type === 'deplacerEscalier') majApercuEscalier(null);
    if (e.pointerType === 'touch') {
      if (outil === 'symbole') majCurseur(null);
      if (estOutilFantome(outil)) majFantome(null);
    }
    geste.current = null;
  };

  const terminerMur = () => {
    setMurDepart(null);
    majCurseur(null);
  };

  // ---- rendu ----
  const x0 = -vue.tx / vue.k;
  const y0 = -vue.ty / vue.k;
  const lg = taille.w / vue.k;
  const ht = taille.h / vue.k;
  const pasMineur = 100 * vue.k >= 7;
  const pasMajeur = 1000 * vue.k >= 12 ? 1000 : 10000;

  // Pendant un déplacement de mur ou de groupe, tout s'affiche dans l'état d'après (aperçu)
  const Pa = apercuProjet ?? projet;
  const murs = useMemo(() => Object.values(Pa.murs).filter((m) => m.etageId === etageId), [Pa.murs, etageId]);
  const etageFantome = useMemo(() => {
    const ids = Object.keys(Pa.etages);
    const i = ids.indexOf(etageId);
    return ids.length > 1 ? (ids[i - 1] ?? ids[i + 1]) : undefined;
  }, [Pa.etages, etageId]);
  const elements = useMemo(
    () => Object.values(Pa.elements).filter((el) => el.etageId === etageId),
    [Pa.elements, etageId],
  );
  const ouvertures = useMemo(
    () => Object.values(Pa.ouvertures).filter((o) => o.etageId === etageId),
    [Pa.ouvertures, etageId],
  );
  const etiquettes = useMemo(() => etiquettesElements(projet), [projet]);
  const liens = useMemo(() => liensCommande(projet, bibliotheque), [projet]);
  const nbAPlacer = useMemo(() => elementsAPlacer(projet, etageId).length, [projet, etageId]);
  const escaliers = useMemo(
    () => Object.values(Pa.escaliers).filter((e) => e.etageId === etageId),
    [Pa.escaliers, etageId],
  );

  const police = 13 / vue.k;
  const murFantome = fantome?.kind === 'ouverture' ? projet.murs[fantome.ouverture.murId] : undefined;
  const apercuMur =
    outil === 'mur' && murDepart !== null && curseur !== null ? { a: murDepart, b: curseur.point } : null;
  const estSelectionne = (type: TypeSelection, id: Id) =>
    (selection?.type === type && selection.id === id) || multi.some((c) => c.type === type && c.id === id);
  const murSel = selection?.type === 'mur' ? Pa.murs[selection.id] : undefined;
  const elementSel = selection?.type === 'element' ? Pa.elements[selection.id] : undefined;
  const escalierSel = selection?.type === 'escalier' ? Pa.escaliers[selection.id] : undefined;

  return (
    <div className={`zone-plan outil-${outil}`} ref={conteneur}>
      <svg
        ref={svgRef}
        className="plan"
        width={taille.w}
        height={taille.h}
        onPointerDown={surPointeurBas}
        onPointerMove={surPointeurMouvement}
        onPointerUp={(e) => finDeGeste(e, false)}
        onPointerCancel={(e) => finDeGeste(e, true)}
        onPointerLeave={(e) => {
          if (e.pointerType !== 'touch' && geste.current === null) {
            majCurseur(null);
            majFantome(null);
          }
        }}
        onDoubleClick={terminerMur}
        onContextMenu={(e) => {
          e.preventDefault();
          terminerMur();
        }}
      >
        <defs>
          <pattern id="grille-mineure" width={100} height={100} patternUnits="userSpaceOnUse">
            <path d="M100 0H0V100" className="grille-trait mineur" vectorEffect="non-scaling-stroke" />
          </pattern>
          <pattern id="grille-majeure" width={pasMajeur} height={pasMajeur} patternUnits="userSpaceOnUse">
            <path d={`M${pasMajeur} 0H0V${pasMajeur}`} className="grille-trait majeur" vectorEffect="non-scaling-stroke" />
          </pattern>
        </defs>

        <g transform={`translate(${vue.tx} ${vue.ty}) scale(${vue.k})`}>
          {taille.w > 0 && (
            <>
              {pasMineur && <rect x={x0} y={y0} width={lg} height={ht} fill="url(#grille-mineure)" />}
              <rect x={x0} y={y0} width={lg} height={ht} fill="url(#grille-majeure)" />
            </>
          )}

          {/* Escaliers (sous les murs) */}
          <PiecesSvg projet={Pa} etageId={etageId} k={vue.k} selectionnee={selection?.type === 'piece' ? selection.id : null} interactif={outil === 'selection'} apercu={apercuEtiquette} />

          {escaliers.map((e) => (
            <EscalierSvg
              key={e.id}
              escalier={apercuEscalier?.id === e.id ? apercuEscalier : e}
              selectionne={estSelectionne('escalier', e.id)}
              cible
            />
          ))}

          {/* Étage voisin en filigrane (repère pour superposer les niveaux) */}
          {etageFantome !== undefined &&
            Object.values(Pa.murs)
              .filter((m) => m.etageId === etageFantome)
              .map((m) => (
                <line key={m.id} x1={m.a.x} y1={m.a.y} x2={m.b.x} y2={m.b.y} className="mur-fantome" strokeWidth={m.epaisseurMm} pointerEvents="none" data-fantome />
              ))}

          {/* Murs */}
          {murs.map((m) => {
            const sel = estSelectionne('mur', m.id);
            const epaisseur = Math.max(m.epaisseurMm, 3 / vue.k);
            return (
              <g key={m.id}>
                <polygon
                  points={contourMur(murs, m, (x) => Math.max(x.epaisseurMm, 3 / vue.k)).map((q) => `${q.x},${q.y}`).join(' ')}
                  className={sel ? 'mur-poly selectionne' : 'mur-poly'}
                  pointerEvents="none"
                />
                <line x1={m.a.x} y1={m.a.y} x2={m.b.x} y2={m.b.y} className={sel ? 'mur mur-axe selectionne' : 'mur mur-axe'} strokeWidth={epaisseur} />
                <line
                  data-mur-id={m.id}
                  x1={m.a.x}
                  y1={m.a.y}
                  x2={m.b.x}
                  y2={m.b.y}
                  className="mur-cible"
                  strokeWidth={Math.max(epaisseur, 22 / vue.k)}
                />
                {sel && (
                  <text x={(m.a.x + m.b.x) / 2} y={(m.a.y + m.b.y) / 2 - epaisseur} fontSize={police} className="etiquette" textAnchor="middle">
                    {formaterLongueur(longueurMur(m.a, m.b))}
                  </text>
                )}
              </g>
            );
          })}

          {/* Portes et fenêtres (percées dans les murs) */}
          {ouvertures.map((o0) => {
            const o = apercuOuverture?.id === o0.id ? apercuOuverture : o0;
            const mur = Pa.murs[o.murId];
            if (mur === undefined) return null;
            return (
              <OuvertureSvg key={o0.id} mur={mur} ouverture={o} k={vue.k} selectionne={estSelectionne('ouverture', o0.id)} cible />
            );
          })}

          {/* Liens interrupteur → lampe (même ligne du circuit) */}
          {liens.map((l) => {
            const de = Pa.elements[l.commandeId];
            const vers = Pa.elements[l.chargeId];
            if (de === undefined || vers === undefined || de.etageId !== etageId) return null;
            const a = apercu?.id === de.id ? apercu.position : de.position;
            const b = apercu?.id === vers.id ? apercu.position : vers.position;
            return (
              <line
                key={`${l.commandeId}-${l.chargeId}`}
                className="lien-commande"
                data-lien={`${l.commandeId}:${l.chargeId}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                stroke={couleurCircuit(projet, l.circuitId) ?? '#666'}
                vectorEffect="non-scaling-stroke"
                pointerEvents="none"
              />
            );
          })}

          {/* Symboles */}
          {elements.map((el) => {
            const a = apercu?.id === el.id ? apercu : null;
            return (
              <SymbolePose
                key={el.id}
                symboleId={el.symboleId}
                position={a?.position ?? el.position}
                rotationDeg={a?.rotationDeg ?? el.rotationDeg}
                k={vue.k}
                elementId={el.id}
                selectionne={estSelectionne('element', el.id) || lienDepart === el.id}
                couleur={couleurCircuit(projet, el.circuitId)}
                aPlacer={el.aPlacer === true}
              />
            );
          })}

          {/* Étiquettes « lettre du circuit + numéro de ligne » */}
          {elements.map((el) => {
            const e = etiquettes.get(el.id);
            if (e === undefined) return null;
            const pos = apercu?.id === el.id ? apercu.position : el.position;
            return (
              <text key={el.id} x={pos.x + 90} y={pos.y + 190} fontSize={Math.max(110, 11 / vue.k)} className="etiquette-element" pointerEvents="none">
                {e}
              </text>
            );
          })}

          {/* Aperçu du mur en cours */}
          {apercuMur !== null && (
            <g className="apercu-mur" pointerEvents="none">
              <line x1={apercuMur.a.x} y1={apercuMur.a.y} x2={apercuMur.b.x} y2={apercuMur.b.y} strokeWidth={epaisseurNouveau} />
              <text
                x={(apercuMur.a.x + apercuMur.b.x) / 2}
                y={(apercuMur.a.y + apercuMur.b.y) / 2 - epaisseurNouveau}
                fontSize={police}
                className="etiquette"
                textAnchor="middle"
              >
                {formaterLongueur(longueurMur(apercuMur.a, apercuMur.b))}
                {curseur?.ortho ? ' ⟂' : ''}
              </text>
            </g>
          )}
          {/* Aperçu de l'arc : droite jusqu'à la fin, puis courbe par le point visé */}
          {outil === 'arc' && arcPts.length > 0 && curseur !== null && (
            <g className="apercu-mur" pointerEvents="none">
              {arcPts.length === 1 && <line x1={arcPts[0]!.x} y1={arcPts[0]!.y} x2={curseur.point.x} y2={curseur.point.y} strokeWidth={epaisseurNouveau} />}
              {arcPts.length === 2 && (
                <polyline
                  points={pointsArc(arcPts[0]!, curseur.point, arcPts[1]!).map((q) => `${q.x},${q.y}`).join(' ')}
                  fill="none"
                  strokeWidth={epaisseurNouveau}
                />
              )}
              {arcPts.map((q, i) => (
                <circle key={i} cx={q.x} cy={q.y} r={6 / vue.k} className="point-depart" />
              ))}
            </g>
          )}
          {outil === 'mur' && murDepart !== null && (
            <circle cx={murDepart.x} cy={murDepart.y} r={6 / vue.k} className="point-depart" pointerEvents="none" />
          )}

          {/* Symbole fantôme avant la pose */}
          {outil === 'symbole' && symboleId !== null && curseur !== null && (
            <g opacity={0.6} pointerEvents="none">
              <SymbolePose symboleId={symboleId} position={curseur.point} rotationDeg={curseur.rotationDeg} k={vue.k} />
            </g>
          )}

          {/* Porte, fenêtre ou escalier fantôme */}
          {fantome !== null && (
            <g opacity={0.65} pointerEvents="none">
              {fantome.kind === 'escalier' ? (
                <EscalierSvg escalier={fantome.escalier} />
              ) : (
                murFantome !== undefined && <OuvertureSvg mur={murFantome} ouverture={fantome.ouverture} k={vue.k} />
              )}
            </g>
          )}

          {/* Poignées du mur sélectionné : déplacer ou allonger chaque extrémité */}
          {murSel !== undefined && outil === 'selection' && (
            <g className="poignees-mur">
              {(['a', 'b'] as const).map((q) => (
                <circle
                  key={q}
                  data-mur-id={murSel.id}
                  data-mur-poignee={q}
                  cx={murSel[q].x}
                  cy={murSel[q].y}
                  r={9 / vue.k}
                  className="poignee-mur"
                  vectorEffect="non-scaling-stroke"
                />
              ))}
            </g>
          )}

          {/* Poignées de coin de la sélection multiple : agrandir / réduire */}
          {outil === 'selection' &&
            multi.length > 0 &&
            (() => {
              const b = boiteDuGroupe(projet, multi);
              if (b === null) return null;
              const xs = [b.min.x, b.max.x];
              const ys = [b.min.y, b.max.y];
              return (
                <g data-zone="plan-echelle">
                  <rect x={b.min.x} y={b.min.y} width={b.max.x - b.min.x} height={b.max.y - b.min.y} className="cadre-echelle" vectorEffect="non-scaling-stroke" pointerEvents="none" />
                  {[0, 1, 2, 3].map((i) => (
                    <rect
                      key={i}
                      data-poignee-echelle={i}
                      x={(xs[i % 2] ?? 0) - 7 / vue.k}
                      y={(ys[Math.floor(i / 2)] ?? 0) - 7 / vue.k}
                      width={14 / vue.k}
                      height={14 / vue.k}
                      className="poignee-echelle"
                      vectorEffect="non-scaling-stroke"
                    />
                  ))}
                </g>
              );
            })()}

          {/* Poignée de rotation du symbole ou de l'escalier sélectionné */}
          {outil === 'selection' && elementSel !== undefined && (
            <PoigneeRotation
              id={`element:${elementSel.id}`}
              position={apercu?.id === elementSel.id ? apercu.position : elementSel.position}
              rotationDeg={apercu?.id === elementSel.id ? apercu.rotationDeg : elementSel.rotationDeg}
              rayon={Math.max(...Object.values(bibliotheque.get(elementSel.symboleId)?.tailleMm ?? { w: 200, h: 200 })) / 2 * 1.25}
              k={vue.k}
            />
          )}
          {outil === 'selection' && escalierSel !== undefined && (
            <PoigneeRotation
              id={`escalier:${escalierSel.id}`}
              position={escalierSel.position}
              rotationDeg={apercuEscalier?.id === escalierSel.id ? apercuEscalier.rotationDeg : escalierSel.rotationDeg}
              rayon={escalierSel.forme === 'colimacon' ? escalierSel.largeurMm / 2 : escalierSel.longueurMm / 2}
              k={vue.k}
            />
          )}

          {/* Rectangle de sélection (clic droit + glisser) */}
          {rectangle !== null && (
            <rect
              className="rect-selection"
              x={Math.min(rectangle.a.x, rectangle.b.x)}
              y={Math.min(rectangle.a.y, rectangle.b.y)}
              width={Math.abs(rectangle.b.x - rectangle.a.x)}
              height={Math.abs(rectangle.b.y - rectangle.a.y)}
              vectorEffect="non-scaling-stroke"
              pointerEvents="none"
            />
          )}

          {/* Repère d'accrochage */}
          {curseur !== null && (outil === 'mur' || outil === 'symbole') && curseur.accroche !== null && (
            <g pointerEvents="none" className="repere-accroche">
              {curseur.accroche.cible.type === 'extremite_mur' && (
                <rect x={curseur.point.x - 9 / vue.k} y={curseur.point.y - 9 / vue.k} width={18 / vue.k} height={18 / vue.k} className="repere-forme" />
              )}
              {curseur.accroche.cible.type === 'mur' && (
                <polygon points={`${curseur.point.x},${curseur.point.y - 10 / vue.k} ${curseur.point.x + 9 / vue.k},${curseur.point.y + 7 / vue.k} ${curseur.point.x - 9 / vue.k},${curseur.point.y + 7 / vue.k}`} className="repere-forme" />
              )}
              {curseur.accroche.cible.type === 'symbole' && <circle cx={curseur.point.x} cy={curseur.point.y} r={11 / vue.k} className="repere-forme" />}
              <text x={curseur.point.x + 14 / vue.k} y={curseur.point.y - 12 / vue.k} fontSize={police} className="repere-texte">
                {curseur.accroche.cible.type === 'extremite_mur' ? T.accrocheExtremite : curseur.accroche.cible.type === 'mur' ? T.accrocheMur : T.accrocheSymbole}
              </text>
            </g>
          )}
          {outil === 'mur' && murDepart !== null && curseur?.ortho === true && (
            <line x1={murDepart.x} y1={murDepart.y} x2={curseur.point.x} y2={curseur.point.y} className="repere-ortho" pointerEvents="none" />
          )}
          {curseur !== null && (outil === 'mur' || outil === 'symbole') && (
            <circle
              cx={curseur.point.x}
              cy={curseur.point.y}
              r={(curseur.accroche !== null || curseur.murId !== undefined ? 8 : 4) / vue.k}
              className={curseur.accroche !== null || curseur.murId !== undefined ? 'repere accroche' : 'repere'}
              pointerEvents="none"
            />
          )}
        </g>
      </svg>

      {outil === 'mur' && murDepart !== null && (
        <form
          className="saisie-longueur"
          data-zone="saisie-longueur"
          onSubmit={(e) => {
            e.preventDefault();
            validerLongueur();
          }}
        >
          <label>
            {T.longueurTapee}
            <input ref={champLongueur} type="text" inputMode="decimal" autoComplete="off" data-champ="longueur-murs" placeholder={T.longueurPlaceholder} value={saisieLongueur} onChange={(e) => setSaisieLongueur(e.currentTarget.value)} />
          </label>
          <button type="submit" data-action="longueur-valider">OK</button>
        </form>
      )}
      {panneauModeles && courant !== undefined && (
        <div className="panneau-modeles" data-zone="panneau-modeles" role="dialog" aria-label={T.modelesTitre}>
          <div className="panneau-modeles-entete">
            <strong>{T.modelesTitre}</strong>
            <button type="button" aria-label={T.fermer} onClick={() => setPanneauModeles(false)}>×</button>
          </div>
          <div className="modeles-liste">
            {tousModeles.map((m) => (
              <button key={m.cle} type="button" data-modele={m.cle} aria-pressed={m.cle === courant.cle} onClick={() => choisirModele(m.cle)}>
                {m.nom}
              </button>
            ))}
          </div>
          {courant.perso === undefined ? (
            <div className="modeles-dim">
              <label>
                {T.modeleLargeur}
                <input type="text" inputMode="decimal" data-champ="modele-largeur" value={dimModele.l} placeholder={String(courant.largeurMm / 1000).replace('.', ',')} onChange={(e) => setDimModele((d) => ({ ...d, l: e.currentTarget.value }))} />
              </label>
              <label>
                {T.modeleProfondeur}
                <input type="text" inputMode="decimal" data-champ="modele-profondeur" value={dimModele.p} placeholder={String(courant.profondeurMm / 1000).replace('.', ',')} onChange={(e) => setDimModele((d) => ({ ...d, p: e.currentTarget.value }))} />
              </label>
              <span className="aide">m</span>
            </div>
          ) : (
            <p className="aide" data-zone="modele-taille">
              {(courant.largeurMm / 1000).toLocaleString('fr-BE')} × {(courant.profondeurMm / 1000).toLocaleString('fr-BE')} m — {T.modelePersoAide}
            </p>
          )}
          <p className="aide">{T.modeleAide}</p>
          <button type="button" className="modeles-inserer" data-action="modele-inserer" onClick={inserer}>
            {T.modeleInserer}
          </button>
          <details className="modeles-edition" data-zone="modele-edition">
            <summary>{T.modeleModifier}</summary>
            <p className="aide">{T.modeleModifierAide}</p>
            <input type="text" data-champ="modele-nom" value={nomModele} placeholder={T.modeleNomPlaceholder} onChange={(e) => setNomModele(e.currentTarget.value)} />
            <div className="modeles-boutons">
              <button type="button" data-action="modele-enregistrer" onClick={() => enregistrerModele(false)}>{T.modeleEnregistrerNouveau}</button>
              <button type="button" data-action="modele-remplacer" onClick={() => enregistrerModele(true)}>{T.modeleRemplacer} « {courant.nom} »</button>
              {courant.perso !== undefined && (
                <button type="button" className="danger" data-action="modele-supprimer" onClick={supprimerModele}>
                  {courant.perso.remplace !== undefined ? T.modeleRetablir : T.modeleSupprimer}
                </button>
              )}
            </div>
          </details>
        </div>
      )}
      <div className="commandes-vue">
        <button type="button" aria-label={T.zoomPlus} title={T.zoomPlus} onClick={() => setVue((v) => zoomerAutour(v, taille.w / 2, taille.h / 2, 1.4))}>
          <Icone nom="plus" />
        </button>
        <button type="button" aria-label={T.zoomMoins} title={T.zoomMoins} onClick={() => setVue((v) => zoomerAutour(v, taille.w / 2, taille.h / 2, 1 / 1.4))}>
          <Icone nom="moins" />
        </button>
        <button
          type="button"
          data-action="plan-rectangle"
          aria-pressed={modeRectangle}
          aria-label={T.rectangleSelection}
          title={T.rectangleSelection}
          onClick={() => setModeRectangle((v) => !v)}
        >
          <Icone nom="rectangle" />
        </button>
        <button type="button" data-action="plan-modeles" aria-pressed={panneauModeles} aria-label={T.modelesTitre} title={T.modelesTitre} onClick={() => { setPanneauModeles((v) => !v); if (dimModele.l === '' && courant !== undefined) choisirModele(courant.cle); }}>
          <Icone nom="piece" />
        </button>
        <button type="button" data-action="plan-coins-lies" aria-pressed={coinsLies} aria-label={T.coinsLies} title={coinsLies ? T.coinsLiesAide : T.coinsLibresAide} onClick={() => setCoinsLies(!coinsLies)}>
          <Icone nom="lien" />
        </button>
        <button type="button" data-action="plan-copier" aria-label={T.copier} title={`${T.copier} (Ctrl+C)`} onClick={copierSelection}>
          <Icone nom="copier" />
        </button>
        <button type="button" data-action="plan-coller" aria-label={T.coller} title={`${T.coller} (Ctrl+V)`} disabled={nbCopies === 0} onClick={collerSelection}>
          <Icone nom="coller" />
        </button>
        <button type="button" aria-label={T.ajuster} title={T.ajuster} onClick={() => setVue(ajusterA(boiteDuContenu(projet, etageId), taille.w, taille.h))}>
          <Icone nom="ajuster" />
        </button>
      </div>

      {multi.length > 0 && (
        <div className="bandeau-plan bandeau-multi" role="status" data-zone="plan-multi">
          <strong>{multi.length}</strong> {T.multiTitre}
          <button type="button" data-action="plan-multi-pivoter-gauche" title={T.pivoterGauche} aria-label={T.pivoterGauche} onClick={() => pivoterMulti(-1)}>
            ↺
          </button>
          <button type="button" data-action="plan-multi-pivoter-droite" title={T.pivoterDroite} aria-label={T.pivoterDroite} onClick={() => pivoterMulti(1)}>
            ↻
          </button>
          <label className="champ-echelle" title={T.echelleAide}>
            <input
              type="number"
              min={5}
              max={2000}
              step={5}
              value={pourcentEchelle}
              data-champ="multi-echelle"
              aria-label={T.echelle}
              onChange={(e) => setPourcentEchelle(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') echelleMulti(Number(pourcentEchelle));
              }}
            />
            %
          </label>
          <button type="button" data-action="plan-multi-echelle" title={T.echelleAide} onClick={() => echelleMulti(Number(pourcentEchelle))}>
            {T.echelleAppliquer}
          </button>
          <button type="button" data-action="plan-multi-copier" title={`${T.copier} (Ctrl+C)`} onClick={copierSelection}>
            <Icone nom="copier" /> {T.copier}
          </button>
          {murIdsSelection().length > 0 && (
            <>
              <button type="button" data-action="plan-multi-redresser" title={T.redresserToutAide} onClick={() => redresserSelection('auto')}>
                <Icone nom="horizontal" /> {T.redresserTout}
              </button>
              <button type="button" data-action="plan-multi-horizontal" title={T.murHorizontal} onClick={() => redresserSelection('horizontal')}>
                <Icone nom="horizontal" /> {T.murHorizontalCourt}
              </button>
              <button type="button" data-action="plan-multi-vertical" title={T.murVertical} onClick={() => redresserSelection('vertical')}>
                <Icone nom="vertical" /> {T.murVerticalCourt}
              </button>
              <label className="champ-inline">
                {T.epaisseurMm}
                <input
                  type="number"
                  min={20}
                  max={2000}
                  step={10}
                  data-champ="multi-epaisseur"
                  placeholder="…"
                  onKeyDown={(ev) => {
                    if (ev.key === 'Enter') ev.currentTarget.blur();
                  }}
                  onBlur={(ev) => {
                    const v = Number(ev.currentTarget.value);
                    if (ev.currentTarget.value !== '' && Number.isFinite(v)) epaissirSelection(v);
                    ev.currentTarget.value = '';
                  }}
                />
              </label>
            </>
          )}
          <button type="button" className="danger" data-action="plan-multi-supprimer" onClick={supprimerMulti}>
            <Icone nom="supprimer" /> {T.supprimer}
          </button>
          <button type="button" data-action="plan-multi-vider" onClick={() => majMulti([])}>
            {T.multiVider}
          </button>
        </div>
      )}
      {(outil === 'mur' || outil === 'arc') && (
        <div className="bandeau-plan bandeau-epaisseur" role="status">
          {outil === 'arc' && <span>{arcPts.length === 0 ? T.arcAide1 : arcPts.length === 1 ? T.arcAide2 : T.arcAide3} · </span>}
          <label className="champ-inline">
            {T.epaisseurNouveauxMurs}
            <input
              type="number"
              min={20}
              max={2000}
              step={10}
              value={epaisseurNouveau}
              data-champ="epaisseur-nouveau"
              onChange={(ev) => {
                const v = Number(ev.currentTarget.value);
                if (Number.isFinite(v) && v > 0) setEpaisseurNouveau(Math.min(2000, v));
              }}
            />{' '}
            mm
          </label>
        </div>
      )}
      {apercuErreur !== null && (
        <div className="bandeau-plan bandeau-erreur" role="alert" data-zone="plan-erreur">
          {apercuErreur}
        </div>
      )}
      {outil === 'selection' && multi.length === 0 && murSel !== undefined && (
        <div className="bandeau-plan bandeau-aide-mur">{T.murAide}</div>
      )}
      {nbAPlacer > 0 && (
        <div className="bandeau-plan" role="status">
          <strong>{nbAPlacer}</strong> {T.aPlacerBandeau}
        </div>
      )}
      {outil === 'lier' && (
        <div className="bandeau-plan bandeau-lier" role="status">
          {lienDepart === null
            ? T.aideLier
            : bibliotheque.get(projet.elements[lienDepart]?.symboleId ?? '')?.unifilaire?.role === 'commande'
              ? T.lierDepart
              : T.lierDepartCharge}
        </div>
      )}

      {outil === 'mur' && murDepart !== null && (
        <button type="button" className="terminer-mur" onClick={terminerMur}>
          <Icone nom="ok" /> {T.terminerMur}
        </button>
      )}
      {menuPlan !== null && (() => {
        const fermer = () => setMenuPlan(null);
        const cles = clesSelection();
        const apres = (f: () => void) => () => {
          f();
          fermer();
        };
        const aMurs = cles.some((c) => c.type === 'mur');
        const murDroit = cles.some((c) => c.type === 'mur' && projet.murs[c.id]?.arcId === undefined);
        const pivotable = multi.length > 0 || selection?.type === 'element' || selection?.type === 'escalier';
        const cleUnique = cles.length === 1 ? cles[0] : undefined;
        const titre =
          cles.length === 0
            ? T.menuPlanFond
            : cles.length > 1
              ? `${cles.length} ${T.menuPlanObjets}`
              : cleUnique?.type === 'element'
                ? (bibliotheque.get(projet.elements[cleUnique.id]?.symboleId ?? '')?.nom ?? T.menuPlanSymbole)
                : cleUnique?.type === 'mur'
                  ? T.menuPlanMur
                  : cleUnique?.type === 'ouverture'
                    ? T.menuPlanOuverture
                    : T.menuPlanEscalier;
        const action = (cle: string, icone: NomIcone, texte: string, f: () => void, desactive = false) => (
          <button key={cle} type="button" className="menu-action" data-action={cle} disabled={desactive} onClick={apres(f)}>
            <Icone nom={icone} /> {texte}
          </button>
        );
        return (
          <MenuContextuel x={menuPlan.x} y={menuPlan.y} titre={titre} onFermer={fermer}>
            <div className="menu-actions" data-zone="menu-plan">
              {cles.length === 0 ? (
                <>
                  {action('menu-coller', 'coller', T.menuPlanColler, () => { pointeurMonde.current = menuPlan.pos; collerSelection(); }, presseEstVide(presseRef.current))}
                  {action('menu-tout', 'multiple', T.menuPlanToutSelectionner, () => choisirObjets(objetsDansRectangle({ a: { x: -1e9, y: -1e9 }, b: { x: 1e9, y: 1e9 } })))}
                </>
              ) : (
                <>
                  {action('menu-copier', 'copier', T.menuPlanCopier, copierSelection)}
                  {action('menu-dupliquer', 'plus', T.menuPlanDupliquer, dupliquerSelection)}
                  {pivotable && action('menu-pivoter-g', 'pivoter', T.pivoterGauche, () => pivoterMenu(-1))}
                  {pivotable && action('menu-pivoter-d', 'pivoter', T.pivoterDroite, () => pivoterMenu(1))}
                  {aMurs && murDroit && action('menu-horizontal', 'horizontal', T.murHorizontal, () => redresserSelection('horizontal'))}
                  {aMurs && murDroit && action('menu-vertical', 'vertical', T.murVertical, () => redresserSelection('vertical'))}
                  {aMurs && murDroit && action('menu-redresser', 'ok', T.redresserTout, () => redresserSelection('auto'))}
                  {action('menu-supprimer', 'supprimer', T.supprimer, supprimerSelectionMenu)}
                </>
              )}
            </div>
          </MenuContextuel>
        );
      })()}
    </div>
  );
}

/** Petit cercle au-dessus d'un objet sélectionné : on le tire pour le faire tourner (par pas de 15°). */
function PoigneeRotation({ id, position, rotationDeg, rayon, k }: { id: string; position: Point; rotationDeg: number; rayon: number; k: number }) {
  const haut = rayon + 26 / k;
  return (
    <g transform={`translate(${position.x} ${position.y}) rotate(${rotationDeg})`} className="poignee-rotation-groupe">
      <line x1={0} y1={-rayon} x2={0} y2={-haut} className="poignee-rotation-tige" vectorEffect="non-scaling-stroke" pointerEvents="none" />
      <circle data-poignee-rotation={id} cx={0} cy={-haut} r={9 / k} className="poignee-rotation" vectorEffect="non-scaling-stroke" />
    </g>
  );
}

interface PropsSymbole {
  symboleId: string;
  position: Point;
  rotationDeg: number;
  k: number;
  elementId?: Id;
  selectionne?: boolean;
  /** Couleur du circuit auquel appartient le symbole (anneau de repère) */
  couleur?: string | null;
  /** Ajouté depuis l'unifilaire, pas encore à sa place */
  aPlacer?: boolean;
}

export function SymbolePose({ symboleId, position, rotationDeg, k, elementId, selectionne, couleur, aPlacer }: PropsSymbole) {
  const a = affichage(symboleId);
  if (a === undefined) {
    return (
      <text x={position.x} y={position.y} fontSize={14 / k} textAnchor="middle" fill="crimson" data-element-id={elementId}>
        ?
      </text>
    );
  }
  const { symbole, vw, vh, interieur } = a;
  const sx = symbole.tailleMm.w / vw;
  const sy = symbole.tailleMm.h / vh;
  const rayon = Math.max(symbole.tailleMm.w, symbole.tailleMm.h) / 2;
  return (
    <g
      transform={`translate(${position.x} ${position.y}) rotate(${rotationDeg})`}
      data-element-id={elementId}
      className={elementId === undefined ? 'fantome' : 'element'}
    >
      {aPlacer === true && <circle r={rayon * 1.35} className="anneau-a-placer" vectorEffect="non-scaling-stroke" />}
      {selectionne && <circle r={rayon * 1.25} className="anneau-selection" vectorEffect="non-scaling-stroke" />}
      {/* Fond blanc : le symbole reste lisible quand il est posé contre un mur */}
      <circle r={rayon * 0.92} className="fond-symbole" />
      {couleur != null && <circle r={rayon * 1.05} className="anneau-circuit" stroke={couleur} data-circuit-couleur={couleur} vectorEffect="non-scaling-stroke" />}
      <g
        className="symbole-svg"
        transform={`translate(${-symbole.ancre.x} ${-symbole.ancre.y}) scale(${sx} ${sy})`}
        dangerouslySetInnerHTML={{ __html: interieur }}
      />
      {/* Zone de toucher : au moins 14 px de rayon à l'écran */}
      <circle r={Math.max(rayon, 16 / k)} className="cible-element" />
    </g>
  );
}
