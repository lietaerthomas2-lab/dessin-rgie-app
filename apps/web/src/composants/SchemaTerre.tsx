import { useTelephone } from '../lib/useTelephone.ts';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as PointerReact } from 'react';
import {
  analyserTerre,
  elementsTerre,
  extremiteDepuisAccroche,
  genererId,
  LIBELLE_TYPE_LIAISON,
  liaisonsTerre,
  MASSES_EQUIPOTENTIELLES,
  poserContreMur,
  SYMBOLE_BARRETTE_TERRE,
  SYMBOLE_PRISE_TERRE,
  trouverAccroche,
} from '@dessin-rgie/core';
import type { Commande, Extremite, Id, Liaison, Point, Projet, TypeLiaison } from '@dessin-rgie/core';
import { bibliotheque } from '../symboles.ts';
import { T } from '../textes.ts';
import { ChampTexte } from './Champs.tsx';
import { BoutonOutil, ColonneOutils, SeparateurOutils } from './ColonneOutils.tsx';
import type { NomIcone } from './Icones.tsx';
import { boiteSchemaTerre, SchemaTerreSvg } from './SchemaTerreSvg.tsx';
import type { TraceEnCours } from './SchemaTerreSvg.tsx';

type Outil = 'selection' | 'prise' | 'barrette' | 'principal' | 'equipotentielle';

const SECTIONS_MM2 = [2.5, 4, 6, 10, 16, 25, 35, 50];
const SECTION_DEFAUT: Record<'principal' | 'equipotentielle', number> = { principal: 16, equipotentielle: 6 };
const AUTRE = '__autre__';

interface Props {
  projet: Projet;
  etageId: Id;
  onCommande: (c: Commande) => void;
  onMessage: (m: string) => void;
}

interface Trace {
  de: Extremite;
  /** Premier point (départ), puis points intermédiaires, puis éventuellement le dernier */
  points: Point[];
}

type Glisse = { type: 'element'; id: Id; dx: number; dy: number; point: Point; bouge: boolean } | { type: 'via'; liaisonId: Id; index: number; point: Point; bouge: boolean };

interface VueTerre {
  cx: number;
  cy: number;
  zoom: number;
}

const metres = (mm: number) => `${(Math.round(mm / 100) / 10).toLocaleString('fr-BE')} m`;

export function SchemaTerre({ projet, etageId, onCommande, onMessage }: Props) {
  const telephone = useTelephone();
  const [outil, setOutil] = useState<Outil>('selection');
  const [selLiaison, setSelLiaison] = useState<Id | null>(null);
  const [selElement, setSelElement] = useState<Id | null>(null);
  const [trace, setTrace] = useState<Trace | null>(null);
  const [curseur, setCurseur] = useState<Point | null>(null);
  const [ortho, setOrtho] = useState(true);
  const [section, setSection] = useState<number | null>(null);
  const [masse, setMasse] = useState<string>(MASSES_EQUIPOTENTIELLES[0]);
  const [masseLibre, setMasseLibre] = useState('');
  const [glisse, setGlisse] = useState<Glisse | null>(null);
  const [taille, setTaille] = useState({ w: 800, h: 600 });
  const [vue, setVue] = useState<VueTerre | null>(null);
  const [modeRect, setModeRect] = useState(false);
  const [rect, setRect] = useState<{ a: Point; b: Point } | null>(null);
  const [multi, setMulti] = useState<{ elements: Id[]; liaisons: Id[] }>({ elements: [], liaisons: [] });
  const panRef = useRef<{ sx: number; sy: number; v0: VueTerre } | null>(null);
  const rectRef = useRef<{ a: Point; b: Point } | null>(null);
  const pointeurs = useRef(new Map<number, { x: number; y: number }>());
  const pinceRef = useRef<{ dist0: number; mid0: { x: number; y: number }; v0: VueTerre } | null>(null);
  const conteneur = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const glisseRef = useRef<Glisse | null>(null);

  useEffect(() => {
    const el = conteneur.current;
    if (el === null) return;
    const mesurer = () => setTaille({ w: Math.max(200, el.clientWidth), h: Math.max(200, el.clientHeight) });
    mesurer();
    const ro = new ResizeObserver(mesurer);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // la sélection disparaît avec son objet
  useEffect(() => {
    if (selLiaison !== null && !(selLiaison in projet.liaisons)) setSelLiaison(null);
    if (selElement !== null && !(selElement in projet.elements)) setSelElement(null);
  }, [projet, selLiaison, selElement]);

  // projet « affiché » : l'élément ou le point de tracé en cours de glissement suit le pointeur
  const projetAffiche = useMemo<Projet>(() => {
    if (glisse === null || !glisse.bouge) return projet;
    if (glisse.type === 'element') {
      const el = projet.elements[glisse.id];
      return el === undefined ? projet : { ...projet, elements: { ...projet.elements, [glisse.id]: { ...el, position: glisse.point } } };
    }
    const l = projet.liaisons[glisse.liaisonId];
    if (l === undefined) return projet;
    const via = l.via.map((q, i) => (i === glisse.index ? glisse.point : q));
    return { ...projet, liaisons: { ...projet.liaisons, [l.id]: { ...l, via } } };
  }, [projet, glisse]);

  const boite = useMemo(() => boiteSchemaTerre(projetAffiche, etageId), [projetAffiche, etageId]);
  const L = Math.max(1, boite.x1 - boite.x0);
  const H = Math.max(1, boite.y1 - boite.y0);
  const kAjuste = Math.min(taille.w / L, taille.h / H);
  const vueEff: VueTerre = vue ?? { cx: (boite.x0 + boite.x1) / 2, cy: (boite.y0 + boite.y1) / 2, zoom: 1 };
  const zoom = vueEff.zoom;
  const k = kAjuste * zoom;
  const vbL = taille.w / k;
  const vbH = taille.h / k;
  const vbX = vueEff.cx - vbL / 2;
  const vbY = vueEff.cy - vbH / 2;
  const bornerZoom = (z: number) => Math.min(16, Math.max(0.25, Math.round(z * 100) / 100));
  /** Change le zoom en gardant fixe le point d'écran (px, py), relatif au dessin. */
  const zoomerVers = (facteur: number, px: number, py: number) => {
    const v = vueEff;
    const z = bornerZoom(v.zoom * facteur);
    const wx = v.cx + (px - taille.w / 2) / (kAjuste * v.zoom);
    const wy = v.cy + (py - taille.h / 2) / (kAjuste * v.zoom);
    setVue({ zoom: z, cx: wx - (px - taille.w / 2) / (kAjuste * z), cy: wy - (py - taille.h / 2) / (kAjuste * z) });
  };
  const zoomer = (facteur: number) => zoomerVers(facteur, taille.w / 2, taille.h / 2);
  // molette : zoom autour du pointeur
  const zoomerRef = useRef(zoomerVers);
  zoomerRef.current = zoomerVers;
  useEffect(() => {
    const el = conteneur.current;
    if (el === null) return;
    const molette = (ev: WheelEvent) => {
      ev.preventDefault();
      const r = el.getBoundingClientRect();
      zoomerRef.current(ev.deltaY < 0 ? 1.15 : 1 / 1.15, ev.clientX - r.left, ev.clientY - r.top);
    };
    el.addEventListener('wheel', molette, { passive: false });
    return () => el.removeEventListener('wheel', molette);
  }, []);
  const analyse = useMemo(() => analyserTerre(projet, bibliotheque), [projet]);
  const liaisons = useMemo(() => liaisonsTerre(projet, bibliotheque, etageId), [projet, etageId]);
  const elementsEtage = useMemo(() => elementsTerre(projet, bibliotheque, etageId), [projet, etageId]);

  const typeOutil: TypeLiaison | null = outil === 'principal' ? 'conducteur_principal' : outil === 'equipotentielle' ? 'equipotentielle' : null;
  const sectionActive = section ?? SECTION_DEFAUT[outil === 'equipotentielle' ? 'equipotentielle' : 'principal'];
  const masseActive = masse === AUTRE ? masseLibre.trim() : masse;

  const versMm = (e: { clientX: number; clientY: number }): Point => {
    const svg = svgRef.current;
    const m = svg?.getScreenCTM();
    if (svg === null || m === null || m === undefined) return { x: 0, y: 0 };
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    const q = pt.matrixTransform(m.inverse());
    return { x: q.x, y: q.y };
  };

  /** Accrochage aux points des symboles de terre et aux murs (les autres symboles sont masqués : on ne s'y accroche pas). */
  const accroche = (p: Point) => {
    const masques = Object.values(projet.elements).filter((e) => e.etageId === etageId && bibliotheque.get(e.symboleId)?.categorie !== 'terre').map((e) => e.id);
    return trouverAccroche(projet, bibliotheque, etageId, p, 18 / k, masques);
  };

  const arrondi = (q: Point): Point => ({ x: Math.round(q.x / 10) * 10, y: Math.round(q.y / 10) * 10 });

  const pointDuTrace = (brut: Point, dernier: Point | undefined): Point => {
    const q = arrondi(brut);
    if (!ortho || dernier === undefined) return q;
    return Math.abs(q.x - dernier.x) >= Math.abs(q.y - dernier.y) ? { x: q.x, y: dernier.y } : { x: dernier.x, y: q.y };
  };

  const annulerTrace = () => {
    setTrace(null);
    setCurseur(null);
  };

  const terminerTrace = (vers: Extremite, via: Point[]) => {
    if (trace === null || typeOutil === null) return;
    const liaison: Liaison = {
      id: genererId('lia'),
      etageId,
      type: typeOutil,
      de: trace.de,
      vers,
      via,
      sectionMm2: sectionActive,
      ...(typeOutil === 'equipotentielle' && masseActive !== '' && { cible: masseActive }),
    };
    onCommande({ type: 'ajouterLiaison', liaison });
    setSelLiaison(liaison.id);
    setSelElement(null);
    annulerTrace();
  };

  /** Termine à la main (Entrée, double clic, bouton) : le dernier point devient l'arrivée, libre. */
  const terminerLibre = () => {
    if (trace === null || trace.points.length < 2) {
      annulerTrace();
      return;
    }
    const pts = trace.points.filter((q, i, t) => i === 0 || Math.hypot(q.x - (t[i - 1] as Point).x, q.y - (t[i - 1] as Point).y) > 1);
    if (pts.length < 2) {
      annulerTrace();
      return;
    }
    const dernier = pts[pts.length - 1] as Point;
    terminerTrace({ type: 'libre', x: dernier.x, y: dernier.y }, pts.slice(1, -1));
  };

  const poser = (symboleId: string, brut: Point) => {
    const sym = bibliotheque.get(symboleId);
    if (sym === undefined) return;
    const surMur = poserContreMur(projet, etageId, brut, Math.max(300, 18 / k), sym);
    const position = surMur?.point ?? arrondi(brut);
    const id = genererId('el');
    onCommande({
      type: 'ajouterElement',
      element: { id, etageId, symboleId, position, rotationDeg: surMur?.rotationDeg ?? 0, hauteurCm: sym.hauteurDefautCm, ...(surMur !== null && { murId: surMur.murId }) },
    });
    setSelElement(id);
    setSelLiaison(null);
    setOutil('selection');
  };

  const demarrerPan = (e: PointerReact<SVGSVGElement>) => {
    svgRef.current?.setPointerCapture(e.pointerId);
    panRef.current = { sx: e.clientX, sy: e.clientY, v0: vueEff };
  };

  const relatif = (p: { x: number; y: number }) => {
    const r = conteneur.current?.getBoundingClientRect();
    return { x: p.x - (r?.left ?? 0), y: p.y - (r?.top ?? 0) };
  };

  const surBas = (e: PointerReact<SVGSVGElement>) => {
    pointeurs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointeurs.current.size === 2) {
      // deux doigts : pincement (zoom) et déplacement de la vue
      glisseRef.current = null;
      setGlisse(null);
      panRef.current = null;
      rectRef.current = null;
      setRect(null);
      const [p1, p2] = [...pointeurs.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
      pinceRef.current = { dist0: Math.max(1, Math.hypot(p1.x - p2.x, p1.y - p2.y)), mid0: relatif({ x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 }), v0: vueEff };
      return;
    }
    if (e.button === 1) {
      e.preventDefault();
      demarrerPan(e);
      return;
    }
    if (e.button !== 0) return;
    const brut = versMm(e);
    const cible = e.target instanceof Element ? e.target : null;
    if (outil === 'prise' || outil === 'barrette') {
      poser(outil === 'prise' ? SYMBOLE_PRISE_TERRE : SYMBOLE_BARRETTE_TERRE, brut);
      return;
    }
    if (typeOutil !== null) {
      const acc = accroche(brut);
      const point = acc !== null ? acc.point : pointDuTrace(brut, trace?.points[trace.points.length - 1]);
      if (trace === null) {
        setTrace({ de: acc !== null ? extremiteDepuisAccroche(acc) : { type: 'libre', x: point.x, y: point.y }, points: [point] });
        return;
      }
      if (acc !== null) {
        // accroché à un symbole de terre ou à un mur : le tracé se termine là
        const via = trace.points.slice(1);
        if (Math.hypot(point.x - (trace.points[trace.points.length - 1] as Point).x, point.y - (trace.points[trace.points.length - 1] as Point).y) < 1 && via.length === 0 && trace.points.length === 1) return;
        terminerTrace(extremiteDepuisAccroche(acc), via);
        return;
      }
      setTrace({ ...trace, points: [...trace.points, point] });
      return;
    }
    // outil Sélection
    const via = cible?.closest('[data-via-index]');
    if (via instanceof SVGElement) {
      const index = Number.parseInt(via.getAttribute('data-via-index') ?? '-1', 10);
      const liaisonId = via.getAttribute('data-liaison-id') ?? '';
      const l = projet.liaisons[liaisonId];
      const p0 = l?.via[index];
      if (l !== undefined && p0 !== undefined) {
        svgRef.current?.setPointerCapture(e.pointerId);
        glisseRef.current = { type: 'via', liaisonId, index, point: p0, bouge: false };
        setGlisse(glisseRef.current);
      }
      return;
    }
    const lien = cible?.closest('[data-liaison-cible]');
    if (lien !== null && lien !== undefined) {
      setSelLiaison(lien.getAttribute('data-liaison-cible'));
      setSelElement(null);
      return;
    }
    const sym = cible?.closest('[data-element-id]');
    const elId = sym?.getAttribute('data-element-id') ?? null;
    const el = elId !== null ? projet.elements[elId] : undefined;
    if (el !== undefined && bibliotheque.get(el.symboleId)?.categorie === 'terre') {
      setSelElement(el.id);
      setSelLiaison(null);
      svgRef.current?.setPointerCapture(e.pointerId);
      glisseRef.current = { type: 'element', id: el.id, dx: el.position.x - brut.x, dy: el.position.y - brut.y, point: el.position, bouge: false };
      setGlisse(glisseRef.current);
      return;
    }
    setSelLiaison(null);
    setSelElement(null);
    setMulti({ elements: [], liaisons: [] });
    if (modeRect || e.shiftKey) {
      svgRef.current?.setPointerCapture(e.pointerId);
      rectRef.current = { a: brut, b: brut };
      setRect(rectRef.current);
    } else {
      demarrerPan(e);
    }
  };

  const surMouvement = (e: PointerReact<SVGSVGElement>) => {
    if (pointeurs.current.has(e.pointerId)) pointeurs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pince = pinceRef.current;
    if (pince !== null && pointeurs.current.size >= 2) {
      const [p1, p2] = [...pointeurs.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const mid = relatif({ x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 });
      const z = bornerZoom(pince.v0.zoom * (Math.hypot(p1.x - p2.x, p1.y - p2.y) / pince.dist0));
      const wx = pince.v0.cx + (pince.mid0.x - taille.w / 2) / (kAjuste * pince.v0.zoom);
      const wy = pince.v0.cy + (pince.mid0.y - taille.h / 2) / (kAjuste * pince.v0.zoom);
      setVue({ zoom: z, cx: wx - (mid.x - taille.w / 2) / (kAjuste * z), cy: wy - (mid.y - taille.h / 2) / (kAjuste * z) });
      return;
    }
    const pan = panRef.current;
    if (pan !== null) {
      const kp = kAjuste * pan.v0.zoom;
      setVue({ ...pan.v0, cx: pan.v0.cx - (e.clientX - pan.sx) / kp, cy: pan.v0.cy - (e.clientY - pan.sy) / kp });
      return;
    }
    const brut = versMm(e);
    if (rectRef.current !== null) {
      rectRef.current = { ...rectRef.current, b: brut };
      setRect(rectRef.current);
      return;
    }
    const g = glisseRef.current;
    if (g !== null) {
      const point = g.type === 'element' ? arrondi({ x: brut.x + g.dx, y: brut.y + g.dy }) : arrondi(brut);
      const bouge = g.bouge || Math.hypot(point.x - g.point.x, point.y - g.point.y) > 20;
      glisseRef.current = { ...g, point: bouge ? point : g.point, bouge };
      setGlisse(glisseRef.current);
      return;
    }
    if (trace !== null && typeOutil !== null) {
      const acc = accroche(brut);
      setCurseur(acc !== null ? acc.point : pointDuTrace(brut, trace.points[trace.points.length - 1]));
    }
  };

  const surHaut = (e: PointerReact<SVGSVGElement>) => {
    pointeurs.current.delete(e.pointerId);
    if (pointeurs.current.size < 2) pinceRef.current = null;
    if (svgRef.current?.hasPointerCapture(e.pointerId) === true && (panRef.current !== null || rectRef.current !== null)) svgRef.current.releasePointerCapture(e.pointerId);
    if (panRef.current !== null) {
      panRef.current = null;
      return;
    }
    const r = rectRef.current;
    if (r !== null) {
      rectRef.current = null;
      setRect(null);
      const x0 = Math.min(r.a.x, r.b.x);
      const x1 = Math.max(r.a.x, r.b.x);
      const y0 = Math.min(r.a.y, r.b.y);
      const y1 = Math.max(r.a.y, r.b.y);
      const dedans = (q: Point) => q.x >= x0 && q.x <= x1 && q.y >= y0 && q.y <= y1;
      if (x1 - x0 < 30 / k && y1 - y0 < 30 / k) return;
      setMulti({
        elements: elementsEtage.filter((el) => dedans(el.position)).map((el) => el.id),
        liaisons: liaisons.filter((l) => l.chemin.length > 0 && l.chemin.every(dedans)).map((l) => l.liaison.id),
      });
      return;
    }
    const g = glisseRef.current;
    if (g === null) return;
    glisseRef.current = null;
    setGlisse(null);
    if (svgRef.current?.hasPointerCapture(e.pointerId) === true) svgRef.current.releasePointerCapture(e.pointerId);
    if (!g.bouge) return;
    if (g.type === 'element') {
      const el = projet.elements[g.id];
      const sym = el !== undefined ? bibliotheque.get(el.symboleId) : undefined;
      const surMur = sym !== undefined ? poserContreMur(projet, etageId, g.point, Math.max(300, 18 / k), sym) : null;
      onCommande({ type: 'deplacerElement', id: g.id, position: surMur?.point ?? g.point, ...(surMur !== null && { murId: surMur.murId, rotationDeg: surMur.rotationDeg }) });
    } else {
      const l = projet.liaisons[g.liaisonId];
      if (l !== undefined) onCommande({ type: 'modifierLiaison', id: l.id, patch: { via: l.via.map((q, i) => (i === g.index ? g.point : q)) } });
    }
  };

  /** Double clic sur un tracé sélectionné : ajoute un point de passage à cet endroit. */
  const surDoubleClic = (e: React.MouseEvent<SVGSVGElement>) => {
    if (trace !== null) {
      terminerLibre();
      return;
    }
    const lien = e.target instanceof Element ? e.target.closest('[data-liaison-cible]') : null;
    const id = lien?.getAttribute('data-liaison-cible') ?? null;
    const l = id !== null ? projet.liaisons[id] : undefined;
    if (l === undefined) return;
    const q = arrondi(versMm(e));
    const chemin = liaisonsTerre(projet, bibliotheque, etageId).find((x) => x.liaison.id === l.id)?.chemin ?? [];
    // le segment le plus proche du clic reçoit le nouveau point
    let meilleur = 0;
    let dmin = Number.POSITIVE_INFINITY;
    for (let i = 1; i < chemin.length; i++) {
      const a = chemin[i - 1] as Point;
      const b = chemin[i] as Point;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
      const d = Math.hypot(q.x - (a.x + t * dx), q.y - (a.y + t * dy));
      if (d < dmin) {
        dmin = d;
        meilleur = i - 1;
      }
    }
    const via = [...l.via];
    via.splice(meilleur, 0, q);
    onCommande({ type: 'modifierLiaison', id: l.id, patch: { via } });
    onMessage(T.terrePointAjoute);
  };

  const supprimerSelection = () => {
    if (selLiaison !== null) onCommande({ type: 'supprimerLiaison', id: selLiaison });
    else if (selElement !== null) onCommande({ type: 'supprimerElement', id: selElement });
    setSelLiaison(null);
    setSelElement(null);
  };

  const nbMulti = multi.elements.length + multi.liaisons.length;
  const supprimerMulti = () => {
    if (nbMulti === 0) return;
    onCommande({
      type: 'lot',
      commandes: [
        ...multi.liaisons.map((id) => ({ type: 'supprimerLiaison' as const, id })),
        ...multi.elements.map((id) => ({ type: 'supprimerElement' as const, id })),
      ],
    });
    setMulti({ elements: [], liaisons: [] });
  };

  const pivoterSelection = (delta: number) => {
    if (selElement === null) return;
    const el = projet.elements[selElement];
    if (el === undefined) return;
    onCommande({ type: 'modifierElement', id: el.id, patch: { rotationDeg: (((el.rotationDeg + delta) % 360) + 360) % 360 } });
  };

  useEffect(() => {
    const touche = (ev: KeyboardEvent) => {
      const cible = ev.target;
      if (cible instanceof HTMLElement && /^(INPUT|SELECT|TEXTAREA)$/.test(cible.tagName)) return;
      if (ev.key === 'Escape') {
        if (nbMulti > 0) setMulti({ elements: [], liaisons: [] });
        else if (trace !== null) annulerTrace();
        else if (outil !== 'selection') setOutil('selection');
        else {
          setSelLiaison(null);
          setSelElement(null);
        }
      } else if ((ev.key === 'r' || ev.key === 'R') && selElement !== null && trace === null && !ev.ctrlKey && !ev.metaKey) {
        pivoterSelection(ev.shiftKey ? -90 : 90);
      } else if (ev.key === 'Enter' && trace !== null) {
        terminerLibre();
      } else if (ev.key === 'Backspace' && trace !== null) {
        ev.preventDefault();
        if (trace.points.length <= 1) annulerTrace();
        else setTrace({ ...trace, points: trace.points.slice(0, -1) });
      } else if ((ev.key === 'Delete' || ev.key === 'Backspace') && nbMulti > 0) {
        ev.preventDefault();
        supprimerMulti();
      } else if ((ev.key === 'Delete' || ev.key === 'Backspace') && (selLiaison !== null || selElement !== null)) {
        ev.preventDefault();
        supprimerSelection();
      }
    };
    window.addEventListener('keydown', touche);
    return () => window.removeEventListener('keydown', touche);
  });

  const choisirOutil = (o: Outil) => {
    annulerTrace();
    setOutil(o);
    if (o !== 'selection') {
      setModeRect(false);
      setMulti({ elements: [], liaisons: [] });
      setSelLiaison(null);
      setSelElement(null);
    }
  };

  const traceAffichee: TraceEnCours | null = trace !== null && typeOutil !== null ? { points: trace.points, curseur, type: typeOutil } : null;
  const liaisonSel = selLiaison !== null ? projet.liaisons[selLiaison] : undefined;
  const elementSel = selElement !== null ? projet.elements[selElement] : undefined;
  const longueurSel = liaisons.find((l) => l.liaison.id === selLiaison)?.longueurMm;

  const bouton = (o: Outil, icone: NomIcone, label: string, aide: string, nom?: string, symboleId?: string) => (
    <BoutonOutil icone={icone} {...(symboleId !== undefined && { symboleId })} texte={label} nom={nom ?? label} titre={aide} actif={outil === o} donnees={{ 'data-outil-terre': o }} onClick={() => choisirOutil(o)} />
  );

  const champSection = (valeur: number | undefined, onChange: (v: number) => void, idChamp: string) => (
    <label className="champ">
      <span>{T.terreSection}</span>
      <select data-champ={idChamp} value={valeur ?? ''} onChange={(e) => onChange(Number(e.currentTarget.value))}>
        {valeur === undefined && <option value="">—</option>}
        {valeur !== undefined && !SECTIONS_MM2.includes(valeur) && <option value={valeur}>{valeur} mm²</option>}
        {SECTIONS_MM2.map((s) => (
          <option key={s} value={s}>
            {s} mm²
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="schema-terre-vue" data-vue="terre">
      <div className="terre-aide-barre">
        <span className="aide">
          {outil === 'selection' && T.terreAideSelection}
          {(outil === 'prise' || outil === 'barrette') && T.terreAidePoser}
          {typeOutil !== null && (trace === null ? T.terreAideTraceDebut : T.terreAideTrace)}
          {outil === 'selection' && ` · ${T.terreZoomAide}`}
        </span>
      </div>
      <div className="terre-corps">
        <ColonneOutils label={T.terreOutils} className="terre-outils">
          {bouton('selection', 'selection', T.terreSelection, T.terreSelectionAide)}
          <BoutonOutil icone="multiple" texte={T.outilMultiple} nom={T.selectionMultiple} titre={T.selectionMultipleAide} actif={modeRect} donnees={{ 'data-action': 'terre-multi' }} onClick={() => { if (outil !== 'selection') choisirOutil('selection'); setModeRect((m) => !m); }} />
          {nbMulti > 0 && (
            <>
              <p className="uni-nb-selection" data-zone="terre-nb-selection">{nbMulti}</p>
              <BoutonOutil icone="fermer" texte={T.supprimer} nom={T.supprimerSelection} danger donnees={{ 'data-action': 'terre-supprimer-selection' }} onClick={supprimerMulti} />
            </>
          )}
          {bouton('prise', 'terre', T.terreOutilPrise, T.terrePriseAide, T.terrePrise, SYMBOLE_PRISE_TERRE)}
          {bouton('barrette', 'barrette', T.terreOutilBarrette, T.terreBarretteAide, T.terreBarrette, SYMBOLE_BARRETTE_TERRE)}
          {bouton('principal', 'principal', T.terreOutilPrincipal, T.terrePrincipalAide, T.terrePrincipal)}
          {bouton('equipotentielle', 'equipotentielle', T.terreOutilEquipot, T.terreEquipotentielleAide, T.terreEquipotentielle)}
          <SeparateurOutils />
          <BoutonOutil icone="ortho" texte={T.ortho} actif={ortho} donnees={{ 'data-champ': 'terre-ortho' }} onClick={() => setOrtho((o) => !o)} />
          {trace !== null && (
            <>
              <BoutonOutil icone="ok" texte={T.terreOutilTerminer} nom={T.terreTerminer} desactive={trace.points.length < 2} donnees={{ 'data-action': 'terre-terminer' }} onClick={terminerLibre} />
              <BoutonOutil icone="fermer" texte={T.terreOutilAnnuler} nom={T.terreAnnulerTrace} donnees={{ 'data-action': 'terre-annuler' }} onClick={annulerTrace} />
            </>
          )}
          <SeparateurOutils />
          <div className="outil-zoom" role="group" aria-label={T.zoom}>
            <BoutonOutil icone="plus" texte="" nom={T.zoomPlus} compact donnees={{ 'data-action': 'terre-zoom-plus' }} onClick={() => zoomer(1.25)} />
            <button type="button" className="outil-zoom-pct" data-action="terre-zoom-ajuster" title={T.zoomAjuster} onClick={() => setVue(null)}>
              {Math.round(zoom * 100)} %
            </button>
            <BoutonOutil icone="moins" texte="" nom={T.zoomMoins} compact donnees={{ 'data-action': 'terre-zoom-moins' }} onClick={() => zoomer(1 / 1.25)} />
          </div>
        </ColonneOutils>
        <div className="terre-dessin" ref={conteneur}>
          <svg
            ref={svgRef}
            className={`terre-svg outil-${outil}${modeRect ? ' mode-rect' : ''}`}
            viewBox={`${vbX} ${vbY} ${vbL} ${vbH}`}
            width={taille.w}
            height={taille.h}
            role="img"
            aria-label={T.ongletTerre}
            data-k={k}
            onPointerDown={surBas}
            onPointerMove={surMouvement}
            onPointerUp={surHaut}
            onPointerCancel={surHaut}
            onDoubleClick={surDoubleClic}
          >
            <rect x={vbX} y={vbY} width={vbL} height={vbH} fill="#fff" />
            <SchemaTerreSvg projet={projetAffiche} etageId={etageId} k={k} liaisonSelectionnee={selLiaison} elementSelectionne={selElement} liaisonsMultiples={multi.liaisons} elementsMultiples={multi.elements} trace={traceAffichee} interactif />
            {rect !== null && <rect className="rect-selection" x={Math.min(rect.a.x, rect.b.x)} y={Math.min(rect.a.y, rect.b.y)} width={Math.abs(rect.a.x - rect.b.x)} height={Math.abs(rect.a.y - rect.b.y)} vectorEffect="non-scaling-stroke" pointerEvents="none" />}
          </svg>
        </div>
        <aside className="terre-panneau">
          {typeOutil !== null && (
            <fieldset data-zone="terre-nouveau">
              <legend>{typeOutil === 'conducteur_principal' ? T.terrePrincipal : T.terreEquipotentielle}</legend>
              {champSection(sectionActive, setSection, 'terre-section-nouveau')}
              {typeOutil === 'equipotentielle' && (
                <>
                  <label className="champ">
                    <span>{T.terreMasse}</span>
                    <select data-champ="terre-masse-nouveau" value={masse} onChange={(e) => setMasse(e.currentTarget.value)}>
                      {MASSES_EQUIPOTENTIELLES.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                      <option value={AUTRE}>{T.terreMasseAutre}</option>
                    </select>
                  </label>
                  {masse === AUTRE && <ChampTexte label={T.terreMasseTexte} valeur={masseLibre} onValider={setMasseLibre} />}
                </>
              )}
            </fieldset>
          )}
          {liaisonSel !== undefined && (
            <fieldset data-zone="terre-liaison">
              <legend>{LIBELLE_TYPE_LIAISON[liaisonSel.type]}</legend>
              <label className="champ">
                <span>{T.terreType}</span>
                <select data-champ="terre-type" value={liaisonSel.type} onChange={(e) => onCommande({ type: 'modifierLiaison', id: liaisonSel.id, patch: { type: e.currentTarget.value as TypeLiaison } })}>
                  <option value="conducteur_principal">{LIBELLE_TYPE_LIAISON.conducteur_principal}</option>
                  <option value="equipotentielle">{LIBELLE_TYPE_LIAISON.equipotentielle}</option>
                  <option value="protection">{LIBELLE_TYPE_LIAISON.protection}</option>
                </select>
              </label>
              {champSection(liaisonSel.sectionMm2, (v) => onCommande({ type: 'modifierLiaison', id: liaisonSel.id, patch: { sectionMm2: v } }), 'terre-section')}
              <ChampTexte label={T.terreMasse} valeur={liaisonSel.cible ?? ''} onValider={(v) => onCommande({ type: 'modifierLiaison', id: liaisonSel.id, patch: { cible: v } })} />
              {longueurSel !== undefined && (
                <p className="aide" data-zone="terre-longueur">
                  {T.terreLongueur} : {metres(longueurSel)}
                </p>
              )}
              <p className="aide">{T.terreAidePoints}</p>
              <button type="button" className="danger" data-action="terre-supprimer" onClick={supprimerSelection}>
                {T.supprimer}
              </button>
            </fieldset>
          )}
          {elementSel !== undefined && (
            <fieldset data-zone="terre-element">
              <legend>{bibliotheque.get(elementSel.symboleId)?.nom ?? elementSel.symboleId}</legend>
              <div className="ligne">
                <button type="button" data-action="terre-pivoter-gauche" title={`${T.terrePivoterGauche} (Maj+R)`} onClick={() => pivoterSelection(-90)}>
                  ↺ {T.terrePivoterGauche}
                </button>
                <button type="button" data-action="terre-pivoter" title={`${T.pivoter} (R)`} onClick={() => pivoterSelection(90)}>
                  ↻ {T.pivoter}
                </button>
              </div>
              <p className="aide" data-zone="terre-rotation">
                {elementSel.rotationDeg}°
              </p>
              <button type="button" className="danger" data-action="terre-supprimer" onClick={supprimerSelection}>
                {T.supprimer}
              </button>
            </fieldset>
          )}
          <details className="terre-repli" data-zone="terre-liste" open={!telephone}>
            <summary>{T.terreConducteurs}</summary>
            {liaisons.length === 0 ? (
              <p className="aide">{T.terreAucunConducteur}</p>
            ) : (
              <ul className="terre-liste">
                {liaisons.map((l) => (
                  <li key={l.liaison.id}>
                    <button type="button" data-liaison-liste={l.liaison.id} aria-pressed={l.liaison.id === selLiaison} onClick={() => { setOutil('selection'); setSelLiaison(l.liaison.id); setSelElement(null); }}>
                      {LIBELLE_TYPE_LIAISON[l.liaison.type]}
                      {l.etiquette !== '' ? ` — ${l.etiquette}` : ''} ({metres(l.longueurMm)})
                    </button>
                  </li>
                ))}
              </ul>
            )}
            <p className="aide">
              {elementsEtage.length} {T.terreSymboles}
            </p>
          </details>
          <details className="terre-repli" data-zone="terre-verifications" open={!telephone}>
            <summary>{T.terreVerifications}</summary>
            {analyse.avertissements.length === 0 ? (
              <p className="aide" data-terre-ok>
                {T.terreToutEstRelie}
              </p>
            ) : (
              <ul className="terre-alertes">
                {analyse.avertissements.map((a) => (
                  <li key={a}>{a}</li>
                ))}
              </ul>
            )}
          </details>
        </aside>
      </div>
    </div>
  );
}
