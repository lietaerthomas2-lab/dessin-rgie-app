// Symboles personnalisés : nettoyage des SVG, formes ⇄ SVG, validation.
// Règle de sécurité : un SVG n'est jamais injecté tel quel. nettoyerSvg le RECONSTRUIT à partir d'une liste
// blanche de balises et d'attributs ; le reste (scripts, style, images, liens, événements…) disparaît ou est refusé.
import type { DessinPerso, Forme, SymbolePerso } from '../model/symbole.ts';
import { validerSymbole } from './valider.ts';

export const PREFIXE_PERSO = 'perso-';
export const TAILLE_MAX_SVG = 200_000;

export type ResultatSvg =
  | { ok: true; svg: string; minX: number; minY: number; w: number; h: number }
  | { ok: false; erreur: string };

const BALISES = new Set(['g', 'path', 'line', 'polyline', 'polygon', 'rect', 'circle', 'ellipse', 'text', 'tspan']);
/** Balises dont la présence fait refuser tout le fichier. */
const INTERDITES = new Set(['script', 'foreignobject', 'iframe', 'object', 'embed', 'style', 'animate', 'animatetransform', 'animatemotion', 'set', 'handler', 'listener']);
const ATTRIBUTS_NOMBRES = new Set(['x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'stroke-width', 'opacity', 'fill-opacity', 'stroke-opacity', 'font-size']);
const ATTRIBUTS_TEXTE = new Set(['stroke-linecap', 'stroke-linejoin', 'stroke-dasharray', 'text-anchor', 'dominant-baseline', 'font-weight', 'font-family', 'fill-rule']);
const COULEUR = new Set(['fill', 'stroke']);
const TRANSFORM = /^(\s*(translate|rotate|scale|matrix|skewX|skewY)\s*\(\s*[-\d.eE+\s,]*\)\s*)+$/;
const ELEMENTS_MAX = 3000;

const nombre = (v: number): string => String(Math.round(v * 1000) / 1000);
const echapper = (t: string): string => t.replace(/&(?!(amp|lt|gt|quot|apos|#\d+);)/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function lireAttributs(brut: string): Map<string, string> {
  const m = new Map<string, string>();
  const re = /([^\s=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g;
  let r: RegExpExecArray | null;
  while ((r = re.exec(brut)) !== null) m.set((r[1] as string).toLowerCase() === 'viewbox' ? 'viewBox' : (r[1] as string), r[2] ?? r[3] ?? r[4] ?? '');
  return m;
}

function nombreAvecUnite(v: string): number | null {
  const r = /^\s*([-+]?\d*\.?\d+(?:e[-+]?\d+)?)\s*(px|pt|mm)?\s*$/i.exec(v);
  return r === null ? null : Number(r[1]);
}

function attributNettoye(_balise: string, nom: string, valeur: string): string | null {
  if (nom.startsWith('on') || nom.includes(':') || nom === 'style' || nom === 'class' || nom === 'id') return null;
  if (/javascript:|url\s*\(|expression\s*\(|data:|<|&#|&[a-z]+;/i.test(valeur)) return null;
  if (nom === 'd') return /^[-\d\s.,eEMmLlHhVvCcSsQqTtAaZz+]*$/.test(valeur) && valeur.length < 20000 ? valeur.trim() : null;
  if (nom === 'points') return /^[-\d\s.,eE+]*$/.test(valeur) ? valeur.trim() : null;
  if (nom === 'transform') return TRANSFORM.test(valeur) ? valeur.trim() : null;
  if (COULEUR.has(nom)) return valeur.trim().toLowerCase() === 'none' ? 'none' : 'currentColor';
  if (ATTRIBUTS_NOMBRES.has(nom)) {
    const n = nombreAvecUnite(valeur);
    return n === null ? null : nombre(n);
  }
  if (ATTRIBUTS_TEXTE.has(nom)) return /^[\w\s,.%-]*$/.test(valeur) ? valeur : null;
  return null;
}

/** Nettoie un SVG : renvoie un SVG reconstruit et son cadre (viewBox), ou une erreur claire. */
export function nettoyerSvg(texte: string): ResultatSvg {
  if (texte.length > TAILLE_MAX_SVG) return { ok: false, erreur: 'Fichier SVG trop volumineux' };
  if (/<!ENTITY|<!DOCTYPE/i.test(texte)) return { ok: false, erreur: 'SVG avec déclaration de type ou d’entité refusé' };
  const jetons = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<(\/?)([A-Za-z][\w:.-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+)|</g;
  let sortie = '';
  let cadre: { minX: number; minY: number; w: number; h: number } | null = null;
  const pile: { emis: boolean; nom: string }[] = [];
  let elements = 0;
  let r: RegExpExecArray | null;
  while ((r = jetons.exec(texte)) !== null) {
    const [tout, fermant, nomBrut, attrsBruts, autoFermant, contenu] = r;
    if (nomBrut !== undefined) {
      const nom = nomBrut.toLowerCase();
      if (INTERDITES.has(nom)) return { ok: false, erreur: `Balise <${nom}> non autorisée dans un symbole` };
      if (fermant === '/') {
        const haut = pile.pop();
        if (haut?.emis === true) sortie += `</${haut.nom}>`;
        continue;
      }
      const attrs = lireAttributs(attrsBruts ?? '');
      if (nom === 'svg' && cadre === null) {
        const vb = attrs.get('viewBox');
        const nums = vb?.trim().split(/[\s,]+/).map(Number);
        if (nums !== undefined && nums.length === 4 && nums.every(Number.isFinite) && (nums[2] as number) > 0 && (nums[3] as number) > 0) {
          cadre = { minX: nums[0] as number, minY: nums[1] as number, w: nums[2] as number, h: nums[3] as number };
        } else {
          const w = nombreAvecUnite(attrs.get('width') ?? '');
          const h = nombreAvecUnite(attrs.get('height') ?? '');
          if (w === null || h === null || w <= 0 || h <= 0) return { ok: false, erreur: 'SVG sans viewBox ni dimensions' };
          cadre = { minX: 0, minY: 0, w, h };
        }
        pile.push({ emis: false, nom });
        continue;
      }
      const emis = BALISES.has(nom) && cadre !== null;
      if (emis) {
        elements += 1;
        if (elements > ELEMENTS_MAX) return { ok: false, erreur: 'SVG trop complexe' };
        let balise = `<${nom}`;
        for (const [a, v] of attrs) {
          const propre = attributNettoye(nom, a, v);
          if (propre !== null) balise += ` ${a}="${echapper(propre)}"`;
        }
        sortie += autoFermant === '/' ? `${balise}/>` : `${balise}>`;
      }
      if (autoFermant !== '/') pile.push({ emis, nom });
      continue;
    }
    if (contenu !== undefined) {
      const haut = pile[pile.length - 1];
      if (haut?.emis === true && (haut.nom === 'text' || haut.nom === 'tspan')) sortie += echapper(contenu);
      continue;
    }
    if (tout === '<') return { ok: false, erreur: 'SVG mal formé' };
  }
  if (cadre === null) return { ok: false, erreur: 'Ce fichier ne contient pas de SVG' };
  const { minX, minY, w, h } = cadre;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${nombre(minX)} ${nombre(minY)} ${nombre(w)} ${nombre(h)}">${sortie}</svg>`;
  return { ok: true, svg, minX, minY, w, h };
}

// ---- formes → SVG ----

export interface ZoneDessin {
  x: number;
  y: number;
  w: number;
  h: number;
}

const ENTETE = (e: number) => `fill="none" stroke="currentColor" stroke-width="${nombre(e)}" stroke-linecap="round" stroke-linejoin="round"`;

/** Tracé SVG d'un demi-cercle (sens horaire d'un bout à l'autre du diamètre). */
export function cheminDemi(f: Extract<Forme, { t: 'demi' }>): string {
  const { cx, cy, r } = f;
  const [x1, y1, x2, y2] =
    f.sens === 'haut' ? [cx - r, cy, cx + r, cy] : f.sens === 'bas' ? [cx + r, cy, cx - r, cy] : f.sens === 'gauche' ? [cx, cy + r, cx, cy - r] : [cx, cy - r, cx, cy + r];
  return `M${nombre(x1)} ${nombre(y1)} A${nombre(r)} ${nombre(r)} 0 0 1 ${nombre(x2)} ${nombre(y2)}${f.ouvert === true ? '' : ' Z'}`;
}

export function formeVersSvg(f: Forme): string {
  const plein = (p?: boolean) => (p === true ? ' fill="currentColor"' : '');
  switch (f.t) {
    case 'ligne':
      return `<line x1="${nombre(f.x1)}" y1="${nombre(f.y1)}" x2="${nombre(f.x2)}" y2="${nombre(f.y2)}"/>`;
    case 'rect':
      return `<rect x="${nombre(f.x)}" y="${nombre(f.y)}" width="${nombre(f.w)}" height="${nombre(f.h)}"${plein(f.plein)}/>`;
    case 'cercle':
      return `<circle cx="${nombre(f.cx)}" cy="${nombre(f.cy)}" r="${nombre(f.r)}"${plein(f.plein)}/>`;
    case 'arc':
      return `<path d="M${nombre(f.x1)} ${nombre(f.y1)} Q${nombre(f.cx)} ${nombre(f.cy)} ${nombre(f.x2)} ${nombre(f.y2)}"/>`;
    case 'demi':
      return `<path d="${cheminDemi(f)}"${plein(f.plein)}/>`;
    case 'texte':
      return `<text x="${nombre(f.x)}" y="${nombre(f.y)}" font-size="${nombre(f.taille)}" text-anchor="middle" fill="currentColor" stroke="none">${echapper(f.texte)}</text>`;
    case 'chemin':
      return `<path d="${f.d}"${plein(f.plein)}/>`;
  }
}

/** Assemble les formes en SVG (déjà passé par nettoyerSvg, donc sûr). */
export function formesVersSvg(formes: readonly Forme[], zone: ZoneDessin, epaisseur: number): string {
  const brut = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${nombre(zone.x)} ${nombre(zone.y)} ${nombre(zone.w)} ${nombre(zone.h)}"><g ${ENTETE(epaisseur)}>${formes.map(formeVersSvg).join('')}</g></svg>`;
  const r = nettoyerSvg(brut);
  return r.ok ? r.svg : brut;
}

/**
 * SVG nettoyé → formes modifiables, si c'est possible (pas de transformation, formes simples).
 * Les polylignes, ellipses et tracés deviennent des « chemin » déplaçables et supprimables.
 */
export function svgVersFormes(svgNettoye: string): Forme[] | undefined {
  if (/\btransform=/.test(svgNettoye)) return undefined;
  const formes: Forme[] = [];
  const remplis: boolean[] = [false];
  const re = /<(\/?)([a-z]+)([^>]*?)(\/?)>|([^<]+)/g;
  let nomTexte: { x: number; y: number; taille: number } | null = null;
  let r: RegExpExecArray | null;
  const num = (a: Map<string, string>, k: string, d = 0) => (a.has(k) ? Number(a.get(k)) : d);
  while ((r = re.exec(svgNettoye)) !== null) {
    const [, fermant, nom, attrsBruts, auto, texte] = r;
    if (texte !== undefined) {
      if (nomTexte !== null && texte.trim() !== '') formes.push({ t: 'texte', ...nomTexte, texte: texte.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&amp;/g, '&') });
      continue;
    }
    if (nom === undefined) continue;
    if (fermant === '/') {
      if (nom === 'g') remplis.pop();
      if (nom === 'text') nomTexte = null;
      continue;
    }
    const a = lireAttributs(attrsBruts ?? '');
    const heritePlein = remplis[remplis.length - 1] ?? false;
    const plein = a.has('fill') ? a.get('fill') !== 'none' : heritePlein;
    if (nom === 'g') {
      if (auto !== '/') remplis.push(plein);
    } else if (nom === 'line') formes.push({ t: 'ligne', x1: num(a, 'x1'), y1: num(a, 'y1'), x2: num(a, 'x2'), y2: num(a, 'y2') });
    else if (nom === 'rect') formes.push({ t: 'rect', x: num(a, 'x'), y: num(a, 'y'), w: num(a, 'width'), h: num(a, 'height'), ...(plein && { plein }) });
    else if (nom === 'circle') formes.push({ t: 'cercle', cx: num(a, 'cx'), cy: num(a, 'cy'), r: num(a, 'r'), ...(plein && { plein }) });
    else if (nom === 'ellipse') {
      const rx = num(a, 'rx');
      const ry = num(a, 'ry');
      const cx = num(a, 'cx');
      const cy = num(a, 'cy');
      formes.push({ t: 'chemin', d: `M${nombre(cx - rx)} ${nombre(cy)} A${nombre(rx)} ${nombre(ry)} 0 1 0 ${nombre(cx + rx)} ${nombre(cy)} A${nombre(rx)} ${nombre(ry)} 0 1 0 ${nombre(cx - rx)} ${nombre(cy)}Z`, ...(plein && { plein }) });
    } else if (nom === 'path') {
      const d = a.get('d') ?? '';
      const q = /^M\s*([-\d.]+)[\s,]+([-\d.]+)\s*Q\s*([-\d.]+)[\s,]+([-\d.]+)[\s,]+([-\d.]+)[\s,]+([-\d.]+)\s*$/.exec(d);
      const dm = /^M\s*([-\d.]+)[\s,]+([-\d.]+)\s*A\s*([-\d.]+)[\s,]+([-\d.]+)\s+0\s+0\s+1\s+([-\d.]+)[\s,]+([-\d.]+)(\s*Z)?\s*$/.exec(d);
      const demi = dm === null ? null : lireDemi(dm.slice(1, 7).map(Number) as [number, number, number, number, number, number], dm[7] === undefined);
      if (demi !== null) formes.push({ ...demi, ...(plein && { plein }) });
      else if (q !== null) formes.push({ t: 'arc', x1: Number(q[1]), y1: Number(q[2]), cx: Number(q[3]), cy: Number(q[4]), x2: Number(q[5]), y2: Number(q[6]) });
      else formes.push({ t: 'chemin', d, ...(plein && { plein }) });
    } else if (nom === 'polyline' || nom === 'polygon') {
      const pts = (a.get('points') ?? '').trim().split(/[\s,]+/).map(Number);
      if (pts.length >= 4 && pts.every(Number.isFinite)) {
        let d = `M${pts[0]} ${pts[1]}`;
        for (let i = 2; i + 1 < pts.length; i += 2) d += ` L${pts[i]} ${pts[i + 1]}`;
        formes.push({ t: 'chemin', d: nom === 'polygon' ? `${d}Z` : d, ...(plein && { plein }) });
      }
    } else if (nom === 'text' && auto !== '/') nomTexte = { x: num(a, 'x'), y: num(a, 'y'), taille: num(a, 'font-size', 12) };
  }
  return formes;
}

// ---- validation d'un symbole personnalisé ----

export type ResultatPerso = { ok: true; perso: SymbolePerso } | { ok: false; erreurs: string[] };

const nettoyerDessin = (d: unknown, nom: string, erreurs: string[]): DessinPerso | undefined => {
  if (typeof d !== 'object' || d === null || typeof (d as DessinPerso).svg !== 'string') {
    erreurs.push(`${nom} : dessin requis`);
    return undefined;
  }
  const r = nettoyerSvg((d as DessinPerso).svg);
  if (!r.ok) {
    erreurs.push(`${nom} : ${r.erreur}`);
    return undefined;
  }
  const formes = (d as DessinPerso).formes;
  return { svg: r.svg, ...(Array.isArray(formes) && { formes: formes as Forme[] }) };
};

/** Valide et nettoie un symbole personnalisé (SVG reconstruits, id en « perso-… »). */
export function validerSymbolePerso(brut: unknown): ResultatPerso {
  const erreurs: string[] = [];
  if (typeof brut !== 'object' || brut === null) return { ok: false, erreurs: ['Symbole personnalisé invalide'] };
  const b = brut as Record<string, unknown>;
  const v = validerSymbole(b.symbole);
  if (!v.ok) return { ok: false, erreurs: v.erreurs };
  if (!v.symbole.id.startsWith(PREFIXE_PERSO)) erreurs.push(`id : doit commencer par « ${PREFIXE_PERSO} »`);
  const plan = nettoyerDessin(b.plan, 'plan', erreurs);
  const uni = b.uni === undefined ? undefined : nettoyerDessin(b.uni, 'unifilaire', erreurs);
  if ((v.symbole.unifilaire !== undefined) !== (b.uni !== undefined)) erreurs.push('unifilaire : le dessin et le rôle vont ensemble');
  if (erreurs.length > 0 || plan === undefined) return { ok: false, erreurs };
  const symbole = { ...v.symbole, perso: true, svg: `${v.symbole.id}.svg`, ...(v.symbole.unifilaire !== undefined && { unifilaire: { ...v.symbole.unifilaire, svg: `${v.symbole.id}.svg` } }) };
  return { ok: true, perso: { symbole, plan, ...(uni !== undefined && { uni }) } };
}

/** « Prise de cave » → « perso-prise-de-cave » */
export function idPersoDepuisNom(nom: string): string {
  const slug = nom
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${PREFIXE_PERSO}${slug === '' ? 'symbole' : slug}`;
}

const NB_PARAMS: Record<string, number> = { m: 2, l: 2, h: 1, v: 1, c: 6, s: 4, q: 4, t: 2, a: 7, z: 0 };

/** Décale un tracé SVG (commandes absolues décalées, relatives inchangées sauf le tout premier M). */
export function deplacerChemin(d: string, dx: number, dy: number): string {
  const jetons = d.match(/[A-Za-z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) ?? [];
  let sortie = '';
  let cmd = '';
  let k = 0;
  let premier = true;
  for (const j of jetons) {
    if (/[A-Za-z]/.test(j)) {
      cmd = j;
      k = 0;
      sortie += j;
      continue;
    }
    const n = NB_PARAMS[cmd.toLowerCase()] ?? 0;
    if (n === 0) continue;
    const i = k % n;
    const absolu = cmd === cmd.toUpperCase() || (premier && cmd === 'm');
    const lettre = cmd.toLowerCase();
    let v = Number(j);
    if (absolu) {
      const estX = lettre === 'h' || (lettre === 'a' ? i === 5 : lettre !== 'v' && i % 2 === 0);
      const estY = lettre === 'v' || (lettre === 'a' ? i === 6 : lettre !== 'h' && i % 2 === 1);
      if (estX) v += dx;
      else if (estY) v += dy;
    }
    sortie += `${k > 0 ? ' ' : ''}${nombre(v)}`;
    k += 1;
    if (k % n === 0) premier = false;
    if (k % n === 0 && k > 0) sortie += ' ';
  }
  return sortie.trim();
}

/** Reconnaît un demi-cercle dans « M x1 y1 A r r 0 0 1 x2 y2 [Z] » (diamètre horizontal ou vertical). */
function lireDemi([x1, y1, rx, ry, x2, y2]: [number, number, number, number, number, number], ouvert: boolean): Extract<Forme, { t: 'demi' }> | null {
  const proche = (a: number, b: number) => Math.abs(a - b) < 0.01;
  if (!proche(rx, ry) || rx <= 0) return null;
  const base = { t: 'demi' as const, r: rx, ...(ouvert && { ouvert }) };
  if (proche(y1, y2) && proche(Math.abs(x2 - x1), 2 * rx)) return x2 > x1 ? { ...base, cx: (x1 + x2) / 2, cy: y1, sens: 'haut' } : { ...base, cx: (x1 + x2) / 2, cy: y1, sens: 'bas' };
  if (proche(x1, x2) && proche(Math.abs(y2 - y1), 2 * rx)) return y2 < y1 ? { ...base, cx: x1, cy: (y1 + y2) / 2, sens: 'gauche' } : { ...base, cx: x1, cy: (y1 + y2) / 2, sens: 'droite' };
  return null;
}


// ---- rotation et miroir des formes (éditeur de symboles) ----

export type OperationForme = 'pivoter-droite' | 'pivoter-gauche' | 'miroir-h' | 'miroir-v';
export interface Pt {
  x: number;
  y: number;
}
const arr = (v: number): number => Math.round(v * 1000) / 1000;

/** Image d'un point par l'opération, autour de c (repère écran : y vers le bas ; « droite » = sens des aiguilles d'une montre). */
export function transformerPoint(p: Pt, op: OperationForme, c: Pt): Pt {
  const dx = p.x - c.x;
  const dy = p.y - c.y;
  switch (op) {
    case 'pivoter-droite':
      return { x: arr(c.x - dy), y: arr(c.y + dx) };
    case 'pivoter-gauche':
      return { x: arr(c.x + dy), y: arr(c.y - dx) };
    case 'miroir-h':
      return { x: arr(c.x - dx), y: arr(p.y) };
    case 'miroir-v':
      return { x: arr(p.x), y: arr(c.y - dy) };
  }
}

type Sens = 'haut' | 'bas' | 'gauche' | 'droite';
const SENS_DROITE: Record<Sens, Sens> = { haut: 'droite', droite: 'bas', bas: 'gauche', gauche: 'haut' };
const SENS_GAUCHE: Record<Sens, Sens> = { haut: 'gauche', gauche: 'bas', bas: 'droite', droite: 'haut' };
const SENS_H: Record<Sens, Sens> = { haut: 'haut', bas: 'bas', gauche: 'droite', droite: 'gauche' };
const SENS_V: Record<Sens, Sens> = { haut: 'bas', bas: 'haut', gauche: 'gauche', droite: 'droite' };

/** Segment de tracé en coordonnées absolues (H, V et relatifs ramenés à L / absolu). */
interface SegmentChemin {
  c: 'M' | 'L' | 'C' | 'S' | 'Q' | 'T' | 'A' | 'Z';
  /** Points (x, y) en absolu */
  pts: Pt[];
  /** Arc : rayons, rotation (degrés), indicateurs */
  arc?: { rx: number; ry: number; rot: number; grand: number; balayage: number };
}

function lireChemin(d: string): SegmentChemin[] {
  const jetons = d.match(/[A-Za-z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) ?? [];
  const res: SegmentChemin[] = [];
  let cmd = '';
  let i = 0;
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  const num = (): number => Number(jetons[i++]);
  const lettre = (): boolean => i < jetons.length && /[A-Za-z]/.test(jetons[i] as string);
  while (i < jetons.length) {
    if (lettre()) cmd = jetons[i++] as string;
    else if (cmd === 'M') cmd = 'L';
    else if (cmd === 'm') cmd = 'l';
    const rel = cmd === cmd.toLowerCase();
    const ox = rel ? cx : 0;
    const oy = rel ? cy : 0;
    switch (cmd.toLowerCase()) {
      case 'm':
      case 'l': {
        const x = num() + ox;
        const y = num() + oy;
        res.push({ c: cmd.toLowerCase() === 'm' ? 'M' : 'L', pts: [{ x, y }] });
        cx = x;
        cy = y;
        if (cmd.toLowerCase() === 'm') {
          sx = x;
          sy = y;
        }
        break;
      }
      case 'h': {
        const x = num() + ox;
        res.push({ c: 'L', pts: [{ x, y: cy }] });
        cx = x;
        break;
      }
      case 'v': {
        const y = num() + oy;
        res.push({ c: 'L', pts: [{ x: cx, y }] });
        cy = y;
        break;
      }
      case 'c': {
        const p = [0, 1, 2].map(() => ({ x: num() + ox, y: num() + oy }));
        res.push({ c: 'C', pts: p });
        cx = (p[2] as Pt).x;
        cy = (p[2] as Pt).y;
        break;
      }
      case 's':
      case 'q': {
        const p = [0, 1].map(() => ({ x: num() + ox, y: num() + oy }));
        res.push({ c: cmd.toLowerCase() === 's' ? 'S' : 'Q', pts: p });
        cx = (p[1] as Pt).x;
        cy = (p[1] as Pt).y;
        break;
      }
      case 't': {
        const p = { x: num() + ox, y: num() + oy };
        res.push({ c: 'T', pts: [p] });
        cx = p.x;
        cy = p.y;
        break;
      }
      case 'a': {
        const rx = num();
        const ry = num();
        const rot = num();
        const grand = num();
        const balayage = num();
        const p = { x: num() + ox, y: num() + oy };
        res.push({ c: 'A', pts: [p], arc: { rx, ry, rot, grand, balayage } });
        cx = p.x;
        cy = p.y;
        break;
      }
      case 'z':
        res.push({ c: 'Z', pts: [] });
        cx = sx;
        cy = sy;
        break;
      default:
        i += 1;
    }
  }
  return res;
}

/** Points d'un tracé (extrémités et points de contrôle), pour en estimer l'encombrement. */
export function pointsChemin(d: string): Pt[] {
  return lireChemin(d).flatMap((s) => s.pts);
}

/** Applique une rotation / un miroir à un tracé SVG (réécrit en coordonnées absolues). */
export function transformerChemin(d: string, op: OperationForme, c: Pt): string {
  const reflexion = op === 'miroir-h' || op === 'miroir-v';
  return lireChemin(d)
    .map((s) => {
      const pts = s.pts.map((p) => transformerPoint(p, op, c));
      const xy = pts.map((p) => `${arr(p.x)} ${arr(p.y)}`).join(' ');
      if (s.c === 'Z') return 'Z';
      if (s.c === 'A' && s.arc !== undefined) {
        const rot = reflexion ? -s.arc.rot : s.arc.rot + (op === 'pivoter-droite' ? 90 : -90);
        const balayage = reflexion ? 1 - s.arc.balayage : s.arc.balayage;
        return `A${arr(s.arc.rx)} ${arr(s.arc.ry)} ${arr(rot)} ${s.arc.grand} ${balayage} ${xy}`;
      }
      return `${s.c}${xy}`;
    })
    .join('');
}

/** Image d'une forme par une rotation de 90° ou un miroir autour de c. */
export function transformerForme(f: Forme, op: OperationForme, c: Pt): Forme {
  const t = (x: number, y: number): Pt => transformerPoint({ x, y }, op, c);
  switch (f.t) {
    case 'ligne': {
      const a = t(f.x1, f.y1);
      const b = t(f.x2, f.y2);
      return { ...f, x1: a.x, y1: a.y, x2: b.x, y2: b.y };
    }
    case 'arc': {
      const a = t(f.x1, f.y1);
      const b = t(f.x2, f.y2);
      const k = t(f.cx, f.cy);
      return { ...f, x1: a.x, y1: a.y, x2: b.x, y2: b.y, cx: k.x, cy: k.y };
    }
    case 'rect': {
      const a = t(f.x, f.y);
      const b = t(f.x + f.w, f.y + f.h);
      return { ...f, x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
    }
    case 'cercle': {
      const k = t(f.cx, f.cy);
      return { ...f, cx: k.x, cy: k.y };
    }
    case 'demi': {
      const k = t(f.cx, f.cy);
      const table = op === 'pivoter-droite' ? SENS_DROITE : op === 'pivoter-gauche' ? SENS_GAUCHE : op === 'miroir-h' ? SENS_H : SENS_V;
      return { ...f, cx: k.x, cy: k.y, sens: table[f.sens] };
    }
    case 'texte': {
      const k = t(f.x, f.y);
      return { ...f, x: k.x, y: k.y };
    }
    case 'chemin':
      return { ...f, d: transformerChemin(f.d, op, c) };
  }
}

/** Encombrement approché d'une forme (pour trouver le centre d'une sélection). */
export function boiteForme(f: Forme): { x0: number; y0: number; x1: number; y1: number } {
  const de = (pts: Pt[]) => ({ x0: Math.min(...pts.map((p) => p.x)), y0: Math.min(...pts.map((p) => p.y)), x1: Math.max(...pts.map((p) => p.x)), y1: Math.max(...pts.map((p) => p.y)) });
  switch (f.t) {
    case 'ligne':
      return de([{ x: f.x1, y: f.y1 }, { x: f.x2, y: f.y2 }]);
    case 'arc':
      return de([{ x: f.x1, y: f.y1 }, { x: f.x2, y: f.y2 }, { x: f.cx, y: f.cy }]);
    case 'rect':
      return { x0: f.x, y0: f.y, x1: f.x + f.w, y1: f.y + f.h };
    case 'cercle':
    case 'demi':
      return { x0: f.cx - f.r, y0: f.cy - f.r, x1: f.cx + f.r, y1: f.cy + f.r };
    case 'texte': {
      const w = Math.max(f.texte.length * f.taille * 0.6, f.taille);
      return { x0: f.x - w / 2, y0: f.y - f.taille, x1: f.x + w / 2, y1: f.y };
    }
    case 'chemin': {
      const pts = pointsChemin(f.d);
      return pts.length === 0 ? { x0: 0, y0: 0, x1: 0, y1: 0 } : de(pts);
    }
  }
}
