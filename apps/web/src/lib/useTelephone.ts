import { useEffect, useState } from 'react';

const REQUETE = '(max-width: 700px)';

/** Vrai sur un écran de téléphone (largeur ≤ 700 px) ; suit les changements d'orientation. */
export function useTelephone(): boolean {
  const [petit, setPetit] = useState(() => typeof window !== 'undefined' && window.matchMedia(REQUETE).matches);
  useEffect(() => {
    const m = window.matchMedia(REQUETE);
    const maj = () => setPetit(m.matches);
    m.addEventListener('change', maj);
    return () => m.removeEventListener('change', maj);
  }, []);
  return petit;
}
