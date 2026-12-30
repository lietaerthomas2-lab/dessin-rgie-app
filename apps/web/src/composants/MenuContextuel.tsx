import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { T } from '../textes.ts';
import { Icone } from './Icones.tsx';

interface Props {
  /** Position du clic, en pixels écran */
  x: number;
  y: number;
  titre: string;
  onFermer: () => void;
  children: ReactNode;
}

/** Fiche flottante ouverte par un clic droit ou un appui long ; sur téléphone, elle s'ouvre en bas de l'écran. */
export function MenuContextuel({ x, y, titre, onFermer, children }: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });

  // Reste entièrement visible dans la fenêtre, y compris quand son contenu grandit (liste dépliée…).
  useLayoutEffect(() => {
    const el = ref.current;
    if (el === null) return;
    const marge = 8;
    const recadrer = () => {
      const left = Math.max(marge, Math.min(x, window.innerWidth - el.offsetWidth - marge));
      const top = Math.max(marge, Math.min(y, window.innerHeight - el.offsetHeight - marge));
      setPos((p) => (p.left === left && p.top === top ? p : { left, top }));
    };
    recadrer();
    const obs = new ResizeObserver(recadrer);
    obs.observe(el);
    window.addEventListener('resize', recadrer);
    return () => {
      obs.disconnect();
      window.removeEventListener('resize', recadrer);
    };
  }, [x, y]);

  useEffect(() => {
    const dehors = (ev: PointerEvent) => {
      if (ref.current !== null && ev.target instanceof Node && !ref.current.contains(ev.target)) onFermer();
    };
    const touche = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onFermer();
    };
    // Écoute différée : le clic qui ouvre le menu ne doit pas le fermer aussitôt.
    const t = window.setTimeout(() => window.addEventListener('pointerdown', dehors, true), 0);
    window.addEventListener('keydown', touche);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('pointerdown', dehors, true);
      window.removeEventListener('keydown', touche);
    };
  }, [onFermer]);

  return (
    <div className="menu-contexte" ref={ref} style={{ left: pos.left, top: pos.top }} role="dialog" aria-label={titre} onContextMenu={(e) => e.stopPropagation()}>
      <div className="menu-entete">
        <strong>{titre}</strong>
        <button type="button" onClick={onFermer} aria-label={T.fermerMenu} title={T.fermerMenu}>
          <Icone nom="fermer" />
        </button>
      </div>
      <div className="menu-corps">{children}</div>
    </div>
  );
}
