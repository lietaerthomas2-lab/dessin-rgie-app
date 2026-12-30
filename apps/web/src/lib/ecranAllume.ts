import { useEffect } from 'react';

interface VerrouEcran {
  release: () => Promise<void>;
}
interface NavigateurVerrou {
  wakeLock?: { request: (type: 'screen') => Promise<VerrouEcran> };
}

/** Garde l'écran allumé tant que `actif` est vrai (si le navigateur le permet ; sinon, sans effet). */
export function useEcranAllume(actif: boolean): void {
  useEffect(() => {
    if (!actif) return;
    const api = (navigator as unknown as NavigateurVerrou).wakeLock;
    if (api === undefined) return;
    let verrou: VerrouEcran | null = null;
    let fini = false;
    const demander = () => {
      api
        .request('screen')
        .then((v) => {
          if (fini) void v.release();
          else verrou = v;
        })
        .catch(() => {
          /* refusé (batterie faible, onglet masqué) : on réessaiera au retour */
        });
    };
    const surVisibilite = () => {
      if (document.visibilityState === 'visible') demander();
    };
    demander();
    document.addEventListener('visibilitychange', surVisibilite);
    return () => {
      fini = true;
      document.removeEventListener('visibilitychange', surVisibilite);
      void verrou?.release().catch(() => undefined);
    };
  }, [actif]);
}
