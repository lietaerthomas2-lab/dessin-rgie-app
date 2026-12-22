import type { Contact, Projet, TypeTension } from '../model/types.ts';

const LIBELLE_TENSION: Record<TypeTension, string> = {
  mono_230: 'Monophasé 230 V',
  tri_3x230: 'Triphasé 3×230 V',
  tri_3x400_n: 'Triphasé 3×400 V + N',
};

export interface ContexteCartouche {
  /** Numéro de la page (à partir de 1) */
  page: number;
  total: number;
  date: Date;
}

export interface Cartouche {
  titre: string;
  controleur: Contact;
  client: Contact;
  dessinateur: Contact;
  page: string;
  date: string;
  version: string;
  numeroCompteur: string;
  ean: string;
  amperage: string;
  tension: string;
}

function formaterDate(d: Date): string {
  const jj = String(d.getDate()).padStart(2, '0');
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  return `${jj}/${mm}/${d.getFullYear()}`;
}

/** Valeurs affichées dans le cartouche d'une page : saisies une fois au niveau du projet. */
export function construireCartouche(p: Projet, ctx: ContexteCartouche): Cartouche {
  const { infos } = p;
  return {
    titre: infos.titre,
    controleur: infos.controleur,
    client: infos.client,
    dessinateur: infos.dessinateur,
    page: `${ctx.page}/${ctx.total}`,
    date: formaterDate(ctx.date),
    version: `v${infos.revision}`,
    numeroCompteur: infos.installation.numeroCompteur,
    ean: infos.installation.codeEan ?? '',
    amperage: `${infos.installation.amperageA} A`,
    tension: LIBELLE_TENSION[infos.installation.tension],
  };
}
