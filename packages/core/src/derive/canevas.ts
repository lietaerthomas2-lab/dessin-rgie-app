// Schéma libre : géométrie des éléments, lecture des liens électriques, génération automatique.
import type { Bibliotheque } from '../model/symbole.ts';
import type { Borne, Canevas, Circuit, Differentiel, Disjoncteur, Fil, Id, NoeudCanevas, Point, PoseCable, Projet, TypeNoeud } from '../model/types.ts';
import { coffretAlimente, coffretsEnAval, listeTableaux, tableauDuCircuit } from './coffrets.ts';
import { differentielsAvecGeneral, numerosPoints, ordreCircuits, TABLEAU_PAR_DEFAUT } from './unifilaire.ts';

export const GRILLE_CANEVAS = 10;
export const HAUTEUR_APPAREIL = 100;
export const HAUTEUR_COMPTEUR = 60;
export const HAUTEUR_SYMBOLE = 40;
export const PAS_SYMBOLE = 50;
/** Un symbole de bout de ligne se dessine à l'horizontale, comme dans l'unifilaire automatique : borne amont à gauche, aval à droite. */
export const LARGEUR_SYMBOLE = 60;
export const PAS_LIGNE = 40;
export const LARGEUR_BARRE_DEFAUT = 200;
export const LARGEUR_TABLEAU_DEFAUT = 400;
export const HAUTEUR_TABLEAU_DEFAUT = 360;

export const hauteurNoeud = (n: Pick<NoeudCanevas, 'type' | 'hauteur'>): number =>
  n.type === 'compteur' ? HAUTEUR_COMPTEUR : n.type === 'symbole' ? 0 : n.type === 'tableau' ? (n.hauteur ?? HAUTEUR_TABLEAU_DEFAUT) : n.type === 'barre' ? 0 : HAUTEUR_APPAREIL;

export const largeurNoeud = (n: Pick<NoeudCanevas, 'type' | 'largeur'>): number =>
  n.type === 'barre' ? (n.largeur ?? LARGEUR_BARRE_DEFAUT) : n.type === 'tableau' ? (n.largeur ?? LARGEUR_TABLEAU_DEFAUT) : 40;

/** Borne valide pour ce type d'élément ? (le cadre de tableau n'a pas de borne) */
export function borneValide(type: TypeNoeud, borne: Borne): boolean {
  if (type === 'tableau') return false;
  if (type === 'barre') return typeof borne === 'number' && borne >= 0 && borne <= 1;
  return borne === 'amont' || borne === 'aval';
}

/** Où se trouve la borne dans le canevas. Les appareils se dessinent vers le haut à partir de leur borne amont. */
export function positionBorne(n: NoeudCanevas, borne: Borne): Point | null {
  if (!borneValide(n.type, borne)) return null;
  if (n.type === 'barre') return { x: n.position.x + (borne as number) * largeurNoeud(n), y: n.position.y };
  if (n.type === 'symbole') return { x: n.position.x + (borne === 'aval' ? LARGEUR_SYMBOLE : 0), y: n.position.y };
  return { x: n.position.x, y: n.position.y - (borne === 'aval' ? hauteurNoeud(n) : 0) };
}

const memeBorne = (a: { noeudId: Id; borne: Borne }, b: { noeudId: Id; borne: Borne }) => a.noeudId === b.noeudId && a.borne === b.borne;

/** Fils accrochés à un élément ; `autre` = l'extrémité opposée. */
export function filsDe(c: Canevas, noeudId: Id, borne?: Borne): { fil: Fil; ici: Fil['de']; autre: Fil['de'] }[] {
  const r: { fil: Fil; ici: Fil['de']; autre: Fil['de'] }[] = [];
  for (const fil of Object.values(c.fils)) {
    if (fil.de.noeudId === noeudId && (borne === undefined || fil.de.borne === borne)) r.push({ fil, ici: fil.de, autre: fil.vers });
    else if (fil.vers.noeudId === noeudId && (borne === undefined || fil.vers.borne === borne)) r.push({ fil, ici: fil.vers, autre: fil.de });
  }
  return r;
}

export { memeBorne };

const PREFIXES: Partial<Record<TypeNoeud, string>> = { disjoncteur: 'Q', differentiel: 'ID', compteur: 'P', barre: 'B' };

/** Prochain repère libre pour ce type d'élément : Q1, Q2… (vide pour les types sans repère). */
export function repereSuivant(c: Canevas | undefined, type: TypeNoeud): string | undefined {
  const pre = PREFIXES[type];
  if (pre === undefined) return undefined;
  const pris = new Set(Object.values(c?.noeuds ?? {}).map((n) => n.repere));
  for (let i = 1; ; i += 1) if (!pris.has(`${pre}${i}`)) return `${pre}${i}`;
}

/** Éléments directement en amont : ceux dont la borne aval alimente celui-ci (pour une barre : tout ce qui y est raccordé par son aval). */
export function alimentants(c: Canevas, noeudId: Id): NoeudCanevas[] {
  const n = c.noeuds[noeudId];
  if (n === undefined) return [];
  const res: NoeudCanevas[] = [];
  for (const { autre } of filsDe(c, noeudId, n.type === 'barre' ? undefined : 'amont')) {
    const o = c.noeuds[autre.noeudId];
    if (o === undefined) continue;
    if (o.type === 'barre') {
      if (n.type !== 'barre') res.push(o);
    } else if (autre.borne === 'aval') res.push(o);
  }
  return res;
}

/** Le différentiel le plus proche en amont de cet élément (en remontant à travers barres, disjoncteurs, compteur…). */
export function differentielAlimentant(c: Canevas, noeudId: Id): NoeudCanevas | undefined {
  const vus = new Set<Id>([noeudId]);
  let niveau = alimentants(c, noeudId);
  while (niveau.length > 0) {
    const d = niveau.find((x) => x.type === 'differentiel');
    if (d !== undefined) return d;
    const suivant: NoeudCanevas[] = [];
    for (const x of niveau) {
      if (vus.has(x.id)) continue;
      vus.add(x.id);
      suivant.push(...alimentants(c, x.id));
    }
    niveau = suivant;
  }
  return undefined;
}

/** Circuit dont le disjoncteur alimente (en remontant à travers barres, différentiels…) cet élément ; undefined = l'arrivée. */
export function circuitAlimentant(c: Canevas, noeudId: Id): Id | undefined {
  const vus = new Set<Id>([noeudId]);
  let niveau = alimentants(c, noeudId);
  while (niveau.length > 0) {
    const d = niveau.find((x) => x.type === 'disjoncteur' && x.circuitId !== undefined);
    if (d !== undefined) return d.circuitId;
    const suivant: NoeudCanevas[] = [];
    for (const x of niveau) {
      if (vus.has(x.id)) continue;
      vus.add(x.id);
      suivant.push(...alimentants(c, x.id));
    }
    niveau = suivant;
  }
  return undefined;
}

// ---- chaîne d'arrivée (tête de l'installation), lue dans l'ordre où l'électricien l'a câblée ----

export type ItemChaine =
  | { kind: 'disjoncteur'; disjoncteur: Disjoncteur; repere?: string }
  | { kind: 'differentiel'; differentiel: Differentiel; repere?: string }
  | { kind: 'compteur'; texte: string; repere?: string }
  | { kind: 'cable'; texte: string; pose?: PoseCable };

export const disjoncteurLibre = (n: NoeudCanevas): Disjoncteur => n.disjoncteur ?? DISJONCTEUR_LIBRE_DEFAUT;
export const DISJONCTEUR_LIBRE_DEFAUT: Disjoncteur = { poles: 2, courbe: 'C', calibreA: 32, pouvoirCoupureA: 3000 };

/**
 * Appareils câblés entre l'arrivée et la première barre : disjoncteurs sans circuit, différentiels, compteur,
 * avec le texte des câbles posés sur les fils. Absent si le schéma libre n'a pas de tête reconnaissable.
 */
export function chaineTete(p: Projet): ItemChaine[] | undefined {
  const c = p.canevas;
  if (c === undefined) return undefined;
  const diffs = differentielsAvecGeneral(p.infos.tableau ?? TABLEAU_PAR_DEFAUT);
  const estTete = (n: NoeudCanevas) => (n.type === 'disjoncteur' && n.circuitId === undefined) || n.type === 'differentiel' || n.type === 'compteur';
  let meilleure: ItemChaine[] = [];
  const sources = Object.values(c.noeuds)
    .filter((n) => estTete(n) && filsDe(c, n.id, 'amont').length === 0)
    .sort((a, b) => a.position.x - b.position.x || b.position.y - a.position.y);
  for (const src of sources) {
    const chaine: ItemChaine[] = [];
    const vus = new Set<Id>();
    let cur: NoeudCanevas | undefined = src;
    while (cur !== undefined && !vus.has(cur.id)) {
      vus.add(cur.id);
      const rep = cur.repere !== undefined ? { repere: cur.repere } : {};
      if (cur.type === 'disjoncteur') chaine.push({ kind: 'disjoncteur', disjoncteur: disjoncteurLibre(cur), ...rep });
      else if (cur.type === 'compteur') chaine.push({ kind: 'compteur', texte: cur.texte ?? 'kWh', ...rep });
      else {
        const d = diffs.find((x) => x.id === cur?.differentielId);
        if (d === undefined) break;
        chaine.push({ kind: 'differentiel', differentiel: d, ...rep });
      }
      const sorties = filsDe(c, cur.id, 'aval');
      if (sorties.length !== 1) break;
      const sortie = sorties[0];
      if (sortie === undefined) break;
      if (sortie.fil.cable !== undefined && sortie.fil.cable !== '') chaine.push({ kind: 'cable', texte: sortie.fil.cable });
      const suivant: NoeudCanevas | undefined = c.noeuds[sortie.autre.noeudId];
      cur = suivant !== undefined && estTete(suivant) && sortie.autre.borne === 'amont' ? suivant : undefined;
    }
    if (chaine.length > meilleure.length) meilleure = chaine;
  }
  // Un différentiel seul, sans rien en amont, est celui d'un groupe de circuits (barre sous différentiel), pas une arrivée.
  const utile = meilleure.some((i) => i.kind === 'compteur' || i.kind === 'disjoncteur') || meilleure.filter((i) => i.kind === 'differentiel').length >= 2;
  return utile ? meilleure : undefined;
}

/** Différentiels de tête : ils figurent dans la chaîne d'arrivée, pas comme barre de circuits. */
export function differentielsDeTete(p: Projet): Set<Id> {
  return new Set((chaineTete(p) ?? []).flatMap((i) => (i.kind === 'differentiel' ? [i.differentiel.id] : [])));
}

/** Symbole de bout de ligne → (symbole relié au disjoncteur, ce disjoncteur). Un symbole relié sous un autre suit sa ligne. */
function racineSymbole(c: Canevas, id: Id, vus: Set<Id>): { racine: NoeudCanevas; disjoncteur: NoeudCanevas } | undefined {
  if (vus.has(id)) return undefined;
  vus.add(id);
  for (const { autre } of filsDe(c, id, 'amont')) {
    const o = c.noeuds[autre.noeudId];
    if (o === undefined || autre.borne !== 'aval') continue;
    if (o.type === 'disjoncteur') {
      const racine = c.noeuds[id];
      return racine === undefined ? undefined : { racine, disjoncteur: o };
    }
    if (o.type === 'symbole') return racineSymbole(c, o.id, vus);
  }
  return undefined;
}

/**
 * Aligne le projet sur ce que le schéma libre montre :
 * - `differentielId` de chaque circuit posé = le différentiel qui l'alimente ;
 * - circuit et numéro de ligne des symboles reliés à un disjoncteur (un symbole relié sous un autre est sur la même ligne).
 * Un symbole qui n'est relié à rien n'est pas touché.
 */
export function synchroniserCircuits(p: Projet): Projet {
  const c = p.canevas;
  if (c === undefined) return p;
  const diffs = (p.infos.tableau ?? TABLEAU_PAR_DEFAUT).differentiels;
  let circuits = p.circuits;
  const tete = differentielsDeTete(p);
  for (const n of Object.values(c.noeuds)) {
    if (n.type !== 'disjoncteur' || n.circuitId === undefined) continue;
    const circuit = circuits[n.circuitId];
    if (circuit === undefined) continue;
    const nearest = differentielAlimentant(c, n.id)?.differentielId;
    const dId = nearest !== undefined && !tete.has(nearest) ? nearest : undefined;
    const attendu = dId !== undefined && diffs.some((d) => d.id === dId) ? dId : undefined;
    if (circuit.differentielId === attendu) continue;
    const { differentielId: _ancien, ...reste } = circuit;
    circuits = { ...circuits, [circuit.id]: attendu === undefined ? reste : { ...reste, differentielId: attendu } };
  }
  let q: Projet = circuits === p.circuits ? p : { ...p, circuits };

  // un différentiel de tête de coffret n'est pas un groupe : les circuits du coffret n'y sont pas rattachés
  for (const ci of Object.values(q.circuits)) {
    if (ci.differentielId === undefined || tableauDuCircuit(q, ci) === undefined) continue;
    const d = diffs.find((x) => x.id === ci.differentielId);
    if (d?.coffretId === undefined) continue;
    const { differentielId: _x, ...reste } = ci;
    q = { ...q, circuits: { ...q.circuits, [ci.id]: reste } };
  }
  // coffrets : l'appartenance d'un circuit à un coffret est choisie à la main (commandes creerCoffretDepuisNoeuds / affecterCoffret) ; le câblage ne la déduit plus

  // tête de chaque coffret : disjoncteur et différentiel câblés entre le circuit amont et la barre du coffret
  for (const st of Object.values(q.sousTableaux ?? {})) {
    const dep = Object.values(c.noeuds).find((n) => n.type === 'disjoncteur' && n.circuitId !== undefined && q.circuits[n.circuitId]?.tableauId === st.id);
    if (dep === undefined) continue;
    const barre = alimentants(c, dep.id).find((x) => x.type === 'barre');
    if (barre === undefined) continue;
    const items: NoeudCanevas[] = [];
    let cur: NoeudCanevas | undefined = alimentants(c, barre.id)[0];
    while (cur !== undefined && items.length < 6 && !(cur.type === 'disjoncteur' && cur.circuitId !== undefined) && (cur.type === 'disjoncteur' || cur.type === 'differentiel')) {
      items.push(cur);
      cur = alimentants(c, cur.id)[0];
    }
    const dj = items.find((i) => i.type === 'disjoncteur');
    const df = items.find((i) => i.type === 'differentiel' && i.differentielId !== undefined);
    const tab = q.infos.tableau ?? TABLEAU_PAR_DEFAUT;
    const diffs = tab.differentiels.map((d) => (d.id === df?.differentielId ? (d.coffretId === st.id ? d : { ...d, coffretId: st.id }) : d.coffretId === st.id ? (({ coffretId: _x, ...r }) => r)(d) : d));
    if (diffs.some((d, i) => d !== tab.differentiels[i])) q = { ...q, infos: { ...q.infos, tableau: { ...tab, differentiels: diffs } } };
    const { disjoncteurGeneral: _ancienDj, ...sansDj } = st;
    const nouveauSt = dj !== undefined ? { ...sansDj, disjoncteurGeneral: disjoncteurLibre(dj) } : sansDj;
    if (JSON.stringify(nouveauSt) !== JSON.stringify(st)) q = { ...q, sousTableaux: { ...(q.sousTableaux ?? {}), [st.id]: nouveauSt } };
  }
  // symboles de bout de ligne
  const reliees = new Map<Id, { racine: NoeudCanevas; circuitId: Id }>();
  for (const n of Object.values(c.noeuds)) {
    if (n.type !== 'symbole' || n.elementId === undefined || !(n.elementId in q.elements)) continue;
    const r = racineSymbole(c, n.id, new Set());
    if (r?.disjoncteur.circuitId === undefined || !(r.disjoncteur.circuitId in q.circuits)) continue;
    reliees.set(n.elementId, { racine: r.racine, circuitId: r.disjoncteur.circuitId });
  }
  if (reliees.size === 0) return q;
  const points = numerosPoints(q);
  const racinesParCircuit = new Map<Id, NoeudCanevas[]>();
  for (const { racine, circuitId } of reliees.values()) {
    const l = racinesParCircuit.get(circuitId) ?? [];
    if (!l.some((r) => r.id === racine.id)) l.push(racine);
    racinesParCircuit.set(circuitId, l);
  }
  const pointDeRacine = new Map<Id, number>();
  for (const [circuitId, racines] of racinesParCircuit) {
    let base = 0;
    for (const el of Object.values(q.elements)) {
      if (el.circuitId === circuitId && !reliees.has(el.id)) base = Math.max(base, points.get(el.id) ?? 0);
    }
    racines.sort((a, b) => b.position.y - a.position.y || a.position.x - b.position.x);
    racines.forEach((r, i) => pointDeRacine.set(r.id, base + 1 + i));
  }
  let elements = q.elements;
  for (const [elementId, { racine, circuitId }] of reliees) {
    const el = elements[elementId];
    const point = pointDeRacine.get(racine.id);
    if (el === undefined || point === undefined || (el.circuitId === circuitId && el.point === point)) continue;
    elements = { ...elements, [elementId]: { ...el, circuitId, point } };
  }
  q = elements === q.elements ? q : { ...q, elements };
  return q;
}

/**
 * Disposition automatique, de bas en haut comme l'unifilaire : disjoncteur général, compteur, (différentiels de tête),
 * barre d'alimentation, un différentiel et une barre par groupe, les disjoncteurs, puis les symboles de chaque circuit.
 * `bib` sert à mettre la commande (interrupteur) avant la charge (lampe) sur une même ligne.
 */
/** Le projet privé de ce que l'utilisateur a retiré du schéma à la main (circuits, symboles, différentiels masqués). */
function sansMasques(p: Projet): Projet {
  const m = new Set(p.canevas?.masques ?? []);
  if (m.size === 0) return p;
  const circuits = Object.fromEntries(Object.entries(p.circuits).filter(([id]) => !m.has(id)));
  const elements = Object.fromEntries(Object.entries(p.elements).filter(([id, el]) => !m.has(id) && (el.circuitId === undefined || !m.has(el.circuitId))));
  const t = p.infos.tableau;
  return { ...p, circuits, elements, infos: t === undefined ? p.infos : { ...p.infos, tableau: { ...t, differentiels: t.differentiels.filter((d) => !m.has(d.id)) } } };
}

export function genererCanevas(p0: Projet, bib?: Bibliotheque): Canevas {
  const cv = genererCanevasBrut(sansMasques(p0), bib);
  const masques = p0.canevas?.masques;
  return masques !== undefined && masques.length > 0 ? { ...cv, masques } : cv;
}

function genererCanevasBrut(p: Projet, bib?: Bibliotheque): Canevas {
  const noeuds: Record<Id, NoeudCanevas> = {};
  const fils: Record<Id, Fil> = {};
  let k = 0;
  const id = (pre: string) => `${pre}${++k}`;
  const relier = (de: Fil['de'], vers: Fil['vers'], cable?: string) => {
    const f = id('f');
    fils[f] = { id: f, de, vers, ...(cable !== undefined && cable !== '' && { cable }) };
  };
  const nouveau = (n: Omit<NoeudCanevas, 'id'>, pre: string): NoeudCanevas => {
    const nid = id(pre);
    const repere = repereSuivant({ noeuds, fils }, n.type);
    const noeud: NoeudCanevas = { id: nid, ...n, ...(repere !== undefined && { repere }) };
    noeuds[nid] = noeud;
    return noeud;
  };
  const t = p.infos.tableau ?? TABLEAU_PAR_DEFAUT;
  const tous = ordreCircuits(p);
  const ordre = tous.filter((c) => tableauDuCircuit(p, c) === undefined);
  // l'arrivée déjà câblée (disjoncteurs sans circuit, différentiels de tête, compteur…) est conservée ; sinon celle du tableau
  const teteExistante = chaineTete(p);
  const tete: ItemChaine[] =
    teteExistante ??
    ([
      ...(t.cableAmont !== undefined && t.cableAmont !== '' ? [{ kind: 'cable', texte: t.cableAmont, ...(t.poseCableAmont !== undefined && { pose: t.poseCableAmont }) } as ItemChaine] : []),
      ...(t.disjoncteurGeneral !== undefined ? [{ kind: 'disjoncteur', disjoncteur: t.disjoncteurGeneral } as ItemChaine] : []),
      { kind: 'compteur', texte: 'kWh' } as ItemChaine,
      ...(t.cableCompteur !== undefined && t.cableCompteur !== '' ? [{ kind: 'cable', texte: t.cableCompteur, ...(t.poseCableCompteur !== undefined && { pose: t.poseCableCompteur }) } as ItemChaine] : []),
      ...(t.differentielGeneral !== undefined ? [{ kind: 'differentiel', differentiel: t.differentielGeneral } as ItemChaine] : []),
    ] as ItemChaine[]);
  const idsTete = new Set(tete.flatMap((i) => (i.kind === 'differentiel' ? [i.differentiel.id] : [])));
  const diffsGroupes = t.differentiels.filter((d) => !idsTete.has(d.id) && d.coffretId === undefined);
  const groupes: { diffId?: Id; circuits: Id[] }[] = diffsGroupes.map((d) => ({
    diffId: d.id,
    circuits: ordre.filter((c) => c.differentielId === d.id).map((c) => c.id),
  }));
  const sans = ordre.filter((c) => c.differentielId === undefined || !diffsGroupes.some((d) => d.id === c.differentielId)).map((c) => c.id);
  if (sans.length > 0) groupes.push({ circuits: sans });

  // lignes de chaque circuit : numéro → symboles (commande avant charge)
  const points = numerosPoints(p);
  const lignes = new Map<Id, Id[][]>();
  for (const c of tous) {
    const parNumero = new Map<number, Id[]>();
    for (const el of Object.values(p.elements)) {
      if (el.circuitId !== c.id || bib?.get(el.symboleId)?.categorie === 'terre') continue;
      const n = points.get(el.id) ?? 1;
      parNumero.set(n, [...(parNumero.get(n) ?? []), el.id]);
    }
    const role = (eid: Id) => (bib?.get(p.elements[eid]?.symboleId ?? '')?.unifilaire?.role === 'commande' ? 0 : 1);
    lignes.set(
      c.id,
      [...parNumero.entries()].sort((a, b) => a[0] - b[0]).map(([, ids]) => [...ids].sort((a, b) => role(a) - role(b))),
    );
  }
  // un circuit = un tronc vertical ; chaque ligne (point) part en branche vers la droite, ses symboles à la suite
  const largeurCircuit = (cid: Id) => Math.max(130, 30 + Math.max(0, ...(lignes.get(cid) ?? []).map((ch) => ch.length)) * (LARGEUR_SYMBOLE + 10) + 20);
  const profondeur = Math.max(0, ...[...lignes.values()].map((l) => l.length));

  const X0 = 100;
  const largeurs = groupes.map((g) => Math.max(120, g.circuits.reduce((a, cid) => a + largeurCircuit(cid), 0)));
  const total = largeurs.reduce((a, b) => a + b, 0) + 40 * Math.max(0, groupes.length - 1);
  const lAlim = Math.max(160, total);

  // arrivée : du bas vers le haut
  let y = 800;
  let precedent: Fil['de'] | undefined;
  let cablePending: string | undefined;
  for (const it of tete) {
    if (it.kind === 'cable') {
      cablePending = it.texte;
      continue;
    }
    const base: Omit<NoeudCanevas, 'id' | 'type'> = { position: { x: 0, y: 0 }, ...(it.repere !== undefined && { repere: it.repere }) };
    const n: Omit<NoeudCanevas, 'id'> =
      it.kind === 'disjoncteur'
        ? { ...base, type: 'disjoncteur', disjoncteur: it.disjoncteur }
        : it.kind === 'differentiel'
          ? { ...base, type: 'differentiel', differentielId: it.differentiel.id }
          : { ...base, type: 'compteur', texte: it.texte };
    const noeud = nouveau({ ...n, position: { x: X0 + 30, y } }, it.kind === 'disjoncteur' ? 'j' : it.kind === 'compteur' ? 'm' : 'd');
    if (precedent !== undefined) relier(precedent, { noeudId: noeud.id, borne: 'amont' }, cablePending);
    cablePending = undefined;
    precedent = { noeudId: noeud.id, borne: 'aval' };
    y -= hauteurNoeud(noeud) + 50;
  }
  const yAlim = y + 10;
  const alim = nouveau({ type: 'barre', position: { x: X0, y: yAlim }, largeur: lAlim }, 'b');
  if (precedent !== undefined) relier(precedent, { noeudId: alim.id, borne: 30 / lAlim }, cablePending);

  const yDiffAmont = yAlim - 40;
  const yBarre = yDiffAmont - HAUTEUR_APPAREIL - 40;
  const yDisjAmont = yBarre - 30;
  const yDisjAval = yDisjAmont - HAUTEUR_APPAREIL;
  const ySymbole = yDisjAval - 90;
  const hautCadre = ySymbole - Math.max(0, profondeur - 1) * PAS_LIGNE - 40;

  const avals = new Map<Id, { x: number; dj: NoeudCanevas }>();
  let gx = X0;
  groupes.forEach((g, i) => {
    const w = largeurs[i] as number;
    const barre = nouveau({ type: 'barre', position: { x: gx, y: yBarre }, largeur: w }, 'b');
    if (g.diffId !== undefined) {
      const d = nouveau({ type: 'differentiel', position: { x: gx + 30, y: yDiffAmont }, differentielId: g.diffId }, 'd');
      relier({ noeudId: alim.id, borne: (gx + 30 - X0) / lAlim }, { noeudId: d.id, borne: 'amont' });
      relier({ noeudId: d.id, borne: 'aval' }, { noeudId: barre.id, borne: 30 / w });
    }
    let cx = gx;
    for (const cid of g.circuits) {
      const lc = largeurCircuit(cid);
      const x = snap10(cx + 40);
      const dj = nouveau({ type: 'disjoncteur', position: { x, y: yDisjAmont }, circuitId: cid }, 'j');
      avals.set(cid, { x, dj });
      relier({ noeudId: barre.id, borne: (x - gx) / w }, { noeudId: dj.id, borne: 'amont' });
      (lignes.get(cid) ?? []).forEach((chaine, j) => {
        const yl = ySymbole - j * PAS_LIGNE;
        let prec: Fil['de'] = { noeudId: dj.id, borne: 'aval' };
        chaine.forEach((eid, m) => {
          const sn = nouveau({ type: 'symbole', position: { x: x + 10 + m * (LARGEUR_SYMBOLE + 10), y: yl }, elementId: eid }, 's');
          relier(prec, { noeudId: sn.id, borne: 'amont' });
          prec = { noeudId: sn.id, borne: 'aval' };
        });
      });
      cx += lc;
    }
    gx += w + 40;
  });
  // cadre du tableau : de la barre d'alimentation jusqu'au sommet des symboles
  const bas = yAlim + 40;
  const cadre = id('t');
  noeuds[cadre] = { id: cadre, type: 'tableau', position: { x: X0 - 40, y: hautCadre }, largeur: lAlim + 80, hauteur: bas - hautCadre, texte: t.nom };

  // coffrets : un niveau par profondeur, au-dessus du niveau précédent, chacun sur une barre alimentée par le disjoncteur de son circuit
  const coffrets = listeTableaux(p, t.nom).filter((x) => x.id !== undefined);
  const hauteurAuDessus = (cids: Id[]) => 30 + HAUTEUR_APPAREIL + 90 + Math.max(0, Math.max(0, ...cids.map((cid) => (lignes.get(cid) ?? []).length)) - 1) * PAS_LIGNE + 40;
  const niveaux = Math.max(0, ...coffrets.map((x) => x.niveau));
  let sommet = hautCadre;
  for (let niv = 1; niv <= niveaux; niv += 1) {
    const duNiveau = coffrets.filter((x) => x.niveau === niv);
    const circuitsDe = (cid: Id | undefined) => tous.filter((c) => c.tableauId === cid).map((c) => c.id);
    const haut = Math.max(...duNiveau.map((x) => hauteurAuDessus(circuitsDe(x.id))));
    const enteteDe = (cid: Id | undefined) => {
      const st = cid === undefined ? undefined : p.sousTableaux?.[cid];
      const df = t.differentiels.find((d) => d.coffretId === cid);
      return [...(st?.disjoncteurGeneral !== undefined ? [{ disjoncteur: st.disjoncteurGeneral } as const] : []), ...(df !== undefined ? [{ differentielId: df.id } as const] : [])];
    };
    const hmax = Math.max(0, ...duNiveau.map((x) => enteteDe(x.id).length));
    // avec une tête (disjoncteur, différentiel), la barre du coffret est plus haut ; la tête est dans le cadre
    const yB = snap10(hmax > 0 ? sommet - 180 - (hmax - 1) * 150 : sommet - 90);
    const yHaut = yB - haut;
    let libre = -Infinity;
    for (const cof of duNiveau) {
      const parent = cof.circuitAmontId === undefined ? undefined : avals.get(cof.circuitAmontId);
      if (parent === undefined || cof.id === undefined) continue;
      const cids = circuitsDe(cof.id);
      const lc = cids.map(largeurCircuit);
      const w = Math.max(120, lc.reduce((a, b) => a + b, 0));
      const xBar = snap10(Math.max(parent.x, libre));
      libre = xBar + w + 80;
      const barre = nouveau({ type: 'barre', position: { x: xBar, y: yB }, largeur: w }, 'b');
      const tete = enteteDe(cof.id);
      if (tete.length === 0) relier({ noeudId: parent.dj.id, borne: 'aval' }, { noeudId: barre.id, borne: 0 });
      else {
        let prec: Fil['de'] = { noeudId: parent.dj.id, borne: 'aval' };
        tete.forEach((it, k) => {
          const y = yB + 140 + (tete.length - 1 - k) * 150;
          const nd = nouveau(
            'disjoncteur' in it ? { type: 'disjoncteur', position: { x: xBar + 30, y }, disjoncteur: it.disjoncteur } : { type: 'differentiel', position: { x: xBar + 30, y }, differentielId: it.differentielId },
            'disjoncteur' in it ? 'j' : 'd',
          );
          relier(prec, { noeudId: nd.id, borne: 'amont' });
          prec = { noeudId: nd.id, borne: 'aval' };
        });
        relier(prec, { noeudId: barre.id, borne: 30 / w });
      }
      let cx = xBar;
      cids.forEach((cid, i) => {
        const x = snap10(cx + 40);
        const dj = nouveau({ type: 'disjoncteur', position: { x, y: yB - 30 }, circuitId: cid }, 'j');
        avals.set(cid, { x, dj });
        relier({ noeudId: barre.id, borne: (x - xBar) / w }, { noeudId: dj.id, borne: 'amont' });
        (lignes.get(cid) ?? []).forEach((chaine, j) => {
          const yl = yB - 30 - HAUTEUR_APPAREIL - 90 + 0 - j * PAS_LIGNE;
          let prec: Fil['de'] = { noeudId: dj.id, borne: 'aval' };
          chaine.forEach((eid, m) => {
            const sn = nouveau({ type: 'symbole', position: { x: x + 10 + m * (LARGEUR_SYMBOLE + 10), y: yl }, elementId: eid }, 's');
            relier(prec, { noeudId: sn.id, borne: 'amont' });
            prec = { noeudId: sn.id, borne: 'aval' };
          });
        });
        cx += lc[i] as number;
      });
      const cid2 = id('t');
      noeuds[cid2] = { id: cid2, type: 'tableau', position: { x: xBar - 40, y: yHaut }, largeur: w + 80, hauteur: (hmax > 0 ? sommet - 20 : yB + 40) - yHaut, texte: cof.nom };
    }
    sommet = yHaut;
  }
  return { noeuds, fils, sens: 'montant' };
}

const snap10 = (v: number) => Math.round(v / GRILLE_CANEVAS) * GRILLE_CANEVAS;

// ---- Complément automatique : le schéma libre suit le modèle sans jamais tout redessiner ----

/**
 * Ajoute au schéma libre ce que le modèle contient et que le canevas n'a pas encore : circuits (disjoncteur sur la barre de leur
 * groupe), différentiels, symboles affectés. Rien de ce qui est déjà posé ne bouge, sauf pour faire de la place sur la droite d'une
 * barre qui s'agrandit. Renvoie undefined s'il n'y a rien à ajouter (ou pas encore de schéma libre).
 * Un canevas sans aucun disjoncteur de circuit est simplement dessiné par `genererCanevas` (il n'y a rien à perdre).
 * Avec `avant` (le projet avant la commande), seul ce qui vient d'apparaître est ajouté : un élément supprimé à la main du
 * schéma ne revient donc pas.
 */
export function completerCanevas(p0: Projet, bib?: Bibliotheque, avant?: Projet): Canevas | undefined {
  const c0 = p0.canevas;
  const p = sansMasques(p0);
  if (c0 === undefined) return undefined;
  const disjCircuits = Object.values(c0.noeuds).filter((n) => n.type === 'disjoncteur' && n.circuitId !== undefined);
  const circuitNeuf = (id: Id) => avant === undefined || !(id in avant.circuits);
  const elementNeuf = (el: Projet['elements'][string]) => avant === undefined || avant.elements[el.id]?.circuitId !== el.circuitId;
  const manque =
    Object.values(p.circuits).some((ci) => circuitNeuf(ci.id) && !disjCircuits.some((n) => n.circuitId === ci.id)) ||
    Object.values(p.elements).some((el) => elementNeuf(el) && el.circuitId !== undefined && el.circuitId in p.circuits && bib?.get(el.symboleId)?.categorie !== 'terre' && !Object.values(c0.noeuds).some((n) => n.elementId === el.id));
  if (!manque) return undefined;
  if (disjCircuits.length === 0 && Object.values(p.circuits).length > 0) return genererCanevas(p0, bib);

  const noeuds: Record<Id, NoeudCanevas> = { ...c0.noeuds };
  const fils: Record<Id, Fil> = { ...c0.fils };
  let k = 0;
  const idLibre = (pre: string): Id => {
    for (;;) {
      const i = `${pre}n${++k}`;
      if (!(i in noeuds) && !(i in fils)) return i;
    }
  };
  const cv = (): Canevas => ({ noeuds, fils, sens: c0.sens, ...(c0.masques !== undefined && { masques: c0.masques }) });
  const relier = (de: Fil['de'], vers: Fil['vers']) => {
    const f = idLibre('f');
    fils[f] = { id: f, de, vers };
  };
  const ajouter = (n: Omit<NoeudCanevas, 'id'>, pre: string): NoeudCanevas => {
    const id = idLibre(pre);
    const repere = repereSuivant(cv(), n.type);
    const noeud: NoeudCanevas = { id, ...n, ...(repere !== undefined && { repere }) };
    noeuds[id] = noeud;
    return noeud;
  };
  const dj = (cid: Id) => Object.values(noeuds).find((n) => n.type === 'disjoncteur' && n.circuitId === cid);
  const barreDe = (n: NoeudCanevas): NoeudCanevas | undefined => alimentants(cv(), n.id).find((x) => x.type === 'barre');
  const droiteBarre = (b: NoeudCanevas) => b.position.x + largeurNoeud(b);

  /** Élargit une barre en gardant les fils au même endroit (leur position est une fraction de la longueur). */
  const elargir = (b: NoeudCanevas, largeur: number) => {
    const ancien = largeurNoeud(b);
    if (largeur <= ancien) return;
    for (const f of Object.values(fils)) {
      const fix = (r: Fil['de']): Fil['de'] => (r.noeudId === b.id && typeof r.borne === 'number' ? { ...r, borne: (r.borne * ancien) / largeur } : r);
      fils[f.id] = { ...f, de: fix(f.de), vers: fix(f.vers) };
    }
    noeuds[b.id] = { ...b, largeur };
  };
  /** Fait de la place à droite de `seuil` : tout ce qui commence après se décale, ce qui passe dessus s'élargit. */
  const decaler = (seuil: number, delta: number) => {
    if (delta <= 0) return;
    for (const n of Object.values({ ...noeuds })) {
      if (n.position.x >= seuil) noeuds[n.id] = { ...n, position: { x: n.position.x + delta, y: n.position.y } };
    }
    for (const n of Object.values({ ...noeuds })) {
      const gauche = n.position.x;
      if ((n.type === 'barre' || n.type === 'tableau') && gauche < seuil && gauche + largeurNoeud(n) >= seuil - 1) {
        if (n.type === 'barre') elargir(n, largeurNoeud(n) + delta);
        else noeuds[n.id] = { ...n, largeur: largeurNoeud(n) + delta };
      }
    }
  };
  /** Dernier point occupé (à droite) par les symboles d'un disjoncteur de circuit. */
  const droiteDisjoncteur = (d: NoeudCanevas): number => {
    let max = d.position.x + 40;
    const vus = new Set<Id>();
    let file = filsDe(cv(), d.id, 'aval').map((x) => x.autre.noeudId);
    while (file.length > 0) {
      const suivant: Id[] = [];
      for (const id of file) {
        const n = noeuds[id];
        if (n === undefined || vus.has(id)) continue;
        vus.add(id);
        max = Math.max(max, n.position.x + LARGEUR_SYMBOLE);
        suivant.push(...filsDe(cv(), id, 'aval').map((x) => x.autre.noeudId));
      }
      file = suivant;
    }
    return max;
  };
  const tousBarres = () => Object.values(noeuds).filter((n) => n.type === 'barre');
  const barreAlim = () => tousBarres().sort((a, b) => b.position.y - a.position.y)[0];

  const ordre = ordreCircuits(p);
  for (const ci of ordre) {
    if (dj(ci.id) !== undefined || !circuitNeuf(ci.id)) continue;
    const memeGroupe = (x: Circuit) => x.id !== ci.id && x.differentielId === ci.differentielId && x.tableauId === ci.tableauId && dj(x.id) !== undefined;
    const frere = ordre.filter(memeGroupe).map((x) => dj(x.id) as NoeudCanevas).sort((a, b) => b.position.x - a.position.x)[0];
    let barre = frere === undefined ? undefined : barreDe(frere);
    let x: number;
    let yDj: number;
    if (barre !== undefined && frere !== undefined) {
      x = snap10(Math.max(...Object.values(noeuds).filter((n) => n.type === 'disjoncteur' && n.circuitId !== undefined && barreDe(n)?.id === barre?.id).map(droiteDisjoncteur)) + 40);
      yDj = frere.position.y;
      const delta = x + 60 - droiteBarre(barre);
      if (delta > 0) {
        decaler(droiteBarre(barre), delta);
        barre = noeuds[barre.id] as NoeudCanevas;
        if (droiteBarre(barre) < x + 60) elargir(barre, x + 60 - barre.position.x);
      }
    } else if (ci.tableauId === undefined) {
      // nouveau groupe : une barre à droite de tout le reste, au niveau des autres barres de circuits
      const ref = Object.values(noeuds).find((n) => n.type === 'disjoncteur' && n.circuitId !== undefined && p.circuits[n.circuitId]?.tableauId === undefined);
      const alim = barreAlim();
      if (ref === undefined || alim === undefined) continue;
      const yBarre = ref.position.y + 30;
      const droite = Math.max(alim.position.x, ...tousBarres().filter((b) => Math.abs(b.position.y - yBarre) < 5).map(droiteBarre));
      const gx = snap10(droite + 40);
      barre = ajouter({ type: 'barre', position: { x: gx, y: yBarre }, largeur: 160 }, 'b');
      if (ci.differentielId !== undefined) {
        let d = Object.values(noeuds).find((n) => n.type === 'differentiel' && n.differentielId === ci.differentielId);
        if (d === undefined) {
          d = ajouter({ type: 'differentiel', position: { x: gx + 30, y: yBarre + 140 }, differentielId: ci.differentielId }, 'd');
          const f = Math.min(1, Math.max(0, (gx + 30 - alim.position.x) / largeurNoeud(alim)));
          if (gx + 30 > droiteBarre(alim)) elargir(alim, gx + 90 - alim.position.x);
          const alim2 = noeuds[alim.id] as NoeudCanevas;
          relier({ noeudId: alim2.id, borne: Math.min(1, (gx + 30 - alim2.position.x) / largeurNoeud(alim2)) }, { noeudId: d.id, borne: 'amont' });
          void f;
        }
        relier({ noeudId: d.id, borne: 'aval' }, { noeudId: barre.id, borne: 30 / 160 });
      }
      x = snap10(gx + 40);
      yDj = ref.position.y;
    } else continue;
    const d = ajouter({ type: 'disjoncteur', position: { x, y: yDj }, circuitId: ci.id }, 'j');
    relier({ noeudId: (barre as NoeudCanevas).id, borne: (x - (barre as NoeudCanevas).position.x) / largeurNoeud(barre as NoeudCanevas) }, { noeudId: d.id, borne: 'amont' });
  }

  // symboles affectés mais pas encore dessinés
  const points = numerosPoints(p);
  const role = (eid: Id) => (bib?.get(p.elements[eid]?.symboleId ?? '')?.unifilaire?.role === 'commande' ? 0 : 1);
  const nouveaux = Object.values(p.elements)
    .filter((el) => elementNeuf(el) && el.circuitId !== undefined && el.circuitId in p.circuits && bib?.get(el.symboleId)?.categorie !== 'terre' && !Object.values(noeuds).some((n) => n.elementId === el.id))
    .sort((a, b) => (points.get(a.id) ?? 1) - (points.get(b.id) ?? 1) || role(a.id) - role(b.id));
  for (const el of nouveaux) {
    const d = dj(el.circuitId as Id);
    if (d === undefined) continue;
    const n = points.get(el.id) ?? 1;
    // chaînes déjà dessinées sous ce disjoncteur
    const chaines: NoeudCanevas[][] = filsDe(cv(), d.id, 'aval').map((premier) => {
      const ch: NoeudCanevas[] = [];
      let cur: NoeudCanevas | undefined = noeuds[premier.autre.noeudId];
      while (cur !== undefined && ch.length < 20) {
        ch.push(cur);
        const suite = filsDe(cv(), cur.id, 'aval')[0];
        cur = suite === undefined ? undefined : noeuds[suite.autre.noeudId];
      }
      return ch;
    });
    const memeLigne = chaines.find((ch) => ch.some((s) => s.elementId !== undefined && (points.get(s.elementId) ?? 1) === n));
    if (memeLigne !== undefined && memeLigne.length > 0) {
      const dernier = memeLigne[memeLigne.length - 1] as NoeudCanevas;
      const sn = ajouter({ type: 'symbole', position: { x: dernier.position.x + LARGEUR_SYMBOLE + 10, y: dernier.position.y }, elementId: el.id }, 's');
      relier({ noeudId: dernier.id, borne: 'aval' }, { noeudId: sn.id, borne: 'amont' });
      continue;
    }
    const ys = chaines.flat().map((s) => s.position.y);
    const y = ys.length > 0 ? Math.min(...ys) - PAS_LIGNE : d.position.y - HAUTEUR_APPAREIL - 90;
    const sn = ajouter({ type: 'symbole', position: { x: d.position.x + 10, y }, elementId: el.id }, 's');
    relier({ noeudId: d.id, borne: 'aval' }, { noeudId: sn.id, borne: 'amont' });
    // le cadre du tableau monte avec la ligne la plus haute
    for (const f of Object.values({ ...noeuds })) {
      if (f.type === 'tableau' && f.position.x <= d.position.x && d.position.x <= f.position.x + largeurNoeud(f) && y - 40 < f.position.y && d.position.y > f.position.y) {
        const delta = f.position.y - (y - 40);
        noeuds[f.id] = { ...f, position: { x: f.position.x, y: y - 40 }, hauteur: hauteurNoeud(f) + delta };
      }
    }
  }
  const res = cv();
  return JSON.stringify(res) === JSON.stringify(c0) ? undefined : res;
}
