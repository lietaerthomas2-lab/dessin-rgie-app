import { useState } from 'react';
import { BoutonOutil } from './ColonneOutils.tsx';
import { T } from '../textes.ts';

/** État du zoom d'un aperçu de pages (1 = pleine largeur). */
export function useZoomPage(): { zoom: number; plus: () => void; moins: () => void; ajuster: () => void } {
  const [zoom, setZoom] = useState(1);
  const borne = (z: number) => Math.min(4, Math.max(0.5, Math.round(z * 100) / 100));
  return { zoom, plus: () => setZoom((z) => borne(z * 1.25)), moins: () => setZoom((z) => borne(z / 1.25)), ajuster: () => setZoom(1) };
}

/** Boutons + / pourcentage / − à placer dans une colonne d'outils. */
export function BoutonsZoomPage({ z, prefixe }: { z: ReturnType<typeof useZoomPage>; prefixe: string }) {
  return (
    <div className="outil-zoom" role="group" aria-label={T.zoom}>
      <BoutonOutil icone="plus" texte="" nom={T.zoomPlus} compact donnees={{ 'data-action': `${prefixe}-zoom-plus` }} onClick={z.plus} />
      <button type="button" className="outil-zoom-pct" data-action={`${prefixe}-zoom-ajuster`} title={T.zoomAjuster} onClick={z.ajuster}>
        {Math.round(z.zoom * 100)} %
      </button>
      <BoutonOutil icone="moins" texte="" nom={T.zoomMoins} compact donnees={{ 'data-action': `${prefixe}-zoom-moins` }} onClick={z.moins} />
    </div>
  );
}
