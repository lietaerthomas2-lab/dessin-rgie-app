import { dateDuJour } from './types.ts';
import type { Differentiel, Projet } from './types.ts';

/** Symboles dont l'identifiant a changé (anciens projets enregistrés ou exportés). */
const RENOMMES: Readonly<Record<string, string>> = {
  'luminaire-caisson': 'extracteur-air',
  hublot: 'bouton-poussoir',
};

/** Symboles supprimés de la bibliothèque : leurs éléments sont retirés du projet. */
const SUPPRIMES: ReadonlySet<string> = new Set(['point-lumineux-detecteur']);

/** Met un ancien projet en accord avec la bibliothèque actuelle (renommages et suppressions de symboles). */
function migrerSymboles(p: Projet): Projet {
  const elements: Projet['elements'] = {};
  const retires = new Set<string>();
  for (const [id, e] of Object.entries(p.elements)) {
    if (SUPPRIMES.has(e.symboleId)) retires.add(id);
    else elements[id] = RENOMMES[e.symboleId] !== undefined ? { ...e, symboleId: RENOMMES[e.symboleId] as string } : e;
  }
  if (retires.size === 0 && Object.keys(elements).every((id) => elements[id] === p.elements[id])) return p;
  const touche = (x: { type: string; elementId?: string }) => x.type === 'symbole' && x.elementId !== undefined && retires.has(x.elementId);
  const liaisons = Object.fromEntries(Object.entries(p.liaisons).filter(([, l]) => !touche(l.de) && !touche(l.vers)));
  return { ...p, elements, liaisons };
}

/**
 * Anciens fichiers : les différentiels n'avaient pas d'identifiant et étaient en série dans l'arrivée, tous les
 * circuits derrière. On leur donne un identifiant et on met les circuits sous le dernier (le plus proche des circuits).
 */
function migrerDifferentiels(p: Projet): Projet {
  const t = p.infos.tableau;
  if (t === undefined) return p;
  const anciens = t.differentiels.some((d) => (d as Partial<Differentiel>).id === undefined);
  const pris = new Set(t.differentiels.map((d) => (d as Partial<Differentiel>).id).filter((x): x is string => x !== undefined));
  let n = 0;
  const differentiels = t.differentiels.map((d) => {
    if ((d as Partial<Differentiel>).id !== undefined) return d;
    do n += 1;
    while (pris.has(`d${n}`));
    pris.add(`d${n}`);
    return { ...d, id: `d${n}` };
  });
  const connus = new Set(differentiels.map((d) => d.id));
  const dernier = differentiels[differentiels.length - 1]?.id;
  const circuits = Object.fromEntries(
    Object.entries(p.circuits).map(([id, c]) => {
      const { differentielId, ...reste } = c;
      if (differentielId !== undefined && connus.has(differentielId)) return [id, c];
      return [id, anciens && dernier !== undefined ? { ...reste, differentielId: dernier } : reste];
    }),
  );
  return { ...p, circuits, infos: { ...p.infos, tableau: { ...t, differentiels } } };
}

/** Met un projet venu d'un ancien fichier en accord avec le modèle et la bibliothèque actuels. */
export function migrerProjet(p: Projet): Projet {
  return migrerTitre(migrerCanevas(migrerDifferentiels(migrerSymboles(p))));
}

/** Ancien projet : son titre vient de l'utilisateur (on ne le remplace pas) et il reçoit une date de dossier. */
function migrerTitre(p: Projet): Projet {
  const { infos } = p;
  if (infos.dateDossier !== undefined) return p;
  const manuel = infos.titreManuel ?? (infos.titre.trim() !== '' && infos.titre !== 'Nouveau projet');
  return { ...p, infos: { ...infos, dateDossier: dateDuJour(), ...(manuel && { titreManuel: true }) } };
}

/**
 * Premier schéma libre : dessiné de haut en bas, bornes « haut » / « bas ». Il se lit maintenant de bas en haut
 * (comme l'unifilaire automatique) avec des bornes « amont » / « aval » : on retourne le dessin.
 */
function migrerCanevas(p: Projet): Projet {
  const c = p.canevas;
  if (c === undefined || c.sens === 'montant') return p;
  const borne = (b: unknown) => (b === 'haut' ? 'amont' : b === 'bas' ? 'aval' : b);
  const noeuds = Object.fromEntries(
    Object.entries(c.noeuds).map(([id, n]) => {
      const x = n.position.x;
      const y = n.type === 'tableau' ? -(n.position.y + (n.hauteur ?? 360)) : -n.position.y;
      return [id, { ...n, position: { x, y } }];
    }),
  );
  const fils = Object.fromEntries(
    Object.entries(c.fils).map(([id, f]) => [id, { ...f, de: { ...f.de, borne: borne(f.de.borne) }, vers: { ...f.vers, borne: borne(f.vers.borne) } }]),
  ) as typeof c.fils;
  return { ...p, canevas: { noeuds, fils, sens: 'montant' } };
}
